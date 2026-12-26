# Blood Gateway Benchmarks (`v0.0.19` → `v0.0.23`)

Measured on Linux (`Node v22.23.5`, `clang-20`, `wasm-ld-20`) comparing `/home/antigravity/blood-gateway-v3/dist/` (built with Blood `v0.0.19`) against `/home/antigravity/wink-/blood-gateway/dist/` (built with Blood `v0.0.23 (#304e45c1, store vintage #ce5d0f30)`).

- **Source compatibility:** Zero edits were required to `workspace.blood`, `crates/**`, `carts/**`, or `scripts/build_all.sh` (`diff -rq --exclude=.blood` is empty).
- **Verification:** `blood check` passed, `blood test` passed **29/29** (`0` failed, `0` skipped, `0` refused), `blood lint` reported **0 findings**, and all 5 shaken cartridges + `cart_particles_gpu.wasm` + `cart_patchbay_fused.wasm` passed `wasmshake check`, `verify-attest`, `0` imports, and `cart_root` stripped.
- **Note on `wasmshake`:** The binary at `/home/antigravity/.local/bin/wasmshake` emits `"wasmshake_version": "0.9.0"` in `dist/attest/*.attest.json` for both the `v0.0.19` and `v0.0.23` builds.

---

## 1. Size Comparison: Blood `v0.0.19` vs `v0.0.23`

All 12 `.wasm` artifacts in `dist/` compared across Raw bytes, Node `zlib.gzipSync(level: 9)`, `gzip -9 -n`, and Node `zlib.brotliCompressSync(quality: 11)`.

| Artifact | Metric | `v0.0.19` | `v0.0.23` | Δ vs `v0.0.19` |
| --- | --- | ---: | ---: | ---: |
| `dist/raw/cart_particles.wasm` | Raw | 26,529 B | 26,037 B | **-492 B (-1.85%)** |
| | Node `gzip(9)` | 11,621 B | 11,605 B | -16 B (-0.14%) |
| | `gzip -9 -n` | 11,417 B | 11,405 B | -12 B (-0.11%) |
| | `brotli(11)` | 9,995 B | 10,080 B | +85 B (+0.85%) |
| `dist/cart_particles.wasm` | Raw | 23,064 B | 23,083 B | +19 B (+0.08%) |
| | Node `gzip(9)` | 10,926 B | 10,926 B | **0 B (0.00%)** |
| | `gzip -9 -n` | 10,728 B | 10,728 B | **0 B (0.00%)** |
| | `brotli(11)` | 9,397 B | 9,408 B | +11 B (+0.12%) |
| `dist/cart_particles_gpu.wasm` | Raw | 18,333 B | 18,431 B | +98 B (+0.53%) |
| | Node `gzip(9)` | 8,412 B | 8,410 B | **-2 B (-0.02%)** |
| | `gzip -9 -n` | 8,264 B | 8,276 B | +12 B (+0.15%) |
| | `brotli(11)` | 7,159 B | 7,207 B | +48 B (+0.67%) |
| `dist/raw/cart_sdf_raymarch.wasm` | Raw | 21,623 B | 21,208 B | **-415 B (-1.92%)** |
| | Node `gzip(9)` | 9,352 B | 9,343 B | -9 B (-0.10%) |
| | `gzip -9 -n` | 9,173 B | 9,164 B | -9 B (-0.10%) |
| | `brotli(11)` | 8,057 B | 8,074 B | +17 B (+0.21%) |
| `dist/cart_sdf_raymarch.wasm` | Raw | 18,403 B | 18,499 B | +96 B (+0.52%) |
| | Node `gzip(9)` | 8,697 B | 8,715 B | +18 B (+0.21%) |
| | `gzip -9 -n` | 8,510 B | 8,529 B | +19 B (+0.22%) |
| | `brotli(11)` | 7,436 B | 7,507 B | +71 B (+0.95%) |
| `dist/raw/cart_wave_mesh.wasm` | Raw | 21,966 B | 21,412 B | **-554 B (-2.52%)** |
| | Node `gzip(9)` | 9,736 B | 9,697 B | -39 B (-0.40%) |
| | `gzip -9 -n` | 9,550 B | 9,544 B | -6 B (-0.06%) |
| | `brotli(11)` | 8,468 B | 8,452 B | -16 B (-0.19%) |
| `dist/cart_wave_mesh.wasm` | Raw | 18,716 B | 18,673 B | **-43 B (-0.23%)** |
| | Node `gzip(9)` | 9,039 B | 9,019 B | **-20 B (-0.22%)** |
| | `gzip -9 -n` | 8,854 B | 8,859 B | +5 B (+0.06%) |
| | `brotli(11)` | 7,785 B | 7,829 B | +44 B (+0.57%) |
| `dist/raw/cart_cad_kinematics.wasm` | Raw | 37,427 B | 37,198 B | **-229 B (-0.61%)** |
| | Node `gzip(9)` | 15,777 B | 15,798 B | +21 B (+0.13%) |
| | `gzip -9 -n` | 15,501 B | 15,516 B | +15 B (+0.10%) |
| | `brotli(11)` | 13,414 B | 13,460 B | +46 B (+0.34%) |
| `dist/cart_cad_kinematics.wasm` | Raw | 33,042 B | 33,320 B | +278 B (+0.84%) |
| | Node `gzip(9)` | 15,005 B | 15,046 B | +41 B (+0.27%) |
| | `gzip -9 -n` | 14,710 B | 14,756 B | +46 B (+0.31%) |
| | `brotli(11)` | 12,699 B | 12,763 B | +64 B (+0.50%) |
| `dist/raw/cart_shader_forge.wasm` | Raw | 37,637 B | 38,461 B | +824 B (+2.19%) |
| | Node `gzip(9)` | 15,034 B | 15,282 B | +248 B (+1.65%) |
| | `gzip -9 -n` | 14,361 B | 14,545 B | +184 B (+1.28%) |
| | `brotli(11)` | 12,450 B | 12,663 B | +213 B (+1.71%) |
| `dist/cart_shader_forge.wasm` | Raw | 33,477 B | 34,640 B | +1,163 B (+3.47%) |
| | Node `gzip(9)` | 14,279 B | 14,559 B | +280 B (+1.96%) |
| | `gzip -9 -n` | 13,704 B | 13,921 B | +217 B (+1.58%) |
| | `brotli(11)` | 11,778 B | 11,969 B | +191 B (+1.62%) |
| `dist/cart_patchbay_fused.wasm` | Raw | 55,693 B | 56,034 B | +341 B (+0.61%) |
| | Node `gzip(9)` | 23,253 B | 23,261 B | +8 B (+0.03%) |
| | `gzip -9 -n` | 22,961 B | 23,010 B | +49 B (+0.21%) |
| | `brotli(11)` | 18,929 B | 19,093 B | +164 B (+0.87%) |

