// Zero-dependency Node 22 unit test suite for Blood Gateway v5 Cloudflare Relay Worker.
// Loads the REAL src/index.js via a data-URL shim that only replaces "cloudflare:workers".

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const WORKER_PATH = join(__dirname, "..", "src", "index.js");

// Minimal SQLite mock mirroring the single-row `rooms` schema used by RoomRelay.
class MockSqlStorage {
  constructor() {
    this.tableExists = false;
    this.row = null;
    this.writeCount = 0;
  }

  exec(query, ...params) {
    const sql = query.replace(/\s+/g, " ").trim();
    if (/^CREATE TABLE IF NOT EXISTS rooms\b/i.test(sql)) {
      this.tableExists = true;
      return { toArray: () => [], one: () => { throw new Error("No rows"); } };
    }
    if (/^INSERT OR IGNORE INTO rooms\b/i.test(sql)) {
      assert.ok(this.tableExists, "rooms table must exist before insert");
      if (!this.row) {
        this.row = {
          id: 1,
          cart: null,
          mode: 0,
          seed: 0,
          last_seq: 0,
          last_hash: null,
          packets_relayed: 0,
          updated_at: params[0] ?? 0,
        };
      }
      return { toArray: () => [], one: () => { throw new Error("No rows"); } };
    }
    if (/^SELECT cart, mode, seed, last_seq, last_hash, packets_relayed, updated_at FROM rooms WHERE id = 1$/i.test(sql)) {
      assert.ok(this.tableExists, "rooms table must exist before select");
      const rows = this.row
        ? [
            {
              cart: this.row.cart,
              mode: this.row.mode,
              seed: this.row.seed,
              last_seq: this.row.last_seq,
              last_hash: this.row.last_hash,
              packets_relayed: this.row.packets_relayed,
              updated_at: this.row.updated_at,
            },
          ]
        : [];
      return {
        toArray: () => rows,
        one: () => {
          if (rows.length !== 1) throw new Error("Expected 1 row");
          return rows[0];
        },
      };
    }
    if (/^UPDATE rooms SET packets_relayed = COALESCE\(packets_relayed, 0\) \+ \?, updated_at = \? WHERE id = 1$/i.test(sql)) {
      assert.ok(this.row, "row 1 must exist before batched increment");
      const [delta, updatedAt] = params;
      this.row.packets_relayed = (this.row.packets_relayed ?? 0) + Number(delta);
      this.row.updated_at = updatedAt;
      this.writeCount += 1;
      return { toArray: () => [], one: () => { throw new Error("No rows"); } };
    }
    if (/^UPDATE rooms SET cart = COALESCE\(\?, cart\), mode = COALESCE\(\?, mode\), seed = COALESCE\(\?, seed\), last_seq = COALESCE\(\?, last_seq\), last_hash = COALESCE\(\?, last_hash\), updated_at = \? WHERE id = 1$/i.test(sql)) {
      assert.ok(this.row, "row 1 must exist before metadata update");
      const [cart, mode, seed, seq, hash, updatedAt] = params;
      if (cart !== null && cart !== undefined) this.row.cart = cart;
      if (mode !== null && mode !== undefined) this.row.mode = mode;
      if (seed !== null && seed !== undefined) this.row.seed = seed;
      if (seq !== null && seq !== undefined) this.row.last_seq = seq;
      if (hash !== null && hash !== undefined) this.row.last_hash = hash;
      this.row.updated_at = updatedAt;
      this.writeCount += 1;
      return { toArray: () => [], one: () => { throw new Error("No rows"); } };
    }
    throw new Error(`Unhandled SQL in MockSqlStorage: ${sql}`);
  }
}

class MockWebSocket {
  constructor() {
    this.readyState = 1; // OPEN
    this.sent = [];
    this._attachment = null;
    this.closedWith = null;
  }

