# Hello Blood Cart — Your First ~10 KB WebGPU Cartridge in 60 Seconds

This starter kit builds a standalone, zero-import WebAssembly cartridge ([`src/main.blood`](src/main.blood)) implementing the **Blood Gateway ABI v4** custom shader contract. It ships both a **WebGPU WGSL** shader and a **WebGL2 GLSL ES 3.00** fallback shader inside one tiny `.wasm` binary with three interactive modes (**Prism Wave**, **Pulse Rings**, **Aurora Grid**), click ripples, and automatic light/dark theme adaptation.

## 60-Second Quickstart

### 1. Edit the shader

Open [`src/main.blood`](src/main.blood) and tweak `WGSL_SRC` (WebGPU) and/or `GLSL_SRC` (WebGL2 fallback):

- Keep `WGSL_SRC` bound to `@binding(0)` (`FrameUniforms`) and `@binding(1)` (`scene: array<vec4f>`) with entry points `vs_main` and `fs_main` (no `@binding(2)`).
- Keep `#version 300 es` at **byte 0** of `GLSL_SRC` with no leading whitespace, reading `in vec2 vUv;` (`[0, 1]^2`), `uAspect`, `uMeta[6]`, `uScene[16]`, and writing `out vec4 outColor;`.
- Optionally customize `META_JSON` (display name, mode names, slider labels, action button label).

### 2. Check, test, and build

```bash
export PATH="$HOME/.blood/bin:$PATH"
export BLOOD_CC=clang-20 BLOOD_WASM_LD=wasm-ld-20

blood check examples/hello_cart
blood test examples/hello_cart
blood lint examples/hello_cart

./examples/hello_cart/build.sh
```

`build.sh` compiles `hello_cart.root` to `wasm32-unknown-unknown` (`--emit cdylib --opt z`), then invokes `wasmshake` (if installed at `~/.local/bin/wasmshake` or on `PATH`) to strip the `cart_root` anchor, superoptimize, remove custom sections, and verify the module exports all 16 required ABI symbols with zero imports.

### 3. Drag & drop into Blood Gateway

1. Open **https://wink-.github.io/blood-gateway/**
2. Drag and drop `examples/hello_cart/hello_cart.wasm` directly onto **Load Custom .wasm** (or click it to pick the file).
3. Switch between **Prism Wave**, **Pulse Rings**, and **Aurora Grid**, tune **Speed** / **Swirl** / **Detail**, click the canvas or press **Ripple**, and toggle Dark/Light theme!

## Files

| File | Purpose |
| --- | --- |
| `package.blood` | Package manifest depending on `../../crates/gw_abi` |
| `src/main.blood` | Complete ABI v4 cartridge with WGSL + GLSL ES 3.00 shaders |
| `src/hello_tests.blood` | Contract tests (`StrictCheck`, `StrictSemantic`, byte-0 GLSL, ripple determinism) |
| `build.sh` | One-command `blood build` + optional `wasmshake` tree-shake & size report |
| `hello_cart.wasm` | Pre-checked output binary ready to drag and drop |

## Uniform & Scene Layout

| Binding | Contents |
| --- | --- |
| `u.meta0` / `uMeta[0]` | `(time, dt, aspect, px)` |
| `u.meta1` / `uMeta[1]` | `(py, pdown, mode, detail)` |
| `u.meta2` / `uMeta[2]` | `(ticks, ripple_amp, ripple_phase, hash_lo_bits)` |
| `u.meta3` / `uMeta[3]` | `(hash_hi_bits, speed, swirl, theme_light)` |
| `u.meta4` / `uMeta[4]` | `(ripple_x, ripple_y, smooth_px, smooth_py)` |
| `u.meta5` / `uMeta[5]` | `(ripple_phase, ripple_amp, gpu_compute, ring_slot)` |
| `scene[0]` / `uScene[0]` | `(ripple_x, ripple_y, ripple_amp, ripple_phase)` |
| `scene[1]` / `uScene[1]` | `(px, py, pdown, aspect)` |
| `scene[2]` / `uScene[2]` | `(mode, detail, speed, swirl)` |
| `scene[3]` / `uScene[3]` | `(time, ticks, theme_light, ripple_amp)` |
