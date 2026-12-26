import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const HOST_JS_PATH = resolve(ROOT, 'web/gateway_v5.js');
const WEB_INDEX_PATH = resolve(ROOT, 'web/index.html');
const PAGES_PATH = resolve(ROOT, 'docs/index.html');
const TEMPLATE_PATH = resolve(ROOT, 'dist/blood_gateway_v5.template.html');
const PLACEHOLDER = '/*__GW5_WASM_PAYLOADS__*/';
const TAILWIND_CDN = '<script src="https://www.gstatic.com/antigravity/web/dev/tailwindcss.min.js"></script>';
const RELAY_DEFAULT_URL = 'https://blood-gateway-relay.winkky.workers.dev';

const BUILTIN_CARTS = [
  { id: 'particles', path: resolve(ROOT, 'dist/cart_particles.wasm') },
  { id: 'sdf_raymarch', path: resolve(ROOT, 'dist/cart_sdf_raymarch.wasm') },
  { id: 'wave_mesh', path: resolve(ROOT, 'dist/cart_wave_mesh.wasm') },
  { id: 'cad_kinematics', path: resolve(ROOT, 'dist/cart_cad_kinematics.wasm') },
  { id: 'shader_forge', path: resolve(ROOT, 'dist/cart_shader_forge.wasm') },
  { id: 'marble_arena', path: resolve(ROOT, 'dist/cart_marble_arena.wasm') },
];
const FUSED_PATCHBAY_PATH = resolve(ROOT, 'dist/cart_patchbay_fused.wasm');

const REQUIRED_CART_ATTRS = ['particles', 'sdf_raymarch', 'wave_mesh', 'cad_kinematics', 'shader_forge', 'marble_arena'];
const REQUIRED_MODE_ATTRS = ['0', '1', '2'];
const REQUIRED_CAD_TPL_ATTRS = ['slide_hinge', 'four_bar_lift'];

function assert(cond, msg) {
  if (!cond) throw new Error(`Pack check failed: ${msg}`);
}

function sha256(buf) {
  return createHash('sha256').update(buf).digest('hex');
}

function verifyHostJsSafe(hostSrc) {
  assert(!hostSrc.includes('</script>'), 'web/gateway_v5.js contains literal </script>');
  assert(!hostSrc.includes(PLACEHOLDER), 'web/gateway_v5.js already contains placeholder');
}

function buildPayloadBundle() {
  const expectedHashes = new Map();
  const builtinCarts = BUILTIN_CARTS.map(({ id, path }) => {
    const raw = readFileSync(path);
    const mod = new WebAssembly.Module(raw);
    assert(WebAssembly.Module.imports(mod).length === 0, `${path} has non-zero imports`);
    const gzipBytes = gzipSync(raw, { level: 9 }).length;
    expectedHashes.set(id, { len: raw.length, sha256: sha256(raw) });
    return { id, base64: raw.toString('base64'), gzipBytes };
  });

  const fusedRaw = readFileSync(FUSED_PATCHBAY_PATH);
  const fusedMod = new WebAssembly.Module(fusedRaw);
  assert(WebAssembly.Module.imports(fusedMod).length === 0, `${FUSED_PATCHBAY_PATH} has non-zero imports`);
  const fusedExp = new Set(WebAssembly.Module.exports(fusedMod).map((e) => e.name));
  assert(fusedExp.has('cad_memory') && fusedExp.has('part_memory'), 'fused patchbay missing 2 memories');
  expectedHashes.set('fusedPatchbay', { len: fusedRaw.length, sha256: sha256(fusedRaw) });
  const fusedPatchbay = {
    base64: fusedRaw.toString('base64'),
    gzipBytes: gzipSync(fusedRaw, { level: 9 }).length,
  };

  return { bundle: { builtinCarts, fusedPatchbay }, expectedHashes };
}