**6 runtime payloads combined** (`particles`, `sdf_raymarch`, `wave_mesh`, `cad_kinematics`, `shader_forge`, `patchbay_fused`):
- `v0.0.19`: `182,395 B` raw · `81,199 B` sum Node `gzip(9)` · `68,024 B` sum `brotli(11)`
- `v0.0.23`: `184,249 B` raw (`+1,854 B`, `+1.02%`) · `81,526 B` sum Node `gzip(9)` (`+327 B`, `+0.40%`) · `68,569 B` sum `brotli(11)` (`+545 B`, `+0.80%`)

### Why raw `.wasm` shrank while shaken `.wasm` stayed near flat

Section-level diff (`raw` `v0.0.19` → `v0.0.23`):
- Blood `v0.0.23` eliminated **512 B of `.data` payload** (**521 B** raw section size) in every cartridge (`1080 → 568`, `1100 → 588`, `1076 → 564`, `1212 → 700`, `9060 → 8548`). That drove the `-0.61%` to `-2.52%` raw reductions on 4 of 5 cartridges.
- Under `v0.0.19`, `wasmshake --trim-data-zeros` had already stripped those 512 B of zero runs, so after shaking the `.data` section is **9 B smaller** in `v0.0.23` (no split-segment overhead).
- `code` deltas (shaken): `wave_mesh` **-50 B**, `particles` **+12 B**, `sdf_raymarch` **+89 B**, `cad_kinematics` **+270 B**, `shader_forge` **+1,161 B** (`+1,334 B` raw). Each module also has `+2` to `+3` functions (`type` `+14 B`, or `+8 B` on `shader_forge`).

---

