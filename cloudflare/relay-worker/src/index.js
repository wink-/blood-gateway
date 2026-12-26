// Blood Gateway v5 — Zero-build-step Cloudflare Worker + SQLite Durable Object
// WebSocket Hibernation Relay for 32-byte lockstep multiplayer.
//
// Wire contract matches web/gateway_v5.js encodeInputPacket32 / decodeInputPacket32:
//   - Binary frames: strictly 32 bytes, uint16 LE magic at offset 0 === 0x4757 ("GW").
//   - JSON control frames: strictly <= 1024 UTF-8 bytes;
//     { type: "hello" | "state_sync" | "ping", cart?, mode?, seed?, seq?, hash? }.

import { DurableObject } from "cloudflare:workers";

const SERVICE_NAME = "blood-gateway-relay";
const PROTOCOL_NAME = "gw-lockstep-32b";
const LOCKSTEP_MAGIC = 0x4757;
const LOCKSTEP_PACKET_BYTES = 32;
const MAX_CONTROL_BYTES = 1024;
const MAX_PEERS_PER_ROOM = 16;
const PACKET_FLUSH_COUNT = 300;
const PACKET_FLUSH_MS = 10_000;
const PACKET_FLUSH_ALARM_MS = 15_000;
const ROOM_CODE_RE = /^[A-Z0-9_-]{3,24}$/;
const CART_NAME_RE = /^[A-Za-z0-9._-]{1,64}$/;
const HASH_RE = /^(0x)?[0-9a-fA-F]{1,64}$/;
const ALLOWED_CONTROL_TYPES = new Set(["hello", "state_sync", "ping"]);

const TEXT_ENCODER = new TextEncoder();

const CORS_HEADERS = Object.freeze({
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Upgrade",
});

function jsonResponse(payload, status = 200, extraHeaders = null) {
  const headers = new Headers(CORS_HEADERS);
  headers.set("Content-Type", "application/json; charset=utf-8");
  if (extraHeaders) {
    for (const [k, v] of Object.entries(extraHeaders)) {
      headers.set(k, v);
    }
  }
  return new Response(JSON.stringify(payload), { status, headers });
}

