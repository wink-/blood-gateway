#!/usr/bin/env bash
set -euo pipefail

export PATH="$HOME/.blood/bin:$PATH"
export BLOOD_CC="${BLOOD_CC:-clang-20}"
export BLOOD_WASM_LD="${BLOOD_WASM_LD:-wasm-ld-20}"

DIR="$(cd "$(dirname "$0")" && pwd)"
RAW="$(mktemp "${TMPDIR:-/tmp}/hello_cart.raw.XXXXXX.wasm")"
OUT="$DIR/hello_cart.wasm"
trap 'rm -f "$RAW"' EXIT

KEEP_EXPORTS="memory,__wasm_call_ctors,blood_alloc,blood_free,cart_ctrl_len,cart_cmd_capacity,cart_desc,cart_meta_json,cart_init,cart_action,cart_retire_fence,cart_device_lost,cart_plan_frame,cart_semantic_json,cart_shader_wgsl,cart_shader_glsl"

echo "Building hello_cart.root (wasm32-unknown-unknown --emit cdylib --opt z)..."
(cd "$DIR" && blood build hello_cart.root --target wasm32-unknown-unknown --emit cdylib --opt z -o "$RAW")

WS=""
if command -v wasmshake >/dev/null 2>&1; then
  WS="$(command -v wasmshake)"
elif [[ -x "$HOME/.local/bin/wasmshake" ]]; then
  WS="$HOME/.local/bin/wasmshake"
fi

if [[ -n "$WS" ]]; then
  echo "Shaking & superoptimizing with $WS (stripping cart_root)..."
  "$WS" shake "$RAW" -o "$OUT" \
    --exports="$KEEP_EXPORTS" \
    --opt --superopt --icf=safe --trim-data-zeros --strip-custom --quiet
  "$WS" check "$OUT"
else
  echo "Note: wasmshake not found; copying raw wasm32 build to $OUT"
  cp "$RAW" "$OUT"
fi

RAW_SIZE=$(wc -c < "$OUT" | tr -d ' ')
GZIP_SIZE=$(gzip -9 -n -c "$OUT" | wc -c | tr -d ' ')
if command -v node >/dev/null 2>&1; then
  BR_SIZE=$(node -e '
    const fs = require("fs");
    const zlib = require("zlib");
    const b = fs.readFileSync(process.argv[1]);
    console.log(zlib.brotliCompressSync(b, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 } }).length);
  ' "$OUT")
  printf "hello_cart.wasm: raw=%s B  gzip-9=%s B  brotli-11=%s B\n" "$RAW_SIZE" "$GZIP_SIZE" "$BR_SIZE"
else
  printf "hello_cart.wasm: raw=%s B  gzip-9=%s B\n" "$RAW_SIZE" "$GZIP_SIZE"
fi