## 2. `wasmshake` Reductions (`v0.0.23` Pipeline)

Flags: `shake --opt --superopt --icf=safe --trim-data-zeros --strip-custom`, `specialize --keep-signature --strip-custom`, `fuse --prefixes=cad_,part_ --strip-custom --report-json`.

| Stage / Cartridge | Raw Input | Output | Raw Δ | `gzip(9)` Δ | `brotli(11)` Δ | Funcs (`orig → kept`) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `cart_particles` (raw → shaken) | 26,037 B | 23,083 B | **-2,954 B (-11.35%)** | -679 B (-5.85%) | -672 B (-6.67%) | 64 → 62 |
| `cart_sdf_raymarch` (raw → shaken) | 21,208 B | 18,499 B | **-2,709 B (-12.77%)** | -628 B (-6.72%) | -567 B (-7.02%) | 62 → 60 |
| `cart_wave_mesh` (raw → shaken) | 21,412 B | 18,673 B | **-2,739 B (-12.79%)** | -678 B (-6.99%) | -623 B (-7.37%) | 63 → 61 |
| `cart_cad_kinematics` (raw → shaken) | 37,198 B | 33,320 B | **-3,878 B (-10.43%)** | -752 B (-4.76%) | -697 B (-5.18%) | 100 → 98 |
| `cart_shader_forge` (raw → shaken) | 38,461 B | 34,640 B | **-3,821 B (-9.93%)** | -723 B (-4.73%) | -694 B (-5.48%) | 97 → 95 |
| `cart_particles_gpu` (raw → spec) | 26,037 B | 18,431 B | **-7,606 B (-29.21%)** | -3,195 B (-27.53%) | -2,873 B (-28.50%) | 64 → 62 |
| `cart_particles_gpu` (static → spec) | 23,095 B | 18,431 B | **-4,664 B (-20.19%)** | — | — | 62 → 62 |
| `cart_particles_gpu` (shaken → spec) | 23,083 B | 18,431 B | **-4,652 B (-20.15%)** | -2,516 B (-23.03%) | -2,201 B (-23.40%) | 62 → 62 |

### `wasmshake fuse` (`cart_cad_kinematics.wasm` + `cart_particles.wasm` → `cart_patchbay_fused.wasm`)

| Metric | `v0.0.19` | `v0.0.23` |
| --- | ---: | ---: |
| Input sum (`cad + part`) | 56,106 B | 56,403 B |
| Fused output | 55,693 B (**-413 B / -0.74%**) | 56,034 B (**-369 B / -0.65%**) |
| `gzip(9)` sum → fused | 25,931 → 23,253 B (-2,678 B) | 25,972 → 23,261 B (-2,711 B) |
| `brotli(11)` sum → fused | 22,096 → 18,929 B (-3,167 B) | 22,171 → 19,093 B (-3,078 B) |
| Memories / Tables / Imports / Exports | 2 / 2 / 0 / 29 | 2 / 2 / 0 / 29 |
| Functions (`orig → kept`) | 155 → 148 | 160 → 153 |
| ICF folded funcs / saved bytes | 7 funcs / 384 B | 7 funcs / 384 B |
| Fuse elapsed time | 6.95 ms | **5.02 ms** |

---

## 3. Build, Check, Lint & Test Timings (Blood `v0.0.23`)

| Operation | Cold / First Run | Warm Run | Notes |
| --- | ---: | ---: | --- |
| `blood check` (6-package workspace) | 0.55 s | **6.7–8.5 ms** (run 2: `6.9 ms`) | `ok: check` |
| `blood lint` (6-package workspace) | 0.11 s | **6.8–7.1 ms** | `ok: 0 lint findings` |
| `blood test` (29 tests, `query-v2`) | 3.58 s (`executed=29`) | **6.1–6.3 ms** (`cached=29`) | `29 passed, 0 failed` |
| `blood build cart_particles.root --opt z` (`wasm32`) | 15.716 s | 1.316 s (fresh `-o` path) | First run compiles `wasm32` std/runtime |
| `blood build cart_sdf.root --opt z` (`wasm32`) | 1.760 s | 1.245 s (fresh `-o` path) | |
| `blood build cart_wave.root --opt z` (`wasm32`) | 1.694 s | 1.301 s (fresh `-o` path) | |
| `blood build cart_cad.root --opt z` (`wasm32`) | 1.972 s | 1.257 s (fresh `-o` path) | |
| `blood build cart_forge.root --opt z` (`wasm32`) | 1.724 s | 1.235 s (fresh `-o` path) | |
| **Total 5-cartridge `wasm32` build** | **22.867 s** | — | Sequential first run |
| **Full `bash scripts/build_all.sh`** (check + test + 5 builds + shake/attest/dts/bridge + specialize + fuse + reports) | — | **0.799 s** | All outputs up-to-date in `dist/raw/` |

