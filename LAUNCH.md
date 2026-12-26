# Blood Gateway v5 — Launch Drafts

Grounded in exact measured Blood `v0.0.23` / `ABI v4` / `wasmshake` numbers from `BENCHMARKS.md` and `tests/verify_v5.mjs`.

Links:
- Live demo: https://wink-.github.io/blood-gateway/
- Repository: https://github.com/wink-/blood-gateway
- Starter cartridge (`7.6 KB` Brotli-11): https://github.com/wink-/blood-gateway/tree/main/examples/hello_cart
- Relay endpoint: `wss://blood-gateway-relay.winkky.workers.dev` (source in `cloudflare/relay-worker/`)

---

## Show HN

**Title:** Show HN: Blood Gateway – Hot-swap 7–15 KB zero-import wasm32 WebGPU cartridges

**Body:**
Instead of compiling a 20 MB WASM monolith per app, Blood Gateway keeps one WebGPU/WebGL2/Canvas 2D host shell and hot-swaps small, zero-import, bit-deterministic `wasm32` cartridges written in Blood (`v0.0.23`, pre-alpha) and tree-shaken with `wasmshake`.

Live demo (self-contained single-file `docs/index.html`, zero external scripts, `185 KB` gzip-9 / `131 KB` Brotli-11 including all 7 WASM payloads):
https://wink-.github.io/blood-gateway/

Repo:
https://github.com/wink-/blood-gateway

What's inside ABI v4 (every module has `0` host imports):
- **`cart_particles.wasm`** (`9.5 KB` br11 / `23.1 KB` raw; specialized GPU-only build `7.2 KB` br11 / `18.4 KB` raw): up to 65,536 WebGPU compute particles with deterministic CPU fallback.
- **`cart_sdf_raymarch.wasm`** (`7.5 KB` br11 / `18.5 KB` raw): 3D orbital CSG/SDF rig streaming uniforms + aux buffer.
- **`cart_wave_mesh.wasm`** (`7.8 KB` br11 / `18.7 KB` raw): damped 2D wave PDE solver driving a lit 3D heightfield mesh.
- **`cart_cad_kinematics.wasm`** (`12.7 KB` br11 / `33.3 KB` raw): integer-progress linkage kinematics, 101-sample SAT clearance sweeps, and runtime JSON joint-tree loading (`cart_load_assembly`).
- **`cart_shader_forge.wasm`** (`13.2 KB` br11 / `38.5 KB` raw): embeds WGSL (`4,517 B`), GLSL ES 3.00 (`3,764 B`), and a `64×64` ping-pong WebGPU compute shader (`1,387 B`, `PIPE_CUSTOM_COMPUTE=101`) inside the `.wasm` with live hot-swap editing that preserves the last working pipeline on syntax error.
- **`cart_marble_arena.wasm`** (`15.4 KB` br11 / `40.7 KB` raw): playable 3D marble physics game (WASD/Arrows + Space + Shift) streaming indexed triangle meshes (`CMD_DRAW_INDEXED`, `548–610` tris across 3 arenas), a 12-float audio/HUD bus, and binary `.STL` export (`27–31 KB` meshes).
- **`cart_patchbay_fused.wasm`** (`19.1 KB` br11 / `56.0 KB` raw): `wasmshake fuse` combines `cad_kinematics` + `particles` into one module with two isolated linear memories (`cad_memory`, `part_memory`), `0` imports, and `7` ICF-folded functions (`-369 B` vs the sum of inputs).

Other pieces:
- **32-byte lockstep codec** (`encodeInputPacket32` / `decodeInputPacket32`) carrying pointer, mode, theme, action, unit count, and 6 keyboard bits to an isolated second WASM instance, across tabs via `BroadcastChannel`, via manual WebRTC SDP exchange, or via a zero-dependency Cloudflare Worker + SQLite Durable Object WebSocket relay (`cloudflare/relay-worker/`, configured for `wss://blood-gateway-relay.winkky.workers.dev`).
- **Save-state time-travel scrubber** (snapshotting `{ ctrl, state, uniforms }` linear memory and forking branches).
- **Zero-alloc semantic JSON tree** (`SceneSink`) alongside the binary GPU command stream (`GpuSink`).
- **Starter cartridge**: `examples/hello_cart/` (`7.6 KB` br11 / `8.9 KB` gzip-9 / `21.0 KB` raw) — edit the embedded WGSL/GLSL, run `./build.sh`, and drop `hello_cart.wasm` onto **Load Custom .wasm** in the browser.