function buildStandaloneHtml(hostSrc, mode, payloadJson) {
  const isPages = mode === 'pages';
  if (isPages) verifyHostJsSafe(hostSrc);
  const scriptBlock = isPages
    ? `<script type="module">
const themeBtn = document.getElementById('gw-theme-btn');
if (themeBtn) {
  const syncLabel = () => {
    const isLight = document.documentElement.classList.contains('light');
    themeBtn.textContent = isLight ? 'Dark' : 'Light';
    themeBtn.setAttribute('aria-pressed', isLight ? 'true' : 'false');
  };
  themeBtn.addEventListener('click', () => {
    document.documentElement.classList.toggle('light');
    syncLabel();
    window.dispatchEvent(new Event('themechange'));
  });
  syncLabel();
}

${hostSrc.trimEnd()}

const __GW5_PAYLOADS__ = ${payloadJson};
startGatewayV5({
  builtinCarts: __GW5_PAYLOADS__.builtinCarts,
  fusedPatchbay: __GW5_PAYLOADS__.fusedPatchbay,
}).catch((err) => {
  const el = document.getElementById('gw-error');
  if (el) {
    el.textContent = err?.message || String(err);
    el.classList.remove('hidden');
  }
});
  </script>`
    : `<script type="module">
import { startGatewayV5 } from './gateway_v5.js';
const themeBtn = document.getElementById('gw-theme-btn');
if (themeBtn) {
  const syncLabel = () => {
    const isLight = document.documentElement.classList.contains('light');
    themeBtn.textContent = isLight ? 'Dark' : 'Light';
    themeBtn.setAttribute('aria-pressed', isLight ? 'true' : 'false');
  };
  themeBtn.addEventListener('click', () => {
    document.documentElement.classList.toggle('light');
    syncLabel();
    window.dispatchEvent(new Event('themechange'));
  });
  syncLabel();
}
startGatewayV5({
  builtinCarts: [
    { id: 'particles', url: '../dist/cart_particles.wasm' },
    { id: 'sdf_raymarch', url: '../dist/cart_sdf_raymarch.wasm' },
    { id: 'wave_mesh', url: '../dist/cart_wave_mesh.wasm' },
    { id: 'cad_kinematics', url: '../dist/cart_cad_kinematics.wasm' },
    { id: 'shader_forge', url: '../dist/cart_shader_forge.wasm' },
    { id: 'marble_arena', url: '../dist/cart_marble_arena.wasm' },
  ],
  fusedPatchbay: { url: '../dist/cart_patchbay_fused.wasm' },
}).catch((err) => {
  const el = document.getElementById('gw-error');
  if (el) {
    el.textContent = err?.message || String(err);
    el.classList.remove('hidden');
  }
});
  </script>`;
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <link rel="icon" href="data:," />
  <title>Blood Gateway v5 — Zero-Import wasm32 + WebGPU/WebGL2 Cartridges</title>
  <style>
    :root {
      --background: #09090b;
      --card: #121216;
      --card-border: #1f1f26;
      --border: #27272e;
      --foreground: #f4f4f6;
      --muted-foreground: #a1a1aa;
      --primary: #dc2626;
      --primary-foreground: #fff5f5;
      --success: #10b981;
      --warning: #f59e0b;
      --error: #ef4444;
      --mono-bg: #0c0c10;
      --radius: 10px;
    }
    html.light {
      --background: #f5f5f7;
      --card: #ffffff;
      --card-border: #e4e4e7;
      --border: #d4d4d8;
      --foreground: #18181b;
      --muted-foreground: #52525b;
      --primary: #b91c1c;
      --primary-foreground: #ffffff;
      --success: #047857;
      --warning: #b45309;
      --error: #dc2626;
      --mono-bg: #f8fafc;
    }
    *, *::before, *::after { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 12px;
      font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      font-size: 12px;
      line-height: 1.4;
      background: var(--background);
      color: var(--foreground);
      -webkit-font-smoothing: antialiased;
    }
    .shell {
      max-width: 1180px;
      margin: 0 auto;
      display: flex;
      flex-direction: column;
      gap: 10px;
      min-width: 0;
    }
    .header {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-start;
      justify-content: space-between;
      gap: 8px;
      min-width: 0;
    }
    .title-row {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: 8px;
    }
    h1.title {
      margin: 0;
      font-size: 18px;
      font-weight: 700;
      letter-spacing: -0.02em;
      line-height: 1.25;
      color: var(--foreground);
    }
    a.repo-link {
      font-size: 12px;
      color: var(--muted-foreground);
      text-decoration: none;
      border-bottom: 1px solid var(--border);
    }
    a.repo-link:hover,
    a.repo-link:focus-visible {
      color: var(--foreground);
      border-bottom-color: var(--primary);
    }
    .sub {
      margin: 2px 0 0;
      font-size: 12px;
      color: var(--muted-foreground);
    }
    .group {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
      min-width: 0;
    }
    .cart-strip {
      display: flex;
      align-items: center;
      gap: 6px;
      overflow-x: auto;
      white-space: nowrap;
      padding-bottom: 2px;
      min-width: 0;
      max-width: 100%;
    }
    .badge {
      font-size: 12px;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      padding: 3px 9px;
      border-radius: 999px;
      border: 1px solid var(--border);
      background: var(--card);
      color: var(--foreground);
      white-space: nowrap;
    }
    .badge-muted {
      border-color: var(--card-border);
      background: var(--background);
      color: var(--muted-foreground);
    }
    .card {
      border: 1px solid var(--border);
      border-radius: var(--radius);
      background: var(--card);
      padding: 8px 10px;
      min-width: 0;
    }
    .bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .stack-sm {
      display: flex;
      flex-direction: column;
      gap: 8px;
      min-width: 0;
    }
    .drawer {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 10px 12px;
    }
    .drawer-head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .drawer-head strong {
      font-size: 12px;
      font-weight: 600;
      color: var(--foreground);
    }
    .room-box {
      display: flex;
      flex-direction: column;
      gap: 6px;
      padding: 8px;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: var(--mono-bg);
    }
    .stage {
      position: relative;
      width: 100%;
      height: 340px;
      border-radius: var(--radius);
      overflow: hidden;
      border: 1px solid var(--border);
      background: var(--card);
    }
    #gw-canvas {
      width: 100%;
      height: 100%;
      display: block;
      cursor: crosshair;
      touch-action: none;
    }
    #gw-peer-canvas {
      width: 100%;
      max-width: 360px;
      aspect-ratio: 16 / 9;
      display: block;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: var(--mono-bg);
    }
    .hud-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 8px;
      padding: 10px;
    }
    .hud-grid-patch {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 8px;
      padding: 10px;
    }
    .hud-grid-arena {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 8px;
      padding: 10px;
      align-items: center;
    }
    .hud-grid-cad {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 8px;
      padding: 10px;
      align-items: center;
    }
    .stat-label {
      color: var(--muted-foreground);
      font-size: 12px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .stat-val {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-variant-numeric: tabular-nums;
      font-size: 12px;
      color: var(--foreground);
      margin-top: 2px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .col-span-2 { grid-column: span 2 / span 2; }
    .text-success { color: var(--success); }
    .text-warning { color: var(--warning); }
    .text-error { color: var(--error); }
    .sliders-grid {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 8px;
      padding-top: 8px;
      border-top: 1px solid var(--card-border);
    }
    label.slider-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      color: var(--muted-foreground);
      font-size: 12px;
      min-width: 0;
    }
    label.slider-row > span:first-child { flex-shrink: 0; }
    label.slider-row > span:last-child {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-variant-numeric: tabular-nums;
      color: var(--foreground);
      min-width: 44px;
      text-align: right;
      flex-shrink: 0;
    }
    label.check-row {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      color: var(--muted-foreground);
      font-size: 12px;
      cursor: pointer;
    }
    input[type="range"] {
      accent-color: var(--primary);
      width: 100%;
      max-width: 180px;
      min-width: 80px;
    }
    input[type="checkbox"] { accent-color: var(--primary); }
    input.text-in {
      font: inherit;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 12px;
      padding: 5px 8px;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: var(--background);
      color: var(--foreground);
      min-width: 0;
    }
    #gw-room-url { flex: 1 1 200px; }
    #gw-room-code { width: 108px; text-transform: uppercase; }
    #gw-tt-slider {
      flex: 1 1 180px;
      max-width: none;
      min-width: 120px;
    }
    .split {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 10px;
      align-items: start;
    }
    .split-3 {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 10px;
      align-items: start;
    }
    pre.code-box {
      margin: 0;
      padding: 10px;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: var(--mono-bg);
      color: var(--foreground);
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 12px;
      line-height: 1.45;
      max-height: 280px;
      overflow: auto;
      white-space: pre-wrap;
      word-break: break-word;
    }
    textarea.code-edit {
      width: 100%;
      min-height: 210px;
      padding: 10px;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: var(--mono-bg);
      color: var(--foreground);
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 12px;
      line-height: 1.45;
      resize: vertical;
    }
    textarea#gw-cad-json {
      width: 100%;
      min-height: 168px;
      padding: 10px;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: var(--mono-bg);
      color: var(--foreground);
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 12px;
      line-height: 1.45;
      resize: vertical;
    }
    textarea#gw-rtc-sdp {
      width: 100%;
      min-height: 76px;
      padding: 8px;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: var(--mono-bg);
      color: var(--foreground);
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 12px;
      line-height: 1.4;
      resize: vertical;
    }
    .timeline-scroll {
      overflow-x: auto;
      padding: 2px 0;
    }
    #gw-cad-timeline {
      display: grid;
      grid-template-columns: repeat(101, minmax(0, 1fr));
      gap: 1px;
      height: 20px;
      min-width: 303px;
      align-items: stretch;
    }
    button.gw-tl-cell {
      padding: 0;
      margin: 0;
      min-width: 0;
      border: 0;
      border-radius: 1px;
      background: var(--success);
      opacity: 0.45;
      cursor: pointer;
      transition: transform 80ms ease;
    }
    button.gw-tl-cell:hover,
    button.gw-tl-cell:focus-visible {
      opacity: 1;
      outline: 1px solid var(--warning);
      z-index: 2;
    }
    .tape {
      font-size: 12px;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      color: var(--muted-foreground);
      overflow-x: auto;
      white-space: nowrap;
    }
    .tape strong {
      color: var(--foreground);
      margin-right: 6px;
    }
    button, .file-btn {
      font: inherit;
      font-size: 12px;
      padding: 5px 10px;
      border-radius: 8px;
      cursor: pointer;
      border: 1px solid var(--border);
      background: var(--background);
      color: var(--foreground);
      display: inline-flex;
      align-items: center;
      gap: 4px;
      white-space: nowrap;
      transition: border-color 120ms ease, background 120ms ease;
    }
    button:hover,
    .file-btn:hover {
      border-color: var(--muted-foreground);
    }
    button[aria-pressed="true"] {
      background: var(--primary);
      border-color: var(--primary);
      color: var(--primary-foreground);
    }
    #gw-error {
      padding: 8px 12px;
      border-radius: var(--radius);
      border: 1px solid var(--error);
      background: var(--card);
      color: var(--error);
      font-size: 12px;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      word-break: break-word;
    }
    .hidden { display: none !important; }
    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      padding: 0;
      margin: -1px;
      overflow: hidden;
      clip: rect(0, 0, 0, 0);
      white-space: nowrap;
      border: 0;
    }
    @media (min-width: 640px) {
      body { padding: 16px; }
      .stage { height: 420px; }
      .hud-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
      .hud-grid-patch { grid-template-columns: repeat(4, minmax(0, 1fr)); }
      .hud-grid-arena { grid-template-columns: repeat(5, minmax(0, 1fr)); }
      .hud-grid-cad { grid-template-columns: repeat(3, minmax(0, 1fr)); }
      .sliders-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    }
    @media (min-width: 768px) {
      .hud-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); }
      .hud-grid-cad { grid-template-columns: repeat(6, minmax(0, 1fr)); }
      .split { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .split-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    }
    @media (min-width: 1024px) {
      .hud-grid { grid-template-columns: repeat(6, minmax(0, 1fr)); }
    }
  </style>