---

## 4. Toolchain Disk Footprint & Centralized Cache

| Component | `v0.0.19` | `v0.0.23` | Notes |
| --- | ---: | ---: | --- |
| Toolchain (`~/.blood/toolchains/<ver>`) | 230 MB | 246 MB | +16 MB |
| Repo `.blood/` store bloat | 271 MB deduped (200 MB root + 132 MB `carts/shader_forge/.blood` separately) | **0 B** | Hardlink-deduplicated inside `blood-gateway-v3`; zero `.blood/` created under `v0.0.23` |
| Repo total (`wink-/blood-gateway`) | 273 MB (`blood-gateway-v3`)* | **1.4 MB** | Includes 624 KB `dist/`; stale copied `carts/shader_forge/.blood/` removed |
| Centralized cache (`~/.cache/blood/`) | — | 244 MB (host) / **415 MB** (host + `wasm32`) | Breakdown: `k2-std` 162 MB, `v1/ws` 221 MB, `objs` 21 MB, `toolchain` 12 MB |

*\*`/home/antigravity/blood-gateway-v3` totaled 273 MB on disk (271 MB across `.blood/` + `carts/shader_forge/.blood/` after hardlink deduplication; separately 200 MB and 132 MB).*

Under `v0.0.23`, Blood stores workspace state centrally under `~/.cache/blood/v1/ws/<workspace-hash>/` instead of writing `.blood/` inside the repository.

---

## 5. Cross-Compiler Determinism Parity (`v0.0.19` vs `v0.0.23`)

25-tick CPU replay (`seed=2026`, `cart_action` at tick 5) plus 10-tick GPU-mode parity for `cart_particles_gpu.wasm`, shader byte extraction, and fused patchbay checks:

| Target | `v0.0.19` Hash | `v0.0.23` Hash | Result |
| --- | --- | --- | --- |
| `cart_particles.wasm` (CPU) | `0x602cce2f5d396601` | `0x602cce2f5d396601` | Bit-exact state, uniform, semantic JSON |
| `cart_sdf_raymarch.wasm` (CPU) | `0x4a2809f5a21dd61e` | `0x4a2809f5a21dd61e` | Bit-exact state, uniform, semantic JSON |
| `cart_wave_mesh.wasm` (CPU) | `0x44680309d3245337` | `0x44680309d3245337` | Bit-exact state, uniform, semantic JSON |
| `cart_cad_kinematics.wasm` (CPU) | `0x6a87f4b971570625` | `0x6a87f4b971570625` | Bit-exact state, uniform, semantic JSON |
| `cart_shader_forge.wasm` (CPU) | `0x05a05d8e71f64af0` | `0x05a05d8e71f64af0` | Bit-exact state, uniform, semantic JSON, WGSL (4,089 B), GLSL (3,764 B) |
| `cart_particles_gpu.wasm` (GPU) | — | — | Bit-exact `cmd`, `uni`, `ctrl` buffers |
| `cart_patchbay_fused.wasm` (`cad_`) | `0x6a87f4b971570625` | `0x6a87f4b971570625` | Bit-exact hash & semantic JSON |
| `cart_patchbay_fused.wasm` (`part_`) | `0x602cce2f5d396601` | `0x602cce2f5d396601` | Bit-exact hash & semantic JSON |

---

## 6. Gateway v5 (ABI v4, Blood `v0.0.23`)

Measured on Linux (`Node v22.23.5`, `clang-20`, `wasm-ld-20`, Blood `v0.0.23 (#304e45c1, store vintage #ce5d0f30)`). `wasmshake` binary at `/home/antigravity/.local/bin/wasmshake` emits `"wasmshake_version": "0.9.0"` in `dist/attest/*.attest.json`.