  send(data) {
    if (this.readyState !== 1) throw new Error("WebSocket is not open");
    if (data instanceof ArrayBuffer) {
      this.sent.push(data.slice(0));
    } else if (ArrayBuffer.isView(data)) {
      this.sent.push(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength));
    } else {
      this.sent.push(String(data));
    }
  }

  close(code = 1000, reason = "") {
    if (this.readyState === 3) return;
    this.closedWith = { code, reason };
    this.readyState = 3; // CLOSED
  }

  serializeAttachment(value) {
    this._attachment = structuredClone(value);
  }

  deserializeAttachment() {
    return this._attachment === null ? null : structuredClone(this._attachment);
  }

  drainJson() {
    const out = this.sent.map((m) => (typeof m === "string" ? JSON.parse(m) : m));
    this.sent.length = 0;
    return out;
  }
}

class MockWebSocketPair {
  constructor() {
    this[0] = new MockWebSocket();
    this[1] = new MockWebSocket();
  }
}

class MockDurableObjectState {
  constructor() {
    this.alarms = [];
    this.storage = {
      sql: new MockSqlStorage(),
      setAlarm: async (ts) => {
        this.alarms.push(ts);
      },
    };
    this._sockets = [];
    this._ready = Promise.resolve();
  }

  blockConcurrencyWhile(fn) {
    this._ready = this._ready.then(fn);
    return this._ready;
  }

  acceptWebSocket(ws) {
    if (!this._sockets.includes(ws)) this._sockets.push(ws);
  }

  getWebSockets() {
    return [...this._sockets];
  }
}

// Install Workers-only globals before importing transformed module.
globalThis.WebSocketPair = MockWebSocketPair;
const NativeResponse = globalThis.Response;
class WorkersResponse extends NativeResponse {
  constructor(body, init) {
    if (init && init.status === 101) {
      super(null, { status: 200, headers: init.headers });
      Object.defineProperty(this, "status", { value: 101 });
      Object.defineProperty(this, "webSocket", { value: init.webSocket ?? null });
      return;
    }
    super(body, init);
  }
}
globalThis.Response = WorkersResponse;

// Silence structured console logs during unit tests unless debugging.
const origLog = console.log;
const origErr = console.error;
const logs = [];
console.log = (line) => logs.push(line);
console.error = (line) => logs.push(line);

const rawSrc = await readFile(WORKER_PATH, "utf8");
const cfShim = `class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }`;
assert.ok(
  rawSrc.includes('import { DurableObject } from "cloudflare:workers";'),
  'src/index.js must import DurableObject from "cloudflare:workers"'
);
const transformed = rawSrc.replace(
  'import { DurableObject } from "cloudflare:workers";',
  cfShim
);
const workerMod = await import(
  `data:text/javascript;base64,${Buffer.from(transformed, "utf8").toString("base64")}`
);
const worker = workerMod.default;
const { RoomRelay } = workerMod;

function createEnv() {
  const instances = new Map();
  return {
    instances,
    ROOM_RELAY: {
      getByName(name) {
        if (!instances.has(name)) {
          const ctx = new MockDurableObjectState();
          const obj = new RoomRelay(ctx, {});
          instances.set(name, { ctx, obj });
        }
        const entry = instances.get(name);
        return {
          async fetch(request) {
            await entry.ctx._ready;
            return entry.obj.fetch(request);
          },
        };
      },
    },
  };
}

function makePacket32(magic = 0x4757, seq = 1) {
  const buf = new ArrayBuffer(32);
  const view = new DataView(buf);
  view.setUint16(0, magic, true);
  view.setUint16(2, seq, true);
  view.setFloat32(4, 0.016, true);
  view.setFloat32(8, 0.25, true);
  view.setFloat32(12, -0.5, true);
  view.setFloat32(16, 1.0, true);
  view.setFloat32(20, 0.5, true);
  view.setUint32(24, 0x00000105, true);
  view.setInt16(28, 1024, true);
  view.setInt16(30, -2048, true);
  return buf;
}

