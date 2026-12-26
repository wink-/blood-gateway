# Blood Gateway

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Blood v0.0.23](https://img.shields.io/badge/Blood-v0.0.23_(pre--alpha)-orange.svg)](BENCHMARKS.md)
[![WebGPU + WebGL2](https://img.shields.io/badge/Renderer-WebGPU_%2B_WebGL2-0ea5e9.svg)](https://wink-.github.io/blood-gateway/)
[![0 WASM Imports](https://img.shields.io/badge/WASM_Imports-0-22c55e.svg)](tests/verify_v5.mjs)
[![Live Relay](https://img.shields.io/badge/DO_Relay-Live_32B_WS-6366f1.svg)](https://blood-gateway-relay.winkky.workers.dev/health)

**[Live Demo → https://wink-.github.io/blood-gateway/](https://wink-.github.io/blood-gateway/)** · **[60-Second Starter Kit → `examples/hello_cart/`](examples/hello_cart/README.md)** · **[Launch Drafts → `LAUNCH.md`](LAUNCH.md)**

*Instead of compiling a 20 MB monolith, keep one boring WebGPU/WebGL2 host shell and hot-swap 7–15 KB zero-import, bit-deterministic Blood `wasm32` cartridges.*

*(Size range reflects Brotli-11 compressed payloads; see [Benchmarks](#benchmarks) for exact raw, `gzip -9 -n`, and Brotli-11 measurements.)*

## Visual Gallery

Captured directly from the zero-CDN GitHub Pages bundle (`docs/index.html`, **`WebGPU Compute + Render`** via Dawn + SwiftShader Vulkan, `0` console/page/GPU errors):

| **Marble Arena — 3D Indexed Mesh Physics** | **CAD Motion Lab + Fused 2-Memory Sparks Patchbay** | **Shader Forge — Dynamic WGSL/GLSL/Compute + Time-Travel** |
| :---: | :---: | :---: |
| ![Marble Arena — 3D Indexed Mesh Physics](docs/assets/hero-arena.png) | ![CAD Motion Lab + Fused 2-Memory Sparks Patchbay](docs/assets/hero-patchbay.png) | ![Shader Forge — Dynamic WGSL/GLSL/Compute + Time-Travel](docs/assets/hero-forge.png) |
| Playable 3D arenas (`640 v / 564 t` Foundry Ring, `548–610 tris`, `CMD_DRAW_INDEXED`, `WASD/Arrows + Space + Shift`, WebAudio synth, binary `.STL` export) | `cart_patchbay_fused.wasm` (`2` memories, `0` imports): red folding-leaf contact triggers 4,096 GPU compute sparks + 101-sample sweep bar | Embedded WGSL (`5,022 B`, bilinear compute sampling), GLSL ES 3.00 (`4,057 B`), and 64×64 compute WGSL (`1,387 B`) with live editor & Time-Travel scrubber |

```mermaid
flowchart LR
    Cart["Blood wasm32 Cartridge (0 imports)"] -->|"GpuSink (uniforms + cmd stream + indexed mesh)"| Host["WebGPU / WebGL2 / Canvas 2D Host Shell"]
    Cart -->|"SceneSink (zero-alloc JSON)"| Tree["Semantic / A11y / AI Scene Tree"]
    Cart -->|"cart_shader_wgsl / glsl / compute_wgsl"| Editor["Live Shader & Compute Editor"]
    Cart -->|"Pre-frame linear memory"| TT["Time-Travel & Fork"]
    Cart -->|"32 B/tick codec (incl. keyboard bits)"| Relay["Cloudflare DO Live Room Relay"]
```

---

## Features

1. **6 Hot-Swappable ABI v4 Cartridges (`0` Host Imports)**
   Every cartridge implements `ABI_MAGIC = 0x47575634` / `ABI_VERSION = 4` (host stays backward-compatible with ABI v2 & v3) in pure Blood with **zero host imports**, circular 3-slot `FrameRing` scheduling, generational fence retirement, Blood refinement invariants (`RingSlot`, `CartMode`, `CmdOp`, `CartKind`, `NonZeroU32`), and two algebraic effect layers: `GpuSink` for binary command streaming and zero-allocation `SceneSink` for semantic telemetry.

   | Cartridge | Kind | Modes | Highlights |
   | --- | --- | --- | --- |
   | `particles` | `1` | Vortex Fluid, Swarm Boids, Orbital Gravity | Up to 65,536 WebGPU compute particles (1-pass / 3-pass) + deterministic CPU SoA fallback (up to 4,096). Also ships specialized GPU-only `dist/cart_particles_gpu.wasm`. |
   | `sdf_raymarch` | `2` | CSG Metaballs, Gyroid Crystal, Boolean Reactor | Blood 3D orbital camera & spring-damped 8-primitive CSG rig emitting 352 B/frame (96 B uniforms + 256 B `BUF_SCENE_AUX`). |
   | `wave_mesh` | `3` | Ripple Basin, Interference Lab, Terrain Synth | Deterministic 2D damped wave PDE solver (`G ≤ 64`, up to 4,096 cells) emitting `[height, nx, nz, energy]` to a lit 3D heightfield mesh. |
   | `cad_kinematics` | `4` | Folding Leaf (100 mm), Slide & Hinge, Planer Flip Table | Integer-progress 3D kinematics, SAT clash detection, 101-bit sweep mask, binary `.STL` export, and `cart_load_assembly` JSON joint-tree solver. |
   | `shader_forge` | `5` | Hyperbolic Crystal, Voxel Cathedral, Plasma Vortex | Ships WGSL (`5,022 B`), GLSL ES 3.00 (`4,057 B`), and 64×64 reactive wave compute WGSL (`1,387 B`, `PIPE_CUSTOM_COMPUTE = 101`) inside the `.wasm`. |
   | `marble_arena` | `6` | Foundry Ring, Pinball Gauntlet, Sky Islands | Playable 3D Blood physics game streaming indexed triangle meshes (`CMD_DRAW_INDEXED`, `548–610` tris), keyboard (`WASD/Arrows + Space + Shift`), WebAudio synths, and binary `.STL` export. |

2. **Bring Your Own Mesh & Compute (`ABI v4`)**
   - **`CMD_DRAW_INDEXED = 10` (`PIPE_RENDER_INDEXED_MESH = 60`):** Any Blood cartridge can stream arbitrary interleaved 3D vertices (`36 B/vert`: `pos3`, `norm3`, `col3`) + `u32` triangle indices (`BUF_MESH_VERTS = 6`, `BUF_MESH_INDICES = 7`) across WebGPU (`depth24plus`), WebGL2 (`ELEMENT_ARRAY_BUFFER UNSIGNED_INT`), Canvas 2D, and the Lockstep Peer B mini canvas — plus one-click binary `.STL` export (`84 + 50 * triCount` bytes).
   - **`cart_compute_wgsl(101)` (`PIPE_CUSTOM_COMPUTE = 101`):** `shader_forge` dispatches a 64×64 ping-pong reactive wave compute kernel (`BUF_CUSTOM_STORAGE_A/B`) on WebGPU and samples it directly in `@binding(2) computeField` inside the fragment shader.

3. **Universal WebGPU/WebGL2 Player & Live Shader / Compute Editor**
   Edit **WGSL**, **GLSL ES 3.00** (`#version 300 es` at byte 0), and **Compute WGSL** live in the inspector drawer, click **Compile & Hot-Swap**, toggle FX presets (**Inject CRT + Pulse FX**, **Inject Neon Invert FX**), or **Reset to WASM Source**. Compilation never drops or disposes the active GPU pipeline until the replacement compiles and links cleanly.

4. **Modular `wasmshake fuse` 2-Memory Patchbay (`CAD → Sparks`)**
   `dist/cart_patchbay_fused.wasm` fuses `cart_cad_kinematics.wasm` and `cart_particles.wasm` into a single `.wasm` module exposing two isolated linear memories (`cad_memory` and `part_memory`), `0` host imports, and safe Identical Code Folding (ICF) — **56,065 B** vs **56,433 B** sum of inputs (**-368 B**). Live CAD conflict contact points drive spark impulses in the particle cartridge across the host patch bus.

5. **CAD Motion Lab & JSON Assembly Forge**
   Loads `cad-workshop` Z-up joint trees (`fixed`, `slider`, `hinge`, `parallel`) straight into Blood linear memory via `cart_load_assembly`, running exact 2D XZ SAT + Y-interval overlap clash checks, loop-closure constraint error checks, built-in templates (`slide_hinge`, `four_bar_lift`), one-click binary `.STL` export (`#gw-cad-export-stl`), and a clickable 101-sample conflict timeline.

6. **Instant Save-State Time-Travel Scrubber**
   Rolling ring buffer (up to 120 snapshots / 12 MB cap) of pre-frame WASM linear memory (`ctrl`, `state`, `uniforms`) paired with exact frame inputs. Scrub to any snapshot, click **Rewind -10**, replay the bit-identical frame, or click **Fork Branch Here** to truncate future history and diverge into a new branch.

7. **32-Byte Lockstep Peer Mirror + Live Cloudflare Durable Object Relay**
   Strict 32-byte little-endian binary codec (`encodeInputPacket32` / `decodeInputPacket32`, magic `0x4757`, carrying 6 keyboard bits alongside pointer/mode/unit/action). Mirror locally on an isolated second `WebAssembly.Instance`, test an optional 3-tick jitter delay queue, sync across tabs via `BroadcastChannel`, connect serverless WebRTC DataChannels, or share a `?room=CODE` link powered by the live **Cloudflare Worker + SQLite Durable Object WebSocket Hibernation relay** (`wss://blood-gateway-relay.winkky.workers.dev/room/:code`, health check [`/health`](https://blood-gateway-relay.winkky.workers.dev/health)) with room snapshot sync on join, **Spectate** mode, and batched SQLite relay persistence.

8. **Dual-Sink Semantic Tree (`schema_version: 5`), `#gw5=` Sharing, `Replay Proof` & `hello_cart`**
   Zero-allocation `SceneSink.JsonWriter` merges live cartridge state into an inspectable JSON scene tree. Share full setups (including live shader & compute edits) via `#gw5=` compressed URL hashes (backward-compatible with `#gw4=` and `#gw3=`). Build your own cartridge in 60 seconds with [`examples/hello_cart/`](examples/hello_cart/README.md) (`7.6 KB` Brotli, `0` imports) and drag-and-drop it onto **Load Custom .wasm**.

---

## Benchmarks

### Gateway v5.1.1 (ABI v4, Blood `v0.0.23 #304e45c1`, `wasmshake` `0.9.0` attested)

| Artifact | Raw | Node `gzip(9)` | `gzip -9 -n` | `brotli(11)` | Notes |
| --- | ---: | ---: | ---: | ---: | --- |
| `dist/cart_particles.wasm` | 23,112 B | 10,910 B | 10,711 B | 9,416 B | Shaken (`26,070 B` raw) |
| `dist/cart_particles_gpu.wasm` | 18,432 B | 8,410 B | 8,276 B | 7,181 B | Specialized GPU-only |
| `dist/cart_sdf_raymarch.wasm` | 18,500 B | 8,715 B | 8,531 B | 7,501 B | Shaken (`21,209 B` raw) |
| `dist/cart_wave_mesh.wasm` | 18,674 B | 9,020 B | 8,860 B | 7,826 B | Shaken (`21,413 B` raw) |
| `dist/cart_cad_kinematics.wasm` | 33,321 B | 15,047 B | 14,756 B | 12,743 B | Shaken (`37,199 B` raw) |
| `dist/cart_shader_forge.wasm` | 39,463 B | 16,539 B | 15,771 B | 13,351 B | WGSL + GLSL + Compute inside |
| `dist/cart_marble_arena.wasm` | 41,747 B | 18,352 B | 18,069 B | 15,790 B | Playable 3D physics game |
| `dist/cart_patchbay_fused.wasm` | 56,065 B | 23,242 B | 22,984 B | 19,024 B | **-368 B** vs sum (`7` ICF funcs, 2 mem) |
| `examples/hello_cart/hello_cart.wasm` | 21,022 B | 9,088 B | 8,867 B | 7,568 B | 60-second starter kit |

- **7 runtime payloads combined** (`6` shaken cartridges + `cart_patchbay_fused.wasm`): **`230,882 B` raw** · **`101,825 B` gz9** · **`99,682 B` gzip-9-n** · **`85,651 B` Brotli-11**.
- **Self-contained GitHub Pages bundle (`docs/index.html`):** **`590,116 B` raw** · **`188,833 B` gzip-9** · **`134,037 B` Brotli-11** (0 external CDN scripts; all 7 payloads SHA-256 verified).

### Blood `v0.0.19` → `v0.0.23` Compiler Upgrade (Baseline ABI v3 Cartridges)

<!-- BENCHMARK_TABLE -->
Full methodology, section-level diffs, and cold/warm breakdowns are in [`BENCHMARKS.md`](BENCHMARKS.md) (Linux, `Node v22.23.5`, `clang-20`, `wasm-ld-20`, Blood `v0.0.19` → `v0.0.23 #304e45c1`, `wasmshake` `0.9.0` attested).

| Artifact | Raw (`v0.0.19` → `v0.0.23`) | Raw Δ | Node `gzip(9)` | `gzip -9 -n` | `brotli(11)` |
| --- | ---: | ---: | ---: | ---: | ---: |
| `dist/raw/cart_particles.wasm` | 26,529 → 26,037 B | **-492 B (-1.85%)** | 11,621 → 11,605 B | 11,417 → 11,405 B | 9,995 → 10,080 B |
| `dist/cart_particles.wasm` | 23,064 → 23,083 B | +19 B (+0.08%) | 10,926 → 10,926 B (**0 B**) | 10,728 → 10,728 B (**0 B**) | 9,397 → 9,408 B |
| `dist/cart_particles_gpu.wasm` | 18,333 → 18,431 B | +98 B (+0.53%) | 8,412 → 8,410 B (**-2 B**) | 8,264 → 8,276 B | 7,159 → 7,207 B |
| `dist/raw/cart_sdf_raymarch.wasm` | 21,623 → 21,208 B | **-415 B (-1.92%)** | 9,352 → 9,343 B | 9,173 → 9,164 B | 8,057 → 8,074 B |
| `dist/cart_sdf_raymarch.wasm` | 18,403 → 18,499 B | +96 B (+0.52%) | 8,697 → 8,715 B | 8,510 → 8,529 B | 7,436 → 7,507 B |
| `dist/raw/cart_wave_mesh.wasm` | 21,966 → 21,412 B | **-554 B (-2.52%)** | 9,736 → 9,697 B | 9,550 → 9,544 B | 8,468 → 8,452 B |
| `dist/cart_wave_mesh.wasm` | 18,716 → 18,673 B | **-43 B (-0.23%)** | 9,039 → 9,019 B (**-20 B**) | 8,854 → 8,859 B | 7,785 → 7,829 B |
| `dist/raw/cart_cad_kinematics.wasm` | 37,427 → 37,198 B | **-229 B (-0.61%)** | 15,777 → 15,798 B | 15,501 → 15,516 B | 13,414 → 13,460 B |
| `dist/cart_cad_kinematics.wasm` | 33,042 → 33,320 B | +278 B (+0.84%) | 15,005 → 15,046 B | 14,710 → 14,756 B | 12,699 → 12,763 B |
| `dist/raw/cart_shader_forge.wasm` | 37,637 → 38,461 B | +824 B (+2.19%) | 15,034 → 15,282 B | 14,361 → 14,545 B | 12,450 → 12,663 B |
| `dist/cart_shader_forge.wasm` | 33,477 → 34,640 B | +1,163 B (+3.47%) | 14,279 → 14,559 B | 13,704 → 13,921 B | 11,778 → 11,969 B |
| `dist/cart_patchbay_fused.wasm` | 55,693 → 56,034 B | +341 B (+0.61%) | 23,253 → 23,261 B | 22,961 → 23,010 B | 18,929 → 19,093 B |

- **Blood `v0.0.23` incremental timings:** warm `blood check` **`6.9 ms`**, warm `blood test` **`6.1 ms`**, warm `blood lint` `6.8–7.1 ms` (`0` findings), **`0 B` `.blood/`** inside repo (`v0.0.23` centralizes cache under `~/.cache/blood/`).
- **Cross-compiler bit-exact determinism (`v0.0.19 == v0.0.23`):** identical 25-tick CPU hashes, state, uniforms, and semantic JSON across all 5 ABI v3 cartridges, `cart_particles_gpu.wasm`, and `cart_patchbay_fused.wasm`.
<!-- /BENCHMARK_TABLE -->

---

## Quickstart

### 1. Play Online (or Co-Pilot Live Rooms)
Open **[https://wink-.github.io/blood-gateway/](https://wink-.github.io/blood-gateway/)** — served directly from `docs/index.html` with all 6 cartridges and the fused patchbay embedded. Add `?room=MYROOM` (or click **Copy Room Link** inside the **Lockstep** drawer) to sync 32-byte inputs live through Cloudflare Durable Objects.

### 2. Verify with Node.js 22 (No Blood Compiler Required)
Pre-built, shaken, attested `.wasm` artifacts are committed in `dist/` and `examples/hello_cart/`:

```bash
node --check web/gateway_v5.js
node tests/verify_v5.mjs
node cloudflare/relay-worker/test/relay.test.mjs
```

### 3. Build Your Own Cartridge in 60 Seconds
```bash
bash examples/hello_cart/build.sh
```
Drag `examples/hello_cart/hello_cart.wasm` (`7.6 KB` Brotli, `0` imports) onto **Load Custom .wasm** at https://wink-.github.io/blood-gateway/.

### 4. Rebuild All Cartridges from Blood `v0.0.23` Source
Requires Blood `v0.0.23` on `$PATH`, `clang-20` (`BLOOD_CC`), `wasm-ld-20` (`BLOOD_WASM_LD`), and `wasmshake` (`v0.10.0`):

```bash
bash scripts/build_all.sh
node scripts/pack_artifact.mjs --build-pages
```

### 5. Serve Locally
```bash
python3 -m http.server 8000
```
- Dev host (loads `.wasm` from `dist/`): `http://localhost:8000/web/`
- Standalone Pages build: `http://localhost:8000/docs/`

---

## Pre-Alpha & Security Notes

- **Blood `v0.0.23` is pre-alpha**: compiler diagnostics, toolchain internals, cache layouts, and generated code sizes are actively evolving.
- **No unaudited crypto or TLS**: cartridges do not implement or import any custom cryptography, TLS, or networking code. URL hash encoding uses browser-native `CompressionStream` / base64url; live room relay runs over Cloudflare TLS + strict 32-byte `0x4757` validation in a SQLite Durable Object.
- **Strict `0`-import sandbox**: every shipped cartridge, `hello_cart.wasm`, and the fused 2-memory patchbay pass `wasmshake check` and `WebAssembly.Module.imports(mod).length === 0`.

---

## Repository Layout

```text
blood-gateway/
├── .github/workflows/
│   ├── pages.yml               # Deploys docs/ to GitHub Pages
│   └── verify.yml              # Runs gateway syntax, verify_v5.mjs & relay tests
├── carts/
│   ├── cad_kinematics/         # Cart 4: Z-up joint-tree kinematics & SAT clash
│   ├── marble_arena/           # Cart 6: Playable 3D indexed-mesh physics game
│   ├── particles/              # Cart 1: 65k GPU compute + CPU SoA particles
│   ├── sdf_raymarch/           # Cart 2: Orbital CSG camera & raymarch rig
│   ├── shader_forge/           # Cart 5: WGSL + GLSL ES 3.00 + 64x64 Compute WGSL
│   └── wave_mesh/              # Cart 3: Deterministic 2D damped wave PDE
├── cloudflare/
│   └── relay-worker/           # SQLite Durable Object 32B WebSocket relay
├── crates/
│   └── gw_abi/                 # Shared ABI v4, refinements, GpuSink, SceneSink
├── dist/
│   ├── attest/                 # wasmshake attestations (*.attest.json)
│   ├── bridges/                # Generated JS/TS host bridges
│   ├── cart_*.wasm             # Committed shaken, specialized & fused modules
│   └── cart_*.d.ts             # Generated TypeScript module definitions
├── docs/
│   ├── assets/                 # Hero gallery PNGs (arena, patchbay, forge)
│   └── index.html              # Self-contained single-file GitHub Pages build
├── examples/
│   └── hello_cart/             # 60-second custom cartridge starter kit (7.6 KB br)
├── scripts/
│   ├── build_all.sh            # Full Blood + wasmshake + hello_cart pipeline
│   └── pack_artifact.mjs       # Packs docs/index.html & generative_ui template
├── tests/
│   └── verify_v5.mjs           # Headless Node 22 ABI v4 suite (incl. lockstep/TT)
├── web/
│   ├── gateway_v5.js           # Host shell (WebGPU/WebGL2/2D, mesh, compute, WS)
│   └── index.html              # Local dev entry loading ../dist/*.wasm
├── BENCHMARKS.md               # Blood v0.0.19→v0.0.23 + Gateway v5 measurements
├── LAUNCH.md                   # Show HN / Blood Discord / X launch drafts
├── LICENSE                     # MIT License (wink-)
├── README.md
└── workspace.blood             # Blood workspace manifest (8 members)
```

## License

[MIT](LICENSE) © 2026 wink-