</head>
<body>
  <div class="shell">
    <header class="header">
      <div style="min-width:0">
        <div class="title-row">
          <h1 class="title">Blood Gateway v5</h1>
          <a class="repo-link" href="https://github.com/wink-/blood-gateway" target="_blank" rel="noopener noreferrer">github.com/wink-/blood-gateway</a>
        </div>
        <p id="gw-tagline" class="sub">ABI v2/v3/v4 zero-import cartridges · Marble Arena 3D · Custom Compute · Time-Travel · 32B Lockstep &amp; Live Rooms</p>
      </div>
      <div class="group">
        <span id="gw-active-cart" class="badge">Loading…</span>
        <span id="gw-backend" class="badge">Initializing…</span>
        <span id="gw-size" class="badge badge-muted">—</span>
        <button type="button" id="gw-theme-btn" aria-label="Toggle color theme">Light</button>
      </div>
    </header>

    <section class="card bar">
      <div class="cart-strip" role="group" aria-label="Hot-swap cartridge">
        <span class="sub" style="margin:0;flex-shrink:0">Cartridge:</span>
        <button type="button" data-cart="particles" aria-pressed="true">Particle Field</button>
        <button type="button" data-cart="sdf_raymarch" aria-pressed="false">3D SDF Raymarcher</button>
        <button type="button" data-cart="wave_mesh" aria-pressed="false">Wave PDE Terrain</button>
        <button type="button" data-cart="cad_kinematics" aria-pressed="false">CAD Motion Lab</button>
        <button type="button" data-cart="shader_forge" aria-pressed="false">Shader Forge</button>
        <button type="button" data-cart="marble_arena" aria-pressed="false">Marble Arena</button>
      </div>
      <div class="group">
        <button type="button" id="gw-patchbay-toggle" aria-pressed="false">Patchbay: CAD → Sparks</button>
        <span id="gw-patchbay-mode" class="badge badge-muted">Off</span>
        <button type="button" id="gw-audio-toggle" aria-pressed="false">Audio: Off</button>
        <button type="button" id="gw-ls-toggle" aria-pressed="false" aria-expanded="false">Lockstep Peer: Off</button>
      </div>
    </section>

    <section class="card bar">
      <div class="group">
        <button type="button" id="gw-record">Record</button>
        <button type="button" id="gw-replay">Replay Proof</button>
        <span id="gw-replay-status" class="badge badge-muted">Idle</span>
      </div>
      <div class="group">
        <button type="button" id="gw-share-url">Share #gw5 URL</button>
        <span id="gw-share-status" class="badge badge-muted">Ready</span>
        <label class="file-btn">
          Load Custom .wasm
          <input id="gw-custom-wasm" type="file" accept=".wasm" class="hidden" />
        </label>
      </div>
    </section>

    <div id="gw-error" role="alert" class="hidden"></div>

    <div id="gw-arena-bar" class="hidden">
      <section class="card hud-grid-arena" aria-live="polite">
        <div style="min-width:0"><div class="stat-label">Arena Score</div><div id="gw-arena-score" class="stat-val">0</div></div>
        <div style="min-width:0"><div class="stat-label">Orbs</div><div id="gw-arena-orbs" class="stat-val">0 / 0</div></div>
        <div style="min-width:0"><div class="stat-label">Combo</div><div id="gw-arena-combo" class="stat-val">0x</div></div>
        <div style="min-width:0"><div class="stat-label">Indexed Mesh</div><div id="gw-arena-mesh" class="stat-val">0 v / 0 t</div></div>
        <div style="display:flex;align-items:center;justify-content:flex-end">
          <button type="button" id="gw-export-stl">Export .STL</button>
        </div>
      </section>
    </div>

    <div id="gw-patchbay-bar" class="hidden">
      <section class="card hud-grid-patch" aria-live="polite">
        <div style="min-width:0"><div class="stat-label">Patch Bus Status</div><div id="gw-patch-status" class="stat-val">Off</div></div>
        <div style="min-width:0"><div class="stat-label">Contact (Y-up)</div><div id="gw-patch-contact" class="stat-val">—</div></div>
        <div style="min-width:0"><div class="stat-label">Penetration</div><div id="gw-patch-pen" class="stat-val text-warning">—</div></div>
        <div style="min-width:0"><div class="stat-label">Constraint Err</div><div id="gw-patch-cerr" class="stat-val">—</div></div>
      </section>
    </div>

    <div id="gw-cad-bar" class="stack-sm hidden">
      <section class="card hud-grid-cad" aria-live="polite">
        <div style="min-width:0"><div class="stat-label">Progress (int)</div><div id="gw-cad-prog" class="stat-val">—</div></div>
        <div style="min-width:0"><div class="stat-label">Angle</div><div id="gw-cad-angle" class="stat-val">—</div></div>
        <div style="min-width:0"><div class="stat-label">Min Clearance</div><div id="gw-cad-clear" class="stat-val">—</div></div>
        <div style="min-width:0"><div class="stat-label">Conflicts (/101)</div><div id="gw-cad-conflicts" class="stat-val">—</div></div>
        <div style="min-width:0"><div class="stat-label">First Conflict</div><div id="gw-cad-first" class="stat-val">—</div></div>
        <div style="display:flex;align-items:center;justify-content:flex-end;gap:6px;flex-wrap:wrap">
          <button type="button" id="gw-cad-export-stl">Export .STL</button>
          <button type="button" id="gw-cad-forge-toggle" aria-pressed="false" aria-expanded="false">CAD JSON Forge</button>
        </div>
      </section>
      <section class="card stack-sm">
        <div class="drawer-head">
          <span class="sub" style="margin:0">101-Sample Clearance Sweep Timeline (click any bar to scrub &amp; pause)</span>
          <span class="sub" style="margin:0"><span class="text-success">Clear</span> · <span class="text-error">Conflict</span> · <span class="text-warning">Active</span></span>
        </div>
        <div class="timeline-scroll">
          <div id="gw-cad-timeline" role="group" aria-label="101-sample CAD conflict timeline"></div>
        </div>
      </section>
    </div>

    <div id="gw-cad-drawer" class="hidden">
      <section class="card drawer">
        <div class="drawer-head">
          <strong>CAD JSON Assembly Forge</strong>
          <div id="gw-cad-templates" class="group">
            <button type="button" data-cad-template="slide_hinge">Linked Slide &amp; Hinge (JSON)</button>
            <button type="button" data-cad-template="four_bar_lift">Four-Bar Parallel Lift (JSON)</button>
          </div>
        </div>
        <textarea id="gw-cad-json" spellcheck="false" aria-label="CAD workshop assembly JSON"></textarea>
        <div class="drawer-head">
          <div class="group">
            <button type="button" id="gw-cad-apply">Apply JSON</button>
            <button type="button" id="gw-cad-revert">Revert Preset</button>
          </div>
          <span id="gw-cad-json-status" class="badge badge-muted">Built-in preset active</span>
        </div>
      </section>
    </div>

    <div class="stage">
      <canvas id="gw-canvas" aria-label="Interactive Blood Gateway v5 canvas. Drag or use WASD/Arrows, Space to jump, Shift to boost."></canvas>
    </div>

    <section id="gw-timetravel-bar" class="card bar" aria-label="Instant save-state time-travel scrubber">
      <div class="group" style="flex:1 1 260px">
        <span class="sub" style="margin:0;white-space:nowrap">Time-Travel:</span>
        <input id="gw-tt-slider" type="range" min="0" max="0" step="1" value="0" aria-label="Snapshot scrubber" />
      </div>
      <div class="group">
        <button type="button" id="gw-tt-back">Rewind -10</button>
        <button type="button" id="gw-tt-fork">Fork Branch Here</button>
        <span id="gw-tt-branch" class="badge badge-muted">Main</span>
        <span id="gw-tt-status" class="badge badge-muted">Snap 0/0</span>
      </div>
    </section>

    <section class="card stack-sm">
      <div class="bar">
        <div class="group" role="group" aria-label="Cartridge mode">
          <button type="button" data-mode="0" aria-pressed="true">Mode 0</button>
          <button type="button" data-mode="1" aria-pressed="false">Mode 1</button>
          <button type="button" data-mode="2" aria-pressed="false">Mode 2</button>
        </div>
        <div class="group">
          <button type="button" id="gw-splash">Pulse</button>
          <button type="button" id="gw-step">Step +1</button>
          <button type="button" id="gw-pause">Pause</button>
          <button type="button" id="gw-reset">Reset</button>
          <button type="button" id="gw-loss">Simulate Device Loss</button>
          <button type="button" id="gw-shader-toggle" aria-pressed="false" aria-expanded="false">Shader Editor</button>
          <button type="button" id="gw-semantic-toggle" aria-pressed="false" aria-expanded="false">Semantic JSON</button>
        </div>
      </div>
      <div class="sliders-grid">
        <label class="slider-row">
          <span id="gw-unit-label">Units</span>
          <input id="gw-count" type="range" min="512" max="4096" step="256" value="2048" />
          <span id="gw-count-out">2048</span>
        </label>
        <label class="slider-row">
          <span id="gw-p0-label">Param 0</span>
          <input id="gw-gravity" type="range" min="-1" max="1" step="0.05" value="0.25" />
          <span id="gw-gravity-out">0.25</span>
        </label>
        <label class="slider-row">
          <span id="gw-p1-label">Param 1</span>
          <input id="gw-drag" type="range" min="0" max="4" step="0.05" value="1.15" />
          <span id="gw-drag-out">1.15</span>
        </label>
      </div>
    </section>

    <section class="card hud-grid" aria-live="polite">
      <div style="min-width:0"><div class="stat-label">WASM Imports</div><div id="gw-imports" class="stat-val text-success">—</div></div>
      <div style="min-width:0"><div class="stat-label">Hot-Swaps</div><div id="gw-swaps" class="stat-val">0</div></div>
      <div style="min-width:0"><div class="stat-label">cart_plan_frame</div><div id="gw-plan-us" class="stat-val">—</div></div>
      <div style="min-width:0"><div class="stat-label">FPS</div><div id="gw-fps" class="stat-val">—</div></div>
      <div style="min-width:0"><div class="stat-label">Upload / Frame</div><div id="gw-upload" class="stat-val">—</div></div>
      <div style="min-width:0"><div class="stat-label">Ring Slot</div><div id="gw-ring" class="stat-val">—</div></div>
      <div style="min-width:0"><div class="stat-label">In-Flight / Retired</div><div id="gw-fences" class="stat-val">—</div></div>
      <div style="min-width:0"><div class="stat-label">Device Gen</div><div id="gw-devgen" class="stat-val">1</div></div>
      <div style="min-width:0"><div class="stat-label">Compute Passes</div><div id="gw-passes" class="stat-val">0</div></div>
      <div style="min-width:0"><div class="stat-label">Tick</div><div id="gw-ticks" class="stat-val">0</div></div>
      <div class="col-span-2" style="min-width:0"><div class="stat-label">FNV-1a Hash</div><div id="gw-hash" class="stat-val">—</div></div>
    </section>

    <div class="card tape"><strong>Blood Cmd Tape:</strong><span id="gw-tape">—</span></div>

    <div id="gw-lockstep-drawer" class="hidden">
      <section class="card drawer">
        <div class="drawer-head">
          <strong>Lockstep 32-Byte Peer Mirror (Isolated 2nd WASM Instance)</strong>
          <div class="group">
            <span id="gw-ls-status" class="badge badge-muted">Off</span>
            <span id="gw-ls-bw" class="badge badge-muted">32 B/pkt · 0.0 KB/s · 0 pkts</span>
          </div>
        </div>
        <div class="split">
          <div class="stack-sm">
            <canvas id="gw-peer-canvas" width="320" height="180" aria-label="Lockstep Peer B isolated WASM mirror canvas"></canvas>
            <span id="gw-ls-hashes" class="badge badge-muted" style="white-space:normal">A: — · B: —</span>
            <div class="group">
              <label class="check-row"><input id="gw-ls-jitter" type="checkbox" /> 3-tick jitter delay queue</label>
              <button type="button" id="gw-ls-bcast" aria-pressed="false">BroadcastChannel: Off</button>
            </div>
          </div>
          <div class="stack-sm">
            <div class="room-box">
              <div class="drawer-head">
                <span class="stat-label">Cloudflare Durable Object Live Room (WebSocket 32B Relay)</span>
                <span id="gw-room-status" class="badge badge-muted">Offline</span>
              </div>
              <div class="group">
                <input id="gw-room-url" class="text-in" type="url" value="${RELAY_DEFAULT_URL}" aria-label="Relay worker URL" />
                <input id="gw-room-code" class="text-in" type="text" placeholder="ROOM42" aria-label="Room code" />
              </div>
              <div class="group">
                <button type="button" id="gw-room-connect">Join Room</button>
                <button type="button" id="gw-room-share">Copy Room Link</button>
                <button type="button" id="gw-room-spectate" aria-pressed="false">Spectate: Off</button>
              </div>
            </div>
            <div class="drawer-head">
              <span class="stat-label">Serverless WebRTC DataChannel (manual SDP exchange)</span>
              <span id="gw-rtc-status" class="badge badge-muted">Idle</span>
            </div>
            <div class="group">
              <button type="button" id="gw-rtc-offer">Create Offer</button>
              <button type="button" id="gw-rtc-answer">Accept Offer → Answer</button>
              <button type="button" id="gw-rtc-apply">Apply Answer</button>
            </div>
            <textarea id="gw-rtc-sdp" spellcheck="false" placeholder="Base64url SDP Offer / Answer appears here for copy-paste serverless WebRTC sync…" aria-label="WebRTC SDP Offer or Answer"></textarea>
          </div>
        </div>
      </section>
    </div>

    <div id="gw-shader-drawer" class="hidden">
      <section class="card drawer">
        <div class="drawer-head">
          <strong>Live WGSL / GLSL / Compute Shader Editor &amp; Hot-Swap</strong>
          <span id="gw-shader-status" class="badge badge-muted">Ready</span>
        </div>
        <div class="group">
          <button type="button" id="gw-shader-compile">Compile &amp; Hot-Swap</button>
          <button type="button" id="gw-shader-reset">Reset to WASM Source</button>
          <button type="button" id="gw-shader-fx-crt">Inject CRT + Pulse FX</button>
          <button type="button" id="gw-shader-fx-invert">Inject Neon Invert FX</button>
          <span class="sub" style="margin:0">Read via cart_shader_wgsl(100) / cart_shader_glsl(100) / cart_compute_wgsl(101); keeps last working pipeline on syntax error</span>
        </div>
        <div class="split-3">
          <div class="stack-sm">
            <div class="drawer-head">
              <span class="stat-label">WGSL (WebGPU)</span>
              <span id="gw-shader-wgsl-size" class="badge badge-muted">0 B</span>
            </div>
            <textarea id="gw-shader-wgsl" class="code-edit" spellcheck="false" aria-label="Live WGSL fragment shader source"></textarea>
          </div>
          <div class="stack-sm">
            <div class="drawer-head">
              <span class="stat-label">GLSL ES 3.00 (WebGL2)</span>
              <span id="gw-shader-glsl-size" class="badge badge-muted">0 B</span>
            </div>
            <textarea id="gw-shader-glsl" class="code-edit" spellcheck="false" aria-label="Live GLSL ES 3.00 fragment shader source"></textarea>
          </div>
          <div class="stack-sm">
            <div class="drawer-head">
              <span class="stat-label">Compute WGSL (PIPE_CUSTOM_COMPUTE=101)</span>
              <span id="gw-shader-compute-size" class="badge badge-muted">0 B</span>
            </div>
            <textarea id="gw-shader-compute" class="code-edit" spellcheck="false" aria-label="Live custom WebGPU compute shader source"></textarea>
          </div>
        </div>
      </section>
    </div>

    <div id="gw-semantic-drawer" class="hidden">
      <section class="card drawer">
        <div class="drawer-head">
          <strong>Semantic / A11y / AI Scene Tree (schema_version: 5)</strong>
          <button type="button" id="gw-semantic-copy">Copy JSON</button>
        </div>
        <pre id="gw-semantic-json" class="code-box">—</pre>
      </section>
    </div>

    <div id="gw-live-announce" class="sr-only" aria-live="polite"></div>
  </div>
  ${scriptBlock}
