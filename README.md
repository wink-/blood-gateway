# Blood Gateway

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Blood v0.0.23](https://img.shields.io/badge/Blood-v0.0.23_(pre--alpha)-orange.svg)](BENCHMARKS.md)
[![WebGPU + WebGL2](https://img.shields.io/badge/Renderer-WebGPU_%2B_WebGL2-0ea5e9.svg)](https://wink-.github.io/blood-gateway/)
[![0 WASM Imports](https://img.shields.io/badge/WASM_Imports-0-22c55e.svg)](tests/verify_v4.mjs)

**[Live Demo → https://wink-.github.io/blood-gateway/](https://wink-.github.io/blood-gateway/)**

*Instead of compiling a 20 MB monolith, keep one boring WebGPU/WebGL2 host shell and hot-swap 7–13 KB zero-import, bit-deterministic Blood `wasm32` cartridges.*

*(Size range reflects Brotli-11 compressed payloads; see [Benchmarks](#benchmarks) for exact raw, `gzip -9 -n`, and Brotli-11 measurements.)*

```mermaid
flowchart LR
    Cart["Blood wasm32 Cartridge (0 imports)"] -->|"GpuSink (96 B uniforms + cmd stream)"| Host["WebGPU / WebGL2 / Canvas 2D Host Shell"]
    Cart -->|"SceneSink (zero-alloc JSON)"| Tree["Semantic / A11y / AI Scene Tree"]
    Cart -->|"cart_shader_wgsl / glsl"| Editor["Live Shader Editor"]
    Cart -->|"Pre-frame linear memory"| TT["Time-Travel & Fork"]
    Cart -->|"32 B/tick input codec"| LS["Lockstep Peer Mirror"]
```

---

## Features

1. **5 Hot-Swappable ABI v3 Cartridges**
   Every cartridge implements `ABI_MAGIC = 0x47575633` / `ABI_VERSION = 3` in pure Blood with **zero host imports**, circular 3-slot `FrameRing` scheduling, generational fence retirement, Blood refinement invariants (`RingSlot`, `CartMode`, `CmdOp`, `CartKind`, `NonZeroU32`), and two algebraic effect layers: `GpuSink` for binary command streaming and zero-allocation `SceneSink` for semantic telemetry.

   | Cartridge | Kind | Modes | Highlights |
   | --- | --- | --- | --- |
   | `particles` | `1` | Vortex Fluid, Swarm Boids, Orbital Gravity | Up to 65,536 WebGPU compute particles (1-pass / 3-pass) + deterministic CPU SoA fallback (up to 4,096). Also ships specialized GPU-only `dist/cart_particles_gpu.wasm`. |
   | `sdf_raymarch` | `2` | CSG Metaballs, Gyroid Crystal, Boolean Reactor | Blood 3D orbital camera & spring-damped 8-primitive CSG rig emitting 352 B/frame (96 B uniforms + 256 B `BUF_SCENE_AUX`). |
   | `wave_mesh` | `3` | Ripple Basin, Interference Lab, Terrain Synth | Deterministic 2D damped wave PDE solver (`G ≤ 64`, up to 4,096 cells) emitting `[height, nx, nz, energy]` to a lit 3D heightfield mesh. |
   | `cad_kinematics` | `4` | Folding Leaf (100 mm), Slide & Hinge, Planer Flip Table | Integer-progress 3D kinematics, SAT clash detection, 101-bit sweep mask, and `cart_load_assembly` JSON joint-tree solver. |
   | `shader_forge` | `5` | Hyperbolic Crystal, Voxel Cathedral, Plasma Vortex | Ships both WGSL and GLSL ES 3.00 shaders directly inside the `.wasm` via `cart_shader_wgsl` / `cart_shader_glsl` (`PIPE_RENDER_CUSTOM_FS = 100`). |

2. **Universal WebGPU/WebGL2 Player (`shader_forge`) & Live Shader Editor**
   `cart_shader_forge.wasm` bundles both **WGSL** (`FrameUniforms`, `vs_main`/`fs_main`) and **GLSL ES 3.00** (`#version 300 es` at byte 0) inside the compiled cartridge. Edit either shader live in the inspector drawer, click **Compile & Hot-Swap**, toggle built-in FX presets (**Inject CRT + Pulse FX**, **Inject Neon Invert FX**), or **Reset to WASM Source**. Compilation never drops or disposes the active GPU pipeline until the new shader compiles and links cleanly — syntax errors report inline while keeping the last good frame running.

3. **Modular `wasmshake fuse` 2-Memory Patchbay (`CAD → Sparks`)**
   `dist/cart_patchbay_fused.wasm` fuses `cart_cad_kinematics.wasm` and `cart_particles.wasm` into a single `.wasm` module exposing two isolated linear memories (`cad_memory` and `part_memory`), `0` host imports, and safe Identical Code Folding (ICF) — making the fused output smaller than the sum of its two inputs. When active, live CAD conflict contact points drive spark impulses in the particle cartridge across the host patch bus.

4. **CAD Motion Lab & JSON Assembly Forge**
   Loads `cad-workshop` Z-up joint trees (`fixed`, `slider`, `hinge`, `parallel`) straight into Blood linear memory via `cart_load_assembly`, converting to Y-up for rendering. Runs exact 2D XZ Separating Axis Theorem (SAT) + Y-interval overlap clash checks, loop-closure constraint error checks, built-in starter templates (`slide_hinge`, `four_bar_lift`), and a clickable 101-sample conflict timeline.

5. **Instant Save-State Time-Travel Scrubber**
   Captures a rolling ring buffer (up to 120 snapshots / 12 MB cap) of pre-frame WASM linear memory (`ctrl`, `state`, `uniforms`) paired with exact frame inputs. Scrub to any historical snapshot, click **Rewind -10**, replay the exact bit-identical frame, or click **Fork Branch Here** to truncate future history and diverge into a new branch.

6. **32-Byte Lockstep Peer Mirror**
   Instantiates a second completely isolated `WebAssembly.Instance` of the active `.wasm` cartridge and drives both peers through a strict 32-byte little-endian binary codec (`encodeInputPacket32` / `decodeInputPacket32`). Verify `LOCKED · 0 drift` hashes across both linear memories, test an optional 3-tick jitter delay queue, sync across browser tabs with `BroadcastChannel('blood-gateway-v4')`, or connect serverless peers over WebRTC DataChannel SDP exchange.

7. **Dual-Sink Semantic / A11y / AI Scene Tree (`schema_version: 3`), `#gw4=` Sharing & `Replay Proof`**
   Zero-allocation `SceneSink.JsonWriter` emits live machine-readable cartridge state merged into an inspectable, copyable JSON scene tree (`schema_version: 3`). Record and verify deterministic **Replay Proof** runs, and share complete scenes (cartridge, mode, parameters, CAD assembly JSON, and live shader edits) via compressed `#gw4=` URL hashes (via `CompressionStream('deflate-raw')` with base64url fallback; backward-compatible with `#gw3=`).

---

## Benchmarks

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

- **6 runtime payloads combined** (`5` shaken cartridges + `cart_patchbay_fused.wasm`): `182,395 B` → `184,249 B` raw (`+1,854 B`, `+1.02%`) · `81,199 B` → `81,526 B` sum Node `gzip(9)` (`+327 B`, `+0.40%`) · `68,024 B` → `68,569 B` sum `brotli(11)` (`+545 B`, `+0.80%`).
- **`wasmshake fuse` (`cad + part`):** `56,403 B` → `56,034 B` (**-369 B / -0.65%**), `7` ICF folded functions / `384 B` saved, `5.02 ms`, `2` memories / `2` tables / `0` imports / `29` exports.
- **Blood `v0.0.23` incremental timings:** warm `blood check` **`6.9 ms`** (`6.7–8.5 ms`), warm `blood test` (`29/29`) **`6.1 ms`** (`6.1–6.3 ms`), warm `blood lint` `6.8–7.1 ms` (`0` findings), cold 5-cartridge `wasm32` `--opt z` build `22.867 s`, warm `bash scripts/build_all.sh` `0.799 s`.
- **Repository footprint:** **`1.4 MB`** total with **`0 B` `.blood/`** (down from `273 MB` / `271 MB` deduped `.blood/` under `v0.0.19`; `v0.0.23` centralizes cache under `~/.cache/blood/` at `415 MB` host + `wasm32`).
- **Cross-compiler bit-exact determinism (`v0.0.19 == v0.0.23`):** identical 25-tick CPU hashes, state, uniforms, and semantic JSON across `particles` (`0x602cce2f5d396601`), `sdf_raymarch` (`0x4a2809f5a21dd61e`), `wave_mesh` (`0x44680309d3245337`), `cad_kinematics` (`0x6a87f4b971570625`), `shader_forge` (`0x05a05d8e71f64af0`, WGSL `4,089 B`, GLSL `3,764 B`), `cart_particles_gpu.wasm` (`cmd`/`uni`/`ctrl`), and `cart_patchbay_fused.wasm` (`cad_` `0x6a87f4b971570625` / `part_` `0x602cce2f5d396601`).
- **Self-contained GitHub Pages bundle (`docs/index.html`):** **`465,055 B` raw** · **`149,504 B` gzip-9** (0 external CDN scripts; all 5 shaken cartridges + `cart_patchbay_fused.wasm` inlined and SHA-256 verified).
<!-- /BENCHMARK_TABLE -->

---

## Quickstart

### 1. Play Online
Open **[https://wink-.github.io/blood-gateway/](https://wink-.github.io/blood-gateway/)** — served directly from `docs/index.html` as a self-contained single-file app with all shaken cartridges and the fused patchbay embedded.

### 2. Verify with Node.js 22 (No Blood Compiler Required)
Pre-built, shaken, attested `.wasm` artifacts are committed in `dist/`, so verification runs immediately:

```bash
node --check web/gateway_v4.js
node tests/verify_v4.mjs
```

`tests/verify_v4.mjs` validates `0` imports, `ABI_MAGIC`/`ABI_VERSION`, `cart_root` stripping, raw-vs-shaken bit-exact GPU/CPU parity, `SceneSink` JSON output and overflow latching, `shader_forge` WGSL/GLSL two-call contracts, `cad_kinematics` 101-bit sweep masks and dynamic assembly loading, `cart_patchbay_fused.wasm` 2-memory determinism, 25-tick replay proofs, 6-step hot-swaps, and the 32-byte lockstep packet codec.

### 3. Rebuild from Blood `v0.0.23` Source
Requires the Blood `v0.0.23` compiler on `$PATH`, `clang-20` (`BLOOD_CC`), `wasm-ld-20` (`BLOOD_WASM_LD`), and `wasmshake` (`v0.10.0`):

```bash
bash scripts/build_all.sh
```

This runs workspace `blood check && blood test`, compiles all 5 cartridges with `--target wasm32-unknown-unknown --emit cdylib --opt z`, runs `wasmshake` (`shake --opt --superopt --icf=safe --trim-data-zeros --strip-custom`, `attest`, `verify-attest`, `dts`, `bridge`, `check`), specializes `dist/cart_particles_gpu.wasm`, fuses `dist/cart_patchbay_fused.wasm`, and prints the full size report.

### 4. Serve Locally
```bash
python3 -m http.server 8000
```
- Dev host (loads `.wasm` files from `dist/`): `http://localhost:8000/web/`
- Standalone Pages build: `http://localhost:8000/docs/`

---

## Pre-Alpha & Security Notes

- **Blood `v0.0.23` is pre-alpha**: compiler diagnostics, toolchain internals, cache layouts, and generated code sizes are actively evolving.
- **No unaudited crypto or TLS**: cartridges do not implement or import any custom cryptography, TLS, or networking code. URL hash encoding uses browser-native `CompressionStream` / base64url, and peer sync uses standard `BroadcastChannel` / browser WebRTC DataChannels.
- **Strict `0`-import sandbox**: every shipped cartridge and the fused 2-memory patchbay pass `wasmshake check` and `WebAssembly.Module.imports(mod).length === 0`. Cartridges can only read and write their own bounded linear memory through explicit numeric/byte exports.

---

## Repository Layout

```text
blood-gateway/
├── .github/workflows/
│   ├── pages.yml               # Deploys docs/ to GitHub Pages
│   └── verify.yml              # Runs node --check & verify_v4.mjs on Node 22
├── carts/
│   ├── cad_kinematics/         # Cart 4: Z-up joint-tree kinematics & SAT clash
│   ├── particles/              # Cart 1: 65k GPU compute + CPU SoA particles
│   ├── sdf_raymarch/           # Cart 2: Orbital CSG camera & raymarch rig
│   ├── shader_forge/           # Cart 5: Embedded WGSL + GLSL ES 3.00 shaders
│   └── wave_mesh/              # Cart 3: Deterministic 2D damped wave PDE
├── crates/
│   └── gw_abi/                 # Shared ABI v3, refinements, GpuSink, SceneSink
├── dist/
│   ├── attest/                 # Static intermediates & wasmshake attestations
│   ├── bridges/                # Generated JS/TS host bridges
│   ├── cart_*.wasm             # Committed shaken, specialized & fused modules
│   ├── cart_*.d.ts             # Generated TypeScript module definitions
│   └── blood_gateway_v4.template.html
├── docs/
│   └── index.html              # Self-contained single-file GitHub Pages build
├── scripts/
│   ├── build_all.sh            # Full Blood + wasmshake build pipeline
│   └── pack_artifact.mjs       # Splices verified base64 WASM payloads into HTML
├── tests/
│   └── verify_v4.mjs           # Headless Node 22 ABI v3 & v4 host suite
├── web/
│   ├── gateway_v4.js           # Host shell (WebGPU/WebGL2/2D, editor, TT, LS)
│   └── index.html              # Local dev entry loading ../dist/*.wasm
├── BENCHMARKS.md               # Blood v0.0.19 vs v0.0.23 sizes & timings
├── LICENSE                     # MIT License (wink-)
├── README.md
└── workspace.blood             # Blood workspace manifest (6 members)
```

## License

[MIT](LICENSE) © 2026 wink-
