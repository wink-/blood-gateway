# Blood Gateway v5 Lockstep Relay Worker

Zero-build-step **Cloudflare Worker + SQLite Durable Object** using the **WebSocket Hibernation API** to relay 32-byte lockstep multiplayer input frames for Blood Gateway.

`src/index.js` is a single self-contained ES module with no npm dependencies and only the runtime built-in `import { DurableObject } from "cloudflare:workers"`, so it can be deployed with Wrangler or uploaded directly via the Cloudflare REST API multipart upload endpoint.

## Endpoints

- `GET /health` — returns `{ ok: true, service: "blood-gateway-relay", protocol: "gw-lockstep-32b", magic: "0x4757", ts }`.
- `GET /room/:code` (`Upgrade: websocket`) — joins room `:code` (`wss://blood-gateway-relay.winkky.workers.dev/room/:code`). Returns `426` without WebSocket upgrade, `400` on invalid room code, and `429` once the room hits the `16` peer cap.
- `GET /room/:code/info` — returns room status JSON (`room`, `peers`, `max_peers`, `packets_relayed`, `cart`, `mode`, `seed`, `last_seq`, `last_hash`, `updated_at`).
- Room codes are uppercased and must match `/^[A-Z0-9_-]{3,24}$/`.

## Wire Protocol

### Binary lockstep packets (32 bytes, little-endian)

Matches `encodeInputPacket32` / `decodeInputPacket32` in `web/gateway_v4.js`. Every binary frame must be strictly **32 bytes** with `uint16 LE` magic `0x4757` (`'GW'`) at byte offset `0`:

| Offset | Type | Field |
| --- | --- | --- |
| `0` | `u16` | Magic `0x4757` (`'GW'`) |
| `2` | `u16` | `seq` |
| `4` | `f32` | `dt` |
| `8` | `f32` | `px` |
| `12` | `f32` | `py` |
| `16` | `f32` | `p0` |
| `20` | `f32` | `p1` |
| `24` | `u32` | Packed `mode \| (pdown<<2) \| (light<<3) \| (hasAction<<4) \| (rawUnit<<8)` |
| `28` | `i16` | `actPx` (`* 4096`) |
| `30` | `i16` | `actPy` (`* 4096`) |

Valid packets increment `packets_relayed` in Durable Object SQLite and are broadcast byte-exact to every other open WebSocket in the room. Malformed binary frames return `{ "type": "error", "reason": "invalid_packet32" }` and are not relayed.

### JSON control / sync messages (`<= 1024` UTF-8 bytes)

Allowed client messages:

- `{ "type": "ping" }` → server replies `{ "type": "pong", "ts": ... }` to sender only.
- `{ "type": "hello", "cart"?, "mode"?, "seed"?, "seq"?, "hash"? }` → persists room metadata if `cart` is supplied, relays sanitized summary to siblings.
- `{ "type": "state_sync", "cart"?, "mode"?, "seed"?, "seq"?, "hash"? }` → persists latest metadata to SQLite `rooms` table, relays sanitized summary to siblings.

Server lifecycle events:

- `{ "type": "welcome", "peerId", "peers", "room" }` (sent to joining client)
- `{ "type": "peer_joined", "peerId", "peers" }` (broadcast to siblings)
- `{ "type": "peer_left", "peerId", "peers" }` (broadcast to remaining peers)

## Test

```bash
node --check src/index.js && node test/relay.test.mjs
```

## Deploy

```bash
npx wrangler deploy
```

Or upload `src/index.js` directly as a multipart ES module (`metadata.main_module = "src/index.js"`) with Durable Object binding `ROOM_RELAY` → class `RoomRelay` and SQLite migration tag `v1` (`new_sqlite_classes: ["RoomRelay"]`).