- **Workspace tests:** **49/49** passed across all 8 workspace packages (`blood test`: `43/43` across `gw_abi` + 6 cartridges; `blood test examples/hello_cart`: `6/6`; `0` failed, `0` skipped, `0` refused).
- **Verification suites:** `node tests/verify_v5.mjs` passed across all 6 built-in cartridges + `examples/hello_cart/hello_cart.wasm` + `cart_particles_gpu.wasm` + `cart_patchbay_fused.wasm` + **7-step** hot-swap sequence (`0` imports, `cart_root` stripped, CI simulation without `dist/raw/` verified). `node cloudflare/relay-worker/test/relay.test.mjs` passed **9/9**.

### Artifact Sizes (`v5` / ABI v4)

| Artifact | Raw | Node `gzip(9)` | `gzip -9 -n` | `brotli(11)` | Funcs | Exports | Imports |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `dist/raw/cart_particles.wasm` | 26,038 B | 11,606 B | 11,406 B | 10,062 B | 64 | 16 | 0 |
| `dist/cart_particles.wasm` | 23,084 B | 10,926 B | 10,728 B | 9,463 B | 62 | 14 | 0 |
| `dist/cart_particles_gpu.wasm` | 18,432 B | 8,410 B | 8,276 B | 7,181 B | 62 | 14 | 0 |
| `dist/raw/cart_sdf_raymarch.wasm` | 21,209 B | 9,343 B | 9,164 B | 8,073 B | 62 | 16 | 0 |
| `dist/cart_sdf_raymarch.wasm` | 18,500 B | 8,715 B | 8,531 B | 7,501 B | 60 | 14 | 0 |
| `dist/raw/cart_wave_mesh.wasm` | 21,413 B | 9,697 B | 9,544 B | 8,446 B | 63 | 16 | 0 |
| `dist/cart_wave_mesh.wasm` | 18,674 B | 9,020 B | 8,860 B | 7,826 B | 61 | 14 | 0 |
| `dist/raw/cart_cad_kinematics.wasm` | 37,199 B | 15,797 B | 15,517 B | 13,480 B | 100 | 17 | 0 |
| `dist/cart_cad_kinematics.wasm` | 33,321 B | 15,047 B | 14,756 B | 12,743 B | 98 | 15 | 0 |
| `dist/raw/cart_shader_forge.wasm` | 42,599 B | 17,006 B | 16,290 B | 13,707 B | 100 | 19 | 0 |
| `dist/cart_shader_forge.wasm` | 38,513 B | 16,236 B | 15,468 B | 13,173 B | 98 | 17 | 0 |
| `dist/raw/cart_marble_arena.wasm` | 45,337 B | 18,679 B | 18,404 B | 16,144 B | 124 | 16 | 0 |
| `dist/cart_marble_arena.wasm` | 40,711 B | 17,880 B | 17,644 B | 15,398 B | 122 | 14 | 0 |
| `dist/cart_patchbay_fused.wasm` | 56,036 B | 23,260 B | 23,010 B | 19,099 B | 153 | 29 | 0 |
| `examples/hello_cart/hello_cart.wasm` | 21,022 B | 9,088 B | 8,867 B | 7,568 B | 78 | 16 | 0 |

### Combined Runtime & Packed Web Artifacts (`v5`)

- **7 runtime payloads combined** (`6` shaken cartridges + `cart_patchbay_fused.wasm`):
  - `228,839 B` raw · `101,084 B` sum Node `gzip(9)` · `98,997 B` sum `gzip -9 -n` · `85,203 B` sum `brotli(11)`.
- **`wasmshake fuse` (`cad + part` → `cart_patchbay_fused.wasm`):**
  - `56,405 B` → `56,036 B` (**-369 B / -0.65%**), `160` → `153` funcs, `7` ICF folded funcs (`384 B` saved), `2` memories / `2` tables / `0` imports / `29` exports, `7.32 ms`.
- **Embedded shader payloads:**
  - `cart_shader_forge.wasm`: WGSL `4,517 B` (binds `@binding(2)` `computeField`), GLSL ES 3.00 `3,764 B` (`#version 300 es` at byte 0), Compute WGSL `1,387 B` (`PIPE_CUSTOM_COMPUTE=101`, `8×8×1` workgroups, ping-pong `0 -> 1 -> 0`, `compute_passes=1`).
  - `examples/hello_cart/hello_cart.wasm`: WGSL `2,316 B`, GLSL ES 3.00 `2,004 B` (`#version 300 es` at byte 0).