const tests = [];
function test(name, fn) {
  tests.push({ name, fn });
}

test("1. /health returns 200 with protocol metadata and CORS headers", async () => {
  const env = createEnv();
  const res = await worker.fetch(new Request("https://relay.test/health"), env, {});
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("Access-Control-Allow-Origin"), "*");
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(body.service, "blood-gateway-relay");
  assert.equal(body.protocol, "gw-lockstep-32b");
  assert.equal(body.magic, "0x4757");
  assert.equal(typeof body.ts, "number");

  const opt = await worker.fetch(
    new Request("https://relay.test/health", { method: "OPTIONS" }),
    env,
    {}
  );
  assert.equal(opt.status, 204);
  assert.equal(opt.headers.get("Access-Control-Allow-Origin"), "*");
});

test("2. Invalid room codes return 400", async () => {
  const env = createEnv();
  for (const rawPath of [
    "/room/ab",
    "/room/..%2F..%2Fbad",
    "/room/bad!code",
    "/room/" + "A".repeat(25),
    "/room/",
    "/room/../../bad",
  ]) {
    const res = await worker.fetch(
      new Request(`https://relay.test${rawPath}`),
      env,
      {}
    );
    // WHATWG URL normalizes unencoded "/room/../../bad" to "/bad" (404).
    if (rawPath === "/room/../../bad") {
      assert.ok(res.status === 400 || res.status === 404, `Expected 400/404 for ${rawPath}`);
    } else {
      assert.equal(res.status, 400, `Expected 400 for ${rawPath}, got ${res.status}`);
    }
    assert.equal(res.headers.get("Access-Control-Allow-Origin"), "*");
  }
});

test("3. Missing Upgrade: websocket on /room/TEST1 returns 426", async () => {
  const env = createEnv();
  const res = await worker.fetch(new Request("https://relay.test/room/TEST1"), env, {});
  assert.equal(res.status, 426);
  assert.equal(res.headers.get("Access-Control-Allow-Origin"), "*");
  assert.equal(res.headers.get("Upgrade"), "websocket");
  const body = await res.json();
  assert.equal(body.protocol, "gw-lockstep-32b");
  assert.equal(body.room, "TEST1");
});

test("4. Two WebSockets joining ALPHA1 receive welcome and peer_joined", async () => {
  const env = createEnv();
  const rA = await worker.fetch(
    new Request("https://relay.test/room/alpha1", { headers: { Upgrade: "websocket" } }),
    env,
    {}
  );
  assert.equal(rA.status, 101);
  const { ctx, obj } = env.instances.get("ALPHA1");
  const wsA = ctx.getWebSockets()[0];
  const msgsA1 = wsA.drainJson();
  assert.equal(msgsA1.length, 1);
  assert.equal(msgsA1[0].type, "welcome");
  assert.equal(msgsA1[0].peers, 1);
  assert.equal(msgsA1[0].room, "ALPHA1");
  assert.equal(msgsA1[0].peerId.length, 8);

  const rB = await worker.fetch(
    new Request("https://relay.test/room/ALPHA1", { headers: { Upgrade: "websocket" } }),
    env,
    {}
  );
  assert.equal(rB.status, 101);
  const wsB = ctx.getWebSockets()[1];
  const msgsB1 = wsB.drainJson();
  const msgsA2 = wsA.drainJson();
  assert.equal(msgsB1.length, 1);
  assert.equal(msgsB1[0].type, "welcome");
  assert.equal(msgsB1[0].peers, 2);
  assert.equal(msgsB1[0].room, "ALPHA1");
  assert.notEqual(msgsB1[0].peerId, msgsA1[0].peerId);
  assert.equal(msgsA2.length, 1);
  assert.equal(msgsA2[0].type, "peer_joined");
  assert.equal(msgsA2[0].peerId, msgsB1[0].peerId);
  assert.equal(msgsA2[0].peers, 2);
  assert.ok(obj);
});