</body>
</html>
`;
}

function buildTemplateHtml(hostSrc) {
  verifyHostJsSafe(hostSrc);
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <link rel="icon" href="data:," />
  <title>Blood Gateway v5 — Zero-Import wasm32 + WebGPU/WebGL2 Cartridges</title>
  ${TAILWIND_CDN}
  <style>
    button[aria-pressed="true"] {
      background: var(--primary);
      border-color: var(--primary);
      color: var(--primary-foreground);
    }
    #gw-cad-timeline {
      display: grid;
      grid-template-columns: repeat(101, minmax(0, 1fr));
      gap: 1px;
      height: 20px;
      min-width: 303px;
      align-items: stretch;
    }
    button.gw-tl-cell {
      padding: 0;
      margin: 0;
      min-width: 0;
      border: 0;
      border-radius: 1px;
      background: var(--success);
      opacity: 0.45;
      cursor: pointer;
      transition: transform 80ms ease;
    }
    button.gw-tl-cell:hover,
    button.gw-tl-cell:focus-visible {
      opacity: 1;
      outline: 1px solid var(--warning);
      z-index: 2;
    }
    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      padding: 0;
      margin: -1px;
      overflow: hidden;
      clip: rect(0, 0, 0, 0);
      white-space: nowrap;
      border: 0;
    }
  </style>
</head>
<body class="bg-[var(--background)] text-[var(--foreground)] antialiased m-0 p-3 sm:p-4">
  <div class="max-w-6xl mx-auto space-y-2.5 min-w-0">
    <header class="flex flex-wrap items-start justify-between gap-2 min-w-0">
      <div class="min-w-0">
        <h1 class="text-lg font-bold tracking-tight text-[var(--foreground)] leading-snug">Blood Gateway v5</h1>
        <p id="gw-tagline" class="text-xs text-[var(--muted-foreground)] mt-0.5">ABI v2/v3/v4 zero-import cartridges · Marble Arena 3D · Custom Compute · Time-Travel · 32B Lockstep &amp; Live Rooms</p>
      </div>
      <div class="flex flex-wrap items-center gap-1.5">
        <span id="gw-active-cart" class="text-xs font-mono px-2.5 py-1 rounded-full border border-[var(--border)] bg-[var(--card)] text-[var(--foreground)] whitespace-nowrap">Loading…</span>
        <span id="gw-backend" class="text-xs font-mono px-2.5 py-1 rounded-full border border-[var(--border)] bg-[var(--card)] text-[var(--foreground)] whitespace-nowrap">Initializing…</span>
        <span id="gw-size" class="text-xs font-mono px-2.5 py-1 rounded-full border border-[var(--card-border)] bg-[var(--background)] text-[var(--muted-foreground)] whitespace-nowrap">—</span>
      </div>
    </header>

    <section class="bg-[var(--card)] border border-[var(--border)] rounded-xl p-2 sm:px-3 sm:py-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 min-w-0">
      <div class="flex items-center gap-1.5 overflow-x-auto whitespace-nowrap pb-0.5 sm:pb-0 min-w-0" role="group" aria-label="Hot-swap cartridge">
        <span class="text-xs text-[var(--muted-foreground)] shrink-0 pr-0.5">Cartridge:</span>
        <button type="button" data-cart="particles" aria-pressed="true" class="text-xs px-2.5 py-1 rounded-lg border border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-foreground)] cursor-pointer shrink-0 transition">Particle Field</button>
        <button type="button" data-cart="sdf_raymarch" aria-pressed="false" class="text-xs px-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] cursor-pointer shrink-0 transition">3D SDF Raymarcher</button>
        <button type="button" data-cart="wave_mesh" aria-pressed="false" class="text-xs px-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] cursor-pointer shrink-0 transition">Wave PDE Terrain</button>
        <button type="button" data-cart="cad_kinematics" aria-pressed="false" class="text-xs px-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] cursor-pointer shrink-0 transition">CAD Motion Lab</button>
        <button type="button" data-cart="shader_forge" aria-pressed="false" class="text-xs px-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] cursor-pointer shrink-0 transition">Shader Forge</button>
        <button type="button" data-cart="marble_arena" aria-pressed="false" class="text-xs px-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] cursor-pointer shrink-0 transition">Marble Arena</button>
      </div>
      <div class="flex flex-wrap items-center gap-1.5 shrink-0">
        <button type="button" id="gw-patchbay-toggle" aria-pressed="false" class="text-xs px-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] cursor-pointer whitespace-nowrap transition">Patchbay: CAD → Sparks</button>
        <span id="gw-patchbay-mode" class="text-xs font-mono px-2 py-1 rounded-full border border-[var(--card-border)] bg-[var(--background)] text-[var(--muted-foreground)] whitespace-nowrap">Off</span>
        <button type="button" id="gw-audio-toggle" aria-pressed="false" class="text-xs px-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] cursor-pointer whitespace-nowrap transition">Audio: Off</button>
        <button type="button" id="gw-ls-toggle" aria-pressed="false" aria-expanded="false" class="text-xs px-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] cursor-pointer whitespace-nowrap transition">Lockstep Peer: Off</button>
      </div>
    </section>

    <section class="bg-[var(--card)] border border-[var(--border)] rounded-xl p-2 sm:px-3 sm:py-2 flex flex-wrap items-center justify-between gap-2 min-w-0">
      <div class="flex flex-wrap items-center gap-1.5">
        <button type="button" id="gw-record" class="text-xs px-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] cursor-pointer whitespace-nowrap">Record</button>
        <button type="button" id="gw-replay" class="text-xs px-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] cursor-pointer whitespace-nowrap">Replay Proof</button>
        <span id="gw-replay-status" class="text-xs font-mono px-2 py-1 rounded-full border border-[var(--card-border)] bg-[var(--background)] text-[var(--muted-foreground)] whitespace-nowrap">Idle</span>
      </div>
      <div class="flex flex-wrap items-center gap-1.5">
        <button type="button" id="gw-share-url" class="text-xs px-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] cursor-pointer whitespace-nowrap">Share #gw5 URL</button>
        <span id="gw-share-status" class="text-xs font-mono px-2 py-1 rounded-full border border-[var(--card-border)] bg-[var(--background)] text-[var(--muted-foreground)] whitespace-nowrap">Ready</span>
        <label class="text-xs px-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] cursor-pointer whitespace-nowrap inline-flex items-center gap-1">
          Load Custom .wasm
          <input id="gw-custom-wasm" type="file" accept=".wasm" class="hidden" />
        </label>
      </div>
    </section>

    <div id="gw-error" role="alert" class="hidden text-xs font-mono px-3 py-2 rounded-xl border border-[var(--error)] bg-[var(--card)] text-[var(--error)] break-words"></div>

    <div id="gw-arena-bar" class="hidden">
      <div class="bg-[var(--card)] border border-[var(--border)] rounded-xl p-2.5 grid grid-cols-2 sm:grid-cols-5 gap-2 items-center" aria-live="polite">
        <div class="min-w-0"><div class="text-xs text-[var(--muted-foreground)]">Arena Score</div><div id="gw-arena-score" class="text-xs font-mono tabular-nums text-[var(--foreground)] mt-0.5 truncate">0</div></div>
        <div class="min-w-0"><div class="text-xs text-[var(--muted-foreground)]">Orbs</div><div id="gw-arena-orbs" class="text-xs font-mono tabular-nums text-[var(--foreground)] mt-0.5 truncate">0 / 0</div></div>
        <div class="min-w-0"><div class="text-xs text-[var(--muted-foreground)]">Combo</div><div id="gw-arena-combo" class="text-xs font-mono tabular-nums text-[var(--foreground)] mt-0.5 truncate">0x</div></div>
        <div class="min-w-0"><div class="text-xs text-[var(--muted-foreground)]">Indexed Mesh</div><div id="gw-arena-mesh" class="text-xs font-mono tabular-nums text-[var(--foreground)] mt-0.5 truncate">0 v / 0 t</div></div>
        <div class="flex items-center justify-start sm:justify-end">
          <button type="button" id="gw-export-stl" class="text-xs px-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] cursor-pointer whitespace-nowrap">Export .STL</button>
        </div>
      </div>
    </div>

    <div id="gw-patchbay-bar" class="hidden">
      <div class="bg-[var(--card)] border border-[var(--border)] rounded-xl p-2.5 grid grid-cols-2 sm:grid-cols-4 gap-2" aria-live="polite">
        <div class="min-w-0"><div class="text-xs text-[var(--muted-foreground)]">Patch Bus Status</div><div id="gw-patch-status" class="text-xs font-mono tabular-nums text-[var(--foreground)] mt-0.5 truncate">Off</div></div>
        <div class="min-w-0"><div class="text-xs text-[var(--muted-foreground)]">Contact (Y-up)</div><div id="gw-patch-contact" class="text-xs font-mono tabular-nums text-[var(--foreground)] mt-0.5 truncate">—</div></div>
        <div class="min-w-0"><div class="text-xs text-[var(--muted-foreground)]">Penetration</div><div id="gw-patch-pen" class="text-xs font-mono tabular-nums text-[var(--warning)] mt-0.5 truncate">—</div></div>
        <div class="min-w-0"><div class="text-xs text-[var(--muted-foreground)]">Constraint Err</div><div id="gw-patch-cerr" class="text-xs font-mono tabular-nums text-[var(--foreground)] mt-0.5 truncate">—</div></div>
      </div>
    </div>

    <div id="gw-cad-bar" class="hidden">
      <div class="space-y-2">
        <div class="bg-[var(--card)] border border-[var(--border)] rounded-xl p-2.5 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2 items-center" aria-live="polite">
          <div class="min-w-0"><div class="text-xs text-[var(--muted-foreground)]">Progress (int)</div><div id="gw-cad-prog" class="text-xs font-mono tabular-nums text-[var(--foreground)] mt-0.5">—</div></div>
          <div class="min-w-0"><div class="text-xs text-[var(--muted-foreground)]">Angle</div><div id="gw-cad-angle" class="text-xs font-mono tabular-nums text-[var(--foreground)] mt-0.5">—</div></div>
          <div class="min-w-0"><div class="text-xs text-[var(--muted-foreground)]">Min Clearance</div><div id="gw-cad-clear" class="text-xs font-mono tabular-nums text-[var(--foreground)] mt-0.5">—</div></div>
          <div class="min-w-0"><div class="text-xs text-[var(--muted-foreground)]">Conflicts (/101)</div><div id="gw-cad-conflicts" class="text-xs font-mono tabular-nums text-[var(--foreground)] mt-0.5">—</div></div>
          <div class="min-w-0"><div class="text-xs text-[var(--muted-foreground)]">First Conflict</div><div id="gw-cad-first" class="text-xs font-mono tabular-nums text-[var(--foreground)] mt-0.5">—</div></div>
          <div class="flex flex-wrap items-center justify-start md:justify-end gap-1.5">
            <button type="button" id="gw-cad-export-stl" class="text-xs px-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] cursor-pointer whitespace-nowrap">Export .STL</button>
            <button type="button" id="gw-cad-forge-toggle" aria-pressed="false" aria-expanded="false" class="text-xs px-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] cursor-pointer whitespace-nowrap">CAD JSON Forge</button>
          </div>
        </div>
        <div class="bg-[var(--card)] border border-[var(--border)] rounded-xl p-2.5 space-y-1.5">
          <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--muted-foreground)]">
            <span>101-Sample Clearance Sweep Timeline (click any bar to scrub &amp; pause)</span>
            <span class="whitespace-nowrap">
              <span class="text-[var(--success)]">Clear</span> ·
              <span class="text-[var(--error)]">Conflict</span> ·
              <span class="text-[var(--warning)]">Active</span>
            </span>
          </div>
          <div class="overflow-x-auto py-1">
            <div id="gw-cad-timeline" role="group" aria-label="101-sample CAD conflict timeline"></div>
          </div>
        </div>
      </div>
    </div>

    <div id="gw-cad-drawer" class="hidden">
      <section class="bg-[var(--card)] border border-[var(--border)] rounded-xl p-3 space-y-2.5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <strong class="text-xs font-semibold text-[var(--foreground)]">CAD JSON Assembly Forge</strong>
          <div id="gw-cad-templates" class="flex flex-wrap items-center gap-1.5">
            <button type="button" data-cad-template="slide_hinge" class="text-xs px-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] cursor-pointer whitespace-nowrap">Linked Slide &amp; Hinge (JSON)</button>
            <button type="button" data-cad-template="four_bar_lift" class="text-xs px-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] cursor-pointer whitespace-nowrap">Four-Bar Parallel Lift (JSON)</button>
          </div>
        </div>
        <textarea id="gw-cad-json" spellcheck="false" aria-label="CAD workshop assembly JSON" class="w-full min-h-[168px] p-2.5 rounded-lg border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] font-mono text-xs leading-relaxed resize-y"></textarea>
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-1.5">
            <button type="button" id="gw-cad-apply" class="text-xs px-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] cursor-pointer whitespace-nowrap">Apply JSON</button>
            <button type="button" id="gw-cad-revert" class="text-xs px-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] cursor-pointer whitespace-nowrap">Revert Preset</button>
          </div>
          <span id="gw-cad-json-status" class="text-xs font-mono px-2.5 py-1 rounded-full border border-[var(--card-border)] bg-[var(--background)] text-[var(--muted-foreground)] whitespace-nowrap">Built-in preset active</span>
        </div>
      </section>
    </div>

    <div class="relative w-full h-[340px] sm:h-[420px] rounded-xl overflow-hidden border border-[var(--border)] bg-[var(--card)]">
      <canvas id="gw-canvas" aria-label="Interactive Blood Gateway v5 canvas. Drag or use WASD/Arrows, Space to jump, Shift to boost." class="w-full h-full block cursor-crosshair touch-none"></canvas>
    </div>

    <section id="gw-timetravel-bar" class="bg-[var(--card)] border border-[var(--border)] rounded-xl p-2 sm:px-3 sm:py-2 flex flex-wrap items-center justify-between gap-2 min-w-0" aria-label="Instant save-state time-travel scrubber">
      <div class="flex items-center gap-2 flex-1 min-w-[200px]">
        <span class="text-xs text-[var(--muted-foreground)] shrink-0">Time-Travel:</span>
        <input id="gw-tt-slider" type="range" min="0" max="0" step="1" value="0" aria-label="Snapshot scrubber" class="accent-[var(--primary)] w-full min-w-[120px]" />
      </div>
      <div class="flex flex-wrap items-center gap-1.5">
        <button type="button" id="gw-tt-back" class="text-xs px-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] cursor-pointer whitespace-nowrap">Rewind -10</button>
        <button type="button" id="gw-tt-fork" class="text-xs px-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] cursor-pointer whitespace-nowrap">Fork Branch Here</button>
        <span id="gw-tt-branch" class="text-xs font-mono px-2 py-1 rounded-full border border-[var(--card-border)] bg-[var(--background)] text-[var(--muted-foreground)] whitespace-nowrap">Main</span>
        <span id="gw-tt-status" class="text-xs font-mono px-2 py-1 rounded-full border border-[var(--card-border)] bg-[var(--background)] text-[var(--muted-foreground)] whitespace-nowrap">Snap 0/0</span>
      </div>
    </section>

    <section class="bg-[var(--card)] border border-[var(--border)] rounded-xl p-2.5 sm:px-3 space-y-2.5 min-w-0">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap items-center gap-1.5" role="group" aria-label="Cartridge mode">
          <button type="button" data-mode="0" aria-pressed="true" class="text-xs px-2.5 py-1 rounded-lg border border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-foreground)] cursor-pointer whitespace-nowrap transition">Mode 0</button>
          <button type="button" data-mode="1" aria-pressed="false" class="text-xs px-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] cursor-pointer whitespace-nowrap transition">Mode 1</button>
          <button type="button" data-mode="2" aria-pressed="false" class="text-xs px-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] cursor-pointer whitespace-nowrap transition">Mode 2</button>
        </div>
        <div class="flex flex-wrap items-center gap-1.5">
          <button type="button" id="gw-splash" class="text-xs px-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] cursor-pointer whitespace-nowrap">Pulse</button>
          <button type="button" id="gw-step" class="text-xs px-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] cursor-pointer whitespace-nowrap">Step +1</button>
          <button type="button" id="gw-pause" class="text-xs px-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] cursor-pointer whitespace-nowrap">Pause</button>
          <button type="button" id="gw-reset" class="text-xs px-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] cursor-pointer whitespace-nowrap">Reset</button>
          <button type="button" id="gw-loss" class="text-xs px-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] cursor-pointer whitespace-nowrap">Simulate Device Loss</button>
          <button type="button" id="gw-shader-toggle" aria-pressed="false" aria-expanded="false" class="text-xs px-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] cursor-pointer whitespace-nowrap">Shader Editor</button>
          <button type="button" id="gw-semantic-toggle" aria-pressed="false" aria-expanded="false" class="text-xs px-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] cursor-pointer whitespace-nowrap">Semantic JSON</button>
        </div>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-[var(--card-border)]">
        <label class="flex items-center justify-between gap-2 text-xs text-[var(--muted-foreground)] min-w-0">
          <span id="gw-unit-label" class="shrink-0">Units</span>
          <input id="gw-count" type="range" min="512" max="4096" step="256" value="2048" class="accent-[var(--primary)] w-full max-w-[160px]" />
          <span id="gw-count-out" class="font-mono tabular-nums text-[var(--foreground)] w-12 text-right shrink-0">2048</span>
        </label>
        <label class="flex items-center justify-between gap-2 text-xs text-[var(--muted-foreground)] min-w-0">
          <span id="gw-p0-label" class="shrink-0">Param 0</span>
          <input id="gw-gravity" type="range" min="-1" max="1" step="0.05" value="0.25" class="accent-[var(--primary)] w-full max-w-[160px]" />
          <span id="gw-gravity-out" class="font-mono tabular-nums text-[var(--foreground)] w-12 text-right shrink-0">0.25</span>
        </label>
        <label class="flex items-center justify-between gap-2 text-xs text-[var(--muted-foreground)] min-w-0">
          <span id="gw-p1-label" class="shrink-0">Param 1</span>
          <input id="gw-drag" type="range" min="0" max="4" step="0.05" value="1.15" class="accent-[var(--primary)] w-full max-w-[160px]" />
          <span id="gw-drag-out" class="font-mono tabular-nums text-[var(--foreground)] w-12 text-right shrink-0">1.15</span>
        </label>
      </div>
    </section>

    <section class="bg-[var(--card)] border border-[var(--border)] rounded-xl p-2.5 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5" aria-live="polite">
      <div class="min-w-0"><div class="text-xs text-[var(--muted-foreground)]">WASM Imports</div><div id="gw-imports" class="text-xs font-mono tabular-nums text-[var(--success)] mt-0.5 truncate">—</div></div>
      <div class="min-w-0"><div class="text-xs text-[var(--muted-foreground)]">Hot-Swaps</div><div id="gw-swaps" class="text-xs font-mono tabular-nums text-[var(--foreground)] mt-0.5 truncate">0</div></div>
      <div class="min-w-0"><div class="text-xs text-[var(--muted-foreground)]">cart_plan_frame</div><div id="gw-plan-us" class="text-xs font-mono tabular-nums text-[var(--foreground)] mt-0.5 truncate">—</div></div>
      <div class="min-w-0"><div class="text-xs text-[var(--muted-foreground)]">FPS</div><div id="gw-fps" class="text-xs font-mono tabular-nums text-[var(--foreground)] mt-0.5 truncate">—</div></div>
      <div class="min-w-0"><div class="text-xs text-[var(--muted-foreground)]">Upload / Frame</div><div id="gw-upload" class="text-xs font-mono tabular-nums text-[var(--foreground)] mt-0.5 truncate">—</div></div>
      <div class="min-w-0"><div class="text-xs text-[var(--muted-foreground)]">Ring Slot</div><div id="gw-ring" class="text-xs font-mono tabular-nums text-[var(--foreground)] mt-0.5 truncate">—</div></div>
      <div class="min-w-0"><div class="text-xs text-[var(--muted-foreground)]">In-Flight / Retired</div><div id="gw-fences" class="text-xs font-mono tabular-nums text-[var(--foreground)] mt-0.5 truncate">—</div></div>
      <div class="min-w-0"><div class="text-xs text-[var(--muted-foreground)]">Device Gen</div><div id="gw-devgen" class="text-xs font-mono tabular-nums text-[var(--foreground)] mt-0.5 truncate">1</div></div>
      <div class="min-w-0"><div class="text-xs text-[var(--muted-foreground)]">Compute Passes</div><div id="gw-passes" class="text-xs font-mono tabular-nums text-[var(--foreground)] mt-0.5 truncate">0</div></div>
      <div class="min-w-0"><div class="text-xs text-[var(--muted-foreground)]">Tick</div><div id="gw-ticks" class="text-xs font-mono tabular-nums text-[var(--foreground)] mt-0.5 truncate">0</div></div>
      <div class="col-span-2 min-w-0"><div class="text-xs text-[var(--muted-foreground)]">FNV-1a Hash</div><div id="gw-hash" class="text-xs font-mono tabular-nums text-[var(--foreground)] mt-0.5 truncate">—</div></div>
    </section>

    <div class="bg-[var(--card)] border border-[var(--border)] rounded-xl px-3 py-2 text-xs font-mono text-[var(--muted-foreground)] overflow-x-auto whitespace-nowrap">
      <strong class="text-[var(--foreground)] mr-1.5">Blood Cmd Tape:</strong><span id="gw-tape">—</span>
    </div>

    <div id="gw-lockstep-drawer" class="hidden">
      <section class="bg-[var(--card)] border border-[var(--border)] rounded-xl p-3 space-y-2.5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <strong class="text-xs font-semibold text-[var(--foreground)]">Lockstep 32-Byte Peer Mirror (Isolated 2nd WASM Instance)</strong>
          <div class="flex flex-wrap items-center gap-1.5">
            <span id="gw-ls-status" class="text-xs font-mono px-2 py-0.5 rounded-full border border-[var(--card-border)] bg-[var(--background)] text-[var(--muted-foreground)] whitespace-nowrap">Off</span>
            <span id="gw-ls-bw" class="text-xs font-mono px-2 py-0.5 rounded-full border border-[var(--card-border)] bg-[var(--background)] text-[var(--muted-foreground)] whitespace-nowrap">32 B/pkt · 0.0 KB/s · 0 pkts</span>
          </div>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5 items-start">
          <div class="space-y-2 min-w-0">
            <canvas id="gw-peer-canvas" width="320" height="180" aria-label="Lockstep Peer B isolated WASM mirror canvas" class="w-full max-w-[360px] aspect-video block rounded-lg border border-[var(--border)] bg-[var(--background)]"></canvas>
            <div id="gw-ls-hashes" class="text-xs font-mono px-2.5 py-1 rounded-full border border-[var(--card-border)] bg-[var(--background)] text-[var(--muted-foreground)] break-words">A: — · B: —</div>
            <div class="flex flex-wrap items-center gap-2">
              <label class="inline-flex items-center gap-1.5 text-xs text-[var(--muted-foreground)] cursor-pointer">
                <input id="gw-ls-jitter" type="checkbox" class="accent-[var(--primary)]" />
                3-tick jitter delay queue
              </label>
              <button type="button" id="gw-ls-bcast" aria-pressed="false" class="text-xs px-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] cursor-pointer whitespace-nowrap">BroadcastChannel: Off</button>
            </div>
          </div>
          <div class="space-y-2 min-w-0">
            <div class="rounded-lg border border-[var(--border)] bg-[var(--background)] p-2 space-y-1.5">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <span class="text-xs text-[var(--muted-foreground)]">Cloudflare Durable Object Live Room (WebSocket 32B Relay)</span>
                <span id="gw-room-status" class="text-xs font-mono px-2 py-0.5 rounded-full border border-[var(--card-border)] bg-[var(--card)] text-[var(--muted-foreground)] whitespace-nowrap">Offline</span>
              </div>
              <div class="flex flex-wrap items-center gap-1.5">
                <input id="gw-room-url" type="url" value="${RELAY_DEFAULT_URL}" aria-label="Relay worker URL" class="flex-1 min-w-[180px] text-xs font-mono px-2 py-1 rounded-lg border border-[var(--border)] bg-[var(--card)] text-[var(--foreground)]" />
                <input id="gw-room-code" type="text" placeholder="ROOM42" aria-label="Room code" class="w-28 text-xs font-mono uppercase px-2 py-1 rounded-lg border border-[var(--border)] bg-[var(--card)] text-[var(--foreground)]" />
              </div>
              <div class="flex flex-wrap items-center gap-1.5">
                <button type="button" id="gw-room-connect" class="text-xs px-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--card)] text-[var(--foreground)] cursor-pointer whitespace-nowrap">Join Room</button>
                <button type="button" id="gw-room-share" class="text-xs px-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--card)] text-[var(--foreground)] cursor-pointer whitespace-nowrap">Copy Room Link</button>
                <button type="button" id="gw-room-spectate" aria-pressed="false" class="text-xs px-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--card)] text-[var(--foreground)] cursor-pointer whitespace-nowrap">Spectate: Off</button>
              </div>
            </div>
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="text-xs text-[var(--muted-foreground)]">Serverless WebRTC DataChannel (manual SDP exchange)</span>
              <span id="gw-rtc-status" class="text-xs font-mono px-2 py-0.5 rounded-full border border-[var(--card-border)] bg-[var(--background)] text-[var(--muted-foreground)] whitespace-nowrap">Idle</span>
            </div>
            <div class="flex flex-wrap items-center gap-1.5">
              <button type="button" id="gw-rtc-offer" class="text-xs px-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] cursor-pointer whitespace-nowrap">Create Offer</button>
              <button type="button" id="gw-rtc-answer" class="text-xs px-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] cursor-pointer whitespace-nowrap">Accept Offer → Answer</button>
              <button type="button" id="gw-rtc-apply" class="text-xs px-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] cursor-pointer whitespace-nowrap">Apply Answer</button>
            </div>
            <textarea id="gw-rtc-sdp" spellcheck="false" placeholder="Base64url SDP Offer / Answer appears here for copy-paste serverless WebRTC sync…" aria-label="WebRTC SDP Offer or Answer" class="w-full min-h-[76px] p-2 rounded-lg border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] font-mono text-xs leading-relaxed resize-y"></textarea>
          </div>
        </div>
      </section>
    </div>

    <div id="gw-shader-drawer" class="hidden">
      <section class="bg-[var(--card)] border border-[var(--border)] rounded-xl p-3 space-y-2.5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <strong class="text-xs font-semibold text-[var(--foreground)]">Live WGSL / GLSL / Compute Shader Editor &amp; Hot-Swap</strong>
          <span id="gw-shader-status" class="text-xs font-mono px-2 py-0.5 rounded-full border border-[var(--card-border)] bg-[var(--background)] text-[var(--muted-foreground)] whitespace-nowrap">Ready</span>
        </div>
        <div class="flex flex-wrap items-center gap-1.5">
          <button type="button" id="gw-shader-compile" class="text-xs px-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] cursor-pointer whitespace-nowrap">Compile &amp; Hot-Swap</button>
          <button type="button" id="gw-shader-reset" class="text-xs px-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] cursor-pointer whitespace-nowrap">Reset to WASM Source</button>
          <button type="button" id="gw-shader-fx-crt" class="text-xs px-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] cursor-pointer whitespace-nowrap">Inject CRT + Pulse FX</button>
          <button type="button" id="gw-shader-fx-invert" class="text-xs px-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] cursor-pointer whitespace-nowrap">Inject Neon Invert FX</button>
          <span class="text-xs text-[var(--muted-foreground)]">Read via cart_shader_wgsl(100) / cart_shader_glsl(100) / cart_compute_wgsl(101); keeps last working pipeline on syntax error</span>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          <div class="space-y-1.5 min-w-0">
            <div class="flex items-center justify-between gap-2">
              <span class="text-xs text-[var(--muted-foreground)]">WGSL (WebGPU)</span>
              <span id="gw-shader-wgsl-size" class="text-xs font-mono px-2 py-0.5 rounded-full border border-[var(--card-border)] bg-[var(--background)] text-[var(--foreground)]">0 B</span>
            </div>
            <textarea id="gw-shader-wgsl" spellcheck="false" aria-label="Live WGSL fragment shader source" class="w-full min-h-[210px] p-2.5 rounded-lg border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] font-mono text-xs leading-relaxed resize-y"></textarea>
          </div>
          <div class="space-y-1.5 min-w-0">
            <div class="flex items-center justify-between gap-2">
              <span class="text-xs text-[var(--muted-foreground)]">GLSL ES 3.00 (WebGL2)</span>
              <span id="gw-shader-glsl-size" class="text-xs font-mono px-2 py-0.5 rounded-full border border-[var(--card-border)] bg-[var(--background)] text-[var(--foreground)]">0 B</span>
            </div>
            <textarea id="gw-shader-glsl" spellcheck="false" aria-label="Live GLSL ES 3.00 fragment shader source" class="w-full min-h-[210px] p-2.5 rounded-lg border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] font-mono text-xs leading-relaxed resize-y"></textarea>
          </div>
          <div class="space-y-1.5 min-w-0">
            <div class="flex items-center justify-between gap-2">
              <span class="text-xs text-[var(--muted-foreground)]">Compute WGSL (PIPE_CUSTOM_COMPUTE=101)</span>
              <span id="gw-shader-compute-size" class="text-xs font-mono px-2 py-0.5 rounded-full border border-[var(--card-border)] bg-[var(--background)] text-[var(--foreground)]">0 B</span>
            </div>
            <textarea id="gw-shader-compute" spellcheck="false" aria-label="Live custom WebGPU compute shader source" class="w-full min-h-[210px] p-2.5 rounded-lg border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] font-mono text-xs leading-relaxed resize-y"></textarea>
          </div>
        </div>
      </section>
    </div>

    <div id="gw-semantic-drawer" class="hidden">
      <section class="bg-[var(--card)] border border-[var(--border)] rounded-xl p-3 space-y-2.5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <strong class="text-xs font-semibold text-[var(--foreground)]">Semantic / A11y / AI Scene Tree (schema_version: 5)</strong>
          <button type="button" id="gw-semantic-copy" class="text-xs px-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] cursor-pointer whitespace-nowrap">Copy JSON</button>
        </div>
        <pre id="gw-semantic-json" class="m-0 p-2.5 rounded-lg border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] font-mono text-xs leading-relaxed max-h-72 overflow-auto whitespace-pre-wrap break-words">—</pre>
      </section>
    </div>

    <div id="gw-live-announce" class="sr-only" aria-live="polite"></div>
  </div>
  <script type="module">
${hostSrc.trimEnd()}

const __GW5_PAYLOADS__ = ${PLACEHOLDER};
startGatewayV5({
  builtinCarts: __GW5_PAYLOADS__.builtinCarts,
  fusedPatchbay: __GW5_PAYLOADS__.fusedPatchbay,
}).catch((err) => {
  const el = document.getElementById('gw-error');
  if (el) {
    el.textContent = err?.message || String(err);
    el.classList.remove('hidden');
  }
});
  </script>
</body>
</html>
`;
}