- **`cart_marble_arena.wasm` indexed meshes & binary `.STL` export:**
  - Mode 0 (`Foundry Ring`): `640` verts / `564` tris (`28,284 B` `.STL`)
  - Mode 1 (`Pinball Gauntlet`): `618` verts / `610` tris (`30,584 B` `.STL`)
  - Mode 2 (`Sky Islands`): `620` verts / `548` tris (`27,484 B` `.STL`)
- **Packed web outputs (`scripts/pack_artifact.mjs`, `108/108` DOM IDs):**
  - `docs/index.html` (zero external scripts, all 7 WASM payloads inlined & SHA-256 verified): **`572,640 B` raw** · **`185,312 B` Node `gzip(9)`** · **`130,650 B` `brotli(11)`**.
  - `dist/blood_gateway_v5.template.html` (strict `generative_ui` Tailwind template, placeholder unexpanded): **`271,823 B` raw**.

### `verify_v5.mjs` Deterministic Hashes (`ABI v4`, `seed=2026`)

| Target | 3-Frame `runScenario` CPU Hash | 25-Tick Replay Final Hash | Notes |
| --- | --- | --- | --- |
| `cart_particles.wasm` | `0xd76ee256000d2790` | `0xe01f8913af9fe4a0` | `cart_particles_gpu.wasm` bit-exact GPU parity |
| `cart_sdf_raymarch.wasm` | `0xf1a31d1b9494bfce` | `0x79ca1c13854b170b` | 25/25 replay, 40/40 lockstep, 13/13 rewind |
| `cart_wave_mesh.wasm` | `0xc4e38df4352b241f` | `0x63256a2dee6f7817` | 25/25 replay, 40/40 lockstep, 13/13 rewind |
| `cart_cad_kinematics.wasm` | `0xd4ed7d54a4c4cd60` | `0x37f7c30c1b3232d2` | M0 `29/101 s=36`, M1 `2/101 s=0`, M2 `11/101 s=69`, `four_bar_lift` `34/101 s=16` |
| `cart_shader_forge.wasm` | `0x8dbe34e194811338` | `0x5441346af618a3ea` | `compute_passes=1` GPU compute + live shader hot-swap |
| `cart_marble_arena.wasm` | `0x7c96376b164add3e` | `0x2846192d2d567eaf` | 40/40 lockstep with 6-bit keyboard mask, `.STL` export |
| `examples/hello_cart/hello_cart.wasm` | `0x6cfc1fdc0b798295` | `0x5da1041bddfe6159` | ABI v4 drag-and-drop starter cartridge |
| `cart_patchbay_fused.wasm` | `cad=0x77f4b636d992eafb` · `part=0xc6147387afd99d05` | — | 2 isolated linear memories, CAD contact → spark burst |

---

## 7. Gateway v5.1 Hardening & Polish (ABI v4, Blood `v0.0.23`)

Post-audit hardening covering particle CPU/GPU layout unification, Lipschitz-continuous `Voxel Cathedral` SDF (`floor(q)`/`fract()` removed, clamped banded capitals, step relaxation `0.65`), `Sky Islands` side-wall collision, homogeneous `w = cz` perspective-correct projection in WebGPU/WebGL2 wave & CAD shaders, full 64 KB `BUF_SCENE_AUX` exposure, `clearCustomStorage()` resets, binary `.STL` export for CAD assemblies (`#gw-cad-export-stl`), custom CAD `Replay Proof` reloading, Marble Arena drag-vs-jump separation, `schema_version: 5` Semantic JSON, batched SQLite DO relay persistence (`PACKET_FLUSH_COUNT = 300`, `PACKET_FLUSH_MS = 10_000`), `welcome` room snapshot sync, and `Spectate` mode.