test("5. Valid 32-byte 0x4757 packet relays byte-exact to Peer B only and increments packets_relayed", async () => {
  const env = createEnv();
  await worker.fetch(
    new Request("https://relay.test/room/ALPHA1", { headers: { Upgrade: "websocket" } }),
    env,
    {}
  );
  await worker.fetch(
    new Request("https://relay.test/room/ALPHA1", { headers: { Upgrade: "websocket" } }),
    env,
    {}
  );
  const { ctx, obj } = env.instances.get("ALPHA1");
  const [wsA, wsB] = ctx.getWebSockets();
  wsA.drainJson();
  wsB.drainJson();

  const pkt = makePacket32(0x4757, 42);
  await obj.webSocketMessage(wsA, pkt);

  assert.equal(wsA.sent.length, 0, "Packet must not echo back to sender");
  assert.equal(wsB.sent.length, 1, "Peer B must receive relayed packet");
  assert.ok(wsB.sent[0] instanceof ArrayBuffer);
  assert.equal(wsB.sent[0].byteLength, 32);
  assert.deepEqual(new Uint8Array(wsB.sent[0]), new Uint8Array(pkt));

  // Also test ArrayBufferView slice with non-zero byteOffset.
  const padded = new Uint8Array(40);
  const pkt2 = new Uint8Array(makePacket32(0x4757, 43));
  padded.set(pkt2, 4);
  const viewSlice = padded.subarray(4, 36);
  wsB.sent.length = 0;
  await obj.webSocketMessage(wsA, viewSlice);
  assert.equal(wsB.sent.length, 1);
  assert.equal(wsB.sent[0].byteLength, 32);
  assert.deepEqual(new Uint8Array(wsB.sent[0]), pkt2);

  const infoRes = await worker.fetch(new Request("https://relay.test/room/ALPHA1/info"), env, {});
  const info = await infoRes.json();
  assert.equal(info.packets_relayed, 2);
});

test("6. Malformed binary packets (16 B and wrong magic 0x1234) are rejected and not relayed", async () => {
  const env = createEnv();
  await worker.fetch(
    new Request("https://relay.test/room/ALPHA1", { headers: { Upgrade: "websocket" } }),
    env,
    {}
  );
  await worker.fetch(
    new Request("https://relay.test/room/ALPHA1", { headers: { Upgrade: "websocket" } }),
    env,
    {}
  );
  const { ctx, obj } = env.instances.get("ALPHA1");
  const [wsA, wsB] = ctx.getWebSockets();
  wsA.drainJson();
  wsB.drainJson();

  const shortBuf = new ArrayBuffer(16);
  new DataView(shortBuf).setUint16(0, 0x4757, true);
  await obj.webSocketMessage(wsA, shortBuf);

  const badMagic = makePacket32(0x1234, 9);
  await obj.webSocketMessage(wsA, badMagic);

  const errs = wsA.drainJson();
  assert.equal(errs.length, 2);
  assert.deepEqual(errs[0], { type: "error", reason: "invalid_packet32" });
  assert.deepEqual(errs[1], { type: "error", reason: "invalid_packet32" });
  assert.equal(wsB.sent.length, 0, "Malformed packets must not broadcast");

  const info = await (
    await worker.fetch(new Request("https://relay.test/room/ALPHA1/info"), env, {})
  ).json();
  assert.equal(info.packets_relayed, 0);
});