function extractModuleScript(html) {
  const startTag = '<script type="module">';
  const endTag = '</script>';
  const start = html.indexOf(startTag);
  assert(start >= 0, 'missing <script type="module"> tag');
  const codeStart = start + startTag.length;
  const end = html.indexOf(endTag, codeStart);
  assert(end > codeStart, 'missing closing </script> tag');
  return html.slice(codeStart, end);
}

function checkModuleSyntax(jsCode, label) {
  execFileSync(process.execPath, ['--input-type=module', '--check'], {
    input: jsCode,
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  console.log(`OK module syntax check (${label}): ${jsCode.length} chars`);
}

function checkCommonDomContract(html, hostSrc, label) {
  const htmlMarkup = html.replace(/<script type="module">[\s\S]*<\/script>/, '');
  assert(htmlMarkup.includes('<link rel="icon" href="data:," />'), `${label}: missing favicon data URI`);

  // Verify ALL DOM IDs referenced by web/gateway_v5.js exist in HTML markup.
  const hostIds = [...new Set([...hostSrc.matchAll(/getElementById\(['"]([^'"]+)['"]\)/g)].map((m) => m[1]))].sort();
  assert(hostIds.length >= 108, `${label}: expected >= 108 DOM IDs in web/gateway_v5.js, found ${hostIds.length}`);
  const missingIds = hostIds.filter((id) => !new RegExp(`\\bid="${id}"`).test(htmlMarkup));
  assert(missingIds.length === 0, `${label}: missing DOM IDs: ${missingIds.join(', ')}`);

  // Verify required interactive element types & default attributes.
  assert(/<textarea\b[^>]*id="gw-shader-wgsl"/.test(htmlMarkup), `${label}: #gw-shader-wgsl must be <textarea>`);
  assert(/<textarea\b[^>]*id="gw-shader-glsl"/.test(htmlMarkup), `${label}: #gw-shader-glsl must be <textarea>`);
  assert(/<textarea\b[^>]*id="gw-shader-compute"/.test(htmlMarkup), `${label}: #gw-shader-compute must be <textarea>`);
  assert(/<textarea\b[^>]*id="gw-cad-json"/.test(htmlMarkup), `${label}: #gw-cad-json must be <textarea>`);
  assert(/<textarea\b[^>]*id="gw-rtc-sdp"/.test(htmlMarkup), `${label}: #gw-rtc-sdp must be <textarea>`);
  assert(/<canvas\b[^>]*id="gw-canvas"/.test(htmlMarkup), `${label}: #gw-canvas must be <canvas>`);
  assert(/<canvas\b[^>]*id="gw-peer-canvas"/.test(htmlMarkup), `${label}: #gw-peer-canvas must be <canvas>`);
  assert(/<input\b[^>]*id="gw-ls-jitter"[^>]*type="checkbox"/.test(htmlMarkup), `${label}: #gw-ls-jitter must be checkbox input`);
  assert(/<input\b[^>]*id="gw-room-url"[^>]*type="url"[^>]*value="https:\/\/blood-gateway-relay\.winkky\.workers\.dev"/.test(htmlMarkup), `${label}: #gw-room-url must be url input with relay default`);
  assert(/<input\b[^>]*id="gw-room-code"[^>]*type="text"[^>]*placeholder="ROOM42"/.test(htmlMarkup), `${label}: #gw-room-code must be text input with placeholder ROOM42`);

  // Data attributes.
  for (const cartId of REQUIRED_CART_ATTRS) {
    assert(htmlMarkup.includes(`data-cart="${cartId}"`), `${label}: missing data-cart="${cartId}"`);
  }
  for (const modeId of REQUIRED_MODE_ATTRS) {
    assert(htmlMarkup.includes(`data-mode="${modeId}"`), `${label}: missing data-mode="${modeId}"`);
  }
  for (const tplId of REQUIRED_CAD_TPL_ATTRS) {
    assert(htmlMarkup.includes(`data-cad-template="${tplId}"`), `${label}: missing data-cad-template="${tplId}"`);
  }

  // Accessibility checks.
  assert(/id="gw-error"[^>]*role="alert"/.test(htmlMarkup), `${label}: #gw-error missing role="alert"`);
  assert(/id="gw-live-announce"[^>]*aria-live="polite"/.test(htmlMarkup), `${label}: #gw-live-announce missing aria-live="polite"`);

  return { hostIds, htmlMarkup };
}

function checkTemplateCompliance(html, hostSrc, expectPlaceholder) {
  assert(html.includes(TAILWIND_CDN), 'missing gstatic Tailwind CDN script');
  const { hostIds, htmlMarkup } = checkCommonDomContract(html, hostSrc, 'template');

  assert(!/:root\s*\{/.test(htmlMarkup), 'forbidden :root color override detected');
  assert(!/--vscode-/.test(htmlMarkup), 'forbidden --vscode-* token detected');
  assert(!/--app-/.test(htmlMarkup), 'forbidden --app-* token detected');
  assert(!/#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b/.test(htmlMarkup), 'forbidden hardcoded hex color in template markup/CSS');
  for (const forbidden of [
    'bg-slate-', 'bg-zinc-', 'bg-gray-', 'bg-neutral-', 'bg-stone-',
    'bg-red-', 'bg-blue-', 'bg-green-', 'bg-emerald-', 'bg-amber-',
    'text-white', 'text-black', 'h-screen', 'min-h-screen', '100vh',
    'text-[10px]', 'text-[11px]',
  ]) {
    assert(!htmlMarkup.includes(forbidden), `forbidden Tailwind class/unit "${forbidden}" in template`);
  }

  assert(/button\[aria-pressed="true"\]/.test(htmlMarkup), 'template missing button[aria-pressed="true"] rule');
  assert(htmlMarkup.includes('h-[340px] sm:h-[420px]'), 'template missing explicit h-[340px] sm:h-[420px] canvas container');

  const moduleCode = extractModuleScript(html);
  if (expectPlaceholder) {
    assert(moduleCode.includes(PLACEHOLDER), `missing placeholder ${PLACEHOLDER}`);
    const dummyCode = moduleCode.replace(PLACEHOLDER, () => '({ builtinCarts: [], fusedPatchbay: null })');
    checkModuleSyntax(dummyCode, 'template');
  } else {
    assert(!moduleCode.includes(PLACEHOLDER), `unreplaced placeholder ${PLACEHOLDER} remains in target`);
    checkModuleSyntax(moduleCode, 'packed artifact');
  }

  console.log(`OK generative_ui compliance: ${hostIds.length}/${hostIds.length} DOM IDs, all data-* attrs, semantic vars only`);
}

function verifySplicedPayloads(html, expectedHashes, label) {
  const moduleCode = extractModuleScript(html);
  const match = moduleCode.match(/const __GW5_PAYLOADS__ = (\{[\s\S]*?\});\nstartGatewayV5\(/);
  assert(match, `${label}: could not locate spliced __GW5_PAYLOADS__ JSON literal`);
  const parsed = JSON.parse(match[1]);
  assert(Array.isArray(parsed.builtinCarts) && parsed.builtinCarts.length === 6, `${label}: expected 6 builtinCarts`);
  assert(parsed.fusedPatchbay && typeof parsed.fusedPatchbay.base64 === 'string', `${label}: missing fusedPatchbay`);

  for (const entry of parsed.builtinCarts) {
    const exp = expectedHashes.get(entry.id);
    assert(exp, `${label}: unexpected cartridge id "${entry.id}"`);
    const decoded = Buffer.from(entry.base64, 'base64');
    assert(decoded.length === exp.len && sha256(decoded) === exp.sha256, `${label}: SHA-256 mismatch for ${entry.id}`);
    const mod = new WebAssembly.Module(decoded);
    assert(WebAssembly.Module.imports(mod).length === 0, `${label}: packed ${entry.id} has imports`);
    console.log(`OK packed payload ${entry.id.padEnd(15)} raw=${decoded.length}B gz=${entry.gzipBytes}B sha256=${exp.sha256.slice(0, 12)}...`);
  }

  const fExp = expectedHashes.get('fusedPatchbay');
  const fDecoded = Buffer.from(parsed.fusedPatchbay.base64, 'base64');
  assert(fDecoded.length === fExp.len && sha256(fDecoded) === fExp.sha256, `${label}: SHA-256 mismatch for fusedPatchbay`);
  const fMod = new WebAssembly.Module(fDecoded);
  assert(WebAssembly.Module.imports(fMod).length === 0, `${label}: packed fusedPatchbay has imports`);
  const fExpNames = new Set(WebAssembly.Module.exports(fMod).map((e) => e.name));
  assert(fExpNames.has('cad_memory') && fExpNames.has('part_memory'), `${label}: packed fusedPatchbay missing 2 memories`);
  console.log(`OK packed payload ${'fusedPatchbay'.padEnd(15)} raw=${fDecoded.length}B gz=${parsed.fusedPatchbay.gzipBytes}B sha256=${fExp.sha256.slice(0, 12)}...`);
}

function checkPagesCompliance(html, hostSrc, expectedHashes) {
  const { hostIds, htmlMarkup } = checkCommonDomContract(html, hostSrc, 'pages');
  assert(!/<script\b[^>]*\bsrc=/i.test(htmlMarkup), 'pages: forbidden external <script src=...> detected');
  assert(!/tailwindcss/i.test(htmlMarkup), 'pages: forbidden tailwindcss reference detected');
  assert(/id="gw-theme-btn"/.test(htmlMarkup), 'pages: missing #gw-theme-btn toggle');
  assert(htmlMarkup.includes('https://github.com/wink-/blood-gateway'), 'pages: missing GitHub repo link');
  assert(!html.includes(PLACEHOLDER), 'pages: unreplaced placeholder remains');

  const moduleCode = extractModuleScript(html);
  checkModuleSyntax(moduleCode, 'pages');
  verifySplicedPayloads(html, expectedHashes, 'pages');

  console.log(`OK pages compliance: 0 external scripts, ${hostIds.length}/${hostIds.length} DOM IDs, all 7 WASM payloads SHA-256 verified`);
}

const args = process.argv.slice(2);
const hostSrc = readFileSync(HOST_JS_PATH, 'utf8');

if (args.includes('--build-web')) {
  const html = buildStandaloneHtml(hostSrc, 'web', null);
  mkdirSync(dirname(WEB_INDEX_PATH), { recursive: true });
  writeFileSync(WEB_INDEX_PATH, html, 'utf8');
  const { hostIds } = checkCommonDomContract(html, hostSrc, 'web');
  console.log(`OK wrote web dev shell: ${WEB_INDEX_PATH} (${Buffer.byteLength(html, 'utf8')} B, ${hostIds.length}/${hostIds.length} DOM IDs)`);
} else if (args.includes('--build-pages')) {
  const { bundle, expectedHashes } = buildPayloadBundle();
  const payloadJson = JSON.stringify(bundle);
  const html = buildStandaloneHtml(hostSrc, 'pages', payloadJson);
  mkdirSync(dirname(PAGES_PATH), { recursive: true });
  writeFileSync(PAGES_PATH, html, 'utf8');
  checkPagesCompliance(html, hostSrc, expectedHashes);
  const rawBytes = Buffer.byteLength(html, 'utf8');
  const gzBytes = gzipSync(Buffer.from(html, 'utf8'), { level: 9 }).length;
  console.log(`OK wrote GitHub Pages build: ${PAGES_PATH} (${rawBytes} B raw, ${gzBytes} B gzip-9)`);
} else if (args.includes('--check-pages')) {
  const { expectedHashes } = buildPayloadBundle();
  const html = readFileSync(PAGES_PATH, 'utf8');
  checkPagesCompliance(html, hostSrc, expectedHashes);
  const rawBytes = Buffer.byteLength(html, 'utf8');
  const gzBytes = gzipSync(Buffer.from(html, 'utf8'), { level: 9 }).length;
  console.log(`OK pages ready: ${PAGES_PATH} (${rawBytes} B raw, ${gzBytes} B gzip-9)`);
} else if (args.includes('--build-template')) {
  const html = buildTemplateHtml(hostSrc);
  mkdirSync(dirname(TEMPLATE_PATH), { recursive: true });
  writeFileSync(TEMPLATE_PATH, html, 'utf8');
  console.log(`Wrote template: ${TEMPLATE_PATH} (${Buffer.byteLength(html, 'utf8')} B)`);
  checkTemplateCompliance(html, hostSrc, true);
} else if (args.includes('--check-template')) {
  const html = readFileSync(TEMPLATE_PATH, 'utf8');
  checkTemplateCompliance(html, hostSrc, true);
  console.log(`OK template ready: ${TEMPLATE_PATH} (${Buffer.byteLength(html, 'utf8')} B)`);
} else if (args.includes('--target')) {
  const idx = args.indexOf('--target');
  const targetPath = args[idx + 1];
  assert(targetPath, '--target requires a file path');
  const absTarget = resolve(targetPath);
  const srcHtml = readFileSync(absTarget, 'utf8');
  assert(srcHtml.includes(PLACEHOLDER), `target ${absTarget} missing placeholder ${PLACEHOLDER}`);

  const { bundle, expectedHashes } = buildPayloadBundle();
  const jsonLiteral = JSON.stringify(bundle);
  const packedHtml = srcHtml.replace(PLACEHOLDER, () => jsonLiteral);
  writeFileSync(absTarget, packedHtml, 'utf8');
  checkTemplateCompliance(packedHtml, hostSrc, false);
  verifySplicedPayloads(packedHtml, expectedHashes, 'target');

  const finalBytes = Buffer.byteLength(packedHtml, 'utf8');
  const finalGz = gzipSync(Buffer.from(packedHtml, 'utf8'), { level: 9 }).length;
  console.log(`OK packed artifact: ${absTarget} (${finalBytes} B raw, ${finalGz} B gzip-9)`);
} else {
  console.error('Usage: node scripts/pack_artifact.mjs --build-web | --build-pages | --check-pages | --build-template | --check-template | --target <artifact.html>');
  process.exit(2);
}