Verification:
- `49/49` Blood tests passing across 8 workspace packages (`43` workspace + `6` in `examples/hello_cart`).
- `node tests/verify_v5.mjs` checks all 7 cartridges (including 25-tick replay proofs, 40-tick dual-instance 32B lockstep parity, 13-tick rewind parity, shader/compute byte contracts, arena index bounds + `.STL` export, fused 2-memory determinism, and a 7-step hot-swap sequence).
- `9/9` relay worker tests passing in `cloudflare/relay-worker/test/relay.test.mjs`.

Tradeoffs / limits: Blood is pre-alpha (`v0.0.23`), WebGL2/Canvas 2D run fallback paths without WebGPU compute, and the `wasmshake` binary reports `0.9.0` in attestation manifests. Happy to answer questions on the zero-import ABI, dual-memory fusing, or deterministic physics.

---

## Blood Discord

Shipped **Blood Gateway v5 (ABI v4)** built on **Blood `v0.0.23`** (`#304e45c1`, `0` `.blood/` bloat in repo, `49/49` Blood tests passing across all 8 workspace packages).

- Live demo: https://wink-.github.io/blood-gateway/
- Repo: https://github.com/wink-/blood-gateway
- Starter kit: `examples/hello_cart/` (`21,022 B` raw · `8,867 B` gzip-9 · `7,568 B` br11, drag-and-drop onto **Load Custom .wasm**)

What's new in v5:
- **Cartridge 6 — `marble_arena`** (`40,711 B` raw · `17,644 B` gzip-9 · `15,398 B` br11): playable 3D game streaming indexed triangle meshes via `CMD_DRAW_INDEXED` (M0 `640v/564t`, M1 `618v/610t`, M2 `620v/548t`), keyboard controls (`WASD`/Arrows/`Space`/`Shift`), audio event bus (`aux[24000..24011]`), and binary `.STL` export.
- **Custom WebGPU compute in `shader_forge`** (`38,513 B` raw · `15,468 B` gzip-9 · `13,173 B` br11): new `cart_compute_wgsl(101)` export (`1,387 B`, `64×64` ping-pong wave field, `8×8×1` dispatch, `compute_passes=1`) sampled by the `4,517 B` fragment WGSL (`@binding(2)` `computeField`) with live editing alongside GLSL ES 3.00 (`3,764 B`).
- **32-byte lockstep + Cloudflare DO relay**: 6 keyboard bits packed into the existing 32B packet, tested across 40/40 ticks on dual isolated WASM instances; zero-dep Worker + SQLite DO relay (`cloudflare/relay-worker/`, `9/9` tests passing, configured for `wss://blood-gateway-relay.winkky.workers.dev`).
- **`docs/index.html`**: `572,640 B` raw · `185,312 B` gzip-9 · `130,650 B` br11 (0 external scripts, all 7 WASM payloads SHA-256 verified, `108/108` DOM IDs).

All 6 shaken cartridges (`particles`, `sdf_raymarch`, `wave_mesh`, `cad_kinematics`, `shader_forge`, `marble_arena`) + `examples/hello_cart` + `cart_particles_gpu.wasm` + `cart_patchbay_fused.wasm` (`56,036 B`, `2` memories, `7` ICF folded funcs / `-369 B`) pass `wasmshake check`, `0` imports, `cart_root` stripped, and `node tests/verify_v5.mjs`.

---

## X / Twitter

Built a zero-import wasm32 cartridge runtime in Blood (v0.0.23) + WebGPU/WebGL2: hot-swap 7–15 KB (Brotli-11) deterministic modules inside one host shell.

v5 adds:
- 3D marble physics game streaming indexed meshes + .STL export (15.4 KB br11)
- Custom WebGPU compute shader embedded inside .wasm (1,387 B WGSL) with live editing
- 32-byte lockstep packets (+6 key bits) with dual-WASM mirror & Cloudflare DO relay code (`wss://blood-gateway-relay.winkky.workers.dev`)
- 7.6 KB br11 drag-and-drop starter cartridge (`examples/hello_cart`)

0 host imports across all 7 cartridges, 49/49 Blood tests, 9/9 relay tests.
Demo: https://wink-.github.io/blood-gateway/
Code: https://github.com/wink-/blood-gateway