function withCorsHeaders(response) {
  const headers = new Headers(response.headers);
  for (const [k, v] of Object.entries(CORS_HEADERS)) {
    headers.set(k, v);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function logInfo(event, fields = {}) {
  console.log(JSON.stringify({ level: "info", service: SERVICE_NAME, event, ...fields }));
}

function logError(event, error, fields = {}) {
  console.error(
    JSON.stringify({
      level: "error",
      service: SERVICE_NAME,
      event,
      error: error instanceof Error ? error.message : String(error),
      ...fields,
    })
  );
}

/**
 * Parses `/room/:code` and `/room/:code/info` paths.
 * Returns:
 *   - `{ matched: false }` for unrelated paths
 *   - `{ matched: true, valid: false, rawCode }` for invalid room code or sub-path
 *   - `{ matched: true, valid: true, code, isInfo }` for valid routes
 */
function parseRoomRoute(pathname) {
  if (pathname === "/room" || pathname === "/room/") {
    return { matched: true, valid: false, rawCode: "" };
  }
  if (!pathname.startsWith("/room/")) {
    return { matched: false };
  }
  const rest = pathname.slice("/room/".length);
  const match = rest.match(/^([^/]+)(\/info)?\/?$/);
  if (!match) {
    return { matched: true, valid: false, rawCode: rest };
  }
  let decoded;
  try {
    decoded = decodeURIComponent(match[1]);
  } catch {
    return { matched: true, valid: false, rawCode: match[1] };
  }
  const code = decoded.toUpperCase();
  if (!ROOM_CODE_RE.test(code)) {
    return { matched: true, valid: false, rawCode: decoded };
  }
  return {
    matched: true,
    valid: true,
    code,
    isInfo: Boolean(match[2]),
  };
}

/**
 * Validates a binary lockstep frame against Gateway's 32-byte `0x4757` contract.
 * Returns an exact 32-byte ArrayBuffer on success, or null on invalid frame.
 */
function extractValidPacket32(message) {
  if (message instanceof ArrayBuffer) {
    if (message.byteLength !== LOCKSTEP_PACKET_BYTES) return null;
    const view = new DataView(message);
    if (view.getUint16(0, true) !== LOCKSTEP_MAGIC) return null;
    return message;
  }
  if (ArrayBuffer.isView(message)) {
    if (message.byteLength !== LOCKSTEP_PACKET_BYTES) return null;
    const view = new DataView(message.buffer, message.byteOffset, LOCKSTEP_PACKET_BYTES);
    if (view.getUint16(0, true) !== LOCKSTEP_MAGIC) return null;
    return message.buffer.slice(
      message.byteOffset,
      message.byteOffset + LOCKSTEP_PACKET_BYTES
    );
  }
  return null;
}

function sanitizeControlMeta(raw) {
  const meta = {};
  if (typeof raw.cart === "string" && CART_NAME_RE.test(raw.cart)) {
    meta.cart = raw.cart;
  }
  if (
    typeof raw.mode === "number" &&
    Number.isInteger(raw.mode) &&
    raw.mode >= 0 &&
    raw.mode <= 255
  ) {
    meta.mode = raw.mode;
  }
  if (typeof raw.seed === "number" && Number.isFinite(raw.seed) && raw.seed >= 0) {
    meta.seed = Math.trunc(raw.seed) >>> 0;
  }
  if (typeof raw.seq === "number" && Number.isFinite(raw.seq) && raw.seq >= 0) {
    meta.seq = Math.trunc(raw.seq) >>> 0;
  }
  if (typeof raw.hash === "string" && HASH_RE.test(raw.hash)) {
    meta.hash = raw.hash;
  }
  return meta;
}

function isSocketOpen(ws) {
  // In Workers runtime, WebSocket.OPEN === 1; treat mocks without readyState as open.
  return typeof ws.readyState !== "number" || ws.readyState === 1;
}

function safeCloseCode(code) {
  if (typeof code !== "number" || !Number.isInteger(code)) return 1000;
  if (code === 1000 || (code >= 3000 && code <= 4999)) return code;
  if (code >= 1001 && code <= 1014 && code !== 1004 && code !== 1005 && code !== 1006) {
    return code;
  }
  return 1000;
}

function safeClose(ws, code = 1000, reason = "") {
  try {
    if (isSocketOpen(ws)) {
      ws.close(safeCloseCode(code), typeof reason === "string" ? reason.slice(0, 123) : "");
    }
  } catch {
    // Socket may already be closing/closed in edge disconnect paths.
  }
}

function safeSend(ws, data) {
  if (!isSocketOpen(ws)) return false;
  try {
    ws.send(data);
    return true;
  } catch {
    return false;
  }
}

function readAttachment(ws) {
  try {
    const att = ws.deserializeAttachment?.();
    if (att && typeof att === "object") return att;
  } catch {
    // Attachment unavailable.
  }
  return {};
}

function writeAttachment(ws, att) {
  try {
    ws.serializeAttachment?.(att);
  } catch {
    // Socket may already be dead when recording cleanup state.
  }
}

export class RoomRelay extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this._pendingPackets = 0;
    this._lastFlushMs = Date.now();
    this.ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS rooms (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          cart TEXT,
          mode INTEGER,
          seed INTEGER,
          last_seq INTEGER,
          last_hash TEXT,
          packets_relayed INTEGER,
          updated_at INTEGER
        )
      `);
      this.ctx.storage.sql.exec(
        `INSERT OR IGNORE INTO rooms (id, cart, mode, seed, last_seq, last_hash, packets_relayed, updated_at)
         VALUES (1, NULL, 0, 0, 0, NULL, 0, ?)`,
        Date.now()
      );
    });
  }

  _readRoomRow() {
    const rows = this.ctx.storage.sql
      .exec(
        `SELECT cart, mode, seed, last_seq, last_hash, packets_relayed, updated_at
         FROM rooms WHERE id = 1`
      )
      .toArray();
    if (rows.length > 0) return rows[0];
    return {
      cart: null,
      mode: 0,
      seed: 0,
      last_seq: 0,
      last_hash: null,
      packets_relayed: 0,
      updated_at: 0,
    };
  }

  _persistMeta(meta, now) {
    this._flushPendingPackets(now);
    this.ctx.storage.sql.exec(
      `UPDATE rooms
       SET cart = COALESCE(?, cart),
           mode = COALESCE(?, mode),
           seed = COALESCE(?, seed),
           last_seq = COALESCE(?, last_seq),
           last_hash = COALESCE(?, last_hash),
           updated_at = ?
       WHERE id = 1`,
      meta.cart ?? null,
      meta.mode ?? null,
      meta.seed ?? null,
      meta.seq ?? null,
      meta.hash ?? null,
      now
    );
  }

  _flushPendingPackets(now = Date.now()) {
    if (this._pendingPackets <= 0) return false;
    const delta = this._pendingPackets;
    this._pendingPackets = 0;
    this._lastFlushMs = now;
    this.ctx.storage.sql.exec(
      `UPDATE rooms
       SET packets_relayed = COALESCE(packets_relayed, 0) + ?,
           updated_at = ?
       WHERE id = 1`,
      delta,
      now
    );
    return true;
  }

  async alarm() {
    this._flushPendingPackets(Date.now());
  }

  _openPeers(excludeWs = null) {
    return this.ctx
      .getWebSockets()
      .filter((peer) => peer !== excludeWs && isSocketOpen(peer));
  }

  _broadcast(payload, excludeWs = null) {
    for (const peer of this._openPeers(excludeWs)) {
      safeSend(peer, payload);
    }
  }

  _roomFromRequest(request) {
    const parsed = parseRoomRoute(new URL(request.url).pathname);
    return parsed.matched && parsed.valid ? parsed.code : "UNKNOWN";
  }

  _notifyPeerLeft(ws, reasonEvent, extra = {}) {
    const att = readAttachment(ws);
    if (att.leftNotified) return;
    writeAttachment(ws, { ...att, leftNotified: true });
    const peerId = typeof att.peerId === "string" ? att.peerId : "unknown";
    const room = typeof att.room === "string" ? att.room : "UNKNOWN";
    const remaining = this._openPeers(ws);
    const payload = JSON.stringify({
      type: "peer_left",
      peerId,
      peers: remaining.length,
    });
    for (const peer of remaining) {
      safeSend(peer, payload);
    }
    logInfo(reasonEvent, { room, peerId, peers: remaining.length, ...extra });
  }

  async fetch(request) {
    const upgrade = (request.headers.get("Upgrade") || "").toLowerCase();
    const room = this._roomFromRequest(request);

    if (upgrade === "websocket") {
      if (request.method !== "GET") {
        return jsonResponse({ error: "Method not allowed" }, 405);
      }
      const existing = this._openPeers();
      if (existing.length >= MAX_PEERS_PER_ROOM) {
        logInfo("room_full", { room, peers: existing.length, max_peers: MAX_PEERS_PER_ROOM });
        return jsonResponse(
          {
            error: "Room is full",
            room,
            peers: existing.length,
            max_peers: MAX_PEERS_PER_ROOM,
          },
          429
        );
      }

      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);
      this.ctx.acceptWebSocket(server);

      const peerId = crypto.randomUUID().slice(0, 8);
      const joinedAt = Date.now();
      server.serializeAttachment({ peerId, joinedAt, room });

      this._flushPendingPackets(joinedAt);
      const row = this._readRoomRow();
      const peerCount = existing.length + 1;
      safeSend(
        server,
        JSON.stringify({
          type: "welcome",
          peerId,
          peers: peerCount,
          room,
          cart: row.cart ?? null,
          mode: row.mode ?? 0,
          seed: row.seed ?? 0,
          last_seq: row.last_seq ?? 0,
          last_hash: row.last_hash ?? null,
        })
      );

      const joinMsg = JSON.stringify({
        type: "peer_joined",
        peerId,
        peers: peerCount,
      });
      for (const peer of existing) {
        safeSend(peer, joinMsg);
      }

      logInfo("peer_joined", { room, peerId, peers: peerCount });
      return new Response(null, { status: 101, webSocket: client });
    }

    if (request.method !== "GET") {
      return jsonResponse({ error: "Method not allowed" }, 405);
    }

    this._flushPendingPackets(Date.now());
    const row = this._readRoomRow();
    const peers = this._openPeers().length;
    return jsonResponse({
      room,
      peers,
      max_peers: MAX_PEERS_PER_ROOM,
      packets_relayed: row.packets_relayed ?? 0,
      cart: row.cart ?? null,
      mode: row.mode ?? 0,
      seed: row.seed ?? 0,
      last_seq: row.last_seq ?? 0,
      last_hash: row.last_hash ?? null,
      updated_at: row.updated_at ?? 0,
    });
  }

  async webSocketMessage(ws, message) {
    const att = readAttachment(ws);
    const peerId = typeof att.peerId === "string" ? att.peerId : "unknown";
    const room = typeof att.room === "string" ? att.room : "UNKNOWN";

    if (message instanceof ArrayBuffer || ArrayBuffer.isView(message)) {
      const packet32 = extractValidPacket32(message);
      if (!packet32) {
        safeSend(ws, JSON.stringify({ type: "error", reason: "invalid_packet32" }));
        return;
      }
      const now = Date.now();
      this._pendingPackets += 1;
      if (this._pendingPackets >= PACKET_FLUSH_COUNT || (now - this._lastFlushMs) >= PACKET_FLUSH_MS) {
        this._flushPendingPackets(now);
      } else if (this._pendingPackets === 1 && typeof this.ctx.storage?.setAlarm === "function") {
        try {
          const maybePromise = this.ctx.storage.setAlarm(now + PACKET_FLUSH_ALARM_MS);
          if (maybePromise && typeof maybePromise.catch === "function") {
            maybePromise.catch(() => {});
          }
        } catch {
          // Ignore alarm scheduling failures in restricted mock/runtime contexts.
        }
      }
      this._broadcast(packet32, ws);
      return;
    }

    if (typeof message !== "string") {
      safeSend(ws, JSON.stringify({ type: "error", reason: "invalid_message_type" }));
      return;
    }

    if (
      message.length > MAX_CONTROL_BYTES ||
      TEXT_ENCODER.encode(message).byteLength > MAX_CONTROL_BYTES
    ) {
      safeSend(ws, JSON.stringify({ type: "error", reason: "control_too_large" }));
      return;
    }

    let parsed;
    try {
      parsed = JSON.parse(message);
    } catch {
      safeSend(ws, JSON.stringify({ type: "error", reason: "invalid_json" }));
      return;
    }

    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      safeSend(ws, JSON.stringify({ type: "error", reason: "invalid_json" }));
      return;
    }

    const type = parsed.type;
    if (typeof type !== "string" || !ALLOWED_CONTROL_TYPES.has(type)) {
      safeSend(ws, JSON.stringify({ type: "error", reason: "invalid_message_type" }));
      return;
    }

    const now = Date.now();
    if (type === "ping") {
      safeSend(ws, JSON.stringify({ type: "pong", ts: now }));
      return;
    }

    const meta = sanitizeControlMeta(parsed);
    if (type === "state_sync" || (type === "hello" && meta.cart !== undefined)) {
      this._persistMeta(meta, now);
      logInfo("room_meta_updated", {
        room,
        peerId,
        type,
        cart: meta.cart ?? null,
        mode: meta.mode ?? null,
        seq: meta.seq ?? null,
      });
    }

    this._broadcast(
      JSON.stringify({
        type,
        peerId,
        ...meta,
        ts: now,
      }),
      ws
    );
  }

  async webSocketClose(ws, code, reason, wasClean) {
    this._flushPendingPackets(Date.now());
    safeClose(ws, code, reason);
    this._notifyPeerLeft(ws, "peer_left", { code, wasClean });
  }

  async webSocketError(ws, error) {
    this._flushPendingPackets(Date.now());
    const att = readAttachment(ws);
    logError("ws_error", error, {
      room: typeof att.room === "string" ? att.room : "UNKNOWN",
      peerId: typeof att.peerId === "string" ? att.peerId : "unknown",
    });
    safeClose(ws, 1011, "WebSocket error");
    this._notifyPeerLeft(ws, "peer_left_error");
  }
}

export default {
  async fetch(request, env, _ctx) {
    try {
      const url = new URL(request.url);

      if (request.method === "OPTIONS") {
        return new Response(null, { status: 204, headers: CORS_HEADERS });
      }

      if (url.pathname === "/health" || url.pathname === "/health/") {
        if (request.method !== "GET") {
          return jsonResponse({ error: "Method not allowed" }, 405);
        }
        return jsonResponse({
          ok: true,
          service: SERVICE_NAME,
          protocol: PROTOCOL_NAME,
          magic: "0x4757",
          ts: Date.now(),
        });
      }

      const route = parseRoomRoute(url.pathname);
      if (route.matched) {
        if (!route.valid) {
          return jsonResponse(
            {
              error: "Invalid room code",
              expected: "/^[A-Z0-9_-]{3,24}$/",
            },
            400
          );
        }

        if (request.method !== "GET") {
          return jsonResponse({ error: "Method not allowed" }, 405);
        }

        const stub = env.ROOM_RELAY.getByName(route.code);

        if (route.isInfo) {
          const infoReq = new Request(
            `https://relay.internal/room/${route.code}/info`,
            { method: "GET" }
          );
          const resp = await stub.fetch(infoReq);
          return withCorsHeaders(resp);
        }

        const upgrade = (request.headers.get("Upgrade") || "").toLowerCase();
        if (upgrade !== "websocket") {
          return jsonResponse(
            {
              error: "Upgrade Required",
              hint: `Connect via WebSocket (wss://<host>/room/${route.code}) for 32-byte GW lockstep relay.`,
              protocol: PROTOCOL_NAME,
              magic: "0x4757",
              room: route.code,
              info_url: `/room/${route.code}/info`,
            },
            426,
            { Upgrade: "websocket" }
          );
        }

        const wsResp = await stub.fetch(request);
        if (wsResp.status === 101) return wsResp;
        return withCorsHeaders(wsResp);
      }

      return jsonResponse(
        {
          error: "Not found",
          routes: ["/health", "/room/:code", "/room/:code/info"],
        },
        404
      );
    } catch (error) {
      let path = "/";
      try {
        path = new URL(request.url).pathname;
      } catch {
        // Leave default path.
      }
      logError("fetch_failed", error, { method: request.method, path });
      return jsonResponse({ error: "Internal server error" }, 500);
    }
  },
};
