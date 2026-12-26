#!/usr/bin/env bash
set -euo pipefail

export PATH="$HOME/.blood/bin:$PATH"
export BLOOD_CC=clang-20
export BLOOD_WASM_LD=wasm-ld-20

WS="/home/antigravity/.local/bin/wasmshake"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

BASE_EXPORTS="memory,__wasm_call_ctors,blood_alloc,blood_free,cart_ctrl_len,cart_cmd_capacity,cart_desc,cart_meta_json,cart_init,cart_action,cart_retire_fence,cart_device_lost,cart_plan_frame,cart_semantic_json"

mkdir -p dist/raw dist/attest dist/bridges

echo "=== 1. Workspace check & test (49/49 across 8 packages) ==="
blood check
blood test
blood test examples/hello_cart

echo "=== 2. Build raw wasm32 cartridges (--opt z) ==="
blood build cart_particles.root --target wasm32-unknown-unknown --emit cdylib --opt z -o dist/raw/cart_particles.wasm
blood build cart_sdf.root --target wasm32-unknown-unknown --emit cdylib --opt z -o dist/raw/cart_sdf_raymarch.wasm
blood build cart_wave.root --target wasm32-unknown-unknown --emit cdylib --opt z -o dist/raw/cart_wave_mesh.wasm
blood build cart_cad.root --target wasm32-unknown-unknown --emit cdylib --opt z -o dist/raw/cart_cad_kinematics.wasm
blood build cart_forge.root --target wasm32-unknown-unknown --emit cdylib --opt z -o dist/raw/cart_shader_forge.wasm
blood build cart_arena.root --target wasm32-unknown-unknown --emit cdylib --opt z -o dist/raw/cart_marble_arena.wasm

echo "=== 3. wasmshake shake + superopt + attest + dts + bridge + check ==="
for name in particles sdf_raymarch wave_mesh cad_kinematics shader_forge marble_arena; do
  RAW="dist/raw/cart_${name}.wasm"
  OUT="dist/cart_${name}.wasm"
  STATIC="dist/attest/cart_${name}.static.wasm"
  ATT="dist/attest/cart_${name}.attest.json"

  KEEP_EXPORTS="$BASE_EXPORTS"
  if [[ "$name" == "cad_kinematics" ]]; then
    KEEP_EXPORTS="${KEEP_EXPORTS},cart_load_assembly"
  elif [[ "$name" == "shader_forge" ]]; then
    KEEP_EXPORTS="${KEEP_EXPORTS},cart_shader_wgsl,cart_shader_glsl,cart_compute_wgsl"
  fi

  "$WS" shake "$RAW" -o "$OUT" \
    --exports="$KEEP_EXPORTS" \
    --opt --superopt --icf=safe --trim-data-zeros --strip-custom --quiet

  "$WS" attest "$RAW" -o "$STATIC" --attest="$ATT" --exports="$KEEP_EXPORTS" --quiet
  "$WS" verify-attest "$ATT" --input="$RAW" --output="$STATIC" --quiet

  "$WS" dts "$OUT" -o "dist/cart_${name}.d.ts" --quiet
  "$WS" bridge "$OUT" -o "dist/bridges/cart_${name}.bridge.mjs" \
    --dts-out="dist/bridges/cart_${name}.bridge.d.ts" \
    --wasm-path="../cart_${name}.wasm" --quiet

  "$WS" check "$OUT"
done

echo "=== 4. Specialize cart_particles GPU-only (--keep-signature) ==="
"$WS" specialize "dist/attest/cart_particles.static.wasm" \
  --spec=cart_init:10=1 --spec=cart_action:9=1 --spec=cart_plan_frame:20=1 \
  --keep-signature --strip-custom \
  -o dist/cart_particles_gpu.wasm --quiet
"$WS" check dist/cart_particles_gpu.wasm

echo "=== 5. Fuse CAD + Particles Patchbay (2 memories) ==="
"$WS" fuse dist/cart_cad_kinematics.wasm dist/cart_particles.wasm \
  --prefixes=cad_,part_ \
  --strip-custom --report-json \
  -o dist/cart_patchbay_fused.wasm
echo ""
"$WS" check dist/cart_patchbay_fused.wasm

echo "=== 6. Rebuild examples/hello_cart/hello_cart.wasm ==="
bash examples/hello_cart/build.sh

echo "=== 7. Size report ==="
node -e '
const fs = require("fs");
const zlib = require("zlib");
const files = [
  "dist/raw/cart_particles.wasm",
  "dist/cart_particles.wasm",
  "dist/cart_particles_gpu.wasm",
  "dist/raw/cart_sdf_raymarch.wasm",
  "dist/cart_sdf_raymarch.wasm",
  "dist/raw/cart_wave_mesh.wasm",
  "dist/cart_wave_mesh.wasm",
  "dist/raw/cart_cad_kinematics.wasm",
  "dist/cart_cad_kinematics.wasm",
  "dist/raw/cart_shader_forge.wasm",
  "dist/cart_shader_forge.wasm",
  "dist/raw/cart_marble_arena.wasm",
  "dist/cart_marble_arena.wasm",
  "dist/cart_patchbay_fused.wasm",
  "examples/hello_cart/hello_cart.wasm",
];
for (const f of files) {
  const b = fs.readFileSync(f);
  const gz = zlib.gzipSync(b, { level: 9 }).length;
  const br = zlib.brotliCompressSync(b, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 } }).length;
  console.log(`${f.padEnd(38)} raw=${String(b.length).padStart(6)} B  gz=${String(gz).padStart(5)} B  br11=${String(br).padStart(5)} B`);
}
'

echo "=== gzip -9 -n ==="
for f in \
  dist/raw/cart_particles.wasm \
  dist/cart_particles.wasm \
  dist/cart_particles_gpu.wasm \
  dist/raw/cart_sdf_raymarch.wasm \
  dist/cart_sdf_raymarch.wasm \
  dist/raw/cart_wave_mesh.wasm \
  dist/cart_wave_mesh.wasm \
  dist/raw/cart_cad_kinematics.wasm \
  dist/cart_cad_kinematics.wasm \
  dist/raw/cart_shader_forge.wasm \
  dist/cart_shader_forge.wasm \
  dist/raw/cart_marble_arena.wasm \
  dist/cart_marble_arena.wasm \
  dist/cart_patchbay_fused.wasm \
  examples/hello_cart/hello_cart.wasm; do
  printf "%-38s gzip-9-n=%5d B\n" "$f" "$(gzip -9 -n -c "$f" | wc -c)"
done