test("7. state_sync persists to SQLite, ping replies pong, oversized JSON rejected", async () => {
  const env = createEnv();
  await worker.fetch(
    new Request("https://relay.test/room/ALPHA1", { headers: { Upgrade: "websocket" } }),
    env,
    {}
  );
  await worker.fetch(
    new Request("https://relay.test/room/ALPHA1", { headers: { Upgrade: "websocket" } }),
    env,
    {}
  );
  const { ctx, obj } = env.instances.get("ALPHA1");
  const [wsA, wsB] = ctx.getWebSockets();
  const peerAId = wsA.drainJson()[0].peerId;
  wsB.drainJson();

  // ping only replies to sender
  await obj.webSocketMessage(wsA, JSON.stringify({ type: "ping" }));
  const pong = wsA.drainJson();
  assert.equal(pong.length, 1);
  assert.equal(pong[0].type, "pong");
  assert.equal(typeof pong[0].ts, "number");
  assert.equal(wsB.sent.length, 0);

  // state_sync persists and broadcasts sanitized summary
  await obj.webSocketMessage(
    wsA,
    JSON.stringify({
      type: "state_sync",
      cart: "particles",
      mode: 2,
      seed: 1337,
      seq: 25,
      hash: "0x559778ed6cbab074",
      extraIgnored: "nope",
    })
  );
  const synced = wsB.drainJson();
  assert.equal(synced.length, 1);
  assert.equal(synced[0].type, "state_sync");
  assert.equal(synced[0].peerId, peerAId);
  assert.equal(synced[0].cart, "particles");
  assert.equal(synced[0].mode, 2);
  assert.equal(synced[0].seed, 1337);
  assert.equal(synced[0].seq, 25);
  assert.equal(synced[0].hash, "0x559778ed6cbab074");
  assert.equal("extraIgnored" in synced[0], false);

  const infoRes = await worker.fetch(new Request("https://relay.test/room/ALPHA1/info"), env, {});
  assert.equal(infoRes.status, 200);
  assert.equal(infoRes.headers.get("Access-Control-Allow-Origin"), "*");
  const info = await infoRes.json();
  assert.equal(info.room, "ALPHA1");
  assert.equal(info.peers, 2);
  assert.equal(info.cart, "particles");
  assert.equal(info.mode, 2);
  assert.equal(info.seed, 1337);
  assert.equal(info.last_seq, 25);
  assert.equal(info.last_hash, "0x559778ed6cbab074");

  // hello with cart updates room cart metadata while keeping prior fields
  await obj.webSocketMessage(wsA, JSON.stringify({ type: "hello", cart: "marble_arena" }));
  const info2 = await (
    await worker.fetch(new Request("https://relay.test/room/ALPHA1/info"), env, {})
  ).json();
  assert.equal(info2.cart, "marble_arena");
  assert.equal(info2.mode, 2);
  assert.equal(info2.seed, 1337);

  // Oversized JSON (> 1024 UTF-8 bytes) rejected
  const huge = JSON.stringify({ type: "state_sync", cart: "a".repeat(1024) });
  assert.ok(Buffer.byteLength(huge, "utf8") > 1024);
  wsB.sent.length = 0;
  await obj.webSocketMessage(wsA, huge);
  const err = wsA.drainJson();
  assert.equal(err.length, 1);
  assert.equal(err[0].type, "error");
  assert.equal(err[0].reason, "control_too_large");
  assert.equal(wsB.sent.length, 0);
});

test("8. peer_left is emitted on webSocketClose", async () => {
  const env = createEnv();
  await worker.fetch(
    new Request("https://relay.test/room/ALPHA1", { headers: { Upgrade: "websocket" } }),
    env,
    {}
  );
  await worker.fetch(
    new Request("https://relay.test/room/ALPHA1", { headers: { Upgrade: "websocket" } }),
    env,
    {}
  );
  const { ctx, obj } = env.instances.get("ALPHA1");
  const [wsA, wsB] = ctx.getWebSockets();
  const peerAId = wsA.drainJson()[0].peerId;
  wsB.drainJson();

  await obj.webSocketClose(wsA, 1000, "bye", true);
  assert.equal(wsA.closedWith.code, 1000);
  const msgsB = wsB.drainJson();
  assert.equal(msgsB.length, 1);
  assert.deepEqual(msgsB[0], { type: "peer_left", peerId: peerAId, peers: 1 });
});