- **Verification:** `49/49` Blood tests (`43` workspace + `6` `examples/hello_cart`), `11/11` Cloudflare DO relay tests (`cloudflare/relay-worker/test/relay.test.mjs`), `node tests/verify_v5.mjs` extended with particle parity, shader checks, Mode 2 wall bounce, and CAD `.STL` + custom replay proof, `110/110` DOM IDs across `web/index.html`, `docs/index.html`, `dist/blood_gateway_v5.template.html`, and standalone artifact.
- **Updated `.wasm` sizes (`raw` / Node `gzip(9)` / `gzip -9 -n` / `brotli(11)`):**
  - `dist/raw/cart_particles.wasm`: `26,070 B` / `11,589 B` / `11,394 B` / `10,060 B`
  - `dist/cart_particles.wasm`: `23,112 B` / `10,910 B` / `10,711 B` / `9,416 B`
  - `dist/raw/cart_shader_forge.wasm`: `43,265 B` / `16,742 B` / `15,988 B` / `13,667 B`
  - `dist/cart_shader_forge.wasm`: `39,171 B` / `15,974 B` / `15,204 B` / `13,044 B`
  - `dist/raw/cart_marble_arena.wasm`: `46,411 B` / `19,152 B` / `18,888 B` / `16,541 B`
  - `dist/cart_marble_arena.wasm`: `41,747 B` / `18,352 B` / `18,069 B` / `15,790 B`
  - `dist/cart_patchbay_fused.wasm`: `56,065 B` / `23,242 B` / `22,984 B` / `19,024 B` (`56,433 B` sum → `-368 B / -0.65%`, `7` ICF funcs, 2 mem)
- **Combined 7 runtime payloads:** `230,590 B` raw · `101,260 B` gz9 · `99,115 B` `gzip -9 -n` · `85,344 B` `brotli(11)`.
- **Embedded `cart_shader_forge.wasm` payloads:** WGSL `4,811 B`, GLSL ES 3.00 `4,057 B`, Compute WGSL `1,387 B`.
- **Packed HTML outputs (`110/110` DOM IDs):**
  - `docs/index.html`: **`588,772 B` raw** · **`188,229 B` gz9** · **`187,663 B` `gzip -9 -n`** · **`133,065 B` `brotli(11)`**.
  - `dist/blood_gateway_v5.template.html` (gitignored): **`285,914 B` raw** · **`63,081 B` gz9** · **`51,957 B` `brotli(11)`**.
  - `web/index.html`: **`30,250 B` raw** · **`6,305 B` gz9** · **`5,397 B` `brotli(11)`**.
- **CAD `four_bar_lift` binary `.STL` export:** `2,484 B` (`48` unit-normal triangles).

### v5.1.1 Real WebGPU Fix (`Dawn` + SwiftShader Vulkan E2E)

- **Root cause fixed:** `WGSL_INDEXED_MESH` declared `let target = ...` (`target` is a reserved keyword in W3C WGSL §15.2), causing Dawn parse failure and a black Marble Arena canvas under WebGPU. Renamed to `camTarget`.
- **Additional WebGPU fixes:** Added bilinear `computeField` sampling (`fn sCF`) to `cart_shader_forge` WGSL (`5,022 B`), smoothed the emissive ramp threshold (`smoothstep(0.93, 0.98, peak)`) in both `WGSL_INDEXED_MESH` and `GLSL_MESH_FS` to remove `0.92` ULP scanline striping, attached `uncapturederror` + init validation `pushErrorScope` / `popErrorScope` + `depthTex` dimension guard in `createWebGPUExecutor`, and added a static WGSL reserved-word guard in `tests/verify_v5.mjs`.
- **Updated sizes (`v5.1.1`):**
  - `dist/raw/cart_shader_forge.wasm`: `43,565 B` raw · `17,316 B` gz9 · `16,573 B` `gzip -9 -n` · `13,904 B` `brotli(11)`
  - `dist/cart_shader_forge.wasm`: `39,463 B` raw · `16,539 B` gz9 · `15,771 B` `gzip -9 -n` · `13,351 B` `brotli(11)`
  - Combined 7 runtime payloads: `230,882 B` raw · `101,825 B` gz9 · `99,682 B` `gzip -9 -n` · `85,651 B` `brotli(11)`
  - `docs/index.html`: **`590,116 B` raw** · **`188,833 B` gz9** · **`188,251 B` `gzip -9 -n`** · **`134,037 B` `brotli(11)`**
  - `dist/blood_gateway_v5.template.html` (gitignored): `286,866 B` raw · `63,286 B` gz9 · `52,129 B` `brotli(11)`