test("9. Room caps peers at 16 and returns 429 on the 17th connection", async () => {
  const env = createEnv();
  for (let i = 0; i < 16; i++) {
    const res = await worker.fetch(
      new Request("https://relay.test/room/FULL16", { headers: { Upgrade: "websocket" } }),
      env,
      {}
    );
    assert.equal(res.status, 101, `Peer ${i + 1} should connect`);
  }
  const res17 = await worker.fetch(
    new Request("https://relay.test/room/FULL16", { headers: { Upgrade: "websocket" } }),
    env,
    {}
  );
  assert.equal(res17.status, 429);
  assert.equal(res17.headers.get("Access-Control-Allow-Origin"), "*");
  const body = await res17.json();
  assert.equal(body.peers, 16);
  assert.equal(body.max_peers, 16);
});

test("10. SQLite packet writes are batched until flush count, alarm, or /info", async () => {
  const env = createEnv();
  await worker.fetch(
    new Request("https://relay.test/room/BATCH1", { headers: { Upgrade: "websocket" } }),
    env,
    {}
  );
  await worker.fetch(
    new Request("https://relay.test/room/BATCH1", { headers: { Upgrade: "websocket" } }),
    env,
    {}
  );
  const { ctx, obj } = env.instances.get("BATCH1");
  const [wsA, wsB] = ctx.getWebSockets();
  wsA.drainJson();
  wsB.drainJson();
  assert.equal(ctx.storage.sql.writeCount, 0);

  for (let i = 0; i < 100; i++) {
    await obj.webSocketMessage(wsA, makePacket32(0x4757, i));
  }
  assert.equal(wsB.sent.length, 100);
  assert.equal(ctx.storage.sql.writeCount, 0, "Expected 0 SQLite writes before threshold/flush");
  assert.ok(ctx.alarms.length >= 1, "Expected alarm scheduled for pending packet flush");

  const info1 = await (
    await worker.fetch(new Request("https://relay.test/room/BATCH1/info"), env, {})
  ).json();
  assert.equal(info1.packets_relayed, 100);
  assert.equal(ctx.storage.sql.writeCount, 1, "Expected exactly 1 SQLite write on /info flush");

  for (let i = 100; i < 400; i++) {
    await obj.webSocketMessage(wsA, makePacket32(0x4757, i));
  }
  assert.equal(ctx.storage.sql.writeCount, 2, "Expected automatic flush at 300 pending packets");
  assert.equal(ctx.storage.sql.row.packets_relayed, 400);
});

test("11. welcome message includes stored room cart/mode/seed snapshot", async () => {
  const env = createEnv();
  await worker.fetch(
    new Request("https://relay.test/room/SYNC99", { headers: { Upgrade: "websocket" } }),
    env,
    {}
  );
  const { ctx, obj } = env.instances.get("SYNC99");
  const wsA = ctx.getWebSockets()[0];
  wsA.drainJson();

  await obj.webSocketMessage(
    wsA,
    JSON.stringify({ type: "hello", cart: "marble_arena", mode: 2, seed: 7777 })
  );

  await worker.fetch(
    new Request("https://relay.test/room/SYNC99", { headers: { Upgrade: "websocket" } }),
    env,
    {}
  );
  const wsB = ctx.getWebSockets()[1];
  const msgsB = wsB.drainJson();
  assert.equal(msgsB.length, 1);
  assert.equal(msgsB[0].type, "welcome");
  assert.equal(msgsB[0].peers, 2);
  assert.equal(msgsB[0].room, "SYNC99");
  assert.equal(msgsB[0].cart, "marble_arena");
  assert.equal(msgsB[0].mode, 2);
  assert.equal(msgsB[0].seed, 7777);
});

let passed = 0;
try {
  for (const t of tests) {
    await t.fn();
    passed++;
    origLog(`PASS ${t.name}`);
  }
} finally {
  console.log = origLog;
  console.error = origErr;
}
origLog(`\n${passed}/${tests.length} relay tests passed.`);
