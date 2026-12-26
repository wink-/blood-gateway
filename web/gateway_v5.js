// Gateway v5 browser host: generic hot-swappable Blood WASM cartridge executor.
// Supports ABI v2, v3 & v4 cartridges (Particle Field, 3D SDF Raymarcher, Wave PDE Terrain,
// CAD Motion Lab, Shader Forge w/ Custom WebGPU Compute, Marble Arena w/ Indexed 3D Mesh +
// Keyboard + Audio + STL Export, or user-uploaded custom .wasm cartridges), live editable
// WGSL/GLSL/Compute shader hot-swap with last-good-pipeline preservation, instant save-state
// time-travel scrubber & branch forking, 32-byte lockstep peer mirror (isolated 2nd WASM
// instance + BroadcastChannel + serverless WebRTC DataChannel + Cloudflare DO Live Room WS),
// modular CAD->Sparks Patchbay, CAD JSON Assembly Forge + 101-sample clickable timeline,
// Semantic/A11y/AI scene tree, and compressed URL #gw5= state sharing (#gw4=/#gw3= compat).

const ABI_MAGIC_V2 = 0x47575632;
const ABI_VERSION_V2 = 2;
const ABI_MAGIC_V3 = 0x47575633;
const ABI_VERSION_V3 = 3;
const ABI_MAGIC_V4 = 0x47575634;
const ABI_VERSION_V4 = 4;

const MAX_GPU_ENTITIES = 65536;
const MAX_CPU_ENTITIES = 4096;
const INST_STRIDE = 8;
const UNIFORM_LEN = 24;
const UNIFORM_BYTES = UNIFORM_LEN * 4;
const RING_SLOTS = 3;
const RING_SLOT_ALIGN = 256;
const RING_BUF_BYTES = RING_SLOTS * RING_SLOT_ALIGN;
const MAX_AUX_BYTES = 65536; // 64*64*4 floats (16,384 floats)
const MESH_VERT_STRIDE_FLOATS = 9; // [px, py, pz, nx, ny, nz, r, g, b]
const MESH_VERT_STRIDE_BYTES = MESH_VERT_STRIDE_FLOATS * 4; // 36 B/vert
const MESH_MAX_VERT_FLOATS = 16384; // 1820 verts max, 65536 B
const MESH_MAX_VERT_BYTES = MESH_MAX_VERT_FLOATS * 4;
const MESH_INDEX_BYTE_OFF = 65536; // float index 16384
const MESH_MAX_INDICES = 6144; // 24576 B
const MESH_MAX_INDEX_BYTES = MESH_MAX_INDICES * 4;
const CUSTOM_STORAGE_BYTES = 65536; // 4096 vec4f
const ARENA_BUS_OFF = 24000;
const SND_BUMP = 1;
const SND_ORB = 2;
const SND_JUMP = 4;
const SND_FALL = 8;
const SND_STAGE_CLEAR = 16;
const CMD_HDR_LEN = 8;
const CMD_STRIDE = 8;
const GRID_CELLS = 256;
const SEMANTIC_BUF_BYTES = 4096;
const CUSTOM_AUX_FLOATS = 64; // 16 vec4s = 256 B
const CAD_PATCH_BUS_OFFSET = 192; // auxF[192..207]
const CAD_CONFLICT_MASK_OFFSET = 200; // 4 u32 words = 128 bits (101 samples)
const CAD_PROGRESS_MAX = 27000;
const CAD_SWEEP_SAMPLES = 101;
const CAD_SWEEP_STEP = 270;
const CAD_OVERLAY_CPU_CAP = 512;
const CAD_OVERLAY_GPU_CAP = 4096;
const CLANK_THROTTLE_MS = 160;
const HASH_PREFIX = '#gw5=';
const LEGACY_HASH_PREFIX_V4 = '#gw4=';
const LEGACY_HASH_PREFIX_V3 = '#gw3=';
const MAX_SNAPS = 120;
const MAX_SNAP_BYTES = 12 * 1024 * 1024;
const LOCKSTEP_MAGIC = 0x4757;
const LOCKSTEP_PACKET_BYTES = 32;
const LOCKSTEP_JITTER_TICKS = 3;
const LOCKSTEP_CHANNEL_NAME = 'blood-gateway-v5';
const DEFAULT_RELAY_URL = 'https://blood-gateway-relay.winkky.workers.dev';
const ROOM_CODE_RE = /^[A-Z0-9_-]{3,24}$/;
const CUSTOM_GLSL_CACHE_LIMIT = 12;

const CMD_BEGIN_FRAME = 1;
const CMD_UPLOAD_BUFFER = 2;
const CMD_DISPATCH_COMPUTE = 3;
const CMD_BEGIN_RENDER_PASS = 4;
const CMD_DRAW_INSTANCED = 5;
const CMD_END_RENDER_PASS = 6;
const CMD_SUBMIT_FENCE = 7;
const CMD_RETIRE_RESOURCE = 8;
const CMD_DRAW_FULLSCREEN = 9;
const CMD_DRAW_INDEXED = 10;

const BUF_UNIFORM_RING = 1;
const BUF_SIM_A = 2;
const BUF_SIM_B = 3;
const BUF_INST_CPU = 4;
const BUF_SCENE_AUX = 5;
const BUF_MESH_VERTS = 6;
const BUF_MESH_INDICES = 7;
const BUF_CUSTOM_STORAGE_A = 8;
const BUF_CUSTOM_STORAGE_B = 9;

const SRC_UNIFORMS = 1;
const SRC_AUX = 2;

const PIPE_GRID_CLEAR = 1;
const PIPE_GRID_BIN = 2;
const PIPE_SIM_STEP = 3;
const PIPE_RENDER_GPU_DARK = 10;
const PIPE_RENDER_GPU_LIGHT = 11;
const PIPE_RENDER_CPU = 20;
const PIPE_RENDER_SDF = 30;
const PIPE_RENDER_WAVE_MESH = 40;
const PIPE_RENDER_CAD_RIG = 50;
const PIPE_RENDER_INDEXED_MESH = 60;
const PIPE_RENDER_CUSTOM_FS = 100;
const PIPE_CUSTOM_COMPUTE = 101;

export const CART_KIND_PARTICLES = 1;
export const CART_KIND_SDF = 2;
export const CART_KIND_WAVE_MESH = 3;
export const CART_KIND_CAD_RIG = 4;
export const CART_KIND_CUSTOM_SHADER = 5;
export const CART_KIND_INDEXED_MESH = 6;

export const CAP_GPU_COMPUTE = 1;
export const CAP_CPU_FALLBACK = 2;
export const CAP_INTERACTIVE_DRAG = 4;
export const CAP_CUSTOM_SHADER = 8;
export const CAP_SEMANTIC_TREE = 16;
export const CAP_PATCH_PRODUCER = 32;
export const CAP_PATCH_CONSUMER = 64;
export const CAP_DYNAMIC_ASSEMBLY = 128;
export const CAP_CUSTOM_COMPUTE = 256;
export const CAP_INDEXED_MESH = 512;
export const CAP_AUDIO_BUS = 1024;
export const CAP_KEYBOARD_INPUT = 2048;

export const INPUT_PTR_DOWN = 1;
export const INPUT_KEY_UP = 2;
export const INPUT_KEY_DOWN = 4;
export const INPUT_KEY_LEFT = 8;
export const INPUT_KEY_RIGHT = 16;
export const INPUT_KEY_JUMP = 32;
export const INPUT_KEY_BOOST = 64;

const BUF_NAMES = {
  1: 'UNIFORM_RING',
  2: 'SIM_A',
  3: 'SIM_B',
  4: 'INST_CPU',
  5: 'SCENE_AUX',
  6: 'MESH_VERTS',
  7: 'MESH_INDICES',
  8: 'CUSTOM_STORAGE_A',
  9: 'CUSTOM_STORAGE_B',
};
const PIPE_NAMES = {
  1: 'GRID_CLEAR',
  2: 'GRID_BIN',
  3: 'SIM_STEP',
  10: 'RENDER_GPU_DARK',
  11: 'RENDER_GPU_LIGHT',
  20: 'RENDER_CPU',
  30: 'RENDER_SDF',
  40: 'RENDER_WAVE_MESH',
  50: 'RENDER_CAD_RIG',
  60: 'RENDER_INDEXED_MESH',
  100: 'RENDER_CUSTOM_FS',
  101: 'CUSTOM_COMPUTE',
};

const REQUIRED_EXPORTS = [
  'memory', 'blood_alloc', 'blood_free',
  'cart_ctrl_len', 'cart_cmd_capacity', 'cart_desc', 'cart_meta_json',
  'cart_init', 'cart_action', 'cart_retire_fence', 'cart_device_lost', 'cart_plan_frame',
];

const OPTIONAL_EXPORTS = [
  '__wasm_call_ctors',
  'cart_semantic_json',
  'cart_shader_wgsl',
  'cart_shader_glsl',
  'cart_compute_wgsl',
  'cart_load_assembly',
];

// ---------------------------------------------------------------------------
// Authentic cad-workshop JSON assembly templates
// ---------------------------------------------------------------------------
export const CAD_TEMPLATES = {
  slide_hinge: {
    name: 'Linked Slide & Hinge',
    floor: 0,
    joints: [
      { name: 'carriage', type: 'slider', parent: 'ground', travel: [200, 0, 0] },
      { name: 'leaf', type: 'hinge', parent: 'carriage', pivot: [0, 0, 20], degrees: 90, start_deg: 0 },
    ],
    parts: [
      { name: 'base', joint: 'ground', center: [50, 0, 10], size: [100, 60, 20], role: 'frame', mat_hint: 0 },
      { name: 'panel', joint: 'leaf', center: [70, 0, 25], size: [140, 40, 10], role: 'body', mat_hint: 1 },
    ],
    constraints: [],
  },
  four_bar_lift: {
    name: 'Four-Bar Parallel Lift',
    floor: 0,
    joints: [
      { name: 'arm', type: 'hinge', parent: 'ground', pivot: [-40, 0, 0], degrees: 75, start_deg: 0 },
      { name: 'tray', type: 'parallel', parent: 'ground', pivot: [-40, 0, 0], degrees: 75, follower: [40, 0, 0] },
    ],
    parts: [
      { name: 'arm_link', joint: 'arm', center: [0, 0, 10], size: [80, 16, 12], role: 'body', mat_hint: 1 },
      { name: 'lift_tray', joint: 'tray', center: [40, 0, 24], size: [70, 50, 10], role: 'body', mat_hint: 2 },
      { name: 'prop_post', joint: 'ground', center: [35, 0, 56], size: [20, 26, 22], role: 'prop', mat_hint: 3 },
    ],
    constraints: [
      { joint_a: 'arm', joint_b: 'tray', point: [40, 0, 0], tol_mm: 2.0 },
    ],
  },
};

// ---------------------------------------------------------------------------
// CAD Workshop JSON -> Locked Float32 Descriptor Compiler
// ---------------------------------------------------------------------------
function toFiniteNumber(val, fallback, label) {
  if (val === undefined || val === null) {
    if (fallback !== undefined) return fallback;
    throw new Error(`Missing numeric field: ${label}`);
  }
  const n = Number(val);
  if (!Number.isFinite(n)) throw new Error(`Invalid non-finite number for ${label}`);
  return n;
}

function toVec3(val, fallback, label) {
  if (val === undefined || val === null) {
    if (fallback !== undefined) return fallback;
    throw new Error(`Missing 3-element vector: ${label}`);
  }
  if (!Array.isArray(val) || val.length < 3) {
    throw new Error(`Expected [x, y, z] array for ${label}`);
  }
  return [
    toFiniteNumber(val[0], undefined, `${label}[0]`),
    toFiniteNumber(val[1], undefined, `${label}[1]`),
    toFiniteNumber(val[2], undefined, `${label}[2]`),
  ];
}

function parseJointType(raw, idx) {
  if (typeof raw === 'number') {
    if (raw === 0 || raw === 1 || raw === 2 || raw === 3) return raw;
    throw new Error(`Joint[${idx}] invalid numeric type "${raw}" (expected 0..3)`);
  }
  const s = String(raw || '').toLowerCase();
  if (s === 'fixed') return 0;
  if (s === 'slider') return 1;
  if (s === 'hinge') return 2;
  if (s === 'parallel') return 3;
  throw new Error(`Joint[${idx}] unsupported type "${raw}" (expected fixed|slider|hinge|parallel)`);
}

function parseRole(raw, idx) {
  if (raw === undefined || raw === null) return 0;
  if (typeof raw === 'number') {
    if (raw === 0 || raw === 1 || raw === 2) return raw;
    throw new Error(`Part[${idx}] invalid numeric role "${raw}" (expected 0..2)`);
  }
  const s = String(raw).toLowerCase();
  if (s === 'body') return 0;
  if (s === 'prop') return 1;
  if (s === 'frame') return 2;
  throw new Error(`Part[${idx}] unsupported role "${raw}" (expected body|prop|frame)`);
}

/**
 * Compiles a cad-workshop JSON assembly object into the locked Gateway v3
 * Float32Array descriptor layout consumed by `cart_load_assembly`.
 *
 * Layout:
 * - Header (8): [3001.0, jointCount, partCount, constraintCount, floor_mm, 0, 0, 0]
 * - Joints (J*8): [jtype, parent_idx, p0, p1, p2, p3, p4, p5]
 * - Parts (P*10): [joint_idx, cx, cy, cz, sx, sy, sz, role, mat_hint, 0]
 * - Constraints (C*6): [joint_a, joint_b, px, py, pz, tol_mm]
 */
export function compileCadWorkshopJsonToF32(obj) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    throw new Error('Assembly JSON must be an object');
  }
  const joints = Array.isArray(obj.joints) ? obj.joints : [];
  const parts = Array.isArray(obj.parts) ? obj.parts : [];
  const constraints = Array.isArray(obj.constraints) ? obj.constraints : [];

  if (joints.length > 16) {
    throw new Error(`Too many joints: ${joints.length} (max 16)`);
  }
  if (parts.length < 1 || parts.length > 15) {
    throw new Error(`Part count ${parts.length} out of bounds (expected 1..15)`);
  }
  if (constraints.length > 8) {
    throw new Error(`Too many constraints: ${constraints.length} (max 8)`);
  }

  const floorMm = toFiniteNumber(obj.floor_mm ?? obj.floor, 0, 'floor_mm');
  const jointNameToIdx = new Map();
  for (let i = 0; i < joints.length; i++) {
    const j = joints[i];
    if (!j || typeof j !== 'object') throw new Error(`Joint[${i}] must be an object`);
    const jName = j.name ?? j.id;
    if (typeof jName === 'string' && jName.length > 0) {
      if (jName.toLowerCase() === 'ground') {
        throw new Error(`Joint[${i}] cannot use reserved name "ground"`);
      }
      if (jointNameToIdx.has(jName)) {
        throw new Error(`Duplicate joint name "${jName}"`);
      }
      jointNameToIdx.set(jName, i);
    }
  }

  const resolveJointRef = (ref, label, maxIdxExclusive = joints.length, rejectSelf = -1) => {
    if (ref === undefined || ref === null || ref === '' || ref === -1) return -1;
    if (typeof ref === 'string') {
      if (ref.toLowerCase() === 'ground') return -1;
      if (!jointNameToIdx.has(ref)) throw new Error(`${label} references unknown joint "${ref}"`);
      const idx = jointNameToIdx.get(ref);
      if (idx === rejectSelf) throw new Error(`${label} cannot reference itself`);
      if (idx >= maxIdxExclusive) throw new Error(`${label} forward-references joint "${ref}" (index ${idx} >= ${maxIdxExclusive})`);
      return idx;
    }
    const idx = Number(ref);
    if (!Number.isInteger(idx) || idx < -1 || idx >= joints.length) {
      throw new Error(`${label} invalid joint index "${ref}"`);
    }
    if (idx === rejectSelf) throw new Error(`${label} cannot reference itself`);
    if (idx >= maxIdxExclusive) throw new Error(`${label} forward-references joint index ${idx} (>= ${maxIdxExclusive})`);
    return idx;
  };

  const totalFloats = 8 + joints.length * 8 + parts.length * 10 + constraints.length * 6;
  const out = new Float32Array(totalFloats);
  let k = 0;

  // Header
  out[k++] = 3001.0;
  out[k++] = joints.length;
  out[k++] = parts.length;
  out[k++] = constraints.length;
  out[k++] = floorMm;
  out[k++] = 0.0;
  out[k++] = 0.0;
  out[k++] = 0.0;

  // Joints
  for (let i = 0; i < joints.length; i++) {
    const j = joints[i];
    const jtype = parseJointType(j.type ?? j.jtype, i);
    const parentIdx = resolveJointRef(j.parent ?? j.parent_idx, `Joint[${i}].parent`, i, i);
    let p0 = 0, p1 = 0, p2 = 0, p3 = 0, p4 = 0, p5 = 0;
    if (jtype === 1) {
      const tr = toVec3(j.travel, undefined, `Joint[${i}].travel`);
      p0 = tr[0]; p1 = tr[1]; p2 = tr[2];
    } else if (jtype === 2) {
      const pv = toVec3(j.pivot, [0, 0, 0], `Joint[${i}].pivot`);
      p0 = pv[0]; p1 = pv[1]; p2 = pv[2];
      p3 = toFiniteNumber(j.degrees ?? j.deg, 90, `Joint[${i}].degrees`);
      p4 = toFiniteNumber(j.start_deg ?? j.startDeg, 0, `Joint[${i}].start_deg`);
    } else if (jtype === 3) {
      const pv = toVec3(j.pivot, [0, 0, 0], `Joint[${i}].pivot`);
      p0 = pv[0]; p1 = pv[1]; p2 = pv[2];
      p3 = toFiniteNumber(j.degrees ?? j.deg, 75, `Joint[${i}].degrees`);
      if (!Array.isArray(j.follower) || j.follower.length < 2) {
        throw new Error(`Joint[${i}].follower must be [fx, fy, fz] or [fx, fz]`);
      }
      p4 = toFiniteNumber(j.follower[0], undefined, `Joint[${i}].follower[0]`);
      p5 = j.follower.length >= 3
        ? toFiniteNumber(j.follower[2], undefined, `Joint[${i}].follower[2]`)
        : toFiniteNumber(j.follower[1], undefined, `Joint[${i}].follower[1]`);
    }
    out[k++] = jtype;
    out[k++] = parentIdx;
    out[k++] = p0;
    out[k++] = p1;
    out[k++] = p2;
    out[k++] = p3;
    out[k++] = p4;
    out[k++] = p5;
  }

  // Parts
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (!p || typeof p !== 'object') throw new Error(`Part[${i}] must be an object`);
    const jointIdx = resolveJointRef(p.joint ?? p.joint_idx ?? p.parent, `Part[${i}].joint`);
    const center = p.center ?? p.pos ?? p.at ?? (Array.isArray(p.box) ? p.box : null);
    const cVec = center
      ? toVec3(center, undefined, `Part[${i}].center`)
      : [
          toFiniteNumber(p.cx, 0, `Part[${i}].cx`),
          toFiniteNumber(p.cy, 0, `Part[${i}].cy`),
          toFiniteNumber(p.cz, 0, `Part[${i}].cz`),
        ];
    const sVec = p.size
      ? toVec3(p.size, undefined, `Part[${i}].size`)
      : [
          toFiniteNumber(p.sx, 10, `Part[${i}].sx`),
          toFiniteNumber(p.sy, 10, `Part[${i}].sy`),
          toFiniteNumber(p.sz, 10, `Part[${i}].sz`),
        ];
    if (sVec[0] <= 0 || sVec[1] <= 0 || sVec[2] <= 0) {
      throw new Error(`Part[${i}].size components must be > 0`);
    }
    const role = parseRole(p.role, i);
    const defaultMat = role === 2 ? 0 : (role === 1 ? 2 : 1);
    const matHint = toFiniteNumber(p.mat_hint ?? p.mat, defaultMat, `Part[${i}].mat_hint`);
    out[k++] = jointIdx;
    out[k++] = cVec[0];
    out[k++] = cVec[1];
    out[k++] = cVec[2];
    out[k++] = sVec[0];
    out[k++] = sVec[1];
    out[k++] = sVec[2];
    out[k++] = role;
    out[k++] = matHint;
    out[k++] = 0.0;
  }

  // Constraints
  for (let i = 0; i < constraints.length; i++) {
    const c = constraints[i];
    if (!c || typeof c !== 'object') throw new Error(`Constraint[${i}] must be an object`);
    const ja = resolveJointRef(c.joint_a ?? c.a, `Constraint[${i}].joint_a`);
    const jb = resolveJointRef(c.joint_b ?? c.b, `Constraint[${i}].joint_b`);
    const pt = (c.point ?? c.p)
      ? toVec3(c.point ?? c.p, undefined, `Constraint[${i}].point`)
      : [
          toFiniteNumber(c.px, 0, `Constraint[${i}].px`),
          toFiniteNumber(c.py, 0, `Constraint[${i}].py`),
          toFiniteNumber(c.pz, 0, `Constraint[${i}].pz`),
        ];
    const tolMm = toFiniteNumber(c.tol_mm ?? c.tol, 2.0, `Constraint[${i}].tol_mm`);
    out[k++] = ja;
    out[k++] = jb;
    out[k++] = pt[0];
    out[k++] = pt[1];
    out[k++] = pt[2];
    out[k++] = tolMm;
  }

  return out;
}

// ---------------------------------------------------------------------------
// WGSL Shaders (WebGPU Compute + Render)
// ---------------------------------------------------------------------------
const WGSL_COMPUTE = /* wgsl */ `
struct FrameUniforms {
  meta0: vec4f, meta1: vec4f, meta2: vec4f,
  meta3: vec4f, meta4: vec4f, meta5: vec4f,
};
struct Particle {
  pos: vec2f, vel: vec2f, phase: f32, size: f32, hue: f32, energy: f32,
};
struct GridCell {
  sum_x: atomic<i32>, sum_y: atomic<i32>, sum_vx: atomic<i32>, sum_vy: atomic<i32>, count: atomic<i32>,
};
@group(0) @binding(0) var<uniform> u: FrameUniforms;
@group(0) @binding(1) var<storage, read> srcParticles: array<Particle>;
@group(0) @binding(2) var<storage, read_write> dstParticles: array<Particle>;
@group(0) @binding(3) var<storage, read_write> grid: array<GridCell>;

const GRID_SCALE: f32 = 4096.0;
const INV_GRID_SCALE: f32 = 1.0 / 4096.0;

@compute @workgroup_size(64)
fn cs_grid_clear(@builtin(global_invocation_id) gid: vec3u) {
  let idx = gid.x;
  if (idx >= 256u) { return; }
  atomicStore(&grid[idx].sum_x, 0);
  atomicStore(&grid[idx].sum_y, 0);
  atomicStore(&grid[idx].sum_vx, 0);
  atomicStore(&grid[idx].sum_vy, 0);
  atomicStore(&grid[idx].count, 0);
}

@compute @workgroup_size(64)
fn cs_grid_bin(@builtin(global_invocation_id) gid: vec3u) {
  let count = u32(u.meta1.w);
  let idx = gid.x;
  if (idx >= count) { return; }
  let p = srcParticles[idx];
  let aspect = max(u.meta0.z, 0.25);
  let gx = clamp(i32(((p.pos.x + aspect) / (2.0 * aspect)) * 16.0), 0, 15);
  let gy = clamp(i32(((p.pos.y + 1.0) * 0.5) * 16.0), 0, 15);
  let cell = u32(gy * 16 + gx);
  atomicAdd(&grid[cell].sum_x, i32(clamp(p.pos.x, -8.0, 8.0) * GRID_SCALE));
  atomicAdd(&grid[cell].sum_y, i32(clamp(p.pos.y, -8.0, 8.0) * GRID_SCALE));
  atomicAdd(&grid[cell].sum_vx, i32(clamp(p.vel.x, -4.0, 4.0) * GRID_SCALE));
  atomicAdd(&grid[cell].sum_vy, i32(clamp(p.vel.y, -4.0, 4.0) * GRID_SCALE));
  atomicAdd(&grid[cell].count, 1);
}

@compute @workgroup_size(64)
fn cs_sim_step(@builtin(global_invocation_id) gid: vec3u) {
  let count = u32(u.meta1.w);
  let idx = gid.x;
  if (idx >= count) { return; }
  var p = srcParticles[idx];
  let time = u.meta0.x;
  let dt = clamp(u.meta0.y, 0.0001, 0.05);
  let aspect = max(u.meta0.z, 0.25);
  let ptr = vec2f(u.meta0.w, u.meta1.x);
  let pdown = u.meta1.y > 0.5;
  let mode = u32(u.meta1.z + 0.5);
  let gravity = u.meta3.y;
  let drag = u.meta3.z;

  if (u.meta5.x > 0.5) {
    let ip = vec2f(u.meta4.x, u.meta4.y);
    let istr = u.meta4.z;
    let irad = max(u.meta4.w, 0.05);
    let dvec = p.pos - ip;
    let d2 = dot(dvec, dvec);
    if (d2 < irad * irad) {
      let d = sqrt(d2 + 0.0004);
      let t = 1.0 - d / irad;
      let falloff = t * t;
      let n = dvec / d;
      let push = istr * falloff;
      p.vel.x = clamp(p.vel.x + n.x * push - n.y * push * 0.35, -3.5, 3.5);
      p.vel.y = clamp(p.vel.y + n.y * push + n.x * push * 0.35, -3.5, 3.5);
      p.energy = clamp(p.energy + falloff * 0.95, 0.0, 1.5);
    }
  }

  let damp = clamp(1.0 - drag * dt, 0.05, 1.0);
  var energy = p.energy * clamp(1.0 - 1.35 * dt, 0.0, 1.0);
  var acc = vec2f(0.0, 0.0);

  if (mode == 0u) {
    let f = p.pos * 2.15;
    acc.x = (sin(f.y * 1.4 + time * 1.1) + 0.55 * cos(f.x * 1.9 - time * 0.75 + p.phase * 0.15)) * 0.95;
    acc.y = (cos(f.x * 1.4 - time * 0.95) - 0.55 * sin(f.y * 1.9 + time * 0.8 + p.phase * 0.15)) * 0.95 - gravity * 0.45;
    let r2 = dot(p.pos, p.pos) + 0.09;
    acc += vec2f(-p.pos.y * 0.28 - p.pos.x * 0.08, p.pos.x * 0.28 - p.pos.y * 0.08) / r2;
    let pd = ptr - p.pos;
    let pd2 = dot(pd, pd);
    if (pdown) {
      let invp = 1.0 / (pd2 + 0.05);
      acc += vec2f(pd.x * 0.55 - pd.y * 0.65, pd.y * 0.55 + pd.x * 0.65) * invp;
      if (pd2 < 0.25) { energy += (0.25 - pd2) * 3.0 * dt; }
    } else if (pd2 < 0.18) {
      let push = (0.18 - pd2) * 4.5;
      acc -= pd * push;
      energy += push * 0.25 * dt;
    }
  } else if (mode == 1u) {
    let gx = clamp(i32(((p.pos.x + aspect) / (2.0 * aspect)) * 16.0), 0, 15);
    let gy = clamp(i32(((p.pos.y + 1.0) * 0.5) * 16.0), 0, 15);
    var cx = 0.0; var cy = 0.0; var avx = 0.0; var avy = 0.0; var cnt = 0.0; var sep = vec2f(0.0, 0.0);
    for (var dy = -1; dy <= 1; dy = dy + 1) {
      let ny = gy + dy;
      if (ny < 0 || ny >= 16) { continue; }
      for (var dx = -1; dx <= 1; dx = dx + 1) {
        let nx = gx + dx;
        if (nx < 0 || nx >= 16) { continue; }
        let ci = u32(ny * 16 + nx);
        let cn_i = atomicLoad(&grid[ci].count);
        if (cn_i <= 0) { continue; }
        let cn = f32(cn_i);
        let sx = f32(atomicLoad(&grid[ci].sum_x)) * INV_GRID_SCALE;
        let sy = f32(atomicLoad(&grid[ci].sum_y)) * INV_GRID_SCALE;
        let svx = f32(atomicLoad(&grid[ci].sum_vx)) * INV_GRID_SCALE;
        let svy = f32(atomicLoad(&grid[ci].sum_vy)) * INV_GRID_SCALE;
        cx += sx; cy += sy; avx += svx; avy += svy; cnt += cn;
        let rvec = p.pos - vec2f(sx / cn, sy / cn);
        let rd2 = dot(rvec, rvec) + 0.008;
        if (rd2 < 0.055) { sep += rvec * (min(cn, 128.0) * (0.055 - rd2) / rd2); }
      }
    }
    if (cnt > 1.5) {
      let invc = 1.0 / (cnt - 1.0);
      acc += (vec2f((cx - p.pos.x) * invc, (cy - p.pos.y) * invc) - p.pos) * 1.45
           + (vec2f((avx - p.vel.x) * invc, (avy - p.vel.y) * invc) - p.vel) * 2.15
           + clamp(sep * 0.28, vec2f(-4.0), vec2f(4.0));
    }
    let spd0 = length(p.vel);
    if (spd0 > 0.01) { acc += (p.vel / spd0) * ((0.78 - spd0) * 1.65); }
    else { acc += vec2f(cos(p.phase + time), sin(p.phase + time)) * 0.8; }
    acc += vec2f(-p.pos.x * 0.14, -p.pos.y * 0.18 - gravity * 0.18);
    let pd = ptr - p.pos;
    let pd2 = dot(pd, pd);
    if (pdown) {
      acc += pd * (0.9 / (pd2 + 0.06));
      if (pd2 < 0.25) { energy += (0.25 - pd2) * 3.5 * dt; }
    } else if (pd2 < 0.22) {
      let flee = (0.22 - pd2) * 6.5;
      acc -= pd * flee;
      energy += flee * 0.18 * dt;
    }
  } else {
    let wa = vec2f(cos(time * 0.65) * aspect * 0.42, sin(time * 0.91) * 0.34);
    let wb = vec2f(-wa.x * 0.95, -sin(time * 0.65 + 0.7) * 0.38);
    let g = 0.42 + abs(gravity) * 0.65;
    let da = wa - p.pos;
    let fa = g / (dot(da, da) + 0.045);
    acc += vec2f(da.x * fa - da.y * fa * 0.28, da.y * fa + da.x * fa * 0.28);
    let db = wb - p.pos;
    let fb = (g * 0.92) / (dot(db, db) + 0.045);
    acc += vec2f(db.x * fb + db.y * fb * 0.24, db.y * fb - db.x * fb * 0.24);
    if (pdown) {
      let pd = ptr - p.pos;
      let pd2 = dot(pd, pd) + 0.035;
      let fp = 0.85 / pd2;
      acc += vec2f(pd.x * fp - pd.y * fp * 0.22, pd.y * fp + pd.x * fp * 0.22);
      if (pd2 < 0.28) { energy += (0.28 - pd2) * 2.8 * dt; }
    }
  }

  var vel = (p.vel + acc * dt) * damp;
  var spd = length(vel);
  let maxSpd = select(2.1, 2.6, mode == 2u);
  if (spd > maxSpd) { vel = vel * (maxSpd / spd); spd = maxSpd; }
  var pos = p.pos + vel * dt;
  let bx = aspect - 0.02; let by = 0.98;
  if (pos.x > bx) { pos.x = bx; vel.x = -abs(vel.x) * 0.78; }
  else if (pos.x < -bx) { pos.x = -bx; vel.x = abs(vel.x) * 0.78; }
  if (pos.y > by) { pos.y = by; vel.y = -abs(vel.y) * 0.78; }
  else if (pos.y < -by) { pos.y = -by; vel.y = abs(vel.y) * 0.78; }
  energy = clamp(max(energy, clamp(spd * 0.55, 0.0, 1.0)), 0.0, 1.5);
  p.pos = pos; p.vel = vel; p.energy = energy;
  dstParticles[idx] = p;
}
`;

const WGSL_PARTICLES = /* wgsl */ `
struct FrameUniforms {
  meta0: vec4f, meta1: vec4f, meta2: vec4f,
  meta3: vec4f, meta4: vec4f, meta5: vec4f,
};
struct Particle {
  pos: vec2f, vel: vec2f, phase: f32, size: f32, hue: f32, energy: f32,
};
@group(0) @binding(0) var<uniform> frame: FrameUniforms;
@group(0) @binding(1) var<storage, read> particles: array<Particle>;
struct VsOut { @builtin(position) pos: vec4f, @location(0) local: vec2f, @location(1) color: vec3f, @location(2) energy: f32 };
fn palette(mode: f32, hue: f32, speed: f32, energy: f32, light: f32) -> vec3f {
  let e = clamp(energy * 0.85, 0.0, 1.0);
  if (mode < 0.5) {
    if (light > 0.5) { return mix(vec3f(0.68, 0.07, 0.12), vec3f(0.88, 0.27, 0.09), clamp(hue * 0.55 + e * 0.55, 0.0, 1.0)); }
    let mid = mix(vec3f(0.82, 0.10, 0.17), vec3f(1.00, 0.38, 0.14), hue * 0.7 + clamp(speed * 0.3, 0.0, 0.4));
    return mix(mid, vec3f(1.00, 0.88, 0.72), e * 0.65);
  } else if (mode < 1.5) {
    if (light > 0.5) { return mix(vec3f(0.02, 0.44, 0.56), vec3f(0.75, 0.14, 0.24), clamp(hue * 0.4 + e * 0.65, 0.0, 1.0)); }
    let base = mix(vec3f(0.11, 0.78, 0.86), vec3f(0.32, 0.55, 1.00), hue);
    return mix(base, vec3f(1.00, 0.35, 0.42), e * 0.55);
  }
  if (light > 0.5) { return mix(vec3f(0.72, 0.34, 0.02), vec3f(0.62, 0.08, 0.28), clamp(hue * 0.6 + e * 0.5, 0.0, 1.0)); }
  let base = mix(vec3f(1.00, 0.62, 0.14), vec3f(0.96, 0.20, 0.36), hue * 0.75);
  return mix(base, vec3f(1.00, 0.94, 0.80), e * 0.6);
}
@vertex
fn vs_main(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> VsOut {
  var corners = array<vec2f, 6>(vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(-1.0, 1.0), vec2f(-1.0, 1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0));
  let p = particles[iid]; let q = corners[vid];
  let speed = length(p.vel);
  let dir = select(vec2f(1.0, 0.0), p.vel / max(speed, 0.0001), speed > 0.01);
  let perp = vec2f(-dir.y, dir.x);
  let densityScale = clamp(sqrt(4096.0 / max(frame.meta1.w, 1.0)), 0.35, 1.0);
  let radius = 0.0085 * p.size * densityScale * (0.85 + clamp(p.energy * 0.4, 0.0, 0.6));
  let stretch = 1.0 + clamp(speed * 1.65, 0.0, 3.6);
  let world = p.pos + dir * (q.x * radius * stretch) + perp * (q.y * radius * 0.85);
  var out: VsOut;
  out.pos = vec4f(world.x / max(frame.meta0.z, 0.25), world.y, 0.0, 1.0);
  out.local = q;
  out.color = palette(frame.meta1.z, p.hue, speed, p.energy, frame.meta3.w);
  out.energy = p.energy;
  return out;
}
@fragment
fn fs_main(in: VsOut) -> @location(0) vec4f {
  let r2 = dot(in.local, in.local);
  if (r2 > 1.0) { discard; }
  let falloff = pow(1.0 - r2, 1.65);
  let core = exp(-r2 * 4.5);
  let densityAlpha = clamp(sqrt(8192.0 / max(frame.meta1.w, 1.0)), 0.28, 1.0);
  if (frame.meta3.w > 0.5) {
    let alpha = clamp(falloff * densityAlpha * (0.58 + in.energy * 0.28), 0.0, 0.9);
    return vec4f(in.color * (0.88 - core * 0.14) * alpha, alpha);
  }
  let alpha = clamp(falloff * densityAlpha * (0.52 + in.energy * 0.34), 0.0, 1.0);
  return vec4f(in.color * (0.72 + core * 0.85) * alpha, alpha);
}
`;

const WGSL_SDF = /* wgsl */ `
struct FrameUniforms {
  meta0: vec4f, meta1: vec4f, meta2: vec4f,
  meta3: vec4f, meta4: vec4f, meta5: vec4f,
};
struct SceneAux {
  prims: array<vec4f, 8>,
  cam0: vec4f,
  cam1: vec4f,
  cam2: vec4f,
  cam3: vec4f,
};
@group(0) @binding(0) var<uniform> frame: FrameUniforms;
@group(0) @binding(1) var<uniform> scene: SceneAux;

struct VsOut { @builtin(position) pos: vec4f, @location(0) uv: vec2f };
@vertex
fn vs_main(@builtin(vertex_index) vid: u32) -> VsOut {
  var pts = array<vec2f, 3>(vec2f(-1.0, -1.0), vec2f(3.0, -1.0), vec2f(-1.0, 3.0));
  var out: VsOut;
  out.pos = vec4f(pts[vid], 0.0, 1.0);
  out.uv = pts[vid];
  return out;
}

fn smin(a: f32, b: f32, k: f32) -> f32 {
  let h = clamp(0.5 + 0.5 * (b - a) / max(k, 0.01), 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}
fn smax(a: f32, b: f32, k: f32) -> f32 { return -smin(-a, -b, k); }
fn sdBox(p: vec3f, b: vec3f) -> f32 {
  let q = abs(p) - b;
  return length(max(q, vec3f(0.0))) + min(max(q.x, max(q.y, q.z)), 0.0);
}
fn mapScene(p: vec3f) -> vec2f {
  let mode = u32(scene.cam2.x + 0.5);
  let k = scene.cam2.y;
  let t = scene.cam3.z;
  let shock = scene.cam1.z;
  let floorD = p.y + 1.15;
  var d = 10.0;
  var mat = 1.0;

  if (mode == 0u) {
    d = length(p - scene.prims[0].xyz) - scene.prims[0].w;
    for (var i = 1; i < 8; i = i + 1) {
      let s = length(p - scene.prims[i].xyz) - scene.prims[i].w;
      d = smin(d, s, k);
    }
    mat = 1.0;
  } else if (mode == 1u) {
    let q = p * (2.6 + shock * 0.45);
    let gy = abs(dot(sin(q), cos(q.yzx))) / (2.6 + shock * 0.45) - (0.14 + k * 0.16);
    let shell = length(p) - (1.18 + shock * 0.12);
    let inner = length(p - scene.prims[0].xyz * 0.45) - 0.34;
    d = smin(smax(shell, gy, 0.08), inner, 0.18);
    mat = 2.0;
  } else {
    let b = sdBox(p, vec3f(0.84, 0.84, 0.84)) - 0.12;
    var cut = length(p - scene.prims[0].xyz * 0.72) - (0.48 + k * 0.32);
    for (var i = 1; i < 4; i = i + 1) {
      cut = min(cut, length(p - scene.prims[i].xyz * 0.75) - (0.36 + k * 0.22));
    }
    let cage = smax(b, -cut, 0.10 + k * 0.12);
    let core = length(p) - (0.36 + 0.08 * sin(t * 2.8) + shock * 0.14);
    if (core < cage) { d = core; mat = 3.0; } else { d = cage; mat = 1.0; }
  }
  if (floorD < d) { return vec2f(floorD, 0.0); }
  return vec2f(d, mat);
}

fn calcNormal(p: vec3f) -> vec3f {
  let e = vec2f(0.0018, -0.0018);
  return normalize(
    e.xyy * mapScene(p + e.xyy).x +
    e.yyx * mapScene(p + e.yyx).x +
    e.yxy * mapScene(p + e.yxy).x +
    e.xxx * mapScene(p + e.xxx).x
  );
}
fn calcShadow(ro: vec3f, rd: vec3f) -> f32 {
  var res = 1.0;
  var t = 0.04;
  for (var i = 0; i < 20; i = i + 1) {
    let h = mapScene(ro + rd * t).x;
    res = min(res, 10.0 * h / t);
    t += clamp(h, 0.04, 0.35);
    if (res < 0.02 || t > 6.5) { break; }
  }
  return clamp(res, 0.08, 1.0);
}
@fragment
fn fs_main(in: VsOut) -> @location(0) vec4f {
  let aspect = max(frame.meta0.z, 0.25);
  let light = scene.cam3.w > 0.5;
  let uv = vec2f(in.uv.x * aspect, in.uv.y);
  let ro = scene.cam0.xyz;
  let fwd = normalize(-ro);
  let right = normalize(cross(fwd, vec3f(0.0, 1.0, 0.0)));
  let up = cross(right, fwd);
  let rd = normalize(fwd * 1.85 + right * uv.x + up * uv.y);

  let maxSteps = clamp(i32(scene.cam2.w + 0.5), 24, 128);
  var t = 0.0;
  var mat = -1.0;
  var hit = false;
  for (var i = 0; i < 128; i = i + 1) {
    if (i >= maxSteps) { break; }
    let res = mapScene(ro + rd * t);
    if (res.x < 0.0022) { mat = res.y; hit = true; break; }
    t += res.x;
    if (t > 14.0) { break; }
  }

  let bgTop = select(vec3f(0.032, 0.035, 0.052), vec3f(0.955, 0.960, 0.972), light);
  let bgBot = select(vec3f(0.068, 0.040, 0.058), vec3f(0.880, 0.892, 0.916), light);
  var col = mix(bgBot, bgTop, clamp(in.uv.y * 0.5 + 0.5, 0.0, 1.0));

  if (hit) {
    let p = ro + rd * t;
    let n = calcNormal(p);
    let ldir = normalize(vec3f(0.62, 0.78, 0.45));
    let diff = max(dot(n, ldir), 0.0);
    let sh = calcShadow(p + n * 0.015, ldir);
    let hvec = normalize(ldir - rd);
    let spec = pow(max(dot(n, hvec), 0.0), 42.0);
    let fres = pow(1.0 - max(dot(n, -rd), 0.0), 3.0);
    let ao = clamp(mapScene(p + n * 0.16).x / 0.16, 0.25, 1.0);

    var albedo = vec3f(0.86, 0.16, 0.22);
    if (mat < 0.5) {
      let chk = ((i32(floor(p.x * 1.5)) + i32(floor(p.z * 1.5))) & 1) == 0;
      albedo = select(
        select(vec3f(0.09, 0.10, 0.13), vec3f(0.13, 0.14, 0.18), chk),
        select(vec3f(0.82, 0.83, 0.86), vec3f(0.90, 0.91, 0.93), chk),
        light
      );
      let rr = length(p.xz - scene.cam3.xy * 0.5);
      let wave = exp(-pow(rr - scene.cam1.w * 0.95, 2.0) * 18.0) * scene.cam1.z;
      albedo += select(vec3f(0.95, 0.28, 0.18), vec3f(0.12, 0.45, 0.72), light) * wave * 1.4;
    } else if (mat < 1.5) {
      albedo = select(vec3f(0.88, 0.16, 0.22), vec3f(0.76, 0.12, 0.18), light);
    } else if (mat < 2.5) {
      albedo = select(vec3f(0.14, 0.76, 0.88), vec3f(0.05, 0.52, 0.64), light);
    } else {
      albedo = vec3f(1.0, 0.48, 0.14);
    }
    let amb = select(0.18, 0.36, light) * ao;
    let rimCol = select(vec3f(0.45, 0.62, 1.0), vec3f(0.95, 0.45, 0.32), light);
    col = albedo * (amb + diff * sh * 0.92) + vec3f(1.0) * spec * sh * 0.55 + rimCol * fres * select(0.55, 0.28, light);
    if (mat > 2.5) { col += vec3f(1.0, 0.38, 0.12) * (0.65 + scene.cam1.z * 0.6); }
    let fog = exp(-t * t * 0.018);
    col = mix(bgBot, col, fog);
  }
  col = col / (col + vec3f(1.0));
  return vec4f(pow(col, vec3f(0.4545)), 1.0);
}
`;

const WGSL_WAVE = /* wgsl */ `
struct FrameUniforms {
  meta0: vec4f, meta1: vec4f, meta2: vec4f,
  meta3: vec4f, meta4: vec4f, meta5: vec4f,
};
@group(0) @binding(0) var<uniform> frame: FrameUniforms;
@group(0) @binding(1) var<storage, read> cells: array<vec4f>;
struct VsOut { @builtin(position) pos: vec4f, @location(0) norm: vec3f, @location(1) height: f32, @location(2) energy: f32, @location(3) uv: vec2f };

@vertex
fn vs_main(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> VsOut {
  var corners = array<vec2f, 6>(
    vec2f(-0.5, -0.5), vec2f(0.5, -0.5), vec2f(-0.5, 0.5),
    vec2f(-0.5,  0.5), vec2f(0.5, -0.5), vec2f( 0.5, 0.5)
  );
  let g = max(u32(frame.meta1.w + 0.5), 16u);
  let gx = iid % g;
  let gz = iid / g;
  let c = cells[iid];
  let q = corners[vid];
  let step = 2.8 / f32(g);
  let wx = ((f32(gx) + 0.5) / f32(g) - 0.5) * 2.8 + q.x * step * 0.94;
  let wz = ((f32(gz) + 0.5) / f32(g) - 0.5) * 2.8 + q.y * step * 0.94;
  let wy = c.x * 0.42;

  let ang = frame.meta0.x * 0.14;
  let ca = cos(ang); let sa = sin(ang);
  let rx = wx * ca - wz * sa;
  let rz = wx * sa + wz * ca;

  let tilt = 0.62;
  let ct = cos(tilt); let st = sin(tilt);
  let cy = wy * ct - rz * st;
  let cz = wy * st + rz * ct + 3.45;

  let aspect = max(frame.meta0.z, 0.25);
  let nearZ = 0.5;
  let farZ = 14.0;
  let clipZ = (cz - nearZ) * (farZ / (farZ - nearZ));
  var out: VsOut;
  out.pos = vec4f((rx * 1.9) / aspect, cy * 1.9 - 0.08 * cz, clipZ, cz);
  let ny = sqrt(max(0.05, 1.0 - c.y * c.y - c.z * c.z));
  out.norm = normalize(vec3f(c.y * ca - c.z * sa, ny, c.y * sa + c.z * ca));
  out.height = c.x;
  out.energy = c.w;
  out.uv = q + vec2f(0.5);
  return out;
}
@fragment
fn fs_main(in: VsOut) -> @location(0) vec4f {
  let light = frame.meta3.w > 0.5;
  let ldir = normalize(vec3f(0.55, 0.85, 0.42));
  let vdir = normalize(vec3f(0.0, 0.58, 0.81));
  let diff = max(dot(in.norm, ldir), 0.0);
  let spec = pow(max(dot(in.norm, normalize(ldir + vdir)), 0.0), 36.0);
  let hnorm = clamp(in.height * 0.72 + 0.5, 0.0, 1.0);
  let darkCol = mix(vec3f(0.08, 0.24, 0.44), vec3f(0.16, 0.82, 0.90), hnorm);
  let lightCol = mix(vec3f(0.06, 0.28, 0.52), vec3f(0.10, 0.62, 0.72), hnorm);
  var base = select(darkCol, lightCol, light);
  base = mix(base, select(vec3f(1.0, 0.42, 0.24), vec3f(0.82, 0.16, 0.22), light), clamp(in.energy * 0.55, 0.0, 0.8));
  let edge = min(min(in.uv.x, 1.0 - in.uv.x), min(in.uv.y, 1.0 - in.uv.y));
  let gridShade = smoothstep(0.0, 0.14, edge);
  let lit = base * (select(0.24, 0.42, light) + diff * 0.82) * (0.72 + 0.28 * gridShade) + vec3f(1.0) * spec * 0.58;
  return vec4f(lit, 1.0);
}
`;

const WGSL_CAD = /* wgsl */ `
struct FrameUniforms {
  meta0: vec4f, meta1: vec4f, meta2: vec4f,
  meta3: vec4f, meta4: vec4f, meta5: vec4f,
};
struct CadBox {
  posRot: vec4f,
  sizeMat: vec4f,
  extra: vec4f,
};
@group(0) @binding(0) var<uniform> frame: FrameUniforms;
@group(0) @binding(1) var<storage, read> boxes: array<CadBox>;
struct VsIn {
  @location(0) pos: vec3f,
  @location(1) norm: vec3f,
};
struct VsOut {
  @builtin(position) pos: vec4f,
  @location(0) norm: vec3f,
  @location(1) mat: f32,
  @location(2) uv: vec2f,
  @location(3) worldPos: vec3f,
};
fn rot3(v: vec3f, rx: f32, ry: f32, rz: f32) -> vec3f {
  let cz = cos(rz); let sz = sin(rz);
  let p1 = vec3f(v.x * cz - v.y * sz, v.x * sz + v.y * cz, v.z);
  let cx = cos(rx); let sx = sin(rx);
  let p2 = vec3f(p1.x, p1.y * cx - p1.z * sx, p1.y * sx + p1.z * cx);
  let cy = cos(ry); let sy = sin(ry);
  return vec3f(p2.x * cy + p2.z * sy, p2.y, -p2.x * sy + p2.z * cy);
}
@vertex
fn vs_main(in: VsIn, @builtin(instance_index) iid: u32) -> VsOut {
  let b = boxes[iid];
  let local = in.pos * b.sizeMat.xyz;
  let wpos = rot3(local, b.extra.x, b.extra.y, b.posRot.w) + b.posRot.xyz;
  let wnorm = normalize(rot3(in.norm, b.extra.x, b.extra.y, b.posRot.w));

  let yaw = frame.meta4.x;
  let pitch = frame.meta4.y;
  let dist = max(frame.meta4.z, 1.5);
  let cp = cos(pitch);
  let ro = vec3f(sin(yaw) * cp * dist, sin(pitch) * dist, cos(yaw) * cp * dist);
  let fwd = normalize(-ro);
  let right = normalize(cross(fwd, vec3f(0.0, 1.0, 0.0)));
  let up = cross(right, fwd);
  let rel = wpos - ro;
  let cx = dot(rel, right);
  let cy = dot(rel, up);
  let cz = dot(rel, fwd);
  let aspect = max(frame.meta0.z, 0.25);
  let nearZ = 0.15;
  let farZ = 20.0;
  let clipZ = (cz - nearZ) * (farZ / (farZ - nearZ));

  var out: VsOut;
  out.pos = vec4f((cx * 1.95) / aspect, cy * 1.95, clipZ, cz);
  out.norm = wnorm;
  out.mat = b.sizeMat.w;
  out.worldPos = wpos;
  let an = abs(in.norm);
  if (an.x > 0.5) { out.uv = in.pos.yz + vec2f(0.5); }
  else if (an.y > 0.5) { out.uv = in.pos.xz + vec2f(0.5); }
  else { out.uv = in.pos.xy + vec2f(0.5); }
  return out;
}
fn cadColor(mat: f32, light: bool) -> vec3f {
  if (mat < 0.5) { return select(vec3f(0.14, 0.16, 0.20), vec3f(0.76, 0.78, 0.82), light); }
  if (mat < 1.5) { return select(vec3f(0.14, 0.70, 0.78), vec3f(0.08, 0.52, 0.62), light); }
  if (mat < 2.5) { return select(vec3f(0.84, 0.64, 0.24), vec3f(0.72, 0.50, 0.14), light); }
  if (mat < 3.5) { return select(vec3f(0.95, 0.62, 0.12), vec3f(0.86, 0.46, 0.06), light); }
  if (mat < 4.5) { return select(vec3f(0.94, 0.20, 0.24), vec3f(0.82, 0.10, 0.16), light); }
  return select(vec3f(0.32, 0.40, 0.54), vec3f(0.38, 0.46, 0.58), light);
}
@fragment
fn fs_main(in: VsOut) -> @location(0) vec4f {
  let light = frame.meta3.w > 0.5;
  let l1 = normalize(vec3f(0.58, 0.82, 0.44));
  let l2 = normalize(vec3f(-0.62, 0.32, -0.45));
  let diff = max(dot(in.norm, l1), 0.0) * 0.86 + max(dot(in.norm, l2), 0.0) * 0.28;
  let spec = pow(max(dot(in.norm, normalize(l1 + vec3f(0.0, 0.3, 0.9))), 0.0), 32.0);
  let edge = min(min(in.uv.x, 1.0 - in.uv.x), min(in.uv.y, 1.0 - in.uv.y));
  let bevel = 0.72 + 0.28 * smoothstep(0.0, 0.06, edge);
  var base = cadColor(in.mat, light);
  if (in.mat < 0.5) {
    let grid = abs(fract(in.worldPos.x * 2.0) - 0.5) < 0.035 || abs(fract(in.worldPos.z * 2.0) - 0.5) < 0.035;
    if (grid) { base *= select(1.28, 0.88, light); }
  }
  let amb = select(0.24, 0.42, light);
  var col = base * (amb + diff) * bevel + vec3f(1.0) * spec * 0.32;
  if (in.mat > 3.5 && in.mat < 4.5) { col += vec3f(0.22, 0.03, 0.04); }
  return vec4f(col, 1.0);
}
`;

const WGSL_INDEXED_MESH = /* wgsl */ `
struct FrameUniforms {
  meta0: vec4f, meta1: vec4f, meta2: vec4f,
  meta3: vec4f, meta4: vec4f, meta5: vec4f,
};
@group(0) @binding(0) var<uniform> frame: FrameUniforms;
struct VsIn {
  @location(0) pos: vec3f,
  @location(1) norm: vec3f,
  @location(2) col: vec3f,
};
struct VsOut {
  @builtin(position) pos: vec4f,
  @location(0) norm: vec3f,
  @location(1) col: vec3f,
  @location(2) worldPos: vec3f,
  @location(3) camDist: f32,
};
@vertex
fn vs_main(in: VsIn) -> VsOut {
  let eye = frame.meta4.xyz;
  let camTarget = vec3f(frame.meta4.w, 0.35, frame.meta5.x);
  let fwdRaw = camTarget - eye;
  let fwd = select(vec3f(0.0, 0.0, -1.0), normalize(fwdRaw), length(fwdRaw) > 1e-4);
  let rRaw = cross(fwd, vec3f(0.0, 1.0, 0.0));
  let right = select(vec3f(1.0, 0.0, 0.0), normalize(rRaw), length(rRaw) > 1e-4);
  let up = cross(right, fwd);
  let rel = in.pos - eye;
  let cx = dot(rel, right);
  let cy = dot(rel, up);
  let cz = dot(rel, fwd);
  let aspect = max(frame.meta0.z, 0.25);
  let fovScale = 2.144507;
  let nearZ = 0.2;
  let farZ = 80.0;
  let clipZ = (cz - nearZ) * (farZ / (farZ - nearZ));
  var out: VsOut;
  out.pos = vec4f((cx * fovScale) / aspect, cy * fovScale, clipZ, cz);
  out.norm = in.norm;
  out.col = in.col;
  out.worldPos = in.pos;
  out.camDist = length(rel);
  return out;
}
@fragment
fn fs_main(in: VsOut) -> @location(0) vec4f {
  let light = frame.meta3.w > 0.5;
  let nl = length(in.norm);
  var n = select(vec3f(0.0, 1.0, 0.0), in.norm / nl, nl > 1e-4);
  let vRaw = frame.meta4.xyz - in.worldPos;
  let v = select(vec3f(0.0, 1.0, 0.0), normalize(vRaw), length(vRaw) > 1e-4);
  if (dot(n, v) < 0.0) { n = -n; }
  let sun = normalize(vec3f(0.55, 0.85, 0.42));
  let fill = normalize(vec3f(-0.65, 0.35, -0.55));
  let ndl = max(dot(n, sun), 0.0);
  let ndf = max(dot(n, fill), 0.0);
  let hemiLow = select(vec3f(0.11, 0.14, 0.22), vec3f(0.56, 0.58, 0.64), light);
  let hemiHigh = select(vec3f(0.32, 0.46, 0.72), vec3f(0.88, 0.94, 1.0), light);
  let hemi = mix(hemiLow, hemiHigh, n.y * 0.5 + 0.5);
  let h = normalize(sun + v);
  let spec = pow(max(dot(n, h), 0.0), 40.0);
  let rim = pow(1.0 - max(dot(n, v), 0.0), 3.0);
  let rimTint = select(vec3f(0.36, 0.68, 1.0), vec3f(0.95, 0.98, 1.0), light);
  var lit = in.col * (hemi * select(0.46, 0.62, light) + ndl * vec3f(1.0, 0.97, 0.92) * 0.88 + ndf * vec3f(0.52, 0.70, 1.0) * 0.32);
  lit += vec3f(1.0, 0.98, 0.94) * spec * 0.36 + rimTint * rim * select(0.34, 0.16, light);
  let peak = max(in.col.r, max(in.col.g, in.col.b));
  lit += in.col * (smoothstep(0.93, 0.98, peak) * 0.24);
  let fog = clamp((in.camDist - 14.0) / 38.0, 0.0, 0.72);
  let fogCol = select(vec3f(0.05, 0.08, 0.15), vec3f(0.88, 0.92, 0.96), light);
  return vec4f(clamp(mix(lit, fogCol, fog), vec3f(0.0), vec3f(1.0)), 1.0);
}
`;

// ---------------------------------------------------------------------------
// GLSL ES 3.00 Shaders (WebGL2 fallback — #version 300 es strictly at byte 0)
// ---------------------------------------------------------------------------
const GLSL_PART_VS = `#version 300 es
precision highp float;
layout(location=0) in vec2 aCorner;
layout(location=1) in vec4 aPv;
layout(location=2) in vec4 aSt;
uniform float uAspect;
uniform float uLight;
uniform float uMode;
out vec2 vLocal;
out vec3 vColor;
out float vEnergy;
vec3 palette(float mode, float hue, float speed, float energy, float light) {
  float e = clamp(energy * 0.85, 0.0, 1.0);
  if (mode < 0.5) {
    if (light > 0.5) return mix(vec3(0.68, 0.07, 0.12), vec3(0.88, 0.27, 0.09), clamp(hue * 0.55 + e * 0.55, 0.0, 1.0));
    vec3 mid = mix(vec3(0.82, 0.10, 0.17), vec3(1.0, 0.38, 0.14), hue * 0.7 + clamp(speed * 0.3, 0.0, 0.4));
    return mix(mid, vec3(1.0, 0.88, 0.72), e * 0.65);
  } else if (mode < 1.5) {
    if (light > 0.5) return mix(vec3(0.02, 0.44, 0.56), vec3(0.75, 0.14, 0.24), clamp(hue * 0.4 + e * 0.65, 0.0, 1.0));
    vec3 b = mix(vec3(0.11, 0.78, 0.86), vec3(0.32, 0.55, 1.0), hue);
    return mix(b, vec3(1.0, 0.35, 0.42), e * 0.55);
  }
  if (light > 0.5) return mix(vec3(0.72, 0.34, 0.02), vec3(0.62, 0.08, 0.28), clamp(hue * 0.6 + e * 0.5, 0.0, 1.0));
  vec3 b = mix(vec3(1.0, 0.62, 0.14), vec3(0.96, 0.20, 0.36), hue * 0.75);
  return mix(b, vec3(1.0, 0.94, 0.80), e * 0.6);
}
void main() {
  vec2 vel = aPv.zw;
  float speed = length(vel);
  vec2 dir = speed > 0.01 ? vel / speed : vec2(1.0, 0.0);
  vec2 perp = vec2(-dir.y, dir.x);
  float radius = 0.0085 * aSt.y * (0.85 + clamp(aSt.w * 0.4, 0.0, 0.6));
  float stretch = 1.0 + clamp(speed * 1.65, 0.0, 3.6);
  vec2 world = aPv.xy + dir * (aCorner.x * radius * stretch) + perp * (aCorner.y * radius * 0.85);
  gl_Position = vec4(world.x / max(uAspect, 0.25), world.y, 0.0, 1.0);
  vLocal = aCorner;
  vColor = palette(uMode, aSt.z, speed, aSt.w, uLight);
  vEnergy = aSt.w;
}`;

const GLSL_PART_FS = `#version 300 es
precision highp float;
in vec2 vLocal;
in vec3 vColor;
in float vEnergy;
uniform float uLight;
out vec4 fragColor;
void main() {
  float r2 = dot(vLocal, vLocal);
  if (r2 > 1.0) discard;
  float falloff = pow(1.0 - r2, 1.65);
  float core = exp(-r2 * 4.5);
  if (uLight > 0.5) {
    float alpha = clamp(falloff * (0.58 + vEnergy * 0.28), 0.0, 0.92);
    fragColor = vec4(vColor * (0.88 - core * 0.14) * alpha, alpha);
  } else {
    float alpha = clamp(falloff * (0.52 + vEnergy * 0.34), 0.0, 1.0);
    fragColor = vec4(vColor * (0.72 + core * 0.85) * alpha, alpha);
  }
}`;

const GLSL_SDF_VS = `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  vec2 pts[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
  vUv = pts[gl_VertexID];
  gl_Position = vec4(vUv, 0.0, 1.0);
}`;

const GLSL_CUSTOM_VS = `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  vec2 pts[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
  vUv = pts[gl_VertexID] * 0.5 + 0.5;
  gl_Position = vec4(pts[gl_VertexID], 0.0, 1.0);
}`;

const GLSL_SDF_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform float uAspect;
uniform vec4 uScene[16];
out vec4 fragColor;
float smin(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / max(k, 0.01), 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}
float smax(float a, float b, float k) { return -smin(-a, -b, k); }
float sdBox(vec3 p, vec3 b) {
  vec3 q = abs(p) - b;
  return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0);
}
vec2 mapScene(vec3 p) {
  int mode = int(uScene[10].x + 0.5);
  float k = uScene[10].y;
  float t = uScene[11].z;
  float shock = uScene[9].z;
  float floorD = p.y + 1.15;
  float d = 10.0;
  float mat = 1.0;
  if (mode == 0) {
    d = length(p - uScene[0].xyz) - uScene[0].w;
    for (int i = 1; i < 8; i++) {
      d = smin(d, length(p - uScene[i].xyz) - uScene[i].w, k);
    }
    mat = 1.0;
  } else if (mode == 1) {
    vec3 q = p * (2.6 + shock * 0.45);
    float gy = abs(dot(sin(q), cos(q.yzx))) / (2.6 + shock * 0.45) - (0.14 + k * 0.16);
    float shell = length(p) - (1.18 + shock * 0.12);
    float inner = length(p - uScene[0].xyz * 0.45) - 0.34;
    d = smin(smax(shell, gy, 0.08), inner, 0.18);
    mat = 2.0;
  } else {
    float b = sdBox(p, vec3(0.84)) - 0.12;
    float cut = length(p - uScene[0].xyz * 0.72) - (0.48 + k * 0.32);
    for (int i = 1; i < 4; i++) {
      cut = min(cut, length(p - uScene[i].xyz * 0.75) - (0.36 + k * 0.22));
    }
    float cage = smax(b, -cut, 0.10 + k * 0.12);
    float core = length(p) - (0.36 + 0.08 * sin(t * 2.8) + shock * 0.14);
    if (core < cage) { d = core; mat = 3.0; } else { d = cage; mat = 1.0; }
  }
  if (floorD < d) return vec2(floorD, 0.0);
  return vec2(d, mat);
}
vec3 calcNormal(vec3 p) {
  vec2 e = vec2(0.002, -0.002);
  return normalize(
    e.xyy * mapScene(p + e.xyy).x +
    e.yyx * mapScene(p + e.yyx).x +
    e.yxy * mapScene(p + e.yxy).x +
    e.xxx * mapScene(p + e.xxx).x
  );
}
float calcShadow(vec3 ro, vec3 rd) {
  float res = 1.0;
  float t = 0.04;
  for (int i = 0; i < 18; i++) {
    float h = mapScene(ro + rd * t).x;
    res = min(res, 10.0 * h / t);
    t += clamp(h, 0.04, 0.38);
    if (res < 0.02 || t > 6.5) break;
  }
  return clamp(res, 0.08, 1.0);
}
void main() {
  bool light = uScene[11].w > 0.5;
  vec2 uv = vec2(vUv.x * max(uAspect, 0.25), vUv.y);
  vec3 ro = uScene[8].xyz;
  vec3 fwd = normalize(-ro);
  vec3 right = normalize(cross(fwd, vec3(0.0, 1.0, 0.0)));
  vec3 up = cross(right, fwd);
  vec3 rd = normalize(fwd * 1.85 + right * uv.x + up * uv.y);

  int maxSteps = clamp(int(uScene[10].w + 0.5), 24, 128);
  float t = 0.0; float mat = -1.0; bool hit = false;
  for (int i = 0; i < 128; i++) {
    if (i >= maxSteps) break;
    vec2 res = mapScene(ro + rd * t);
    if (res.x < 0.0024) { mat = res.y; hit = true; break; }
    t += res.x;
    if (t > 14.0) break;
  }
  vec3 bgTop = light ? vec3(0.955, 0.960, 0.972) : vec3(0.032, 0.035, 0.052);
  vec3 bgBot = light ? vec3(0.880, 0.892, 0.916) : vec3(0.068, 0.040, 0.058);
  vec3 col = mix(bgBot, bgTop, clamp(vUv.y * 0.5 + 0.5, 0.0, 1.0));
  if (hit) {
    vec3 p = ro + rd * t;
    vec3 n = calcNormal(p);
    vec3 ldir = normalize(vec3(0.62, 0.78, 0.45));
    float diff = max(dot(n, ldir), 0.0);
    float sh = calcShadow(p + n * 0.015, ldir);
    float spec = pow(max(dot(n, normalize(ldir - rd)), 0.0), 42.0);
    float fres = pow(1.0 - max(dot(n, -rd), 0.0), 3.0);
    float ao = clamp(mapScene(p + n * 0.16).x / 0.16, 0.25, 1.0);
    vec3 albedo;
    if (mat < 0.5) {
      float chk = mod(floor(p.x * 1.5) + floor(p.z * 1.5), 2.0);
      albedo = light ? mix(vec3(0.82, 0.83, 0.86), vec3(0.90, 0.91, 0.93), chk)
                     : mix(vec3(0.09, 0.10, 0.13), vec3(0.13, 0.14, 0.18), chk);
      float rr = length(p.xz - uScene[11].xy * 0.5);
      float wave = exp(-pow(rr - uScene[9].w * 0.95, 2.0) * 18.0) * uScene[9].z;
      albedo += (light ? vec3(0.12, 0.45, 0.72) : vec3(0.95, 0.28, 0.18)) * wave * 1.4;
    } else if (mat < 1.5) {
      albedo = light ? vec3(0.76, 0.12, 0.18) : vec3(0.88, 0.16, 0.22);
    } else if (mat < 2.5) {
      albedo = light ? vec3(0.05, 0.52, 0.64) : vec3(0.14, 0.76, 0.88);
    } else {
      albedo = vec3(1.0, 0.48, 0.14);
    }
    float amb = (light ? 0.36 : 0.18) * ao;
    vec3 rimCol = light ? vec3(0.95, 0.45, 0.32) : vec3(0.45, 0.62, 1.0);
    col = albedo * (amb + diff * sh * 0.92) + vec3(1.0) * spec * sh * 0.55 + rimCol * fres * (light ? 0.28 : 0.55);
    if (mat > 2.5) col += vec3(1.0, 0.38, 0.12) * (0.65 + uScene[9].z * 0.6);
    col = mix(bgBot, col, exp(-t * t * 0.018));
  }
  col = col / (col + vec3(1.0));
  fragColor = vec4(pow(col, vec3(0.4545)), 1.0);
}`;

const GLSL_WAVE_VS = `#version 300 es
precision highp float;
layout(location=0) in vec2 aCorner;
layout(location=1) in vec4 aCell;
uniform float uGrid;
uniform float uAspect;
uniform float uTime;
out vec3 vNorm;
out float vHeight;
out float vEnergy;
out vec2 vUv;
void main() {
  float g = max(uGrid, 16.0);
  float iid = float(gl_InstanceID);
  float gx = mod(iid, g);
  float gz = floor(iid / g);
  float step = 2.8 / g;
  float wx = ((gx + 0.5) / g - 0.5) * 2.8 + aCorner.x * step * 0.94;
  float wz = ((gz + 0.5) / g - 0.5) * 2.8 + aCorner.y * step * 0.94;
  float wy = aCell.x * 0.42;

  float ang = uTime * 0.14;
  float ca = cos(ang); float sa = sin(ang);
  float rx = wx * ca - wz * sa;
  float rz = wx * sa + wz * ca;

  float tilt = 0.62;
  float ct = cos(tilt); float st = sin(tilt);
  float cy = wy * ct - rz * st;
  float cz = wy * st + rz * ct + 3.45;
  float nearZ = 0.5;
  float farZ = 14.0;
  float clipZ = ((farZ + nearZ) * cz - 2.0 * farZ * nearZ) / (farZ - nearZ);
  gl_Position = vec4((rx * 1.9) / max(uAspect, 0.25), cy * 1.9 - 0.08 * cz, clipZ, cz);
  float ny = sqrt(max(0.05, 1.0 - aCell.y * aCell.y - aCell.z * aCell.z));
  vNorm = normalize(vec3(aCell.y * ca - aCell.z * sa, ny, aCell.y * sa + aCell.z * ca));
  vHeight = aCell.x;
  vEnergy = aCell.w;
  vUv = aCorner + vec2(0.5);
}`;

const GLSL_WAVE_FS = `#version 300 es
precision highp float;
in vec3 vNorm;
in float vHeight;
in float vEnergy;
in vec2 vUv;
uniform float uLight;
out vec4 fragColor;
void main() {
  bool light = uLight > 0.5;
  vec3 ldir = normalize(vec3(0.55, 0.85, 0.42));
  vec3 vdir = normalize(vec3(0.0, 0.58, 0.81));
  float diff = max(dot(vNorm, ldir), 0.0);
  float spec = pow(max(dot(vNorm, normalize(ldir + vdir)), 0.0), 36.0);
  float hnorm = clamp(vHeight * 0.72 + 0.5, 0.0, 1.0);
  vec3 base = light ? mix(vec3(0.06, 0.28, 0.52), vec3(0.10, 0.62, 0.72), hnorm)
                    : mix(vec3(0.08, 0.24, 0.44), vec3(0.16, 0.82, 0.90), hnorm);
  base = mix(base, light ? vec3(0.82, 0.16, 0.22) : vec3(1.0, 0.42, 0.24), clamp(vEnergy * 0.55, 0.0, 0.8));
  float edge = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
  float gridShade = smoothstep(0.0, 0.14, edge);
  vec3 lit = base * ((light ? 0.42 : 0.24) + diff * 0.82) * (0.72 + 0.28 * gridShade) + vec3(1.0) * spec * 0.58;
  fragColor = vec4(lit, 1.0);
}`;

const GLSL_CAD_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNorm;
layout(location=2) in vec4 aPosRot;
layout(location=3) in vec4 aSizeMat;
layout(location=4) in vec4 aExtra;
uniform float uAspect;
uniform vec3 uCam;
out vec3 vNorm;
out float vMat;
out vec2 vUv;
out vec3 vWorldPos;
vec3 rot3(vec3 v, float rx, float ry, float rz) {
  float cz = cos(rz), sz = sin(rz);
  vec3 p1 = vec3(v.x * cz - v.y * sz, v.x * sz + v.y * cz, v.z);
  float cx = cos(rx), sx = sin(rx);
  vec3 p2 = vec3(p1.x, p1.y * cx - p1.z * sx, p1.y * sx + p1.z * cx);
  float cy = cos(ry), sy = sin(ry);
  return vec3(p2.x * cy + p2.z * sy, p2.y, -p2.x * sy + p2.z * cy);
}
void main() {
  vec3 local = aPos * aSizeMat.xyz;
  vec3 wpos = rot3(local, aExtra.x, aExtra.y, aPosRot.w) + aPosRot.xyz;
  vec3 wnorm = normalize(rot3(aNorm, aExtra.x, aExtra.y, aPosRot.w));
  float yaw = uCam.x, pitch = uCam.y, dist = max(uCam.z, 1.5);
  float cp = cos(pitch);
  vec3 ro = vec3(sin(yaw) * cp * dist, sin(pitch) * dist, cos(yaw) * cp * dist);
  vec3 fwd = normalize(-ro);
  vec3 right = normalize(cross(fwd, vec3(0.0, 1.0, 0.0)));
  vec3 up = cross(right, fwd);
  vec3 rel = wpos - ro;
  float cx = dot(rel, right);
  float cy = dot(rel, up);
  float cz = dot(rel, fwd);
  float nearZ = 0.15;
  float farZ = 20.0;
  float clipZ = ((farZ + nearZ) * cz - 2.0 * farZ * nearZ) / (farZ - nearZ);
  gl_Position = vec4((cx * 1.95) / max(uAspect, 0.25), cy * 1.95, clipZ, cz);
  vNorm = wnorm;
  vMat = aSizeMat.w;
  vWorldPos = wpos;
  vec3 an = abs(aNorm);
  if (an.x > 0.5) vUv = aPos.yz + 0.5;
  else if (an.y > 0.5) vUv = aPos.xz + 0.5;
  else vUv = aPos.xy + 0.5;
}`;

const GLSL_CAD_FS = `#version 300 es
precision highp float;
in vec3 vNorm;
in float vMat;
in vec2 vUv;
in vec3 vWorldPos;
uniform float uLight;
out vec4 fragColor;
vec3 cadColor(float mat, bool light) {
  if (mat < 0.5) return light ? vec3(0.76, 0.78, 0.82) : vec3(0.14, 0.16, 0.20);
  if (mat < 1.5) return light ? vec3(0.08, 0.52, 0.62) : vec3(0.14, 0.70, 0.78);
  if (mat < 2.5) return light ? vec3(0.72, 0.50, 0.14) : vec3(0.84, 0.64, 0.24);
  if (mat < 3.5) return light ? vec3(0.86, 0.46, 0.06) : vec3(0.95, 0.62, 0.12);
  if (mat < 4.5) return light ? vec3(0.82, 0.10, 0.16) : vec3(0.94, 0.20, 0.24);
  return light ? vec3(0.38, 0.46, 0.58) : vec3(0.32, 0.40, 0.54);
}
void main() {
  bool light = uLight > 0.5;
  vec3 l1 = normalize(vec3(0.58, 0.82, 0.44));
  vec3 l2 = normalize(vec3(-0.62, 0.32, -0.45));
  float diff = max(dot(vNorm, l1), 0.0) * 0.86 + max(dot(vNorm, l2), 0.0) * 0.28;
  float spec = pow(max(dot(vNorm, normalize(l1 + vec3(0.0, 0.3, 0.9))), 0.0), 32.0);
  float edge = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
  float bevel = 0.72 + 0.28 * smoothstep(0.0, 0.06, edge);
  vec3 base = cadColor(vMat, light);
  if (vMat < 0.5) {
    bool grid = abs(fract(vWorldPos.x * 2.0) - 0.5) < 0.035 || abs(fract(vWorldPos.z * 2.0) - 0.5) < 0.035;
    if (grid) base *= light ? 0.88 : 1.28;
  }
  float amb = light ? 0.42 : 0.24;
  vec3 col = base * (amb + diff) * bevel + vec3(1.0) * spec * 0.32;
  if (vMat > 3.5 && vMat < 4.5) col += vec3(0.22, 0.03, 0.04);
  fragColor = vec4(col, 1.0);
}`;

const GLSL_MESH_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNorm;
layout(location=2) in vec3 aCol;
uniform float uAspect;
uniform vec3 uCamPos;
uniform vec2 uTargetXZ;
out vec3 vNorm;
out vec3 vCol;
out vec3 vWorldPos;
out float vCamDist;
void main() {
  vec3 eye = uCamPos;
  vec3 target = vec3(uTargetXZ.x, 0.35, uTargetXZ.y);
  vec3 fwdRaw = target - eye;
  vec3 fwd = length(fwdRaw) > 1e-4 ? normalize(fwdRaw) : vec3(0.0, 0.0, -1.0);
  vec3 rRaw = cross(fwd, vec3(0.0, 1.0, 0.0));
  vec3 right = length(rRaw) > 1e-4 ? normalize(rRaw) : vec3(1.0, 0.0, 0.0);
  vec3 up = cross(right, fwd);
  vec3 rel = aPos - eye;
  float cx = dot(rel, right);
  float cy = dot(rel, up);
  float cz = dot(rel, fwd);
  float aspect = max(uAspect, 0.25);
  float fovScale = 2.144507;
  float nearZ = 0.2;
  float farZ = 80.0;
  float clipZ = ((farZ + nearZ) * cz - 2.0 * farZ * nearZ) / (farZ - nearZ);
  gl_Position = vec4((cx * fovScale) / aspect, cy * fovScale, clipZ, cz);
  vNorm = aNorm;
  vCol = aCol;
  vWorldPos = aPos;
  vCamDist = length(rel);
}`;

const GLSL_MESH_FS = `#version 300 es
precision highp float;
in vec3 vNorm;
in vec3 vCol;
in vec3 vWorldPos;
in float vCamDist;
uniform vec3 uCamPos;
uniform float uLight;
out vec4 fragColor;
void main() {
  bool light = uLight > 0.5;
  float nl = length(vNorm);
  vec3 n = nl > 1e-4 ? (vNorm / nl) : vec3(0.0, 1.0, 0.0);
  vec3 vRaw = uCamPos - vWorldPos;
  vec3 v = length(vRaw) > 1e-4 ? normalize(vRaw) : vec3(0.0, 1.0, 0.0);
  if (dot(n, v) < 0.0) n = -n;
  vec3 sun = normalize(vec3(0.55, 0.85, 0.42));
  vec3 fill = normalize(vec3(-0.65, 0.35, -0.55));
  float ndl = max(dot(n, sun), 0.0);
  float ndf = max(dot(n, fill), 0.0);
  vec3 hemiLow = light ? vec3(0.56, 0.58, 0.64) : vec3(0.11, 0.14, 0.22);
  vec3 hemiHigh = light ? vec3(0.88, 0.94, 1.0) : vec3(0.32, 0.46, 0.72);
  vec3 hemi = mix(hemiLow, hemiHigh, n.y * 0.5 + 0.5);
  vec3 h = normalize(sun + v);
  float spec = pow(max(dot(n, h), 0.0), 40.0);
  float rim = pow(1.0 - max(dot(n, v), 0.0), 3.0);
  vec3 rimTint = light ? vec3(0.95, 0.98, 1.0) : vec3(0.36, 0.68, 1.0);
  vec3 lit = vCol * (hemi * (light ? 0.62 : 0.46) + ndl * vec3(1.0, 0.97, 0.92) * 0.88 + ndf * vec3(0.52, 0.70, 1.0) * 0.32);
  lit += vec3(1.0, 0.98, 0.94) * spec * 0.36 + rimTint * rim * (light ? 0.16 : 0.34);
  float peak = max(vCol.r, max(vCol.g, vCol.b));
  lit += vCol * (smoothstep(0.93, 0.98, peak) * 0.24);
  float fog = clamp((vCamDist - 14.0) / 38.0, 0.0, 0.72);
  vec3 fogCol = light ? vec3(0.88, 0.92, 0.96) : vec3(0.05, 0.08, 0.15);
  fragColor = vec4(clamp(mix(lit, fogCol, fog), 0.0, 1.0), 1.0);
}`;

// 36 vertices x 6 floats (pos.xyz, norm.xyz) for unit cube [-0.5, 0.5]^3.
const UNIT_CUBE_VERTS = new Float32Array([
  -0.5,-0.5, 0.5, 0,0,1,   0.5,-0.5, 0.5, 0,0,1,   0.5, 0.5, 0.5, 0,0,1,
  -0.5,-0.5, 0.5, 0,0,1,   0.5, 0.5, 0.5, 0,0,1,  -0.5, 0.5, 0.5, 0,0,1,
   0.5,-0.5,-0.5, 0,0,-1, -0.5,-0.5,-0.5, 0,0,-1, -0.5, 0.5,-0.5, 0,0,-1,
   0.5,-0.5,-0.5, 0,0,-1, -0.5, 0.5,-0.5, 0,0,-1,  0.5, 0.5,-0.5, 0,0,-1,
   0.5,-0.5, 0.5, 1,0,0,   0.5,-0.5,-0.5, 1,0,0,   0.5, 0.5,-0.5, 1,0,0,
   0.5,-0.5, 0.5, 1,0,0,   0.5, 0.5,-0.5, 1,0,0,   0.5, 0.5, 0.5, 1,0,0,
  -0.5,-0.5,-0.5,-1,0,0,  -0.5,-0.5, 0.5,-1,0,0,  -0.5, 0.5, 0.5,-1,0,0,
  -0.5,-0.5,-0.5,-1,0,0,  -0.5, 0.5, 0.5,-1,0,0,  -0.5, 0.5,-0.5,-1,0,0,
  -0.5, 0.5, 0.5, 0,1,0,   0.5, 0.5, 0.5, 0,1,0,   0.5, 0.5,-0.5, 0,1,0,
  -0.5, 0.5, 0.5, 0,1,0,   0.5, 0.5,-0.5, 0,1,0,  -0.5, 0.5,-0.5, 0,1,0,
  -0.5,-0.5,-0.5, 0,-1,0,  0.5,-0.5,-0.5, 0,-1,0,  0.5,-0.5, 0.5, 0,-1,0,
  -0.5,-0.5,-0.5, 0,-1,0,  0.5,-0.5, 0.5, 0,-1,0, -0.5,-0.5, 0.5, 0,-1,0,
]);

// ---------------------------------------------------------------------------
// Utility & Codec Helpers
// ---------------------------------------------------------------------------
const textDecoder = new TextDecoder();
const textEncoder = new TextEncoder();

function decodeBase64(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function bytesToBase64Url(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(str) {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  return decodeBase64(padded);
}

async function pipeStreamBytes(bytes, stream) {
  const writer = stream.writable.getWriter();
  writer.write(bytes);
  writer.close();
  const reader = stream.readable.getReader();
  const chunks = [];
  let total = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    chunks.push(value);
    total += value.byteLength;
  }
  const out = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) {
    out.set(c, off);
    off += c.byteLength;
  }
  return out;
}

async function encodeShareState(payload) {
  const raw = textEncoder.encode(JSON.stringify(payload));
  if (typeof CompressionStream === 'function') {
    const deflated = await pipeStreamBytes(raw, new CompressionStream('deflate-raw'));
    return `z.${bytesToBase64Url(deflated)}`;
  }
  return `j.${bytesToBase64Url(raw)}`;
}

async function decodeShareState(hash) {
  if (!hash) return null;
  let prefix = '';
  if (hash.startsWith(HASH_PREFIX)) prefix = HASH_PREFIX;
  else if (hash.startsWith(LEGACY_HASH_PREFIX_V4)) prefix = LEGACY_HASH_PREFIX_V4;
  else if (hash.startsWith(LEGACY_HASH_PREFIX_V3)) prefix = LEGACY_HASH_PREFIX_V3;
  else return null;
  const token = hash.slice(prefix.length);
  if (!token) return null;
  let bytes;
  if (token.startsWith('z.')) {
    if (typeof DecompressionStream !== 'function') return null;
    bytes = await pipeStreamBytes(base64UrlToBytes(token.slice(2)), new DecompressionStream('deflate-raw'));
  } else if (token.startsWith('j.')) {
    bytes = base64UrlToBytes(token.slice(2));
  } else {
    // Legacy/plain base64url JSON attempt
    bytes = base64UrlToBytes(token);
  }
  const parsed = JSON.parse(textDecoder.decode(bytes));
  if (!parsed || typeof parsed !== 'object' || (parsed.v !== 5 && parsed.v !== 4 && parsed.v !== 3)) return null;
  return parsed;
}

// ---------------------------------------------------------------------------
// Lockstep 32-Byte Binary Input Packet Codec (little-endian DataView)
// packed u32 [24..27]:
//   bits  0..1 : mode
//   bit   2    : pdown_ptr
//   bit   3    : light
//   bit   4    : hasAction
//   bits  5..7 : (keys >>> 1) & 0x7   [UP=2, DOWN=4, LEFT=8]
//   bits  8..23: rawUnit (65535 sentinel <-> 65536)
//   bits 24..26: (keys >>> 4) & 0x7   [RIGHT=16, JUMP=32, BOOST=64]
// ---------------------------------------------------------------------------
function clampInt(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

export function encodeInputPacket32(pkt = {}) {
  const buf = new ArrayBuffer(LOCKSTEP_PACKET_BYTES);
  const view = new DataView(buf);
  const seq = (pkt.seq ?? 0) & 0xffff;
  const dt = Math.fround(pkt.dt ?? 0.016);
  const px = Math.fround(pkt.px ?? 0);
  const py = Math.fround(pkt.py ?? 0);
  const p0 = Math.fround(pkt.p0 ?? 0);
  const p1 = Math.fround(pkt.p1 ?? 0);
  const mode = (pkt.mode ?? 0) & 3;
  const pdown = (pkt.pdown & 1) ? 1 : 0;
  const keys = (((pkt.keys ?? 0) | ((pkt.pdown ?? 0) & 0x7e)) & 0x7e) >>> 0;
  const keysLo = (keys >>> 1) & 0x7;
  const keysHi = (keys >>> 4) & 0x7;
  const light = pkt.light ? 1 : 0;
  const hasAction = pkt.action ? 1 : 0;
  const rawUnit = Math.min(65535, Math.max(0, Math.round(pkt.unit ?? 0))) & 0xffff;
  const packed = (
    mode
    | (pdown << 2)
    | (light << 3)
    | (hasAction << 4)
    | (keysLo << 5)
    | (rawUnit << 8)
    | (keysHi << 24)
  ) >>> 0;
  const actPx = clampInt(Math.round((pkt.action?.px ?? px) * 4096), -32767, 32767);
  const actPy = clampInt(Math.round((pkt.action?.py ?? py) * 4096), -32767, 32767);

  view.setUint16(0, LOCKSTEP_MAGIC, true);
  view.setUint16(2, seq, true);
  view.setFloat32(4, dt, true);
  view.setFloat32(8, px, true);
  view.setFloat32(12, py, true);
  view.setFloat32(16, p0, true);
  view.setFloat32(20, p1, true);
  view.setUint32(24, packed, true);
  view.setInt16(28, actPx, true);
  view.setInt16(30, actPy, true);
  return buf;
}

export function decodeInputPacket32(buf) {
  let view;
  if (buf instanceof ArrayBuffer) {
    if (buf.byteLength !== LOCKSTEP_PACKET_BYTES) {
      throw new Error(`Invalid lockstep packet size: ${buf.byteLength} (expected ${LOCKSTEP_PACKET_BYTES})`);
    }
    view = new DataView(buf);
  } else if (ArrayBuffer.isView(buf)) {
    if (buf.byteLength !== LOCKSTEP_PACKET_BYTES) {
      throw new Error(`Invalid lockstep packet size: ${buf.byteLength} (expected ${LOCKSTEP_PACKET_BYTES})`);
    }
    view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  } else {
    throw new Error('Invalid lockstep packet buffer');
  }
  const magic = view.getUint16(0, true);
  if (magic !== LOCKSTEP_MAGIC) {
    throw new Error(`Invalid lockstep packet magic: 0x${magic.toString(16)} (expected 0x${LOCKSTEP_MAGIC.toString(16)})`);
  }
  const seq = view.getUint16(2, true);
  const dt = view.getFloat32(4, true);
  const px = view.getFloat32(8, true);
  const py = view.getFloat32(12, true);
  const p0 = view.getFloat32(16, true);
  const p1 = view.getFloat32(20, true);
  const packed = view.getUint32(24, true);
  const mode = packed & 3;
  const pdown = (packed >>> 2) & 1;
  const light = (packed >>> 3) & 1;
  const hasAction = ((packed >>> 4) & 1) !== 0;
  const keysLo = ((packed >>> 5) & 0x7) << 1;
  const rawUnit = (packed >>> 8) & 0xffff;
  const keysHi = ((packed >>> 24) & 0x7) << 4;
  const keys = (keysLo | keysHi) & 0x7e;
  const unit = rawUnit === 65535 ? 65536 : rawUnit;
  const actPx = view.getInt16(28, true);
  const actPy = view.getInt16(30, true);
  const action = hasAction
    ? { px: actPx / 4096, py: actPy / 4096, str: 2.3, rad: 0.85 }
    : null;
  return { magic, seq, dt, px, py, p0, p1, mode, pdown, keys, light, unit, action };
}

// ---------------------------------------------------------------------------
// Binary .STL Mesh Exporter (80-byte header + u32 triCount + 50 B/triangle)
// ---------------------------------------------------------------------------
export function buildBinaryStlFromAux(auxF, vertCount, indexCount) {
  const safeVerts = Math.max(0, Math.min(Math.floor(vertCount || 0), Math.floor(MESH_MAX_VERT_FLOATS / MESH_VERT_STRIDE_FLOATS)));
  const maxIdxAvail = (auxF && auxF.byteLength >= MESH_INDEX_BYTE_OFF)
    ? Math.floor((auxF.byteLength - MESH_INDEX_BYTE_OFF) / 4)
    : 0;
  const safeIdxCount = Math.max(0, Math.min(Math.floor(indexCount || 0), MESH_MAX_INDICES, maxIdxAvail));
  const triCount = (safeVerts > 0 && safeIdxCount >= 3) ? Math.floor(safeIdxCount / 3) : 0;
  const out = new ArrayBuffer(84 + 50 * triCount);
  const bytes = new Uint8Array(out);
  const header = 'Blood Gateway v5 STL export';
  for (let i = 0; i < header.length && i < 80; i++) {
    bytes[i] = header.charCodeAt(i);
  }
  const dv = new DataView(out);
  dv.setUint32(80, triCount, true);
  if (triCount === 0) return out;

  const indices = new Uint32Array(auxF.buffer, auxF.byteOffset + MESH_INDEX_BYTE_OFF, triCount * 3);
  for (let t = 0; t < triCount; t++) {
    const i0 = indices[t * 3];
    const i1 = indices[t * 3 + 1];
    const i2 = indices[t * 3 + 2];
    const off = 84 + t * 50;
    if (i0 >= safeVerts || i1 >= safeVerts || i2 >= safeVerts) {
      dv.setUint16(off + 48, 0, true);
      continue;
    }
    const o0 = i0 * MESH_VERT_STRIDE_FLOATS;
    const o1 = i1 * MESH_VERT_STRIDE_FLOATS;
    const o2 = i2 * MESH_VERT_STRIDE_FLOATS;
    const x0 = auxF[o0], y0 = auxF[o0 + 1], z0 = auxF[o0 + 2];
    const x1 = auxF[o1], y1 = auxF[o1 + 1], z1 = auxF[o1 + 2];
    const x2 = auxF[o2], y2 = auxF[o2 + 1], z2 = auxF[o2 + 2];
    const e1x = x1 - x0, e1y = y1 - y0, e1z = z1 - z0;
    const e2x = x2 - x0, e2y = y2 - y0, e2z = z2 - z0;
    let nx = e1y * e2z - e1z * e2y;
    let ny = e1z * e2x - e1x * e2z;
    let nz = e1x * e2y - e1y * e2x;
    const nLen = Math.hypot(nx, ny, nz);
    if (nLen > 1e-12) { nx /= nLen; ny /= nLen; nz /= nLen; }
    else { nx = 0; ny = 0; nz = 0; }
    dv.setFloat32(off + 0, nx, true);
    dv.setFloat32(off + 4, ny, true);
    dv.setFloat32(off + 8, nz, true);
    dv.setFloat32(off + 12, x0, true);
    dv.setFloat32(off + 16, y0, true);
    dv.setFloat32(off + 20, z0, true);
    dv.setFloat32(off + 24, x1, true);
    dv.setFloat32(off + 28, y1, true);
    dv.setFloat32(off + 32, z1, true);
    dv.setFloat32(off + 36, x2, true);
    dv.setFloat32(off + 40, y2, true);
    dv.setFloat32(off + 44, z2, true);
    dv.setUint16(off + 48, 0, true);
  }
  return out;
}

export function buildBinaryStlFromCadBoxes(auxF, boxCount) {
  const safeBoxes = Math.max(0, Math.min(Math.floor(boxCount || 0), 16, Math.floor((auxF?.length || 0) / 12)));
  const triCount = safeBoxes * 12;
  const out = new ArrayBuffer(84 + 50 * triCount);
  const bytes = new Uint8Array(out);
  const header = 'Blood Gateway v5 CAD STL export';
  for (let i = 0; i < header.length && i < 80; i++) {
    bytes[i] = header.charCodeAt(i);
  }
  const dv = new DataView(out);
  dv.setUint32(80, triCount, true);
  if (triCount === 0) return out;

  const rot3 = (vx, vy, vz, rx, ry, rz) => {
    const cz = Math.cos(rz), sz = Math.sin(rz);
    const p1x = vx * cz - vy * sz;
    const p1y = vx * sz + vy * cz;
    const p1z = vz;
    const cx = Math.cos(rx), sx = Math.sin(rx);
    const p2x = p1x;
    const p2y = p1y * cx - p1z * sx;
    const p2z = p1y * sx + p1z * cx;
    const cy = Math.cos(ry), sy = Math.sin(ry);
    return [p2x * cy + p2z * sy, p2y, -p2x * sy + p2z * cy];
  };

  let triIdx = 0;
  for (let b = 0; b < safeBoxes; b++) {
    const bo = b * 12;
    const px = auxF[bo], py = auxF[bo + 1], pz = auxF[bo + 2], rz = auxF[bo + 3];
    const sx = auxF[bo + 4], sy = auxF[bo + 5], sz = auxF[bo + 6];
    const rx = auxF[bo + 8], ry = auxF[bo + 9];

    for (let t = 0; t < 12; t++) {
      const vb = t * 18; // 3 vertices * 6 floats (pos.xyz, norm.xyz)
      const [x0, y0, z0] = rot3(UNIT_CUBE_VERTS[vb] * sx, UNIT_CUBE_VERTS[vb + 1] * sy, UNIT_CUBE_VERTS[vb + 2] * sz, rx, ry, rz);
      const [x1, y1, z1] = rot3(UNIT_CUBE_VERTS[vb + 6] * sx, UNIT_CUBE_VERTS[vb + 7] * sy, UNIT_CUBE_VERTS[vb + 8] * sz, rx, ry, rz);
      const [x2, y2, z2] = rot3(UNIT_CUBE_VERTS[vb + 12] * sx, UNIT_CUBE_VERTS[vb + 13] * sy, UNIT_CUBE_VERTS[vb + 14] * sz, rx, ry, rz);
      const wx0 = x0 + px, wy0 = y0 + py, wz0 = z0 + pz;
      const wx1 = x1 + px, wy1 = y1 + py, wz1 = z1 + pz;
      const wx2 = x2 + px, wy2 = y2 + py, wz2 = z2 + pz;

      const e1x = wx1 - wx0, e1y = wy1 - wy0, e1z = wz1 - wz0;
      const e2x = wx2 - wx0, e2y = wy2 - wy0, e2z = wz2 - wz0;
      let nx = e1y * e2z - e1z * e2y;
      let ny = e1z * e2x - e1x * e2z;
      let nz = e1x * e2y - e1y * e2x;
      const nLen = Math.hypot(nx, ny, nz);
      if (nLen > 1e-12) { nx /= nLen; ny /= nLen; nz /= nLen; }
      else { nx = 0; ny = 0; nz = 0; }

      const off = 84 + triIdx * 50;
      dv.setFloat32(off + 0, nx, true);
      dv.setFloat32(off + 4, ny, true);
      dv.setFloat32(off + 8, nz, true);
      dv.setFloat32(off + 12, wx0, true);
      dv.setFloat32(off + 16, wy0, true);
      dv.setFloat32(off + 20, wz0, true);
      dv.setFloat32(off + 24, wx1, true);
      dv.setFloat32(off + 28, wy1, true);
      dv.setFloat32(off + 32, wz1, true);
      dv.setFloat32(off + 36, wx2, true);
      dv.setFloat32(off + 40, wy2, true);
      dv.setFloat32(off + 44, wz2, true);
      dv.setUint16(off + 48, 0, true);
      triIdx++;
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Live Shader FX Presets (transform from original WASM shaders cleanly)
// ---------------------------------------------------------------------------
function transformWgslFx(origWgsl, fxKind) {
  if (!origWgsl) return '';
  const fragIdx = origWgsl.indexOf('@fragment');
  if (fragIdx < 0) return origWgsl;
  const head = origWgsl.slice(0, fragIdx);
  let body = origWgsl.slice(fragIdx);
  const inMatch = body.match(/@fragment\s+fn\s+fs_main\s*\(\s*([A-Za-z_]\w*)\s*:/);
  const inVar = inMatch ? inMatch[1] : 'i';
  const timeExpr = origWgsl.includes('u.meta0.x')
    ? 'u.meta0.x'
    : (origWgsl.includes('frame.meta0.x') ? 'frame.meta0.x' : '0.0');

  if (fxKind === 'crt') {
    const helper = `\nfn _gwFxCrt(c: vec3f, uv: vec2f, t: f32) -> vec3f {\n  let scan = 0.80 + 0.20 * sin(uv.y * 220.0 + t * 8.0);\n  let vig = clamp(1.05 - dot(uv, uv) * 0.38, 0.25, 1.0);\n  let pulse = 0.90 + 0.14 * sin(t * 5.0);\n  return clamp(c * scan * vig * pulse + vec3f(0.03, 0.0, 0.05) * (1.0 - vig), vec3f(0.0), vec3f(1.0));\n}\n`;
    body = body.replace(/return\s+vec4f\(([^;]+),\s*1\.0\)\s*;/g, (_, expr) =>
      `return vec4f(_gwFxCrt(${expr}, ${inVar}.uv, ${timeExpr}), 1.0);`
    );
    return `${head}${helper}${body}`;
  }
  if (fxKind === 'invert') {
    const helper = `\nfn _gwFxInvert(c: vec3f, t: f32) -> vec3f {\n  let inv = vec3f(1.0) - clamp(c, vec3f(0.0), vec3f(1.0));\n  let tint = vec3f(0.72 + 0.28 * sin(t * 2.2), 0.78 + 0.22 * cos(t * 1.7), 1.0);\n  return clamp(inv * (1.28 - 0.28 * inv) * tint, vec3f(0.0), vec3f(1.0));\n}\n`;
    body = body.replace(/return\s+vec4f\(([^;]+),\s*1\.0\)\s*;/g, (_, expr) =>
      `return vec4f(_gwFxInvert(${expr}, ${timeExpr}), 1.0);`
    );
    return `${head}${helper}${body}`;
  }
  return origWgsl;
}

function transformGlslFx(origGlsl, fxKind) {
  if (!origGlsl) return '';
  const mainIdx = origGlsl.indexOf('void main(');
  if (mainIdx < 0) return origGlsl;
  const head = origGlsl.slice(0, mainIdx);
  let body = origGlsl.slice(mainIdx);
  const outMatch = origGlsl.match(/\bout\s+vec4\s+([A-Za-z_]\w*)\s*;/);
  const outVar = outMatch ? outMatch[1] : 'outColor';
  const timeExpr = origGlsl.includes('uMeta[0].x') ? 'uMeta[0].x' : '0.0';
  const uvExpr = origGlsl.includes('vUv') ? '(vUv * 2.0 - 1.0)' : 'vec2(0.0)';
  const outRe = new RegExp(`\\b${outVar}\\s*=\\s*vec4\\(([^;]+),\\s*1\\.0\\)\\s*;`, 'g');

  if (fxKind === 'crt') {
    const helper = `\nvec3 _gwFxCrt(vec3 c, vec2 uv, float t) {\n  float scan = 0.80 + 0.20 * sin(uv.y * 220.0 + t * 8.0);\n  float vig = clamp(1.05 - dot(uv, uv) * 0.38, 0.25, 1.0);\n  float pulse = 0.90 + 0.14 * sin(t * 5.0);\n  return clamp(c * scan * vig * pulse + vec3(0.03, 0.0, 0.05) * (1.0 - vig), 0.0, 1.0);\n}\n`;
    body = body.replace(outRe, (_, expr) =>
      `${outVar} = vec4(_gwFxCrt(${expr}, ${uvExpr}, ${timeExpr}), 1.0);`
    );
    return `${head}${helper}${body}`;
  }
  if (fxKind === 'invert') {
    const helper = `\nvec3 _gwFxInvert(vec3 c, float t) {\n  vec3 inv = vec3(1.0) - clamp(c, 0.0, 1.0);\n  vec3 tint = vec3(0.72 + 0.28 * sin(t * 2.2), 0.78 + 0.22 * cos(t * 1.7), 1.0);\n  return clamp(inv * (1.28 - 0.28 * inv) * tint, 0.0, 1.0);\n}\n`;
    body = body.replace(outRe, (_, expr) =>
      `${outVar} = vec4(_gwFxInvert(${expr}, ${timeExpr}), 1.0);`
    );
    return `${head}${helper}${body}`;
  }
  return origGlsl;
}

function f32FromBits(u32) {
  const buf = new ArrayBuffer(4);
  new Uint32Array(buf)[0] = u32;
  return new Float32Array(buf)[0];
}

function isLightTheme() {
  return document.documentElement.classList.contains('light');
}

function formatBytes(b) {
  return b >= 1024 ? `${(b / 1024).toFixed(1)} KB` : `${b} B`;
}

function decodeCommands(cmdView) {
  const count = cmdView[2];
  const lines = [];
  for (let i = 0; i < count; i++) {
    const b = CMD_HDR_LEN + i * CMD_STRIDE;
    const op = cmdView[b];
    const a = cmdView[b + 1], c = cmdView[b + 2], d = cmdView[b + 3], e = cmdView[b + 4], f = cmdView[b + 5], g = cmdView[b + 7];
    if (op === CMD_BEGIN_FRAME) lines.push(`BEGIN_FRAME(slot=${e}, fence=#${d})`);
    else if (op === CMD_UPLOAD_BUFFER) lines.push(`UPLOAD(${BUF_NAMES[a] || a}+${c}, ${f}B)`);
    else if (op === CMD_DISPATCH_COMPUTE) {
      lines.push(a === PIPE_CUSTOM_COMPUTE
        ? `DISPATCH(${PIPE_NAMES[a] || a}, ${c}×${d}wg)`
        : `DISPATCH(${PIPE_NAMES[a] || a}, ${d}×${e}wg)`);
    } else if (op === CMD_BEGIN_RENDER_PASS) lines.push('BEGIN_RENDER_PASS');
    else if (op === CMD_DRAW_INSTANCED) lines.push(`DRAW_INSTANCED(${PIPE_NAMES[a] || a}, ${d}×${e})`);
    else if (op === CMD_DRAW_INDEXED) lines.push(`DRAW_INDEXED(${PIPE_NAMES[a] || a}, v=${c}, i=${d})`);
    else if (op === CMD_DRAW_FULLSCREEN) lines.push(`DRAW_FULLSCREEN(${PIPE_NAMES[a] || a}, steps=${a === PIPE_RENDER_CUSTOM_FS ? g : f})`);
    else if (op === CMD_END_RENDER_PASS) lines.push('END_RENDER_PASS');
    else if (op === CMD_SUBMIT_FENCE) lines.push(`SUBMIT_FENCE(#${d}, dev=${c}, res=${f})`);
    else if (op === CMD_RETIRE_RESOURCE) lines.push(`RETIRE_RESOURCE(gen=${a})`);
    else lines.push(`OP_${op}`);
  }
  return lines;
}

// Projects CAD scene Y-up contact coordinates into particle NDC using the exact
// orbital camera math from WGSL_CAD / GLSL_CAD and inverse aspect scaling of WGSL_PARTICLES.
function projectCadToParticleWorld(cx, cy, cz, yaw, pitch, dist, aspect) {
  const safeDist = Math.max(dist, 1.5);
  const safeAspect = Math.max(aspect, 0.25);
  const cp = Math.cos(pitch);
  const rox = Math.sin(yaw) * cp * safeDist;
  const roy = Math.sin(pitch) * safeDist;
  const roz = Math.cos(yaw) * cp * safeDist;

  const roLen = Math.hypot(rox, roy, roz) || 1;
  const fx = -rox / roLen;
  const fy = -roy / roLen;
  const fz = -roz / roLen;

  // right = normalize(cross(fwd, (0, 1, 0))) = normalize((-fz, 0, fx))
  let rx = -fz;
  let ry = 0;
  let rz = fx;
  const rLen = Math.hypot(rx, ry, rz) || 1;
  rx /= rLen; ry /= rLen; rz /= rLen;

  // up = cross(right, fwd)
  const ux = ry * fz - rz * fy;
  const uy = rz * fx - rx * fz;
  const uz = rx * fy - ry * fx;

  const relx = cx - rox;
  const rely = cy - roy;
  const relz = cz - roz;

  const camX = relx * rx + rely * ry + relz * rz;
  const camY = relx * ux + rely * uy + relz * uz;
  const camZ = Math.max(relx * fx + rely * fy + relz * fz, 0.15);

  const worldX = (camX * 1.95) / camZ;
  const worldY = (camY * 1.95) / camZ;
  return {
    x: Math.max(-safeAspect * 0.98, Math.min(safeAspect * 0.98, worldX)),
    y: Math.max(-0.98, Math.min(0.98, worldY)),
  };
}

// ---------------------------------------------------------------------------
// WebGPU Executor (shared across hot-swapped cartridges + dynamic shaders)
// ---------------------------------------------------------------------------
async function createWebGPUExecutor(canvas, onLost) {
  if (!navigator.gpu) return null;
  const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
  if (!adapter) return null;
  const device = await adapter.requestDevice();
  device.addEventListener('uncapturederror', (ev) => {
    console.error('[WebGPU uncapturederror]', ev?.error?.message || ev?.error || ev);
  });
  const ctx = canvas.getContext('webgpu');
  if (!ctx) return null;
  const format = navigator.gpu.getPreferredCanvasFormat();
  ctx.configure({ device, format, alphaMode: 'opaque' });

  let depthTex = device.createTexture({
    size: [Math.max(2, canvas.width), Math.max(2, canvas.height)],
    format: 'depth24plus',
    usage: GPUTextureUsage.RENDER_ATTACHMENT,
  });

  const simBytes = MAX_GPU_ENTITIES * INST_STRIDE * 4;
  const buffers = {
    [BUF_UNIFORM_RING]: device.createBuffer({ size: RING_BUF_BYTES, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }),
    [BUF_SIM_A]: device.createBuffer({ size: simBytes, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST }),
    [BUF_SIM_B]: device.createBuffer({ size: simBytes, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST }),
    [BUF_SCENE_AUX]: device.createBuffer({ size: MAX_AUX_BYTES, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST }),
    [BUF_MESH_VERTS]: device.createBuffer({ size: MESH_MAX_VERT_BYTES, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST }),
    [BUF_MESH_INDICES]: device.createBuffer({ size: MESH_MAX_INDEX_BYTES, usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST }),
    [BUF_CUSTOM_STORAGE_A]: device.createBuffer({ size: CUSTOM_STORAGE_BYTES, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST }),
    [BUF_CUSTOM_STORAGE_B]: device.createBuffer({ size: CUSTOM_STORAGE_BYTES, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST }),
  };
  const zeroCustomStorage = new Uint8Array(CUSTOM_STORAGE_BYTES);
  device.queue.writeBuffer(buffers[BUF_CUSTOM_STORAGE_A], 0, zeroCustomStorage);
  device.queue.writeBuffer(buffers[BUF_CUSTOM_STORAGE_B], 0, zeroCustomStorage);
  const gridBuf = device.createBuffer({ size: GRID_CELLS * 5 * 4, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });

  const computeBgl = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'uniform', hasDynamicOffset: true, minBindingSize: UNIFORM_BYTES } },
      { binding: 1, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'read-only-storage' } },
      { binding: 2, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } },
      { binding: 3, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } },
    ],
  });
  const customComputeBgl = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'uniform', hasDynamicOffset: true, minBindingSize: UNIFORM_BYTES } },
      { binding: 1, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'read-only-storage' } },
      { binding: 2, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } },
    ],
  });
  const partRenderBgl = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: 'uniform', hasDynamicOffset: true, minBindingSize: UNIFORM_BYTES } },
      { binding: 1, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } },
    ],
  });
  const sdfBgl = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: GPUShaderStage.FRAGMENT, buffer: { type: 'uniform', hasDynamicOffset: true, minBindingSize: UNIFORM_BYTES } },
      { binding: 1, visibility: GPUShaderStage.FRAGMENT, buffer: { type: 'uniform', minBindingSize: 256 } },
    ],
  });
  const customBgl2 = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: 'uniform', hasDynamicOffset: true, minBindingSize: UNIFORM_BYTES } },
      { binding: 1, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: 'read-only-storage', minBindingSize: 256 } },
    ],
  });
  const customBgl3 = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: 'uniform', hasDynamicOffset: true, minBindingSize: UNIFORM_BYTES } },
      { binding: 1, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: 'read-only-storage', minBindingSize: 256 } },
      { binding: 2, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: 'read-only-storage' } },
    ],
  });
  const indexedBgl = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: 'uniform', hasDynamicOffset: true, minBindingSize: UNIFORM_BYTES } },
    ],
  });
  const waveBgl = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: 'uniform', hasDynamicOffset: true, minBindingSize: UNIFORM_BYTES } },
      { binding: 1, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } },
    ],
  });
  const cadCubeBuf = device.createBuffer({
    size: UNIT_CUBE_VERTS.byteLength,
    usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
  });
  device.queue.writeBuffer(cadCubeBuf, 0, UNIT_CUBE_VERTS);

  device.pushErrorScope('validation');
  const computeMod = device.createShaderModule({ label: 'WGSL_COMPUTE', code: WGSL_COMPUTE });
  const partMod = device.createShaderModule({ label: 'WGSL_PARTICLES', code: WGSL_PARTICLES });
  const sdfMod = device.createShaderModule({ label: 'WGSL_SDF', code: WGSL_SDF });
  const waveMod = device.createShaderModule({ label: 'WGSL_WAVE', code: WGSL_WAVE });
  const cadMod = device.createShaderModule({ label: 'WGSL_CAD', code: WGSL_CAD });
  const meshMod = device.createShaderModule({ label: 'WGSL_INDEXED_MESH', code: WGSL_INDEXED_MESH });

  const computeLayout = device.createPipelineLayout({ bindGroupLayouts: [computeBgl] });
  const computePipes = {
    [PIPE_GRID_CLEAR]: device.createComputePipeline({ layout: computeLayout, compute: { module: computeMod, entryPoint: 'cs_grid_clear' } }),
    [PIPE_GRID_BIN]: device.createComputePipeline({ layout: computeLayout, compute: { module: computeMod, entryPoint: 'cs_grid_bin' } }),
    [PIPE_SIM_STEP]: device.createComputePipeline({ layout: computeLayout, compute: { module: computeMod, entryPoint: 'cs_sim_step' } }),
  };

  const makePartPipe = (blend) => device.createRenderPipeline({
    layout: device.createPipelineLayout({ bindGroupLayouts: [partRenderBgl] }),
    vertex: { module: partMod, entryPoint: 'vs_main' },
    fragment: { module: partMod, entryPoint: 'fs_main', targets: [{ format, blend }] },
    primitive: { topology: 'triangle-list' },
  });
  const additiveBlend = {
    color: { srcFactor: 'one', dstFactor: 'one', operation: 'add' },
    alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' },
  };
  const renderPipes = {
    [PIPE_RENDER_GPU_DARK]: makePartPipe(additiveBlend),
    [PIPE_RENDER_GPU_LIGHT]: makePartPipe({
      color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' },
      alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' },
    }),
    [PIPE_RENDER_SDF]: device.createRenderPipeline({
      layout: device.createPipelineLayout({ bindGroupLayouts: [sdfBgl] }),
      vertex: { module: sdfMod, entryPoint: 'vs_main' },
      fragment: { module: sdfMod, entryPoint: 'fs_main', targets: [{ format }] },
      primitive: { topology: 'triangle-list' },
    }),
    [PIPE_RENDER_WAVE_MESH]: device.createRenderPipeline({
      layout: device.createPipelineLayout({ bindGroupLayouts: [waveBgl] }),
      vertex: { module: waveMod, entryPoint: 'vs_main' },
      fragment: { module: waveMod, entryPoint: 'fs_main', targets: [{ format }] },
      primitive: { topology: 'triangle-list' },
      depthStencil: { format: 'depth24plus', depthWriteEnabled: true, depthCompare: 'less' },
    }),
    [PIPE_RENDER_CAD_RIG]: device.createRenderPipeline({
      layout: device.createPipelineLayout({ bindGroupLayouts: [waveBgl] }),
      vertex: {
        module: cadMod,
        entryPoint: 'vs_main',
        buffers: [{
          arrayStride: 24,
          attributes: [
            { shaderLocation: 0, offset: 0, format: 'float32x3' },
            { shaderLocation: 1, offset: 12, format: 'float32x3' },
          ],
        }],
      },
      fragment: { module: cadMod, entryPoint: 'fs_main', targets: [{ format }] },
      primitive: { topology: 'triangle-list' },
      depthStencil: { format: 'depth24plus', depthWriteEnabled: true, depthCompare: 'less' },
    }),
    [PIPE_RENDER_INDEXED_MESH]: device.createRenderPipeline({
      layout: device.createPipelineLayout({ bindGroupLayouts: [indexedBgl] }),
      vertex: {
        module: meshMod,
        entryPoint: 'vs_main',
        buffers: [{
          arrayStride: MESH_VERT_STRIDE_BYTES,
          attributes: [
            { shaderLocation: 0, offset: 0, format: 'float32x3' },
            { shaderLocation: 1, offset: 12, format: 'float32x3' },
            { shaderLocation: 2, offset: 24, format: 'float32x3' },
          ],
        }],
      },
      fragment: { module: meshMod, entryPoint: 'fs_main', targets: [{ format }] },
      primitive: { topology: 'triangle-list', cullMode: 'none' },
      depthStencil: { format: 'depth24plus', depthWriteEnabled: true, depthCompare: 'less' },
    }),
  };
  const initValErr = await device.popErrorScope();
  if (initValErr) {
    device.destroy();
    throw new Error(`WebGPU built-in pipeline validation failed: ${initValErr.message}`);
  }

  const computeBgs = [
    device.createBindGroup({
      layout: computeBgl,
      entries: [
        { binding: 0, resource: { buffer: buffers[BUF_UNIFORM_RING], offset: 0, size: UNIFORM_BYTES } },
        { binding: 1, resource: { buffer: buffers[BUF_SIM_A] } },
        { binding: 2, resource: { buffer: buffers[BUF_SIM_B] } },
        { binding: 3, resource: { buffer: gridBuf } },
      ],
    }),
    device.createBindGroup({
      layout: computeBgl,
      entries: [
        { binding: 0, resource: { buffer: buffers[BUF_UNIFORM_RING], offset: 0, size: UNIFORM_BYTES } },
        { binding: 1, resource: { buffer: buffers[BUF_SIM_B] } },
        { binding: 2, resource: { buffer: buffers[BUF_SIM_A] } },
        { binding: 3, resource: { buffer: gridBuf } },
      ],
    }),
  ];
  const customComputeBgs = [
    device.createBindGroup({
      layout: customComputeBgl,
      entries: [
        { binding: 0, resource: { buffer: buffers[BUF_UNIFORM_RING], offset: 0, size: UNIFORM_BYTES } },
        { binding: 1, resource: { buffer: buffers[BUF_CUSTOM_STORAGE_A] } },
        { binding: 2, resource: { buffer: buffers[BUF_CUSTOM_STORAGE_B] } },
      ],
    }),
    device.createBindGroup({
      layout: customComputeBgl,
      entries: [
        { binding: 0, resource: { buffer: buffers[BUF_UNIFORM_RING], offset: 0, size: UNIFORM_BYTES } },
        { binding: 1, resource: { buffer: buffers[BUF_CUSTOM_STORAGE_B] } },
        { binding: 2, resource: { buffer: buffers[BUF_CUSTOM_STORAGE_A] } },
      ],
    }),
  ];
  const partRenderBgs = [
    device.createBindGroup({
      layout: partRenderBgl,
      entries: [
        { binding: 0, resource: { buffer: buffers[BUF_UNIFORM_RING], offset: 0, size: UNIFORM_BYTES } },
        { binding: 1, resource: { buffer: buffers[BUF_SIM_B] } },
      ],
    }),
    device.createBindGroup({
      layout: partRenderBgl,
      entries: [
        { binding: 0, resource: { buffer: buffers[BUF_UNIFORM_RING], offset: 0, size: UNIFORM_BYTES } },
        { binding: 1, resource: { buffer: buffers[BUF_SIM_A] } },
      ],
    }),
  ];
  const sdfBg = device.createBindGroup({
    layout: sdfBgl,
    entries: [
      { binding: 0, resource: { buffer: buffers[BUF_UNIFORM_RING], offset: 0, size: UNIFORM_BYTES } },
      { binding: 1, resource: { buffer: buffers[BUF_SCENE_AUX], offset: 0, size: 256 } },
    ],
  });
  const customBg2 = device.createBindGroup({
    layout: customBgl2,
    entries: [
      { binding: 0, resource: { buffer: buffers[BUF_UNIFORM_RING], offset: 0, size: UNIFORM_BYTES } },
      { binding: 1, resource: { buffer: buffers[BUF_SCENE_AUX] } },
    ],
  });
  const customBgs3 = [
    device.createBindGroup({
      layout: customBgl3,
      entries: [
        { binding: 0, resource: { buffer: buffers[BUF_UNIFORM_RING], offset: 0, size: UNIFORM_BYTES } },
        { binding: 1, resource: { buffer: buffers[BUF_SCENE_AUX] } },
        { binding: 2, resource: { buffer: buffers[BUF_CUSTOM_STORAGE_B] } },
      ],
    }),
    device.createBindGroup({
      layout: customBgl3,
      entries: [
        { binding: 0, resource: { buffer: buffers[BUF_UNIFORM_RING], offset: 0, size: UNIFORM_BYTES } },
        { binding: 1, resource: { buffer: buffers[BUF_SCENE_AUX] } },
        { binding: 2, resource: { buffer: buffers[BUF_CUSTOM_STORAGE_A] } },
      ],
    }),
  ];
  const indexedBg = device.createBindGroup({
    layout: indexedBgl,
    entries: [
      { binding: 0, resource: { buffer: buffers[BUF_UNIFORM_RING], offset: 0, size: UNIFORM_BYTES } },
    ],
  });
  const waveBg = device.createBindGroup({
    layout: waveBgl,
    entries: [
      { binding: 0, resource: { buffer: buffers[BUF_UNIFORM_RING], offset: 0, size: UNIFORM_BYTES } },
      { binding: 1, resource: { buffer: buffers[BUF_SCENE_AUX] } },
    ],
  });

  const customPipeCache = new Map();
  const activeCustomByCart = new Map();
  const customComputePipeCache = new Map();
  const activeComputeByCart = new Map();
  let activeCustomKey = null;
  let activeComputeKey = null;
  let lastCustomComputeDst = 0; // 0 -> B, 1 -> A
  let dead = false;
  device.lost.then((info) => {
    if (!dead && onLost) onLost(info?.message || 'WebGPU device lost');
  });

  return {
    name: 'WebGPU Compute + Render',
    gpuCompute: true,
    selectCustomShader(cartId) {
      activeCustomKey = activeCustomByCart.get(cartId) || null;
      activeComputeKey = activeComputeByCart.get(cartId) || null;
    },
    clearCustomStorage() {
      if (dead) return;
      device.queue.writeBuffer(buffers[BUF_CUSTOM_STORAGE_A], 0, zeroCustomStorage);
      device.queue.writeBuffer(buffers[BUF_CUSTOM_STORAGE_B], 0, zeroCustomStorage);
      lastCustomComputeDst = 0;
    },
    async compileCustomShader(cartId, wgslSrc, _glslSrc, opts = {}) {
      const t0 = performance.now();
      const force = Boolean(opts && opts.force);
      const computeWgsl = typeof opts?.computeWgsl === 'string' ? opts.computeWgsl : '';
      const errors = [];

      // 1. Optional Custom Compute Shader (PIPE_CUSTOM_COMPUTE = 101)
      if (computeWgsl && computeWgsl.trim()) {
        const cKey = `${cartId}\n__compute__\n${computeWgsl}`;
        if (!force && customComputePipeCache.has(cKey)) {
          activeComputeByCart.set(cartId, cKey);
          activeComputeKey = cKey;
        } else {
          device.pushErrorScope('validation');
          let cPipe = null;
          let cErr = '';
          try {
            const cMod = device.createShaderModule({ code: computeWgsl });
            if (typeof cMod.getCompilationInfo === 'function') {
              const info = await cMod.getCompilationInfo();
              const errs = info.messages.filter((m) => m.type === 'error');
              if (errs.length > 0) {
                cErr = errs.map((m) => `L${m.lineNum}:${m.linePos} ${m.message}`).join('; ');
              }
            }
            if (!cErr) {
              cPipe = device.createComputePipeline({
                layout: device.createPipelineLayout({ bindGroupLayouts: [customComputeBgl] }),
                compute: { module: cMod, entryPoint: 'cs_main' },
              });
            }
          } catch (err) {
            cErr = err?.message || String(err);
          }
          const cValErr = await device.popErrorScope();
          if (cValErr) cErr = cErr || cValErr.message;
          if (cErr || !cPipe) {
            // Preserve last-good compute pipeline on compile error.
            errors.push(`Compute WGSL error (${cartId}): ${cErr || 'unknown error'}`);
          } else {
            customComputePipeCache.set(cKey, cPipe);
            activeComputeByCart.set(cartId, cKey);
            activeComputeKey = cKey;
          }
        }
      }

      // 2. Render Shader (2-binding or 3-binding depending on @binding(2) presence)
      if (!wgslSrc || !String(wgslSrc).trim()) {
        const ms = Math.max(0, performance.now() - t0);
        return { ok: false, ms, error: `Cartridge "${cartId}" did not supply WGSL shader source` };
      }
      const key = `${cartId}\n${wgslSrc}`;
      const usesComputeField = /@binding\(\s*2\s*\)/.test(wgslSrc);
      if (!force && customPipeCache.has(key)) {
        activeCustomByCart.set(cartId, key);
        activeCustomKey = key;
      } else {
        device.pushErrorScope('validation');
        let pipe = null;
        let errMsg = '';
        try {
          const mod = device.createShaderModule({ code: wgslSrc });
          if (typeof mod.getCompilationInfo === 'function') {
            const info = await mod.getCompilationInfo();
            const errs = info.messages.filter((m) => m.type === 'error');
            if (errs.length > 0) {
              errMsg = errs.map((m) => `L${m.lineNum}:${m.linePos} ${m.message}`).join('; ');
            }
          }
          if (!errMsg) {
            pipe = device.createRenderPipeline({
              layout: device.createPipelineLayout({ bindGroupLayouts: [usesComputeField ? customBgl3 : customBgl2] }),
              vertex: { module: mod, entryPoint: 'vs_main' },
              fragment: { module: mod, entryPoint: 'fs_main', targets: [{ format }] },
              primitive: { topology: 'triangle-list' },
            });
          }
        } catch (err) {
          errMsg = err?.message || String(err);
        }
        const valErr = await device.popErrorScope();
        if (valErr) errMsg = errMsg || valErr.message;
        if (errMsg || !pipe) {
          // Keep the last working pipeline active so syntax typos never black-screen the viewport.
          errors.push(`WGSL compile error (${cartId}): ${errMsg || 'unknown error'}`);
        } else {
          customPipeCache.set(key, { pipe, usesComputeField });
          activeCustomByCart.set(cartId, key);
          activeCustomKey = key;
        }
      }

      const ms = Math.max(0, performance.now() - t0);
      if (errors.length > 0) {
        return { ok: false, ms, error: errors.join(' | ') };
      }
      return { ok: true, ms, error: null };
    },
    execute(cmdView, memBuf, srcPtrs, onFenceDone, execOpts = {}) {
      const overlay = Boolean(execOpts.overlay);
      const cmdCount = cmdView[2];
      let needsDepth = false;
      if (!overlay) {
        for (let i = 0; i < cmdCount; i++) {
          const b = CMD_HDR_LEN + i * CMD_STRIDE;
          if (
            cmdView[b] === CMD_DRAW_INDEXED
            || (cmdView[b] === CMD_DRAW_INSTANCED && (cmdView[b + 1] === PIPE_RENDER_WAVE_MESH || cmdView[b + 1] === PIPE_RENDER_CAD_RIG))
          ) {
            needsDepth = true;
          }
        }
      }

      const encoder = device.createCommandEncoder();
      let computePass = null;
      let renderPass = null;

      for (let i = 0; i < cmdCount; i++) {
        const b = CMD_HDR_LEN + i * CMD_STRIDE;
        const op = cmdView[b];
        if (op === CMD_UPLOAD_BUFFER) {
          const resId = cmdView[b + 1], dstOff = cmdView[b + 2], srcKind = cmdView[b + 3], srcOff = cmdView[b + 4], byteLen = cmdView[b + 5];
          const buf = resId === BUF_INST_CPU ? buffers[BUF_SIM_B] : buffers[resId];
          const base = srcKind === SRC_UNIFORMS ? srcPtrs.uniPtr : srcPtrs.auxPtr;
          if (buf && byteLen > 0) {
            const avail = Math.max(0, memBuf.byteLength - (base + srcOff));
            const len = Math.min(byteLen, buf.size - dstOff, avail) & ~3;
            if (len > 0) device.queue.writeBuffer(buf, dstOff, memBuf, base + srcOff, len);
          }
        } else if (op === CMD_DISPATCH_COMPUTE) {
          if (renderPass) { renderPass.end(); renderPass = null; }
          const pipeId = cmdView[b + 1];
          if (pipeId === PIPE_CUSTOM_COMPUTE) {
            const cPipe = activeComputeKey ? customComputePipeCache.get(activeComputeKey) : null;
            if (cPipe) {
              if (!computePass) computePass = encoder.beginComputePass();
              const wgX = cmdView[b + 2] || 8;
              const wgY = cmdView[b + 3] || 8;
              const wgZ = cmdView[b + 4] || 1;
              const pp = cmdView[b + 5] & 1;
              const ringOff = cmdView[b + 6];
              computePass.setPipeline(cPipe);
              computePass.setBindGroup(0, customComputeBgs[pp], [ringOff]);
              computePass.dispatchWorkgroups(wgX, wgY, wgZ);
              lastCustomComputeDst = pp;
            }
          } else if (computePipes[pipeId]) {
            if (!computePass) computePass = encoder.beginComputePass();
            computePass.setPipeline(computePipes[pipeId]);
            computePass.setBindGroup(0, computeBgs[cmdView[b + 2] & 1], [cmdView[b + 6]]);
            computePass.dispatchWorkgroups(cmdView[b + 3], cmdView[b + 4], cmdView[b + 5]);
          }
        } else if (op === CMD_BEGIN_RENDER_PASS) {
          if (computePass) { computePass.end(); computePass = null; }
          const curTex = ctx.getCurrentTexture();
          if (needsDepth && (depthTex.width !== curTex.width || depthTex.height !== curTex.height)) {
            depthTex.destroy();
            depthTex = device.createTexture({
              size: [Math.max(1, curTex.width), Math.max(1, curTex.height)],
              format: 'depth24plus',
              usage: GPUTextureUsage.RENDER_ATTACHMENT,
            });
          }
          const desc = {
            colorAttachments: [{
              view: curTex.createView(),
              clearValue: { r: f32FromBits(cmdView[b + 1]), g: f32FromBits(cmdView[b + 2]), b: f32FromBits(cmdView[b + 3]), a: f32FromBits(cmdView[b + 4]) },
              loadOp: overlay ? 'load' : 'clear',
              storeOp: 'store',
            }],
          };
          if (needsDepth) {
            desc.depthStencilAttachment = {
              view: depthTex.createView(),
              depthClearValue: 1.0,
              depthLoadOp: 'clear',
              depthStoreOp: 'discard',
            };
          }
          renderPass = encoder.beginRenderPass(desc);
        } else if (op === CMD_DRAW_INDEXED && renderPass) {
          const pipeId = cmdView[b + 1], vCount = cmdView[b + 2], iCount = cmdView[b + 3], ringOff = cmdView[b + 4];
          if (vCount > 0 && iCount > 0) {
            renderPass.setPipeline(renderPipes[pipeId] || renderPipes[PIPE_RENDER_INDEXED_MESH]);
            renderPass.setBindGroup(0, indexedBg, [ringOff]);
            renderPass.setVertexBuffer(0, buffers[BUF_MESH_VERTS]);
            renderPass.setIndexBuffer(buffers[BUF_MESH_INDICES], 'uint32');
            renderPass.drawIndexed(Math.min(iCount, MESH_MAX_INDICES));
          }
        } else if (op === CMD_DRAW_INSTANCED && renderPass) {
          const pipeId = cmdView[b + 1], bgId = cmdView[b + 2], vCount = cmdView[b + 3], iCount = cmdView[b + 4], ringOff = cmdView[b + 5], lightFlag = cmdView[b + 6];
          const chosenPipeId = overlay
            ? PIPE_RENDER_GPU_DARK
            : (pipeId === PIPE_RENDER_CPU ? (lightFlag ? PIPE_RENDER_GPU_LIGHT : PIPE_RENDER_GPU_DARK) : pipeId);
          renderPass.setPipeline(renderPipes[chosenPipeId] || renderPipes[PIPE_RENDER_GPU_DARK]);
          if (pipeId === PIPE_RENDER_CAD_RIG) {
            renderPass.setVertexBuffer(0, cadCubeBuf);
            renderPass.setBindGroup(0, waveBg, [ringOff]);
          } else if (pipeId === PIPE_RENDER_WAVE_MESH) {
            renderPass.setBindGroup(0, waveBg, [ringOff]);
          } else if (pipeId === PIPE_RENDER_CPU) {
            renderPass.setBindGroup(0, partRenderBgs[0], [ringOff]);
          } else {
            renderPass.setBindGroup(0, partRenderBgs[bgId & 1], [ringOff]);
          }
          renderPass.draw(vCount, iCount, 0, 0);
        } else if (op === CMD_DRAW_FULLSCREEN && renderPass) {
          const pipeId = cmdView[b + 1];
          const ringOff = pipeId === PIPE_RENDER_CUSTOM_FS ? cmdView[b + 5] : cmdView[b + 3];
          if (pipeId === PIPE_RENDER_CUSTOM_FS) {
            const entry = activeCustomKey ? customPipeCache.get(activeCustomKey) : null;
            if (!entry) continue;
            renderPass.setPipeline(entry.pipe);
            renderPass.setBindGroup(0, entry.usesComputeField ? customBgs3[lastCustomComputeDst & 1] : customBg2, [ringOff]);
          } else {
            renderPass.setPipeline(renderPipes[pipeId] || renderPipes[PIPE_RENDER_SDF]);
            renderPass.setBindGroup(0, sdfBg, [ringOff]);
          }
          renderPass.draw(3, 1, 0, 0);
        } else if (op === CMD_END_RENDER_PASS) {
          if (renderPass) { renderPass.end(); renderPass = null; }
        } else if (op === CMD_SUBMIT_FENCE) {
          if (computePass) { computePass.end(); computePass = null; }
          if (renderPass) { renderPass.end(); renderPass = null; }
          const ep = cmdView[b + 1], dg = cmdView[b + 2], ser = cmdView[b + 3];
          device.queue.submit([encoder.finish()]);
          device.queue.onSubmittedWorkDone().then(() => {
            if (!dead) onFenceDone(ep, dg, ser);
          }).catch(() => {});
          return;
        }
      }
      if (computePass) computePass.end();
      if (renderPass) renderPass.end();
      device.queue.submit([encoder.finish()]);
    },
    resize(w, h) {
      canvas.width = w;
      canvas.height = h;
      ctx.configure({ device, format, alphaMode: 'opaque' });
      depthTex.destroy();
      depthTex = device.createTexture({
        size: [Math.max(2, w), Math.max(2, h)],
        format: 'depth24plus',
        usage: GPUTextureUsage.RENDER_ATTACHMENT,
      });
    },
    dispose() {
      dead = true;
      customPipeCache.clear();
      customComputePipeCache.clear();
      depthTex.destroy();
      cadCubeBuf.destroy();
      for (const k of Object.keys(buffers)) buffers[k].destroy();
      gridBuf.destroy();
      device.destroy();
    },
  };
}

// ---------------------------------------------------------------------------
// WebGL2 Executor (built-in pipelines + dynamic GLSL ES 3.00 fragment compiler)
// ---------------------------------------------------------------------------
function createWebGL2Executor(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, depth: true, preserveDrawingBuffer: false });
  if (!gl) return null;

  const compileSafe = (type, src, label) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(s) || 'compile failed';
      gl.deleteShader(s);
      return { shader: null, error: `${label} shader compile error: ${log}` };
    }
    return { shader: s, error: null };
  };
  const linkSafe = (vsSrc, fsSrc, label) => {
    const vsRes = compileSafe(gl.VERTEX_SHADER, vsSrc, `${label} VS`);
    if (vsRes.error) return { prog: null, error: vsRes.error };
    const fsRes = compileSafe(gl.FRAGMENT_SHADER, fsSrc, `${label} FS`);
    if (fsRes.error) {
      gl.deleteShader(vsRes.shader);
      return { prog: null, error: fsRes.error };
    }
    const p = gl.createProgram();
    gl.attachShader(p, vsRes.shader);
    gl.attachShader(p, fsRes.shader);
    gl.linkProgram(p);
    gl.deleteShader(vsRes.shader);
    gl.deleteShader(fsRes.shader);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(p) || 'link failed';
      gl.deleteProgram(p);
      return { prog: null, error: `${label} link error: ${log}` };
    }
    return { prog: p, error: null };
  };
  const link = (vsSrc, fsSrc, label) => {
    const res = linkSafe(vsSrc, fsSrc, label);
    if (res.error) throw new Error(res.error);
    return res.prog;
  };

  // Particle program + VAO
  const partProg = link(GLSL_PART_VS, GLSL_PART_FS, 'Particles');
  const partVao = gl.createVertexArray();
  gl.bindVertexArray(partVao);
  const partCornerBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, partCornerBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const instBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, instBuf);
  gl.bufferData(gl.ARRAY_BUFFER, MAX_CPU_ENTITIES * INST_STRIDE * 4, gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 4, gl.FLOAT, false, INST_STRIDE * 4, 0);
  gl.vertexAttribDivisor(1, 1);
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 4, gl.FLOAT, false, INST_STRIDE * 4, 16);
  gl.vertexAttribDivisor(2, 1);
  const uPartAspect = gl.getUniformLocation(partProg, 'uAspect');
  const uPartLight = gl.getUniformLocation(partProg, 'uLight');
  const uPartMode = gl.getUniformLocation(partProg, 'uMode');

  // SDF Raymarcher program + empty VAO
  const sdfProg = link(GLSL_SDF_VS, GLSL_SDF_FS, 'SDF');
  const sdfVao = gl.createVertexArray();
  const uSdfAspect = gl.getUniformLocation(sdfProg, 'uAspect');
  const uSdfScene = gl.getUniformLocation(sdfProg, 'uScene[0]');

  // Wave PDE Mesh program + VAO
  const waveProg = link(GLSL_WAVE_VS, GLSL_WAVE_FS, 'WaveMesh');
  const waveVao = gl.createVertexArray();
  gl.bindVertexArray(waveVao);
  const waveCornerBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, waveCornerBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-0.5, -0.5, 0.5, -0.5, -0.5, 0.5, -0.5, 0.5, 0.5, -0.5, 0.5, 0.5]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const waveCellBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, waveCellBuf);
  gl.bufferData(gl.ARRAY_BUFFER, MAX_AUX_BYTES, gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 16, 0);
  gl.vertexAttribDivisor(1, 1);
  const uWaveGrid = gl.getUniformLocation(waveProg, 'uGrid');
  const uWaveAspect = gl.getUniformLocation(waveProg, 'uAspect');
  const uWaveTime = gl.getUniformLocation(waveProg, 'uTime');
  const uWaveLight = gl.getUniformLocation(waveProg, 'uLight');

  // CAD Motion Lab program + VAO
  const cadProg = link(GLSL_CAD_VS, GLSL_CAD_FS, 'CadRig');
  const cadVao = gl.createVertexArray();
  gl.bindVertexArray(cadVao);
  const cadCubeBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, cadCubeBuf);
  gl.bufferData(gl.ARRAY_BUFFER, UNIT_CUBE_VERTS, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
  const cadBoxBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, cadBoxBuf);
  gl.bufferData(gl.ARRAY_BUFFER, 16 * 12 * 4, gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 48, 0);
  gl.vertexAttribDivisor(2, 1);
  gl.enableVertexAttribArray(3);
  gl.vertexAttribPointer(3, 4, gl.FLOAT, false, 48, 16);
  gl.vertexAttribDivisor(3, 1);
  gl.enableVertexAttribArray(4);
  gl.vertexAttribPointer(4, 4, gl.FLOAT, false, 48, 32);
  gl.vertexAttribDivisor(4, 1);
  const uCadAspect = gl.getUniformLocation(cadProg, 'uAspect');
  const uCadCam = gl.getUniformLocation(cadProg, 'uCam');
  const uCadLight = gl.getUniformLocation(cadProg, 'uLight');

  // Indexed 3D Mesh program + VAO (36 B/vert: pos3@0, norm3@12, col3@24 + uint32 indices)
  const meshProg = link(GLSL_MESH_VS, GLSL_MESH_FS, 'IndexedMesh');
  const meshVao = gl.createVertexArray();
  gl.bindVertexArray(meshVao);
  const meshVertBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, meshVertBuf);
  gl.bufferData(gl.ARRAY_BUFFER, MESH_MAX_VERT_BYTES, gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, MESH_VERT_STRIDE_BYTES, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, MESH_VERT_STRIDE_BYTES, 12);
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 3, gl.FLOAT, false, MESH_VERT_STRIDE_BYTES, 24);
  const meshIdxBuf = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, meshIdxBuf);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, MESH_MAX_INDEX_BYTES, gl.DYNAMIC_DRAW);
  gl.bindVertexArray(null);
  const uMeshAspect = gl.getUniformLocation(meshProg, 'uAspect');
  const uMeshCamPos = gl.getUniformLocation(meshProg, 'uCamPos');
  const uMeshTargetXZ = gl.getUniformLocation(meshProg, 'uTargetXZ');
  const uMeshLight = gl.getUniformLocation(meshProg, 'uLight');

  const customCache = new Map();
  const activeCustomByCart = new Map();
  let activeCustomKey = null;
  const auxScenePad = new Float32Array(CUSTOM_AUX_FLOATS);

  const evictInactiveCustomPrograms = () => {
    if (customCache.size <= CUSTOM_GLSL_CACHE_LIMIT) return;
    const pinned = new Set(activeCustomByCart.values());
    if (activeCustomKey) pinned.add(activeCustomKey);
    for (const [k, entry] of customCache.entries()) {
      if (customCache.size <= CUSTOM_GLSL_CACHE_LIMIT) break;
      if (pinned.has(k)) continue;
      gl.deleteProgram(entry.prog);
      customCache.delete(k);
    }
  };

  return {
    name: 'WebGL2 (fallback)',
    gpuCompute: false,
    selectCustomShader(cartId) {
      activeCustomKey = activeCustomByCart.get(cartId) || null;
    },
    clearCustomStorage() {},
    async compileCustomShader(cartId, _wgslSrc, glslSrc, opts = {}) {
      const t0 = performance.now();
      const force = Boolean(opts && opts.force);
      if (!glslSrc || !String(glslSrc).trim()) {
        return { ok: false, ms: Math.max(0, performance.now() - t0), error: `Cartridge "${cartId}" did not supply GLSL ES 3.00 fragment shader source` };
      }
      const key = `${cartId}\n${glslSrc}`;
      if (!force && customCache.has(key)) {
        activeCustomByCart.set(cartId, key);
        activeCustomKey = key;
        return { ok: true, ms: Math.max(0, performance.now() - t0), error: null };
      }
      const res = linkSafe(GLSL_CUSTOM_VS, glslSrc, `Custom(${cartId})`);
      const ms = Math.max(0, performance.now() - t0);
      if (res.error || !res.prog) {
        // Keep the last working WebGLProgram active so syntax typos never break rendering.
        return { ok: false, ms, error: res.error || `GLSL compile failed for ${cartId}` };
      }
      const prev = customCache.get(key);
      const p = res.prog;
      customCache.set(key, {
        prog: p,
        uAspect: gl.getUniformLocation(p, 'uAspect'),
        uMeta: gl.getUniformLocation(p, 'uMeta[0]') || gl.getUniformLocation(p, 'uMeta'),
        uScene: gl.getUniformLocation(p, 'uScene[0]') || gl.getUniformLocation(p, 'uScene'),
      });
      if (prev && prev.prog !== p) {
        gl.deleteProgram(prev.prog);
      }
      activeCustomByCart.set(cartId, key);
      activeCustomKey = key;
      evictInactiveCustomPrograms();
      return { ok: true, ms, error: null };
    },
    execute(cmdView, memBuf, srcPtrs, onFenceDone, execOpts = {}) {
      const overlay = Boolean(execOpts.overlay);
      const cmdCount = cmdView[2];
      let sceneTarget = 'wave';
      for (let i = 0; i < cmdCount; i++) {
        const b = CMD_HDR_LEN + i * CMD_STRIDE;
        if (cmdView[b] === CMD_DRAW_FULLSCREEN) {
          sceneTarget = cmdView[b + 1] === PIPE_RENDER_CUSTOM_FS ? 'custom' : 'sdf';
        } else if (cmdView[b] === CMD_DRAW_INSTANCED && cmdView[b + 1] === PIPE_RENDER_CAD_RIG) {
          sceneTarget = 'cad';
        } else if (cmdView[b] === CMD_DRAW_INDEXED) {
          sceneTarget = 'mesh';
        }
      }
      let uni = null;
      let hasAuxScene = false;
      for (let i = 0; i < cmdCount; i++) {
        const b = CMD_HDR_LEN + i * CMD_STRIDE;
        const op = cmdView[b];
        if (op === CMD_UPLOAD_BUFFER) {
          const resId = cmdView[b + 1], dstOff = cmdView[b + 2], srcKind = cmdView[b + 3], srcOff = cmdView[b + 4], byteLen = cmdView[b + 5];
          if (resId === BUF_UNIFORM_RING && srcKind === SRC_UNIFORMS) {
            uni = new Float32Array(memBuf, srcPtrs.uniPtr + srcOff, UNIFORM_LEN);
          } else if (resId === BUF_INST_CPU && srcKind === SRC_AUX) {
            const countF = Math.min(byteLen / 4, MAX_CPU_ENTITIES * INST_STRIDE);
            gl.bindBuffer(gl.ARRAY_BUFFER, instBuf);
            gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Float32Array(memBuf, srcPtrs.auxPtr + srcOff, countF));
          } else if (resId === BUF_MESH_VERTS && srcKind === SRC_AUX) {
            const avail = Math.max(0, memBuf.byteLength - (srcPtrs.auxPtr + srcOff));
            const len = Math.min(byteLen, MESH_MAX_VERT_BYTES - dstOff, avail) & ~3;
            if (len > 0) {
              gl.bindBuffer(gl.ARRAY_BUFFER, meshVertBuf);
              gl.bufferSubData(gl.ARRAY_BUFFER, dstOff, new Uint8Array(memBuf, srcPtrs.auxPtr + srcOff, len));
            }
          } else if (resId === BUF_MESH_INDICES && srcKind === SRC_AUX) {
            const avail = Math.max(0, memBuf.byteLength - (srcPtrs.auxPtr + srcOff));
            const len = Math.min(byteLen, MESH_MAX_INDEX_BYTES - dstOff, avail) & ~3;
            if (len > 0) {
              gl.bindVertexArray(meshVao);
              gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, meshIdxBuf);
              gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, dstOff, new Uint8Array(memBuf, srcPtrs.auxPtr + srcOff, len));
            }
          } else if (resId === BUF_SCENE_AUX && srcKind === SRC_AUX) {
            if (sceneTarget === 'sdf' || sceneTarget === 'custom') {
              auxScenePad.fill(0);
              const countF = Math.min(CUSTOM_AUX_FLOATS, Math.floor(byteLen / 4));
              auxScenePad.set(new Float32Array(memBuf, srcPtrs.auxPtr + srcOff, countF), 0);
              hasAuxScene = true;
            } else if (sceneTarget === 'cad') {
              const countF = Math.floor(Math.min(byteLen, 16 * 12 * 4) / 4);
              gl.bindBuffer(gl.ARRAY_BUFFER, cadBoxBuf);
              gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Float32Array(memBuf, srcPtrs.auxPtr + srcOff, countF));
            } else if (sceneTarget === 'wave') {
              const countF = Math.floor(Math.min(byteLen, MAX_AUX_BYTES) / 4);
              gl.bindBuffer(gl.ARRAY_BUFFER, waveCellBuf);
              gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Float32Array(memBuf, srcPtrs.auxPtr + srcOff, countF));
            }
          }
        } else if (op === CMD_BEGIN_RENDER_PASS) {
          gl.viewport(0, 0, canvas.width, canvas.height);
          if (!overlay) {
            gl.clearColor(f32FromBits(cmdView[b + 1]), f32FromBits(cmdView[b + 2]), f32FromBits(cmdView[b + 3]), f32FromBits(cmdView[b + 4]));
            gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
          }
        } else if (op === CMD_DRAW_INDEXED) {
          const iCount = Math.min(cmdView[b + 3], MESH_MAX_INDICES);
          const light = cmdView[b + 5];
          const aspect = uni ? Math.max(uni[2], 0.25) : 1.6;
          if (iCount > 0) {
            gl.disable(gl.BLEND);
            gl.disable(gl.CULL_FACE);
            gl.enable(gl.DEPTH_TEST);
            gl.depthFunc(gl.LESS);
            gl.useProgram(meshProg);
            gl.uniform1f(uMeshAspect, aspect);
            gl.uniform3f(uMeshCamPos, uni ? uni[16] : 0, uni ? uni[17] : 6.0, uni ? uni[18] : 10.0);
            gl.uniform2f(uMeshTargetXZ, uni ? uni[19] : 0, uni ? uni[20] : 0);
            gl.uniform1f(uMeshLight, light ? 1.0 : 0.0);
            gl.bindVertexArray(meshVao);
            gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, meshIdxBuf);
            gl.drawElements(gl.TRIANGLES, iCount, gl.UNSIGNED_INT, 0);
          }
        } else if (op === CMD_DRAW_INSTANCED) {
          const pipeId = cmdView[b + 1], vCount = cmdView[b + 3], iCount = cmdView[b + 4], light = cmdView[b + 6], gridSide = cmdView[b + 7];
          const aspect = uni ? Math.max(uni[2], 0.25) : 1.6;
          if (pipeId === PIPE_RENDER_CAD_RIG) {
            gl.disable(gl.BLEND);
            gl.enable(gl.DEPTH_TEST);
            gl.useProgram(cadProg);
            gl.uniform1f(uCadAspect, aspect);
            gl.uniform3f(uCadCam, uni ? uni[16] : 0.42, uni ? uni[17] : 0.36, uni ? uni[18] : 3.65);
            gl.uniform1f(uCadLight, light ? 1.0 : 0.0);
            gl.bindVertexArray(cadVao);
            gl.drawArraysInstanced(gl.TRIANGLES, 0, vCount, iCount);
          } else if (pipeId === PIPE_RENDER_WAVE_MESH) {
            gl.disable(gl.BLEND);
            gl.enable(gl.DEPTH_TEST);
            gl.useProgram(waveProg);
            gl.uniform1f(uWaveGrid, gridSide || (uni ? uni[7] : 48));
            gl.uniform1f(uWaveAspect, aspect);
            gl.uniform1f(uWaveTime, uni ? uni[0] : 0);
            gl.uniform1f(uWaveLight, light ? 1.0 : 0.0);
            gl.bindVertexArray(waveVao);
            gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, iCount);
          } else {
            gl.disable(gl.DEPTH_TEST);
            gl.enable(gl.BLEND);
            if (overlay || !light) gl.blendFunc(gl.ONE, gl.ONE);
            else gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
            gl.useProgram(partProg);
            gl.uniform1f(uPartAspect, aspect);
            gl.uniform1f(uPartLight, (!overlay && light) ? 1.0 : 0.0);
            gl.uniform1f(uPartMode, uni ? uni[6] : 0.0);
            gl.bindVertexArray(partVao);
            gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, iCount);
          }
        } else if (op === CMD_DRAW_FULLSCREEN) {
          const pipeId = cmdView[b + 1];
          const aspect = uni ? Math.max(uni[2], 0.25) : 1.6;
          gl.disable(gl.DEPTH_TEST);
          gl.disable(gl.BLEND);
          if (pipeId === PIPE_RENDER_CUSTOM_FS) {
            const entry = activeCustomKey ? customCache.get(activeCustomKey) : null;
            if (!entry) continue;
            gl.useProgram(entry.prog);
            if (entry.uAspect) gl.uniform1f(entry.uAspect, aspect);
            if (entry.uMeta && uni) gl.uniform4fv(entry.uMeta, uni);
            if (entry.uScene) gl.uniform4fv(entry.uScene, auxScenePad);
            gl.bindVertexArray(sdfVao);
            gl.drawArrays(gl.TRIANGLES, 0, 3);
          } else {
            gl.useProgram(sdfProg);
            gl.uniform1f(uSdfAspect, aspect);
            if (hasAuxScene) gl.uniform4fv(uSdfScene, auxScenePad);
            gl.bindVertexArray(sdfVao);
            gl.drawArrays(gl.TRIANGLES, 0, 3);
          }
        } else if (op === CMD_SUBMIT_FENCE) {
          onFenceDone(cmdView[b + 1], cmdView[b + 2], cmdView[b + 3]);
        }
      }
    },
    resize(w, h) { canvas.width = w; canvas.height = h; },
    dispose() {
      for (const entry of customCache.values()) gl.deleteProgram(entry.prog);
      customCache.clear();
      gl.deleteBuffer(partCornerBuf);
      gl.deleteBuffer(instBuf);
      gl.deleteVertexArray(partVao);
      gl.deleteProgram(partProg);
      gl.deleteVertexArray(sdfVao);
      gl.deleteProgram(sdfProg);
      gl.deleteBuffer(waveCornerBuf);
      gl.deleteBuffer(waveCellBuf);
      gl.deleteVertexArray(waveVao);
      gl.deleteProgram(waveProg);
      gl.deleteBuffer(cadCubeBuf);
      gl.deleteBuffer(cadBoxBuf);
      gl.deleteVertexArray(cadVao);
      gl.deleteProgram(cadProg);
      gl.deleteBuffer(meshVertBuf);
      gl.deleteBuffer(meshIdxBuf);
      gl.deleteVertexArray(meshVao);
      gl.deleteProgram(meshProg);
    },
  };
}

// ---------------------------------------------------------------------------
// Canvas 2D Executor (software fallback for all 6 cartridge kinds + Peer B)
// ---------------------------------------------------------------------------
function createCanvas2DExecutor(canvas) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  return {
    name: 'Canvas 2D (fallback)',
    gpuCompute: false,
    selectCustomShader() {},
    clearCustomStorage() {},
    async compileCustomShader(_cartId, wgslSrc, glslSrc) {
      const t0 = performance.now();
      if (!String(wgslSrc || '').trim() && !String(glslSrc || '').trim()) {
        return { ok: false, ms: Math.max(0, performance.now() - t0), error: 'Empty shader source' };
      }
      return { ok: true, ms: Math.max(0, performance.now() - t0), error: null };
    },
    execute(cmdView, memBuf, srcPtrs, onFenceDone, execOpts = {}) {
      const overlay = Boolean(execOpts.overlay);
      const cmdCount = cmdView[2];
      let uni = null, aux = null, meshVerts = null, meshIndices = null;
      for (let i = 0; i < cmdCount; i++) {
        const b = CMD_HDR_LEN + i * CMD_STRIDE;
        const op = cmdView[b];
        if (op === CMD_UPLOAD_BUFFER) {
          const resId = cmdView[b + 1], srcOff = cmdView[b + 4], byteLen = cmdView[b + 5];
          if (resId === BUF_UNIFORM_RING) {
            uni = new Float32Array(memBuf, srcPtrs.uniPtr + srcOff, UNIFORM_LEN);
          } else if (resId === BUF_MESH_VERTS) {
            const avail = Math.max(0, memBuf.byteLength - (srcPtrs.auxPtr + srcOff));
            const countF = Math.floor(Math.min(byteLen, avail) / 4);
            meshVerts = new Float32Array(memBuf, srcPtrs.auxPtr + srcOff, countF);
          } else if (resId === BUF_MESH_INDICES) {
            const avail = Math.max(0, memBuf.byteLength - (srcPtrs.auxPtr + srcOff));
            const countI = Math.floor(Math.min(byteLen, avail) / 4);
            meshIndices = new Uint32Array(memBuf, srcPtrs.auxPtr + srcOff, countI);
          } else if (resId === BUF_INST_CPU || resId === BUF_SCENE_AUX) {
            const avail = Math.max(0, memBuf.byteLength - (srcPtrs.auxPtr + srcOff));
            aux = new Float32Array(memBuf, srcPtrs.auxPtr + srcOff, Math.floor(Math.min(byteLen, avail) / 4));
          }
        } else if (op === CMD_DRAW_INDEXED && uni && meshVerts && meshIndices) {
          const vCount = Math.min(cmdView[b + 2], Math.floor(meshVerts.length / MESH_VERT_STRIDE_FLOATS));
          const iCount = Math.min(cmdView[b + 3], meshIndices.length);
          const light = cmdView[b + 5] !== 0;
          const w = canvas.width, h = canvas.height;
          if (!overlay) {
            ctx.globalCompositeOperation = 'source-over';
            const sky = ctx.createLinearGradient(0, 0, 0, h);
            if (light) {
              sky.addColorStop(0, '#cfe3f8');
              sky.addColorStop(1, '#eef2f6');
            } else {
              sky.addColorStop(0, '#070b18');
              sky.addColorStop(1, '#121a2d');
            }
            ctx.fillStyle = sky;
            ctx.fillRect(0, 0, w, h);
          }
          if (vCount > 0 && iCount >= 3) {
            const eyeX = uni[16] || 0, eyeY = uni[17] || 6.0, eyeZ = uni[18] || 10.0;
            const tgtX = uni[19] || 0, tgtY = 0.35, tgtZ = uni[20] || 0;
            let fx = tgtX - eyeX, fy = tgtY - eyeY, fz = tgtZ - eyeZ;
            const fLen = Math.hypot(fx, fy, fz) || 1;
            fx /= fLen; fy /= fLen; fz /= fLen;
            // right = normalize(cross(fwd, (0,1,0))) = normalize((-fz, 0, fx))
            let rx = -fz, ry = 0, rz = fx;
            const rLen = Math.hypot(rx, ry, rz);
            if (rLen > 1e-4) { rx /= rLen; ry /= rLen; rz /= rLen; }
            else { rx = 1; ry = 0; rz = 0; }
            const ux = ry * fz - rz * fy;
            const uy = rz * fx - rx * fz;
            const uz = rx * fy - ry * fx;
            const aspect = Math.max(uni[2] || (w / Math.max(1, h)), 0.25);
            const fovScale = 2.144507; // 1 / tan(25 deg) -> 50 deg vertical FOV

            const sxArr = new Float32Array(vCount);
            const syArr = new Float32Array(vCount);
            const szArr = new Float32Array(vCount);
            for (let v = 0; v < vCount; v++) {
              const vo = v * MESH_VERT_STRIDE_FLOATS;
              const dx = meshVerts[vo] - eyeX;
              const dy = meshVerts[vo + 1] - eyeY;
              const dz = meshVerts[vo + 2] - eyeZ;
              const cx = dx * rx + dy * ry + dz * rz;
              const cy = dx * ux + dy * uy + dz * uz;
              const cz = dx * fx + dy * fy + dz * fz;
              szArr[v] = cz;
              if (cz > 0.2) {
                const ndcX = (cx * fovScale) / (aspect * cz);
                const ndcY = (cy * fovScale) / cz;
                sxArr[v] = (ndcX * 0.5 + 0.5) * w;
                syArr[v] = (0.5 - ndcY * 0.5) * h;
              }
            }

            const triEnd = iCount - (iCount % 3);
            const tris = [];
            for (let t = 0; t < triEnd; t += 3) {
              const i0 = meshIndices[t], i1 = meshIndices[t + 1], i2 = meshIndices[t + 2];
              if (i0 >= vCount || i1 >= vCount || i2 >= vCount) continue;
              const z0 = szArr[i0], z1 = szArr[i1], z2 = szArr[i2];
              if (z0 <= 0.2 || z1 <= 0.2 || z2 <= 0.2) continue;
              tris.push({ i0, i1, i2, depth: (z0 + z1 + z2) / 3 });
            }
            tris.sort((a, b2) => b2.depth - a.depth);

            const lx = 0.514, ly = 0.794, lz = 0.392;
            const amb = light ? 0.44 : 0.28;
            ctx.lineWidth = 0.6;
            for (let k = 0; k < tris.length; k++) {
              const { i0, i1, i2, depth } = tris[k];
              const o0 = i0 * MESH_VERT_STRIDE_FLOATS;
              const o1 = i1 * MESH_VERT_STRIDE_FLOATS;
              const o2 = i2 * MESH_VERT_STRIDE_FLOATS;
              let nx = meshVerts[o0 + 3] + meshVerts[o1 + 3] + meshVerts[o2 + 3];
              let ny = meshVerts[o0 + 4] + meshVerts[o1 + 4] + meshVerts[o2 + 4];
              let nz = meshVerts[o0 + 5] + meshVerts[o1 + 5] + meshVerts[o2 + 5];
              const nl = Math.hypot(nx, ny, nz);
              if (nl > 1e-4) { nx /= nl; ny /= nl; nz /= nl; }
              else { nx = 0; ny = 1; nz = 0; }
              const diff = Math.max(0, nx * lx + ny * ly + nz * lz) * 0.85;
              const hemi = (ny * 0.5 + 0.5) * 0.18;
              const shade = amb + diff + hemi;
              const cr = (meshVerts[o0 + 6] + meshVerts[o1 + 6] + meshVerts[o2 + 6]) / 3;
              const cg = (meshVerts[o0 + 7] + meshVerts[o1 + 7] + meshVerts[o2 + 7]) / 3;
              const cb = (meshVerts[o0 + 8] + meshVerts[o1 + 8] + meshVerts[o2 + 8]) / 3;
              const fog = Math.max(0, Math.min(0.65, (depth - 14) / 36));
              const fr = light ? 0.90 : 0.06;
              const fg = light ? 0.93 : 0.09;
              const fb = light ? 0.96 : 0.16;
              const r = Math.max(0, Math.min(255, Math.round(((cr * shade) * (1 - fog) + fr * fog) * 255)));
              const g = Math.max(0, Math.min(255, Math.round(((cg * shade) * (1 - fog) + fg * fog) * 255)));
              const bl = Math.max(0, Math.min(255, Math.round(((cb * shade) * (1 - fog) + fb * fog) * 255)));
              const col = `rgb(${r},${g},${bl})`;
              ctx.fillStyle = col;
              ctx.strokeStyle = col;
              ctx.beginPath();
              ctx.moveTo(sxArr[i0], syArr[i0]);
              ctx.lineTo(sxArr[i1], syArr[i1]);
              ctx.lineTo(sxArr[i2], syArr[i2]);
              ctx.closePath();
              ctx.fill();
              ctx.stroke();
            }
          }
        } else if (op === CMD_DRAW_FULLSCREEN && uni) {
          const pipeId = cmdView[b + 1];
          const w = canvas.width, h = canvas.height;
          if (pipeId === PIPE_RENDER_CUSTOM_FS) {
            const t = uni[0] || 0;
            const light = uni[15] > 0.5;
            const p0 = uni[12] || 0;
            const p1 = uni[13] || 0;
            const mode = Math.round(uni[6] || 0);
            ctx.globalCompositeOperation = 'source-over';
            ctx.fillStyle = light ? '#f4f4f6' : '#09090f';
            ctx.fillRect(0, 0, w, h);
            ctx.globalCompositeOperation = light ? 'multiply' : 'lighter';
            const rings = 9;
            for (let j = 0; j < rings; j++) {
              const ph = t * (0.45 + j * 0.09) + j * (Math.PI * 2 / rings);
              const ax = aux && aux.length >= (j * 4 + 2) ? aux[j * 4] * 0.35 : 0;
              const ay = aux && aux.length >= (j * 4 + 2) ? aux[j * 4 + 1] * 0.35 : 0;
              const freq = mode === 1 ? 1.7 : mode === 2 ? 2.3 : 1.1;
              const sx = w * (0.5 + Math.sin(ph * freq + p0) * 0.28 + ax);
              const sy = h * (0.5 + Math.cos(ph * 0.85 - p1 * 0.25) * 0.26 + ay);
              const r = Math.min(w, h) * (0.16 + 0.08 * Math.sin(t + j));
              const grad = ctx.createRadialGradient(sx, sy, 2, sx, sy, r);
              const hue = (j * 38 + t * 28 + mode * 95) % 360;
              grad.addColorStop(0, `hsla(${hue}, 90%, ${light ? 45 : 64}%, 0.45)`);
              grad.addColorStop(1, `hsla(${(hue + 50) % 360}, 85%, ${light ? 85 : 15}%, 0.0)`);
              ctx.fillStyle = grad;
              ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill();
            }
            ctx.globalCompositeOperation = 'source-over';
          } else if (aux) {
            const light = aux[47] > 0.5;
            ctx.globalCompositeOperation = 'source-over';
            ctx.fillStyle = light ? '#f4f4f6' : '#09090b';
            ctx.fillRect(0, 0, w, h);
            const yaw = aux[36], ca = Math.cos(yaw), sa = Math.sin(yaw);
            for (let j = 0; j < 8; j++) {
              const x = aux[j * 4], y = aux[j * 4 + 1], z = aux[j * 4 + 2], r = aux[j * 4 + 3];
              const rz = x * sa + z * ca + 3.2;
              const sx = w * 0.5 + ((x * ca - z * sa) / rz) * h * 0.9;
              const sy = h * 0.5 - (y / rz) * h * 0.9;
              const sr = Math.max(4, (r / rz) * h * 0.95);
              const grad = ctx.createRadialGradient(sx - sr * 0.25, sy - sr * 0.25, sr * 0.1, sx, sy, sr);
              grad.addColorStop(0, light ? '#f87171' : '#fca5a5');
              grad.addColorStop(1, light ? '#7f1d1d' : '#991b1b');
              ctx.fillStyle = grad;
              ctx.beginPath(); ctx.arc(sx, sy, sr, 0, Math.PI * 2); ctx.fill();
            }
          }
        } else if (op === CMD_DRAW_INSTANCED && uni && aux) {
          const pipeId = cmdView[b + 1], count = cmdView[b + 4], light = cmdView[b + 6] !== 0, g = cmdView[b + 7] || 48;
          const aspect = Math.max(uni[2], 0.25), w = canvas.width, h = canvas.height;
          if (!overlay) {
            ctx.globalCompositeOperation = 'source-over';
            ctx.fillStyle = light ? '#f6f6f4' : '#09090b';
            ctx.fillRect(0, 0, w, h);
          }
          if (pipeId === PIPE_RENDER_CAD_RIG) {
            const yaw = uni[16] || 0.42, ca = Math.cos(yaw), sa = Math.sin(yaw);
            const scale = Math.min(w, h) * 0.28;
            for (let j = 0; j < count; j++) {
              const p = j * 12;
              const cx = aux[p], cy = aux[p + 1], cz = aux[p + 2], sx = aux[p + 4], sy = aux[p + 5], mat = aux[p + 7];
              const px = w * 0.5 + (cx * ca - cz * sa) * scale;
              const py = h * 0.55 - cy * scale;
              const col = mat < 0.5 ? '#475569' : mat < 1.5 ? '#0e7490' : mat < 2.5 ? '#d97706' : mat < 3.5 ? '#f59e0b' : mat < 4.5 ? '#dc2626' : '#64748b';
              ctx.fillStyle = col;
              ctx.fillRect(px - sx * scale * 0.5, py - sy * scale * 0.5, Math.max(4, sx * scale), Math.max(4, sy * scale));
            }
          } else if (pipeId === PIPE_RENDER_WAVE_MESH) {
            for (let j = 0; j < g * g; j++) {
              const gx = j % g, gz = Math.floor(j / g);
              const ht = aux[j * 4], e = Math.min(1, aux[j * 4 + 3]);
              const sx = w * 0.5 + (gx / g - 0.5) * w * 0.72 + (gz / g - 0.5) * w * 0.2;
              const sy = h * 0.28 + (gz / g) * h * 0.52 - ht * h * 0.12;
              ctx.fillStyle = `rgb(${Math.round(40 + e * 180)},${Math.round(130 + ht * 60)},${Math.round(190 - e * 70)})`;
              ctx.fillRect(sx, sy, Math.max(2, w / g * 0.7), Math.max(2, h / g * 0.6));
            }
          } else {
            ctx.globalCompositeOperation = (overlay || !light) ? 'lighter' : 'source-over';
            for (let j = 0; j < count; j++) {
              const p = j * INST_STRIDE;
              const x = (aux[p] / aspect * 0.5 + 0.5) * w;
              const y = (0.5 - aux[p + 1] * 0.5) * h;
              const e = Math.min(1, aux[p + 7]), r = Math.max(1.2, aux[p + 5] * 2.0);
              ctx.fillStyle = (light && !overlay) ? `rgba(185,28,38,${0.4 + e * 0.4})` : `rgba(255,${Math.round(90 + e * 120)},70,${0.45 + e * 0.4})`;
              ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
            }
            ctx.globalCompositeOperation = 'source-over';
          }
        } else if (op === CMD_SUBMIT_FENCE) {
          onFenceDone(cmdView[b + 1], cmdView[b + 2], cmdView[b + 3]);
        }
      }
    },
    resize(w, h) { canvas.width = w; canvas.height = h; },
    dispose() {},
  };
}

// ---------------------------------------------------------------------------
// Cartridge Validation, Two-Call Shader Reader & Fused Patchbay Adapters
// ---------------------------------------------------------------------------
function readCustomShader(ex, fnName, pipeId) {
  const fn = ex[fnName];
  if (typeof fn !== 'function') return { source: '', bytes: 0 };
  const needed = fn(pipeId, 0, 0) >>> 0;
  if (needed === 0 || needed > 262144) return { source: '', bytes: 0 };
  const cap = needed + 16;
  const ptr = ex.blood_alloc(cap, 16) >>> 0;
  if (!ptr) return { source: '', bytes: 0 };
  const written = fn(pipeId, ptr, cap) >>> 0;
  const clamped = Math.min(written, cap, Math.max(0, ex.memory.buffer.byteLength - ptr));
  const slice = new Uint8Array(ex.memory.buffer, ptr, clamped);
  const source = textDecoder.decode(slice);
  const bytes = clamped;
  ex.blood_free(ptr, cap);
  return { source, bytes };
}

function buildCartridgeFromExports(ex, label, rawBytes, gzipBytes, importsCount, extra = {}) {
  for (const name of REQUIRED_EXPORTS) {
    if (!(name in ex)) {
      throw new Error(`Cartridge "${label}" missing required ABI export "${name}"`);
    }
  }
  if (typeof ex.__wasm_call_ctors === 'function') ex.__wasm_call_ctors();

  const descPtr = ex.blood_alloc(16 * 4, 16) >>> 0;
  if (!descPtr || (ex.cart_desc(descPtr, 16) >>> 0) !== 16) {
    if (descPtr) ex.blood_free(descPtr, 16 * 4);
    throw new Error(`Cartridge "${label}" returned invalid cart_desc`);
  }
  const d = Array.from(new Uint32Array(ex.memory.buffer, descPtr, 16));
  ex.blood_free(descPtr, 16 * 4);

  const isV4 = d[0] === ABI_MAGIC_V4 && d[1] === ABI_VERSION_V4;
  const isV3 = d[0] === ABI_MAGIC_V3 && d[1] === ABI_VERSION_V3;
  const isV2 = d[0] === ABI_MAGIC_V2 && d[1] === ABI_VERSION_V2;
  if (!isV4 && !isV3 && !isV2) {
    throw new Error(`Cartridge "${label}" ABI mismatch (magic=0x${d[0].toString(16)}, ver=${d[1]}; expected v2, v3, or v4)`);
  }

  const metaLen = d[14];
  const metaCap = metaLen + 16;
  const metaPtr = ex.blood_alloc(metaCap, 16) >>> 0;
  const written = ex.cart_meta_json(metaPtr, metaCap) >>> 0;
  const metaStr = textDecoder.decode(new Uint8Array(ex.memory.buffer, metaPtr, Math.min(written, metaCap)));
  ex.blood_free(metaPtr, metaCap);
  const meta = JSON.parse(metaStr);

  const caps = d[4];
  const hasCustomShaders = ((caps & CAP_CUSTOM_SHADER) !== 0)
    || ((caps & CAP_CUSTOM_COMPUTE) !== 0)
    || typeof ex.cart_shader_wgsl === 'function'
    || typeof ex.cart_shader_glsl === 'function'
    || typeof ex.cart_compute_wgsl === 'function';
  let shaders = null;
  let originalShaders = null;
  if (hasCustomShaders) {
    const wgsl = readCustomShader(ex, 'cart_shader_wgsl', PIPE_RENDER_CUSTOM_FS);
    const glsl = readCustomShader(ex, 'cart_shader_glsl', PIPE_RENDER_CUSTOM_FS);
    const compute = readCustomShader(ex, 'cart_compute_wgsl', PIPE_CUSTOM_COMPUTE);
    if (wgsl.bytes > 0 || glsl.bytes > 0 || compute.bytes > 0) {
      originalShaders = {
        wgsl: wgsl.source,
        wgslBytes: wgsl.bytes,
        glsl: glsl.source,
        glslBytes: glsl.bytes,
        computeWgsl: compute.source,
        computeBytes: compute.bytes,
      };
      shaders = { ...originalShaders };
    }
  }

  return {
    id: meta.id || label,
    ex,
    abiVersion: d[1],
    rawBytes,
    gzipBytes,
    importsCount,
    desc: {
      cartId: d[2], kind: d[3], caps,
      maxGpuUnits: d[5], maxCpuUnits: d[6],
      defaultGpuUnits: d[7], defaultCpuUnits: d[8],
      stateFloatsGpu: d[9], stateFloatsCpu: d[10],
      auxFloatsGpu: d[11], auxFloatsCpu: d[12],
      uniformFloats: d[13], metaBytes: d[14],
    },
    meta,
    shaders,
    originalShaders,
    ...extra,
  };
}

async function fetchEntryBytes(entry, label) {
  if (entry.base64) return decodeBase64(entry.base64);
  if (!entry.url) throw new Error(`Missing url or base64 for "${label}"`);
  const resp = await fetch(entry.url);
  if (!resp.ok) throw new Error(`HTTP ${resp.status} loading ${entry.url}`);
  return new Uint8Array(await resp.arrayBuffer());
}

async function loadCartridgeFromBytes(bytes, label, gzipBytes = null) {
  const rawWasmBytes = bytes instanceof Uint8Array ? bytes.slice() : new Uint8Array(bytes).slice();
  const mod = await WebAssembly.compile(rawWasmBytes);
  const imports = WebAssembly.Module.imports(mod);
  if (imports.length !== 0) {
    throw new Error(`Cartridge "${label}" rejected: expected 0 imports, found ${imports.length}`);
  }
  const instance = await WebAssembly.instantiate(mod, {});
  return buildCartridgeFromExports(instance.exports, label, rawWasmBytes.byteLength, gzipBytes, imports.length, { rawWasmBytes });
}

function wrapPrefixedExports(rawEx, prefix) {
  const wrapped = {};
  for (const name of [...REQUIRED_EXPORTS, ...OPTIONAL_EXPORTS]) {
    const key = `${prefix}${name}`;
    if (key in rawEx) wrapped[name] = rawEx[key];
  }
  if (!wrapped.memory && 'memory' in rawEx) wrapped.memory = rawEx.memory;
  return wrapped;
}

async function loadFusedPatchbayFromBytes(bytes, label, gzipBytes = null) {
  const rawWasmBytes = bytes instanceof Uint8Array ? bytes.slice() : new Uint8Array(bytes).slice();
  const mod = await WebAssembly.compile(rawWasmBytes);
  const imports = WebAssembly.Module.imports(mod);
  if (imports.length !== 0) {
    throw new Error(`Fused Patchbay "${label}" rejected: expected 0 imports, found ${imports.length}`);
  }
  const instance = await WebAssembly.instantiate(mod, {});
  const rawEx = instance.exports;
  const cadEx = wrapPrefixedExports(rawEx, 'cad_');
  const partEx = wrapPrefixedExports(rawEx, 'part_');
  const distinctTwoMem = Boolean(rawEx.cad_memory && rawEx.part_memory && rawEx.cad_memory !== rawEx.part_memory);
  const modeLabel = distinctTwoMem ? 'Fused 2-mem' : 'Fused';
  const cad = buildCartridgeFromExports(cadEx, 'cad_kinematics', rawWasmBytes.byteLength, gzipBytes, imports.length, { fused: true, rawWasmBytes });
  const part = buildCartridgeFromExports(partEx, 'particles', rawWasmBytes.byteLength, gzipBytes, imports.length, { fused: true, rawWasmBytes });
  return { cad, part, modeLabel, rawBytes: rawWasmBytes.byteLength, gzipBytes, importsCount: imports.length };
}

// ---------------------------------------------------------------------------
// Soft WebAudio Metallic Clank + Arena Procedural Game Audio (opt-in, muted by default)
// ---------------------------------------------------------------------------
function createClankAudio() {
  let ctx = null;
  let enabled = false;
  let lastMs = 0;
  const lastEvtMs = { bump: 0, orb: 0, jump: 0, fall: 0, clear: 0 };

  const ensureCtx = () => {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    return ctx;
  };

  const playTone = (c, type, f0, f1, startOffset, dur, peakGain) => {
    const t = c.currentTime + startOffset;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(40, f0), t);
    if (f1 !== f0) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
    }
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peakGain, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(c.destination);
    osc.start(t);
    osc.stop(t + dur + 0.015);
  };

  return {
    setEnabled(on) {
      enabled = Boolean(on);
      if (enabled) {
        const c = ensureCtx();
        if (c && c.state === 'suspended') c.resume().catch(() => {});
      }
      return enabled;
    },
    isEnabled() { return enabled; },
    trigger(penMm = 1.0) {
      if (!enabled) return;
      const nowMs = performance.now();
      if (nowMs - lastMs < CLANK_THROTTLE_MS) return;
      lastMs = nowMs;
      const c = ensureCtx();
      if (!c || c.state !== 'running') return;
      const t = c.currentTime;
      const gainLevel = Math.min(0.08, 0.025 + Math.min(penMm, 12) * 0.004);

      const master = c.createGain();
      master.gain.setValueAtTime(gainLevel, t);
      master.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
      master.connect(c.destination);

      const freqs = [980, 1495, 2240];
      for (let i = 0; i < freqs.length; i++) {
        const osc = c.createOscillator();
        osc.type = i === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freqs[i] * (0.94 + Math.min(penMm, 10) * 0.012), t);
        osc.frequency.exponentialRampToValueAtTime(freqs[i] * 0.78, t + 0.09);
        const og = c.createGain();
        og.gain.setValueAtTime(i === 0 ? 0.55 : 0.28, t);
        osc.connect(og);
        og.connect(master);
        osc.start(t);
        osc.stop(t + 0.12);
      }
    },
    playArenaMask(soundMask, soundInt = 1.0) {
      if (!enabled || !soundMask) return;
      const c = ensureCtx();
      if (!c || c.state !== 'running') return;
      const nowMs = performance.now();
      const k = Math.max(0.25, Math.min(1.5, Number.isFinite(soundInt) ? soundInt : 1.0));

      if ((soundMask & SND_BUMP) && (nowMs - lastEvtMs.bump >= 90)) {
        lastEvtMs.bump = nowMs;
        playTone(c, 'triangle', 320 + 180 * k, 110, 0, 0.09, 0.055 * k);
        playTone(c, 'sine', 960, 420, 0, 0.06, 0.03 * k);
      }
      if ((soundMask & SND_ORB) && (nowMs - lastEvtMs.orb >= 70)) {
        lastEvtMs.orb = nowMs;
        playTone(c, 'sine', 880, 1320, 0, 0.16, 0.055);
        playTone(c, 'triangle', 1320, 1760, 0.04, 0.14, 0.035);
      }
      if ((soundMask & SND_JUMP) && (nowMs - lastEvtMs.jump >= 120)) {
        lastEvtMs.jump = nowMs;
        playTone(c, 'sine', 190, 560, 0, 0.12, 0.04);
        playTone(c, 'triangle', 260, 680, 0.01, 0.09, 0.02);
      }
      if ((soundMask & SND_FALL) && (nowMs - lastEvtMs.fall >= 300)) {
        lastEvtMs.fall = nowMs;
        playTone(c, 'sawtooth', 260, 72, 0, 0.32, 0.04);
        playTone(c, 'sine', 180, 62, 0.04, 0.28, 0.035);
      }
      if ((soundMask & SND_STAGE_CLEAR) && (nowMs - lastEvtMs.clear >= 500)) {
        lastEvtMs.clear = nowMs;
        // Major triad arpeggio (C5 - E5 - G5 - C6)
        const notes = [523.25, 659.25, 783.99, 1046.5];
        for (let i = 0; i < notes.length; i++) {
          playTone(c, 'triangle', notes[i], notes[i], i * 0.075, 0.28, 0.05);
        }
      }
    },
    dispose() {
      if (ctx) { ctx.close().catch(() => {}); ctx = null; }
    },
  };
}

// ---------------------------------------------------------------------------
// Public Entry: startGatewayV5
// ---------------------------------------------------------------------------
export async function startGatewayV5(options = {}) {
  const {
    builtinCarts = [],
    fusedPatchbay = null,
    canvas = document.getElementById('gw-canvas'),
  } = options;

  if (!canvas) throw new Error('Missing #gw-canvas element');

  const ui = {
    backend: document.getElementById('gw-backend'),
    size: document.getElementById('gw-size'),
    activeCart: document.getElementById('gw-active-cart'),
    tagline: document.getElementById('gw-tagline'),
    cartButtons: Array.from(document.querySelectorAll('[data-cart]')),
    customFile: document.getElementById('gw-custom-wasm'),
    imports: document.getElementById('gw-imports'),
    swaps: document.getElementById('gw-swaps'),
    planUs: document.getElementById('gw-plan-us'),
    fps: document.getElementById('gw-fps'),
    upload: document.getElementById('gw-upload'),
    ring: document.getElementById('gw-ring'),
    fences: document.getElementById('gw-fences'),
    devGen: document.getElementById('gw-devgen'),
    passes: document.getElementById('gw-passes'),
    ticks: document.getElementById('gw-ticks'),
    hash: document.getElementById('gw-hash'),
    tape: document.getElementById('gw-tape'),
    unitLabel: document.getElementById('gw-unit-label'),
    unit: document.getElementById('gw-count'),
    unitOut: document.getElementById('gw-count-out'),
    p0Label: document.getElementById('gw-p0-label'),
    p0: document.getElementById('gw-gravity'),
    p0Out: document.getElementById('gw-gravity-out'),
    p1Label: document.getElementById('gw-p1-label'),
    p1: document.getElementById('gw-drag'),
    p1Out: document.getElementById('gw-drag-out'),
    btnAction: document.getElementById('gw-splash'),
    btnStep: document.getElementById('gw-step'),
    btnPause: document.getElementById('gw-pause'),
    btnReset: document.getElementById('gw-reset'),
    btnLoss: document.getElementById('gw-loss'),
    btnRecord: document.getElementById('gw-record'),
    btnReplay: document.getElementById('gw-replay'),
    replayStatus: document.getElementById('gw-replay-status'),
    // Arena HUD & STL export
    arenaBar: document.getElementById('gw-arena-bar'),
    arenaScore: document.getElementById('gw-arena-score'),
    arenaOrbs: document.getElementById('gw-arena-orbs'),
    arenaCombo: document.getElementById('gw-arena-combo'),
    arenaMesh: document.getElementById('gw-arena-mesh'),
    exportStl: document.getElementById('gw-export-stl'),
    // CAD HUD & Forge
    cadBar: document.getElementById('gw-cad-bar'),
    cadProg: document.getElementById('gw-cad-prog'),
    cadAngle: document.getElementById('gw-cad-angle'),
    cadClear: document.getElementById('gw-cad-clear'),
    cadConflicts: document.getElementById('gw-cad-conflicts'),
    cadFirst: document.getElementById('gw-cad-first'),
    cadTimeline: document.getElementById('gw-cad-timeline'),
    cadForgeToggle: document.getElementById('gw-cad-forge-toggle'),
    cadDrawer: document.getElementById('gw-cad-drawer'),
    cadTemplates: document.getElementById('gw-cad-templates'),
    cadTemplateBtns: Array.from(document.querySelectorAll('[data-cad-template]')),
    cadJson: document.getElementById('gw-cad-json'),
    cadApply: document.getElementById('gw-cad-apply'),
    cadRevert: document.getElementById('gw-cad-revert'),
    cadExportStl: document.getElementById('gw-cad-export-stl'),
    cadJsonStatus: document.getElementById('gw-cad-json-status'),
    // Patchbay
    patchbayToggle: document.getElementById('gw-patchbay-toggle'),
    patchbayMode: document.getElementById('gw-patchbay-mode'),
    audioToggle: document.getElementById('gw-audio-toggle'),
    patchbayBar: document.getElementById('gw-patchbay-bar'),
    patchStatus: document.getElementById('gw-patch-status'),
    patchContact: document.getElementById('gw-patch-contact'),
    patchPen: document.getElementById('gw-patch-pen'),
    patchCerr: document.getElementById('gw-patch-cerr'),
    // Live Shader Editor (WGSL + GLSL + Compute WGSL)
    shaderToggle: document.getElementById('gw-shader-toggle'),
    shaderDrawer: document.getElementById('gw-shader-drawer'),
    shaderWgslSize: document.getElementById('gw-shader-wgsl-size'),
    shaderGlslSize: document.getElementById('gw-shader-glsl-size'),
    shaderComputeSize: document.getElementById('gw-shader-compute-size'),
    shaderWgsl: document.getElementById('gw-shader-wgsl'),
    shaderGlsl: document.getElementById('gw-shader-glsl'),
    shaderCompute: document.getElementById('gw-shader-compute'),
    shaderCompile: document.getElementById('gw-shader-compile'),
    shaderReset: document.getElementById('gw-shader-reset'),
    shaderFxCrt: document.getElementById('gw-shader-fx-crt'),
    shaderFxInvert: document.getElementById('gw-shader-fx-invert'),
    shaderStatus: document.getElementById('gw-shader-status'),
    // Time-Travel Scrubber
    timetravelBar: document.getElementById('gw-timetravel-bar'),
    ttSlider: document.getElementById('gw-tt-slider'),
    ttBack: document.getElementById('gw-tt-back'),
    ttFork: document.getElementById('gw-tt-fork'),
    ttStatus: document.getElementById('gw-tt-status'),
    ttBranch: document.getElementById('gw-tt-branch'),
    // Lockstep 32-Byte Peer Mirror + BroadcastChannel + WebRTC + Live Room Relay
    lsToggle: document.getElementById('gw-ls-toggle'),
    lockstepDrawer: document.getElementById('gw-lockstep-drawer'),
    peerCanvas: document.getElementById('gw-peer-canvas'),
    lsStatus: document.getElementById('gw-ls-status'),
    lsHashes: document.getElementById('gw-ls-hashes'),
    lsBw: document.getElementById('gw-ls-bw'),
    lsJitter: document.getElementById('gw-ls-jitter'),
    lsBcast: document.getElementById('gw-ls-bcast'),
    roomUrl: document.getElementById('gw-room-url'),
    roomCode: document.getElementById('gw-room-code'),
    roomConnect: document.getElementById('gw-room-connect'),
    roomShare: document.getElementById('gw-room-share'),
    roomSpectate: document.getElementById('gw-room-spectate'),
    roomStatus: document.getElementById('gw-room-status'),
    rtcOffer: document.getElementById('gw-rtc-offer'),
    rtcAnswer: document.getElementById('gw-rtc-answer'),
    rtcApply: document.getElementById('gw-rtc-apply'),
    rtcSdp: document.getElementById('gw-rtc-sdp'),
    rtcStatus: document.getElementById('gw-rtc-status'),
    // Semantic Tree
    semanticToggle: document.getElementById('gw-semantic-toggle'),
    semanticDrawer: document.getElementById('gw-semantic-drawer'),
    semanticJson: document.getElementById('gw-semantic-json'),
    semanticCopy: document.getElementById('gw-semantic-copy'),
    liveAnnounce: document.getElementById('gw-live-announce'),
    // Share URL
    shareUrl: document.getElementById('gw-share-url'),
    shareStatus: document.getElementById('gw-share-status'),
    // Mode & Errors
    modeButtons: Array.from(document.querySelectorAll('[data-mode]')),
    error: document.getElementById('gw-error'),
  };

  const announce = (msg) => {
    if (ui.liveAnnounce) ui.liveAnnounce.textContent = msg;
  };
  const showError = (msg) => {
    if (!ui.error) return;
    ui.error.textContent = msg;
    ui.error.classList.remove('hidden');
  };
  const clearError = () => {
    if (!ui.error) return;
    ui.error.textContent = '';
    ui.error.classList.add('hidden');
  };
  const setCodeEl = (el, text) => {
    if (!el) return;
    if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') el.value = text;
    else el.textContent = text;
  };
  const getCodeEl = (el) => {
    if (!el) return '';
    return (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') ? el.value : (el.textContent || '');
  };

  const clank = createClankAudio();
  const peerExecutor = ui.peerCanvas ? createCanvas2DExecutor(ui.peerCanvas) : null;
  let executor = null;
  let active = null; // mounted primary cartridge slot
  let overlayPart = null; // mounted additive particles slot when Patchbay is active
  let fusedPairCache = null;
  let fusedLoadFailed = false;
  const cartCache = new Map();

  // Rolling pre-frame save-state ring buffer for instant time-travel scrubbing
  const tt = {
    snaps: [],
    totalBytes: 0,
    cursor: -1,
    branchId: 1,
    branchLabel: 'Main',
  };

  // Isolated 2nd WASM instance + 32-byte lockstep peer mirror state
  const ls = {
    active: false,
    gen: 0,
    peerB: null,
    seq: 0,
    aspect: 1.6,
    queue: [],
    hashHistoryA: new Map(),
    drifts: 0,
    packets: 0,
    bytesSent: 0,
    bwWindow: [],
    tabId: `${Math.random().toString(36).slice(2, 10)}`,
    bcastChannel: null,
    bcastOn: false,
    lastRemoteRxMs: 0,
    lastRemoteSeq: -1,
    remotePeerInit: false,
    spectateRemote: false,
    roomApplyingRemote: false,
    roomPingTimer: 0,
    roomReconnectTimer: 0,
    roomReconnectAttempts: 0,
    roomManualClose: false,
    rtcPc: null,
    rtcDc: null,
    rtcRole: null,
    roomWs: null,
    roomCode: '',
    roomPeers: 0,
    roomConnected: false,
    roomUrl: DEFAULT_RELAY_URL,
  };

  const state = {
    unit: 2048,
    mode: 0,
    p0: 0.25,
    p1: 1.15,
    paused: false,
    seed: 2026,
    px: 0,
    py: 0,
    pdown: 0,
    keysMask: 0,
    aspect: 1.6,
    lastTime: performance.now(),
    planUsAvg: 0,
    fpsAvg: 60,
    light: isLightTheme(),
    raf: 0,
    lastTape: '',
    lastHash: '—',
    hotSwaps: 0,
    liveTickCounter: 0,
    recording: false,
    pendingAction: null,
    tape: [],
    recordedHashes: [],
    recordedUnit: 0,
    recordedAspect: 1.6,
    patchbayActive: false,
    patchbayMode: 'Off',
    appliedCadJson: '',
    lastCadBoxCount: 0,
    lastSemanticMs: 0,
    lastTimelineMask: '',
    lastActiveSample: -1,
    patchTelemetry: {
      contactActive: false,
      cx: 0, cy: 0, cz: 0,
      penetrationMm: 0,
      liveClrMm: 0,
      constraintErrMm: 0,
    },
  };

  const getActiveGpuFlag = () => (ls.active ? 0 : (executor?.gpuCompute ? 1 : 0));

  // Build 101-sample clickable timeline bars once
  const timelineCells = [];
  if (ui.cadTimeline) {
    ui.cadTimeline.innerHTML = '';
    for (let s = 0; s < CAD_SWEEP_SAMPLES; s++) {
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.dataset.sample = String(s);
      cell.title = `Sample ${s}/100 (p=${s * CAD_SWEEP_STEP})`;
      cell.setAttribute('aria-label', `Jump to sweep sample ${s} of 100`);
      cell.className = 'gw-tl-cell';
      cell.addEventListener('click', () => {
        if (!active || active.cart.desc.kind !== CART_KIND_CAD_RIG) return;
        state.unit = 0;
        if (ui.unit) ui.unit.value = '0';
        if (ui.unitOut) ui.unitOut.textContent = '0';
        state.p0 = s / 100;
        if (ui.p0) ui.p0.value = String(state.p0);
        if (ui.p0Out) ui.p0Out.textContent = state.p0.toFixed(2);
        state.paused = true;
        if (ui.btnPause) ui.btnPause.textContent = 'Resume';
        stepAndRender(0.016, true);
        announce(`Scrubbed CAD timeline to sample ${s}/100`);
      });
      ui.cadTimeline.appendChild(cell);
      timelineCells.push(cell);
    }
  }

  const updateTimelineUI = (memBuf, auxPtr, auxElems, activeSample) => {
    if (timelineCells.length === 0 || auxElems < CAD_CONFLICT_MASK_OFFSET + 4) return;
    const words = new Uint32Array(memBuf, auxPtr + CAD_CONFLICT_MASK_OFFSET * 4, 4);
    const maskKey = `${words[0]}:${words[1]}:${words[2]}:${words[3]}`;
    const maskChanged = maskKey !== state.lastTimelineMask;
    const sampleChanged = activeSample !== state.lastActiveSample;
    if (!maskChanged && !sampleChanged) return;
    state.lastTimelineMask = maskKey;
    state.lastActiveSample = activeSample;
    for (let s = 0; s < CAD_SWEEP_SAMPLES; s++) {
      const cell = timelineCells[s];
      const conflict = ((words[s >> 5] >>> (s & 31)) & 1) === 1;
      const isCur = s === activeSample;
      cell.dataset.conflict = conflict ? 'true' : 'false';
      cell.dataset.active = isCur ? 'true' : 'false';
      cell.style.backgroundColor = isCur ? '#facc15' : (conflict ? '#ef4444' : '#10b981');
      cell.style.opacity = isCur ? '1' : (conflict ? '0.95' : '0.45');
      cell.style.transform = isCur ? 'scaleY(1.35)' : 'none';
    }
  };

  const initFallback = async () => {
    try { executor = await createWebGPUExecutor(canvas, recoverGpu); } catch (err) {
      console.warn('WebGPU unavailable, falling back:', err);
      executor = null;
    }
    if (!executor) {
      try { executor = createWebGL2Executor(canvas); } catch (err) {
        console.warn('WebGL2 init error, trying Canvas 2D:', err);
        executor = null;
      }
    }
    if (!executor) executor = createCanvas2DExecutor(canvas);
  };

  const allocSlot = (cart, gpuCompute) => {
    const { ex, desc } = cart;
    const ctrlElems = ex.cart_ctrl_len() >>> 0;
    const cmdElems = ex.cart_cmd_capacity() >>> 0;
    const stateElems = gpuCompute ? desc.stateFloatsGpu : desc.stateFloatsCpu;
    const auxElems = gpuCompute ? desc.auxFloatsGpu : desc.auxFloatsCpu;
    const uniElems = desc.uniformFloats;

    const ctrlPtr = ex.blood_alloc(ctrlElems * 4, 16) >>> 0;
    const cmdPtr = ex.blood_alloc(cmdElems * 4, 16) >>> 0;
    const statePtr = ex.blood_alloc(stateElems * 4, 16) >>> 0;
    const auxPtr = ex.blood_alloc(auxElems * 4, 16) >>> 0;
    const uniPtr = ex.blood_alloc(uniElems * 4, 16) >>> 0;
    const semCap = typeof ex.cart_semantic_json === 'function' ? SEMANTIC_BUF_BYTES : 0;
    const semPtr = semCap > 0 ? (ex.blood_alloc(semCap, 16) >>> 0) : 0;
    if (!ctrlPtr || !cmdPtr || !statePtr || !auxPtr || !uniPtr) {
      if (ctrlPtr) ex.blood_free(ctrlPtr, ctrlElems * 4);
      if (cmdPtr) ex.blood_free(cmdPtr, cmdElems * 4);
      if (statePtr) ex.blood_free(statePtr, stateElems * 4);
      if (auxPtr) ex.blood_free(auxPtr, auxElems * 4);
      if (uniPtr) ex.blood_free(uniPtr, uniElems * 4);
      if (semPtr) ex.blood_free(semPtr, semCap);
      throw new Error(`blood_alloc failed mounting cartridge "${cart.id}"`);
    }
    return { cart, ctrlPtr, ctrlElems, cmdPtr, cmdElems, statePtr, stateElems, auxPtr, auxElems, uniPtr, uniElems, semPtr, semCap };
  };

  const freeSlot = (slot) => {
    if (!slot) return;
    const { ex } = slot.cart;
    ex.blood_free(slot.ctrlPtr, slot.ctrlElems * 4);
    ex.blood_free(slot.cmdPtr, slot.cmdElems * 4);
    ex.blood_free(slot.statePtr, slot.stateElems * 4);
    ex.blood_free(slot.auxPtr, slot.auxElems * 4);
    ex.blood_free(slot.uniPtr, slot.uniElems * 4);
    if (slot.semPtr && slot.semCap > 0) ex.blood_free(slot.semPtr, slot.semCap);
  };

  const setActiveButtonStyle = (buttons, matchFn) => {
    for (const btn of buttons) {
      const on = matchFn(btn);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      btn.classList.toggle('bg-[var(--primary)]', on);
      btn.classList.toggle('text-[var(--primary-foreground)]', on);
      btn.classList.toggle('border-[var(--primary)]', on);
      btn.classList.toggle('bg-[var(--background)]', !on);
      btn.classList.toggle('text-[var(--foreground)]', !on);
      btn.classList.toggle('border-[var(--border)]', !on);
    }
  };

  const setToggleStyle = (btn, on) => {
    if (!btn) return;
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    btn.classList.toggle('bg-[var(--primary)]', on);
    btn.classList.toggle('text-[var(--primary-foreground)]', on);
    btn.classList.toggle('border-[var(--primary)]', on);
  };

  const updateShaderInspector = (cart) => {
    const sh = cart?.shaders;
    if (ui.shaderWgslSize) ui.shaderWgslSize.textContent = sh && sh.wgslBytes ? `${sh.wgslBytes} B` : '0 B';
    if (ui.shaderGlslSize) ui.shaderGlslSize.textContent = sh && sh.glslBytes ? `${sh.glslBytes} B` : '0 B';
    if (ui.shaderComputeSize) ui.shaderComputeSize.textContent = sh && sh.computeBytes ? `${sh.computeBytes} B` : '0 B';
    setCodeEl(ui.shaderWgsl, sh?.wgsl || '// Built-in host WGSL pipeline (no cartridge-exported custom WGSL)');
    setCodeEl(ui.shaderGlsl, sh?.glsl || '// Built-in host GLSL ES 3.00 pipeline (no cartridge-exported custom GLSL)');
    setCodeEl(ui.shaderCompute, sh?.computeWgsl || '// No cartridge-exported custom compute WGSL');
    if (ui.shaderStatus) {
      ui.shaderStatus.textContent = sh ? 'Ready' : 'Built-in pipeline';
    }
  };

  const compileCartCustomShader = async (cart, opts = {}) => {
    if (!executor?.compileCustomShader) return { ok: false, ms: 0, error: 'No shader compiler available' };
    if (typeof executor.selectCustomShader === 'function') {
      executor.selectCustomShader(cart?.id || '');
    }
    if (!cart?.shaders) return { ok: true, ms: 0, error: null };
    const res = await executor.compileCustomShader(cart.id, cart.shaders.wgsl, cart.shaders.glsl, {
      ...opts,
      computeWgsl: opts.computeWgsl !== undefined ? opts.computeWgsl : (cart.shaders.computeWgsl || ''),
    });
    if (!res.ok) {
      if (ui.shaderStatus) ui.shaderStatus.textContent = `Error: ${(res.error || 'compile failed').slice(0, 140)}`;
      showError(res.error || 'Custom shader compilation failed');
    } else {
      if (ui.shaderStatus) ui.shaderStatus.textContent = `Compiled in ${res.ms.toFixed(1)} ms`;
      clearError();
    }
    return res;
  };

  const applyLiveShaderEdit = async (wgslSrc, glslSrc, opts = {}) => {
    const cart = active?.cart;
    if (!cart?.originalShaders) {
      if (ui.shaderStatus) ui.shaderStatus.textContent = 'No custom shader pipe on this cartridge';
      return { ok: false, ms: 0, error: 'Switch to Shader Forge to live-edit shaders' };
    }
    const computeWgsl = opts.computeWgsl !== undefined
      ? String(opts.computeWgsl)
      : (cart.shaders?.computeWgsl ?? cart.originalShaders.computeWgsl ?? '');
    const wgslBytes = textEncoder.encode(wgslSrc).byteLength;
    const glslBytes = textEncoder.encode(glslSrc).byteLength;
    const computeBytes = textEncoder.encode(computeWgsl).byteLength;
    if (opts.populate) {
      setCodeEl(ui.shaderWgsl, wgslSrc);
      setCodeEl(ui.shaderGlsl, glslSrc);
      setCodeEl(ui.shaderCompute, computeWgsl || '// No cartridge-exported custom compute WGSL');
    }
    if (ui.shaderWgslSize) ui.shaderWgslSize.textContent = `${wgslBytes} B`;
    if (ui.shaderGlslSize) ui.shaderGlslSize.textContent = `${glslBytes} B`;
    if (ui.shaderComputeSize) ui.shaderComputeSize.textContent = `${computeBytes} B`;

    const res = await executor.compileCustomShader(cart.id, wgslSrc, glslSrc, {
      force: opts.force !== false,
      computeWgsl,
    });
    if (!res.ok) {
      const msg = res.error || 'Custom shader compilation failed';
      if (ui.shaderStatus) ui.shaderStatus.textContent = `Error: ${msg.slice(0, 160)}`;
      showError(msg);
      return res;
    }
    cart.shaders = { wgsl: wgslSrc, wgslBytes, glsl: glslSrc, glslBytes, computeWgsl, computeBytes };
    const prefix = opts.label ? `${opts.label} · ` : '';
    if (ui.shaderStatus) ui.shaderStatus.textContent = `${prefix}Compiled in ${res.ms.toFixed(1)} ms`;
    clearError();
    if (state.paused) stepAndRender(0.016, true, { skipSnapshot: true });
    announce(`${prefix}Shader compiled and hot-swapped in ${res.ms.toFixed(1)} ms`);
    return res;
  };

  const setMode = (m) => {
    state.mode = m;
    setActiveButtonStyle(ui.modeButtons, (btn) => Number(btn.dataset.mode) === m);
  };

  const applyCartMetaToUI = (cart, gpuCompute) => {
    const { desc, meta } = cart;
    if (ui.activeCart) ui.activeCart.textContent = meta.name || cart.id;
    if (ui.tagline && meta.tagline) ui.tagline.textContent = meta.tagline;
    if (ui.imports) ui.imports.textContent = String(cart.importsCount);
    if (ui.size) {
      const rawKb = (cart.rawBytes / 1024).toFixed(1);
      ui.size.textContent = cart.gzipBytes ? `${rawKb} KB (${(cart.gzipBytes / 1024).toFixed(1)} KB gz)` : `${rawKb} KB`;
    }
    setActiveButtonStyle(ui.cartButtons, (btn) => btn.dataset.cart === cart.id);

    for (let i = 0; i < ui.modeButtons.length; i++) {
      ui.modeButtons[i].textContent = meta.modes?.[i] ?? `Mode ${i}`;
    }

    const maxUnit = gpuCompute ? desc.maxGpuUnits : desc.maxCpuUnits;
    const defUnit = gpuCompute ? desc.defaultGpuUnits : desc.defaultCpuUnits;
    const minUnit = gpuCompute ? (meta.unitMinGpu ?? 16) : (meta.unitMinCpu ?? 16);
    const stepUnit = gpuCompute ? (meta.unitStepGpu ?? 16) : (meta.unitStepCpu ?? 16);
    if (ui.unitLabel && meta.unitLabel) ui.unitLabel.textContent = meta.unitLabel;
    if (ui.unit) {
      ui.unit.min = String(minUnit);
      ui.unit.max = String(maxUnit);
      ui.unit.step = String(stepUnit);
      ui.unit.value = String(defUnit);
    }
    state.unit = defUnit;

    const p0 = meta.p0 || { label: 'Param 0', min: -1, max: 1, step: 0.05, def: 0.25 };
    if (ui.p0Label) ui.p0Label.textContent = p0.label;
    if (ui.p0) { ui.p0.min = String(p0.min); ui.p0.max = String(p0.max); ui.p0.step = String(p0.step); ui.p0.value = String(p0.def); }
    state.p0 = p0.def;
    if (ui.p0Out) ui.p0Out.textContent = Number(p0.def).toFixed(2);

    const p1 = meta.p1 || { label: 'Param 1', min: 0, max: 2, step: 0.05, def: 1.0 };
    if (ui.p1Label) ui.p1Label.textContent = p1.label;
    if (ui.p1) { ui.p1.min = String(p1.min); ui.p1.max = String(p1.max); ui.p1.step = String(p1.step); ui.p1.value = String(p1.def); }
    state.p1 = p1.def;
    if (ui.p1Out) ui.p1Out.textContent = Number(p1.def).toFixed(p1.step < 0.01 ? 3 : 2);

    if (ui.btnAction) ui.btnAction.textContent = meta.action || 'Pulse';
    setMode(0);
    updateShaderInspector(cart);
  };

  const updatePatchbayBadges = () => {
    setToggleStyle(ui.patchbayToggle, state.patchbayActive);
    if (ui.patchbayMode) ui.patchbayMode.textContent = state.patchbayActive ? state.patchbayMode : 'Off';
    if (ui.patchbayBar) ui.patchbayBar.classList.toggle('hidden', !state.patchbayActive);
    if (!state.patchbayActive) {
      if (ui.patchStatus) ui.patchStatus.textContent = 'Off';
      if (ui.patchContact) ui.patchContact.textContent = '—';
      if (ui.patchPen) ui.patchPen.textContent = '—';
      if (ui.patchCerr) ui.patchCerr.textContent = '—';
    }
  };

  const getOverlayParticleCount = (gpuCompute) => {
    if (!overlayPart) return 0;
    const defUnits = gpuCompute ? overlayPart.cart.desc.defaultGpuUnits : overlayPart.cart.desc.defaultCpuUnits;
    return gpuCompute ? Math.min(defUnits, CAD_OVERLAY_GPU_CAP) : Math.min(defUnits, CAD_OVERLAY_CPU_CAP);
  };

  const zeroSlotCtrl = (slot) => {
    if (!slot) return;
    new Uint32Array(slot.cart.ex.memory.buffer, slot.ctrlPtr, slot.ctrlElems).fill(0);
  };

  const resetSlot = (slot, unitVal, opts = {}) => {
    if (!slot) return;
    if (opts.zeroCtrl) zeroSlotCtrl(slot);
    const gpuFlag = opts.gpuFlag !== undefined ? opts.gpuFlag : getActiveGpuFlag();
    slot.cart.ex.cart_init(
      slot.ctrlPtr, slot.ctrlElems, slot.statePtr, slot.stateElems,
      slot.auxPtr, slot.auxElems, slot.uniPtr, slot.uniElems,
      unitVal, state.seed, gpuFlag,
    );
  };

  const updateTimeTravelUI = () => {
    const n = tt.snaps.length;
    const idx = n > 0 ? Math.max(0, Math.min(n - 1, tt.cursor)) : 0;
    if (ui.ttSlider) {
      ui.ttSlider.min = '0';
      ui.ttSlider.max = String(Math.max(0, n - 1));
      ui.ttSlider.value = String(idx);
    }
    if (ui.ttStatus) {
      if (n === 0) {
        ui.ttStatus.textContent = 'Snap 0/0';
      } else {
        const snap = tt.snaps[idx];
        ui.ttStatus.textContent = `Snap ${idx + 1}/${n} · tick ${snap.tick} · ${snap.hash} · ${formatBytes(tt.totalBytes)}`;
      }
    }
    if (ui.ttBranch) {
      ui.ttBranch.textContent = tt.branchLabel;
    }
  };

  const clearSnapshots = (resetBranch = false) => {
    tt.snaps = [];
    tt.totalBytes = 0;
    tt.cursor = -1;
    if (resetBranch) {
      tt.branchId = 1;
      tt.branchLabel = 'Main';
    }
    updateTimeTravelUI();
  };

  const truncateSnapshotsAfterCursor = () => {
    if (tt.cursor < 0 || tt.cursor >= tt.snaps.length - 1) return;
    const removed = tt.snaps.splice(tt.cursor + 1);
    for (const r of removed) tt.totalBytes -= r.bytes;
    if (tt.totalBytes < 0) tt.totalBytes = 0;
  };

  const pushSnapshot = (snap) => {
    if (snap.bytes > MAX_SNAP_BYTES) return;
    if (tt.cursor >= 0 && tt.cursor < tt.snaps.length - 1) {
      truncateSnapshotsAfterCursor();
    }
    while (tt.snaps.length >= MAX_SNAPS || tt.totalBytes + snap.bytes > MAX_SNAP_BYTES) {
      if (tt.snaps.length === 0) break;
      const dropped = tt.snaps.shift();
      tt.totalBytes -= dropped.bytes;
    }
    if (tt.totalBytes < 0) tt.totalBytes = 0;
    tt.snaps.push(snap);
    tt.totalBytes += snap.bytes;
    tt.cursor = tt.snaps.length - 1;
    updateTimeTravelUI();
  };

  const updateLockstepBw = (nowMs = performance.now()) => {
    const cutoff = nowMs - 1000;
    while (ls.bwWindow.length > 0 && ls.bwWindow[0].t < cutoff) ls.bwWindow.shift();
    let bytesRecent = 0;
    for (const item of ls.bwWindow) bytesRecent += item.b;
    const kbPerSec = bytesRecent / 1024;
    if (ui.lsBw) {
      ui.lsBw.textContent = `${LOCKSTEP_PACKET_BYTES} B/pkt · ${kbPerSec.toFixed(1)} KB/s · ${ls.packets} pkts`;
    }
  };

  const loadCadJsonIntoSlot = (slot, rawText) => {
    const ex = slot.cart.ex;
    if (typeof ex.cart_load_assembly !== 'function') {
      throw new Error('Active CAD cartridge does not export cart_load_assembly');
    }
    const obj = JSON.parse(rawText);
    const f32 = compileCadWorkshopJsonToF32(obj);
    const byteLen = f32.byteLength;
    const descPtr = ex.blood_alloc(byteLen, 16) >>> 0;
    if (!descPtr) throw new Error('blood_alloc failed for assembly descriptor');
    try {
      new Float32Array(ex.memory.buffer, descPtr, f32.length).set(f32);
      const rc = ex.cart_load_assembly(slot.statePtr, slot.stateElems, descPtr, f32.length) >>> 0;
      if (rc === 0) throw new Error('cart_load_assembly rejected descriptor (returned 0)');
    } finally {
      ex.blood_free(descPtr, byteLen);
    }
    return f32;
  };

  const stepPeerBPacket = (pktBytes, opts = {}) => {
    if (!ls.peerB || !active) return;
    let d;
    try {
      d = decodeInputPacket32(pktBytes);
    } catch (err) {
      console.warn('Dropped invalid lockstep packet:', err);
      return;
    }
    const peer = ls.peerB;
    const pex = peer.cart.ex;
    const pHasKeys = (peer.cart.desc.caps & CAP_KEYBOARD_INPUT) !== 0;
    const pdownVal = pHasKeys ? ((d.pdown ? 1 : 0) | (d.keys ?? 0)) : (d.pdown ? 1 : 0);
    if (d.action) {
      pex.cart_action(
        peer.ctrlPtr, peer.ctrlElems, peer.statePtr, peer.stateElems,
        d.unit, d.action.px, d.action.py, d.action.str, d.action.rad, 0,
      );
    }
    const cc = pex.cart_plan_frame(
      peer.ctrlPtr, peer.ctrlElems, peer.cmdPtr, peer.cmdElems,
      peer.statePtr, peer.stateElems, peer.auxPtr, peer.auxElems,
      peer.uniPtr, peer.uniElems,
      d.unit, d.dt, ls.aspect, d.px, d.py, pdownVal, d.mode, d.p0, d.p1, d.light, 0,
    ) >>> 0;
    if (cc === 0) return;

    const peerMem = pex.memory.buffer;
    const peerCmd = new Uint32Array(peerMem, peer.cmdPtr, peer.cmdElems);
    const peerUniU = new Uint32Array(peerMem, peer.uniPtr, UNIFORM_LEN);
    const hashB = `0x${peerUniU[12].toString(16).padStart(8, '0')}${peerUniU[11].toString(16).padStart(8, '0')}`;

    if (peerExecutor) {
      peerExecutor.execute(peerCmd, peerMem, { uniPtr: peer.uniPtr, auxPtr: peer.auxPtr }, (ep, dg, ser) => {
        if (ls.peerB === peer) pex.cart_retire_fence(peer.ctrlPtr, peer.ctrlElems, ep, dg, ser);
      }, { overlay: false });
    } else {
      const peerCtrl = new Uint32Array(peerMem, peer.ctrlPtr, peer.ctrlElems);
      pex.cart_retire_fence(peer.ctrlPtr, peer.ctrlElems, peerCtrl[1], 1, peerCmd[5]);
    }

    if (opts.remoteSource) {
      if (ui.lsStatus) ui.lsStatus.textContent = `${opts.remoteSource} @seq ${d.seq}`;
      if (ui.lsHashes) ui.lsHashes.textContent = `A: ${state.lastHash} · B(${opts.remoteSource}): ${hashB} @seq ${d.seq}`;
      return;
    }

    const hashA = ls.hashHistoryA.get(d.seq);
    const jitterOn = Boolean(ui.lsJitter?.checked);
    if (hashA && hashA !== hashB) {
      ls.drifts += 1;
      if (ui.lsStatus) ui.lsStatus.textContent = `DRIFT @seq ${d.seq}`;
      if (ui.lsHashes) ui.lsHashes.textContent = `A: ${hashA} != B: ${hashB} @seq ${d.seq}`;
    } else {
      const prefix = jitterOn ? `DELAYED (${LOCKSTEP_JITTER_TICKS}t) · ` : 'LOCKED · ';
      if (ui.lsStatus) ui.lsStatus.textContent = ls.drifts > 0 ? `DRIFT (${ls.drifts})` : `${prefix}0 drift`;
      if (ui.lsHashes) ui.lsHashes.textContent = `A: ${hashA || '—'} == B: ${hashB} @seq ${d.seq}`;
    }

    for (const key of ls.hashHistoryA.keys()) {
      if (((d.seq - key) & 0xffff) > 64 && ((d.seq - key) & 0xffff) < 32768) {
        ls.hashHistoryA.delete(key);
      }
    }
  };

  const stepActiveFromPacket = (pktBytes, sourceLabel) => {
    if (!active) return;
    let d;
    try {
      d = decodeInputPacket32(pktBytes);
    } catch (_) {
      return;
    }
    const { cart, ctrlPtr, ctrlElems, cmdPtr, cmdElems, statePtr, stateElems, auxPtr, auxElems, uniPtr, uniElems } = active;
    const ex = cart.ex;
    const hasKeys = (cart.desc.caps & CAP_KEYBOARD_INPUT) !== 0;
    const effectivePdown = hasKeys ? ((d.pdown ? 1 : 0) | (d.keys ?? 0)) : (d.pdown ? 1 : 0);
    const unitVal = Math.min(d.unit, cart.desc.maxCpuUnits);
    if (d.action) {
      ex.cart_action(
        ctrlPtr, ctrlElems, statePtr, stateElems,
        unitVal, d.action.px, d.action.py, d.action.str, d.action.rad, 0,
      );
    }
    const cc = ex.cart_plan_frame(
      ctrlPtr, ctrlElems, cmdPtr, cmdElems, statePtr, stateElems, auxPtr, auxElems, uniPtr, uniElems,
      unitVal, d.dt, ls.aspect, d.px, d.py, effectivePdown, d.mode, d.p0, d.p1, d.light, 0,
    ) >>> 0;
    if (cc === 0) return;

    const memBuf = ex.memory.buffer;
    const cmdView = new Uint32Array(memBuf, cmdPtr, cmdElems);
    const uniF = new Float32Array(memBuf, uniPtr, UNIFORM_LEN);
    const uniU = new Uint32Array(memBuf, uniPtr, UNIFORM_LEN);
    const hashStr = `0x${uniU[12].toString(16).padStart(8, '0')}${uniU[11].toString(16).padStart(8, '0')}`;
    state.lastHash = hashStr;
    const tape = decodeCommands(cmdView).join(' → ');

    executor.execute(cmdView, memBuf, { uniPtr, auxPtr }, (ep, dg, ser) => {
      if (active && active.cart === cart) ex.cart_retire_fence(ctrlPtr, ctrlElems, ep, dg, ser);
    }, { overlay: false });

    const curMem = ex.memory.buffer;
    updateHudForFrame(active, new Uint32Array(curMem, cmdPtr, cmdElems), new Float32Array(curMem, uniPtr, UNIFORM_LEN), hashStr, tape, curMem);
    if (ui.lsStatus) ui.lsStatus.textContent = `SPECTATE (${sourceLabel}) @seq ${d.seq}`;
  };

  const handleRemoteLockstepPacket = (buf, sourceLabel) => {
    if (!ls.active || !active) return;
    let d;
    try {
      d = decodeInputPacket32(buf);
    } catch (_) {
      return;
    }
    const now = performance.now();
    const isFreshStream = !ls.remotePeerInit || (d.seq === 0 && ls.lastRemoteSeq !== -1 && ls.lastRemoteSeq !== 65535);
    if (isFreshStream) {
      if (ls.peerB) {
        resetSlot(ls.peerB, Math.min(d.unit, ls.peerB.cart.desc.maxCpuUnits), { zeroCtrl: true, gpuFlag: 0 });
        if (state.appliedCadJson && ls.peerB.cart.desc.kind === CART_KIND_CAD_RIG) {
          try { loadCadJsonIntoSlot(ls.peerB, state.appliedCadJson); } catch (_) {}
        }
      }
      if (ls.spectateRemote && active) {
        resetSlot(active, Math.min(d.unit, active.cart.desc.maxCpuUnits), { zeroCtrl: true, gpuFlag: 0 });
        if (state.appliedCadJson && active.cart.desc.kind === CART_KIND_CAD_RIG) {
          try { loadCadJsonIntoSlot(active, state.appliedCadJson); } catch (_) {}
        }
      }
      executor?.clearCustomStorage?.();
      ls.remotePeerInit = true;
    }
    ls.lastRemoteSeq = d.seq;
    ls.lastRemoteRxMs = now;
    if (ls.spectateRemote) {
      stepActiveFromPacket(buf, sourceLabel);
    }
    if (ls.peerB) {
      stepPeerBPacket(buf, { remoteSource: sourceLabel });
    }
  };

  const sendLockstepPacket = (pktBytes) => {
    if (ls.bcastOn && ls.bcastChannel && active) {
      try {
        ls.bcastChannel.postMessage({ type: 'pkt', cart: active.cart.id, tabId: ls.tabId, buf: pktBytes });
      } catch (_) {}
    }
    if (ls.rtcDc && ls.rtcDc.readyState === 'open') {
      try {
        ls.rtcDc.send(pktBytes);
      } catch (_) {}
    }
    if (ls.roomWs && ls.roomWs.readyState === 1) {
      try {
        ls.roomWs.send(pktBytes);
      } catch (_) {}
    }
  };

  const sanitizeRoomCode = (raw) => {
    const cleaned = String(raw || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    return cleaned || 'ROOM42';
  };

  const updateRoomStatus = (msg) => {
    if (ui.roomStatus) ui.roomStatus.textContent = msg;
  };

  const sendRoomControl = (type, extra = {}) => {
    if (!ls.roomWs || ls.roomWs.readyState !== 1) return false;
    try {
      ls.roomWs.send(JSON.stringify({
        type,
        cart: active?.cart.id,
        mode: state.mode,
        seed: state.seed,
        seq: ls.seq,
        hash: state.lastHash,
        ...extra,
      }));
      return true;
    } catch (_) {
      return false;
    }
  };

  const syncFromRemoteMeta = async (msg) => {
    if (!msg || typeof msg !== 'object' || ls.roomApplyingRemote) return;
    ls.roomApplyingRemote = true;
    try {
      let changed = false;
      if (typeof msg.seed === 'number' && Number.isFinite(msg.seed) && msg.seed > 0) {
        const nextSeed = msg.seed >>> 0;
        if (nextSeed !== state.seed) {
          state.seed = nextSeed;
          changed = true;
        }
      }
      if (typeof msg.cart === 'string' && active && msg.cart !== active.cart.id && builtinCarts.some((c) => c.id === msg.cart)) {
        await hotSwapTo(msg.cart, { fromRoom: true });
        changed = true;
      }
      if (Number.isInteger(msg.mode) && msg.mode >= 0 && msg.mode <= 2 && msg.mode !== state.mode) {
        setMode(msg.mode);
        changed = true;
      }
      if (changed) {
        ls.remotePeerInit = false;
        ls.lastRemoteSeq = -1;
        updateRoomStatus(`Synced · ${msg.cart || active?.cart.id || 'cart'} M${state.mode}`);
      }
    } finally {
      ls.roomApplyingRemote = false;
    }
  };

  const setSpectateRemote = (enable) => {
    const want = Boolean(enable);
    ls.spectateRemote = want;
    setToggleStyle(ui.roomSpectate, want);
    if (ui.roomSpectate) {
      ui.roomSpectate.textContent = want ? 'Spectate: Main Canvas' : 'Spectate: Off';
    }
    if (want) {
      ls.remotePeerInit = false;
      ls.lastRemoteSeq = -1;
      if (!ls.active) setLockstepActive(true).catch(() => {});
      announce('Spectating remote peer on main canvas');
    } else {
      announce('Returned main canvas to local control');
    }
  };

  const clearRoomTimers = () => {
    if (ls.roomPingTimer) {
      clearInterval(ls.roomPingTimer);
      ls.roomPingTimer = 0;
    }
    if (ls.roomReconnectTimer) {
      clearTimeout(ls.roomReconnectTimer);
      ls.roomReconnectTimer = 0;
    }
  };

  const disconnectRoom = (statusMsg = 'Offline', opts = {}) => {
    clearRoomTimers();
    if (!opts.keepReconnect) {
      ls.roomManualClose = true;
      ls.roomReconnectAttempts = 0;
    }
    const ws = ls.roomWs;
    ls.roomWs = null;
    ls.roomConnected = false;
    ls.roomPeers = 0;
    ls.lastRemoteSeq = -1;
    ls.remotePeerInit = false;
    if (ws) {
      try { ws.onclose = null; ws.onerror = null; ws.onmessage = null; ws.onopen = null; ws.close(); } catch (_) {}
    }
    if (ui.roomConnect) {
      ui.roomConnect.textContent = 'Join Room';
      setToggleStyle(ui.roomConnect, false);
    }
    updateRoomStatus(statusMsg);
  };

  const connectRoom = async (rawCode, opts = {}) => {
    if (typeof WebSocket !== 'function') {
      updateRoomStatus('WebSocket unavailable');
      return false;
    }
    const code = sanitizeRoomCode(rawCode ?? ui.roomCode?.value);
    if (!ROOM_CODE_RE.test(code)) {
      updateRoomStatus('Room code must be 3–24 chars (A-Z, 0-9, _, -)');
      return false;
    }
    if (ui.roomCode) ui.roomCode.value = code;
    const rawBase = (ui.roomUrl?.value || DEFAULT_RELAY_URL).trim().replace(/\/+$/, '');
    const wsBase = rawBase.replace(/^https:\/\//i, 'wss://').replace(/^http:\/\//i, 'ws://');
    if (!/^wss?:\/\//i.test(wsBase)) {
      updateRoomStatus('Invalid relay URL');
      return false;
    }

    disconnectRoom('Connecting…', { keepReconnect: Boolean(opts.isReconnect) });
    ls.roomManualClose = false;
    ls.roomCode = code;
    ls.roomUrl = rawBase;
    if (!ls.active) {
      await setLockstepActive(true);
    }

    const wsUrl = `${wsBase}/room/${code}`;
    let ws;
    try {
      ws = new WebSocket(wsUrl);
    } catch (err) {
      updateRoomStatus(`WS error: ${err?.message || err}`);
      return false;
    }
    ws.binaryType = 'arraybuffer';
    ls.roomWs = ws;
    if (ui.roomConnect) {
      ui.roomConnect.textContent = 'Leave Room';
      setToggleStyle(ui.roomConnect, true);
    }

    ws.onopen = () => {
      if (ls.roomWs !== ws) return;
      ls.roomConnected = true;
      ls.roomReconnectAttempts = 0;
      ls.roomPeers = Math.max(1, ls.roomPeers);
      updateRoomStatus(`Live · ${ls.roomPeers} peer${ls.roomPeers === 1 ? '' : 's'}`);
      clearRoomTimers();
      ls.roomPingTimer = setInterval(() => {
        if (ls.roomWs === ws && ws.readyState === 1) {
          try { ws.send(JSON.stringify({ type: 'ping' })); } catch (_) {}
        }
      }, 20000);
      announce(`Joined lockstep room ${code}`);
    };
    ws.onmessage = (ev) => {
      if (ls.roomWs !== ws) return;
      if (ev.data instanceof ArrayBuffer && ev.data.byteLength === LOCKSTEP_PACKET_BYTES) {
        if (!ls.active) {
          setLockstepActive(true).catch(() => {});
        }
        handleRemoteLockstepPacket(ev.data, 'ROOM');
        return;
      }
      if (typeof ev.data === 'string') {
        try {
          const msg = JSON.parse(ev.data);
          if (msg.type === 'pong') return;
          if (msg.type === 'welcome') {
            if (typeof msg.peers === 'number' && Number.isFinite(msg.peers)) {
              ls.roomPeers = msg.peers;
            }
            updateRoomStatus(`Live · ${ls.roomPeers} peer${ls.roomPeers === 1 ? '' : 's'}`);
            if (msg.peers > 1 && msg.cart) {
              syncFromRemoteMeta(msg).finally(() => sendRoomControl('hello'));
            } else {
              sendRoomControl('hello');
            }
          } else if (msg.type === 'peer_joined') {
            if (typeof msg.peers === 'number' && Number.isFinite(msg.peers)) {
              ls.roomPeers = msg.peers;
            }
            updateRoomStatus(`Live · ${ls.roomPeers} peer${ls.roomPeers === 1 ? '' : 's'}`);
            if (!ls.spectateRemote && active) {
              sendRoomControl('state_sync');
            }
          } else if (msg.type === 'peer_left') {
            if (typeof msg.peers === 'number' && Number.isFinite(msg.peers)) {
              ls.roomPeers = msg.peers;
            }
            updateRoomStatus(`Live · ${ls.roomPeers} peer${ls.roomPeers === 1 ? '' : 's'}`);
          } else if (msg.type === 'hello' || msg.type === 'state_sync') {
            syncFromRemoteMeta(msg);
          } else if (msg.type === 'error') {
            updateRoomStatus(`Relay err: ${msg.reason || 'rejected'}`);
          }
        } catch (_) {}
      }
    };
    ws.onerror = () => {
      if (ls.roomWs !== ws) return;
      updateRoomStatus('Relay error');
    };
    ws.onclose = () => {
      if (ls.roomWs !== ws) return;
      clearRoomTimers();
      ls.roomWs = null;
      ls.roomConnected = false;
      ls.roomPeers = 0;
      if (!ls.roomManualClose && ls.roomCode && ls.roomReconnectAttempts < 3) {
        const attempt = ls.roomReconnectAttempts;
        ls.roomReconnectAttempts += 1;
        const delayMs = 1000 * (2 ** attempt);
        updateRoomStatus(`Reconnecting (${attempt + 1}/3)…`);
        ls.roomReconnectTimer = setTimeout(() => {
          ls.roomReconnectTimer = 0;
          if (!ls.roomManualClose && ls.roomCode) {
            connectRoom(ls.roomCode, { isReconnect: true }).catch(() => {});
          }
        }, delayMs);
      } else {
        disconnectRoom('Disconnected');
      }
    };
    return true;
  };

  const copyRoomLink = async () => {
    const code = sanitizeRoomCode(ui.roomCode?.value || ls.roomCode || 'ROOM42');
    if (!ROOM_CODE_RE.test(code)) {
      updateRoomStatus('Invalid room code');
      return;
    }
    if (ui.roomCode) ui.roomCode.value = code;
    ls.roomCode = code;
    try {
      const url = new URL(location.href);
      url.searchParams.set('room', code);
      history.replaceState(null, '', url.toString());
      try { await navigator.clipboard?.writeText(url.toString()); } catch (_) {}
      updateRoomStatus(`Link copied (?room=${code})`);
      announce(`Copied live room link for ${code}`);
    } catch (err) {
      updateRoomStatus(`Copy failed: ${err?.message || err}`);
    }
  };

  const syncLockstepPeer = async () => {
    const myGen = ++ls.gen;
    if (ls.peerB) {
      freeSlot(ls.peerB);
      ls.peerB = null;
    }
    ls.queue = [];
    ls.seq = 0;
    ls.hashHistoryA.clear();
    ls.drifts = 0;
    ls.remotePeerInit = false;
    ls.lastRemoteSeq = -1;
    ls.lastRemoteRxMs = 0;
    ls.aspect = state.aspect;
    if (!ls.active || !active) return;

    const srcCart = active.cart;
    if (!srcCart.rawWasmBytes) {
      if (ui.lsStatus) ui.lsStatus.textContent = 'Missing raw WASM bytes';
      return;
    }
    if (ui.lsStatus) ui.lsStatus.textContent = 'Spawning Peer B…';
    let peerCart;
    try {
      if (srcCart.fused) {
        const pair = await loadFusedPatchbayFromBytes(srcCart.rawWasmBytes, srcCart.id, srcCart.gzipBytes);
        peerCart = pair.cad;
      } else {
        peerCart = await loadCartridgeFromBytes(srcCart.rawWasmBytes, srcCart.id, srcCart.gzipBytes);
      }
    } catch (err) {
      if (myGen === ls.gen && ui.lsStatus) ui.lsStatus.textContent = `Peer B error: ${err?.message || err}`;
      return;
    }
    if (myGen !== ls.gen || !ls.active || !active || active.cart !== srcCart) return;

    const nextPeer = allocSlot(peerCart, false);
    ls.peerB = nextPeer;

    // Zero ctrl on both Peer A and Peer B and initialize deterministically at gpuCompute=0.
    resetSlot(active, state.unit, { zeroCtrl: true, gpuFlag: 0 });
    resetSlot(nextPeer, state.unit, { zeroCtrl: true, gpuFlag: 0 });
    if (state.appliedCadJson && srcCart.desc.kind === CART_KIND_CAD_RIG) {
      try {
        loadCadJsonIntoSlot(active, state.appliedCadJson);
        loadCadJsonIntoSlot(nextPeer, state.appliedCadJson);
      } catch (_) {}
    }
    if (ui.lsStatus) ui.lsStatus.textContent = 'LOCKED · 0 drift';
    if (ui.lsHashes) ui.lsHashes.textContent = `A: — == B: — @seq 0`;
    updateLockstepBw();
  };

  const syncUnitSliderBounds = (cart, gpuCompute) => {
    const { desc, meta } = cart;
    const maxUnit = gpuCompute ? desc.maxGpuUnits : desc.maxCpuUnits;
    const defUnit = gpuCompute ? desc.defaultGpuUnits : desc.defaultCpuUnits;
    const minUnit = gpuCompute ? (meta.unitMinGpu ?? 16) : (meta.unitMinCpu ?? 16);
    const stepUnit = gpuCompute ? (meta.unitStepGpu ?? 16) : (meta.unitStepCpu ?? 16);
    if (ui.unit) {
      ui.unit.min = String(minUnit);
      ui.unit.max = String(maxUnit);
      ui.unit.step = String(stepUnit);
    }
    return { minUnit, maxUnit, defUnit, stepUnit };
  };

  const setLockstepActive = async (enable) => {
    const want = Boolean(enable);
    if (want === ls.active) return;
    ls.active = want;
    setToggleStyle(ui.lsToggle, want);
    if (ui.lsToggle) {
      ui.lsToggle.textContent = want ? 'Lockstep: 32 B/tick' : 'Lockstep Peer: Off';
      ui.lsToggle.setAttribute('aria-expanded', want ? 'true' : 'false');
    }
    if (ui.lockstepDrawer) {
      ui.lockstepDrawer.classList.toggle('hidden', !want);
    }

    clearSnapshots(false);

    if (!want) {
      ls.gen += 1;
      if (ls.peerB) {
        freeSlot(ls.peerB);
        ls.peerB = null;
      }
      ls.queue = [];
      ls.hashHistoryA.clear();
      ls.drifts = 0;
      if (ls.bcastChannel) {
        ls.bcastChannel.close();
        ls.bcastChannel = null;
      }
      ls.bcastOn = false;
      setToggleStyle(ui.lsBcast, false);
      if (ui.lsBcast) ui.lsBcast.textContent = 'BroadcastChannel: Off';
      ls.spectateRemote = false;
      setToggleStyle(ui.roomSpectate, false);
      if (ui.roomSpectate) ui.roomSpectate.textContent = 'Spectate: Off';
      disconnectRoom('Offline');
      if (ui.lsStatus) ui.lsStatus.textContent = 'Off';
      if (ui.lsHashes) ui.lsHashes.textContent = 'A: — · B: —';

      if (active) {
        const gpuCompute = Boolean(executor?.gpuCompute);
        const nextActive = allocSlot(active.cart, gpuCompute);
        freeSlot(active);
        active = nextActive;
        const bounds = syncUnitSliderBounds(active.cart, gpuCompute);
        state.unit = Math.max(bounds.minUnit, Math.min(bounds.maxUnit, bounds.defUnit));
        if (ui.unit) ui.unit.value = String(state.unit);
        if (ui.unitOut) ui.unitOut.textContent = String(state.unit);
        if (state.patchbayActive && overlayPart) {
          const nextOv = allocSlot(overlayPart.cart, gpuCompute);
          freeSlot(overlayPart);
          overlayPart = nextOv;
        }
        resetSim();
        stepAndRender(0.016, true, { manualStep: true });
      }
      announce('Lockstep peer mirror disabled');
      return;
    }

    // Enabling lockstep: force deterministic gpuCompute=0 on BOTH peers for bit-exact parity.
    ls.packets = 0;
    ls.bytesSent = 0;
    ls.bwWindow = [];
    if (active) {
      const nextActive = allocSlot(active.cart, false);
      freeSlot(active);
      active = nextActive;
      const bounds = syncUnitSliderBounds(active.cart, false);
      state.unit = Math.max(bounds.minUnit, Math.min(bounds.maxUnit, state.unit));
      if (ui.unit) ui.unit.value = String(state.unit);
      if (ui.unitOut) ui.unitOut.textContent = String(state.unit);
      if (state.patchbayActive && overlayPart) {
        const nextOv = allocSlot(overlayPart.cart, false);
        freeSlot(overlayPart);
        overlayPart = nextOv;
        resetSlot(overlayPart, getOverlayParticleCount(0), { zeroCtrl: true, gpuFlag: 0 });
      }
      await syncLockstepPeer();
      stepAndRender(0.016, true, { manualStep: true });
    }
    announce('Lockstep 32-byte peer mirror enabled');
  };

  const toggleBroadcastChannel = () => {
    if (typeof BroadcastChannel !== 'function') {
      if (ui.lsStatus) ui.lsStatus.textContent = 'BroadcastChannel unavailable';
      return;
    }
    if (ls.bcastOn) {
      ls.bcastOn = false;
      if (ls.bcastChannel) {
        ls.bcastChannel.close();
        ls.bcastChannel = null;
      }
      setToggleStyle(ui.lsBcast, false);
      if (ui.lsBcast) ui.lsBcast.textContent = 'BroadcastChannel: Off';
      return;
    }
    const ch = new BroadcastChannel(LOCKSTEP_CHANNEL_NAME);
    ch.addEventListener('message', (ev) => {
      const data = ev.data;
      if (!data || data.tabId === ls.tabId) return;
      if (data.type === 'pkt' && data.buf && active && data.cart === active.cart.id) {
        handleRemoteLockstepPacket(data.buf, 'BCAST');
      }
    });
    ls.bcastChannel = ch;
    ls.bcastOn = true;
    setToggleStyle(ui.lsBcast, true);
    if (ui.lsBcast) ui.lsBcast.textContent = 'BroadcastChannel: On';
    if (!ls.active) setLockstepActive(true).catch(() => {});
  };

  const encodeSdp = (desc) => bytesToBase64Url(textEncoder.encode(JSON.stringify(desc)));
  const decodeSdp = (raw) => {
    const trimmed = String(raw || '').trim();
    if (!trimmed) throw new Error('SDP field is empty');
    if (trimmed.startsWith('{')) return JSON.parse(trimmed);
    return JSON.parse(textDecoder.decode(base64UrlToBytes(trimmed)));
  };
  const waitIceComplete = (pc, timeoutMs = 1200) => new Promise((resolve) => {
    if (pc.iceGatheringState === 'complete') { resolve(); return; }
    let done = false;
    const finish = () => { if (!done) { done = true; resolve(); } };
    pc.addEventListener('icegatheringstatechange', () => {
      if (pc.iceGatheringState === 'complete') finish();
    });
    setTimeout(finish, timeoutMs);
  });
  const closeRtc = () => {
    if (ls.rtcDc) { try { ls.rtcDc.close(); } catch (_) {} ls.rtcDc = null; }
    if (ls.rtcPc) { try { ls.rtcPc.close(); } catch (_) {} ls.rtcPc = null; }
  };
  const bindRtcChannel = (dc) => {
    ls.rtcDc = dc;
    dc.binaryType = 'arraybuffer';
    dc.onopen = () => {
      if (ui.rtcStatus) ui.rtcStatus.textContent = 'DataChannel OPEN';
      if (!ls.active) setLockstepActive(true).catch(() => {});
    };
    dc.onclose = () => {
      if (ui.rtcStatus) ui.rtcStatus.textContent = 'DataChannel closed';
    };
    dc.onerror = () => {
      if (ui.rtcStatus) ui.rtcStatus.textContent = 'DataChannel error';
    };
    dc.onmessage = (ev) => {
      if (ev.data instanceof ArrayBuffer && ev.data.byteLength === LOCKSTEP_PACKET_BYTES) {
        handleRemoteLockstepPacket(ev.data, 'RTC');
      }
    };
  };
  const rtcCreateOffer = async () => {
    if (typeof RTCPeerConnection !== 'function') {
      if (ui.rtcStatus) ui.rtcStatus.textContent = 'WebRTC unavailable';
      return;
    }
    try {
      closeRtc();
      const pc = new RTCPeerConnection({ iceServers: [] });
      ls.rtcPc = pc;
      ls.rtcRole = 'offer';
      const dc = pc.createDataChannel('gw5-lockstep', { ordered: true });
      bindRtcChannel(dc);
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await waitIceComplete(pc);
      const encoded = encodeSdp(pc.localDescription);
      if (ui.rtcSdp) ui.rtcSdp.value = encoded;
      try { await navigator.clipboard?.writeText(encoded); } catch (_) {}
      if (ui.rtcStatus) ui.rtcStatus.textContent = 'Offer ready — paste into peer';
    } catch (err) {
      if (ui.rtcStatus) ui.rtcStatus.textContent = `Offer error: ${err?.message || err}`;
    }
  };
  const rtcAcceptOfferAndAnswer = async () => {
    if (typeof RTCPeerConnection !== 'function') {
      if (ui.rtcStatus) ui.rtcStatus.textContent = 'WebRTC unavailable';
      return;
    }
    try {
      const offerDesc = decodeSdp(ui.rtcSdp?.value);
      closeRtc();
      const pc = new RTCPeerConnection({ iceServers: [] });
      ls.rtcPc = pc;
      ls.rtcRole = 'answer';
      pc.ondatachannel = (ev) => bindRtcChannel(ev.channel);
      await pc.setRemoteDescription(offerDesc);
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      await waitIceComplete(pc);
      const encoded = encodeSdp(pc.localDescription);
      if (ui.rtcSdp) ui.rtcSdp.value = encoded;
      try { await navigator.clipboard?.writeText(encoded); } catch (_) {}
      if (ui.rtcStatus) ui.rtcStatus.textContent = 'Answer ready — send back to host';
    } catch (err) {
      if (ui.rtcStatus) ui.rtcStatus.textContent = `Answer error: ${err?.message || err}`;
    }
  };
  const rtcApplyAnswer = async () => {
    if (!ls.rtcPc) {
      if (ui.rtcStatus) ui.rtcStatus.textContent = 'Create an Offer first';
      return;
    }
    try {
      const answerDesc = decodeSdp(ui.rtcSdp?.value);
      await ls.rtcPc.setRemoteDescription(answerDesc);
      if (ui.rtcStatus) ui.rtcStatus.textContent = 'Connecting…';
    } catch (err) {
      if (ui.rtcStatus) ui.rtcStatus.textContent = `Apply error: ${err?.message || err}`;
    }
  };

  const resetSim = (opts = {}) => {
    const gpuFlag = getActiveGpuFlag();
    executor?.clearCustomStorage?.();
    resetSlot(active, state.unit, { zeroCtrl: ls.active, gpuFlag });
    if (ls.active && ls.peerB) {
      resetSlot(ls.peerB, state.unit, { zeroCtrl: true, gpuFlag: 0 });
      if (state.appliedCadJson && active?.cart.desc.kind === CART_KIND_CAD_RIG) {
        try {
          loadCadJsonIntoSlot(active, state.appliedCadJson);
          loadCadJsonIntoSlot(ls.peerB, state.appliedCadJson);
        } catch (_) {}
      }
      ls.queue = [];
      ls.seq = 0;
      ls.hashHistoryA.clear();
      ls.drifts = 0;
      ls.aspect = state.aspect;
    }
    if (state.patchbayActive && overlayPart) {
      resetSlot(overlayPart, getOverlayParticleCount(gpuFlag), { zeroCtrl: ls.active, gpuFlag });
    }
    if (!opts.keepSnapshots) clearSnapshots(false);
  };

  const buildSemanticTree = () => {
    if (!active) return null;
    const { cart, ctrlPtr, ctrlElems, statePtr, stateElems, auxPtr, auxElems, uniPtr, uniElems, semPtr, semCap } = active;
    let bloodModel = null;
    if (semPtr && semCap > 0 && typeof cart.ex.cart_semantic_json === 'function') {
      try {
        const written = cart.ex.cart_semantic_json(
          ctrlPtr, ctrlElems, statePtr, stateElems, auxPtr, auxElems, uniPtr, uniElems, semPtr, semCap,
        ) >>> 0;
        if (written > 0 && written <= semCap) {
          const text = textDecoder.decode(new Uint8Array(cart.ex.memory.buffer, semPtr, written));
          bloodModel = JSON.parse(text);
        }
      } catch (err) {
        bloodModel = { parse_error: err?.message || String(err) };
      }
    }
    const r = canvas.getBoundingClientRect();
    const domControls = [];
    for (const btn of ui.cartButtons) {
      domControls.push({ id: btn.id || `cart:${btn.dataset.cart}`, role: 'button', label: btn.textContent?.trim(), pressed: btn.getAttribute('aria-pressed') === 'true' });
    }
    for (const btn of ui.modeButtons) {
      domControls.push({ id: btn.id || `mode:${btn.dataset.mode}`, role: 'button', label: btn.textContent?.trim(), pressed: btn.getAttribute('aria-pressed') === 'true' });
    }
    for (const [id, el] of [['gw-count', ui.unit], ['gw-gravity', ui.p0], ['gw-drag', ui.p1]]) {
      if (el) domControls.push({ id, role: 'slider', value: Number(el.value), min: Number(el.min), max: Number(el.max) });
    }
    const domReadouts = {};
    for (const [k, el] of [
      ['active_cart', ui.activeCart],
      ['backend', ui.backend],
      ['fps', ui.fps],
      ['plan_us', ui.planUs],
      ['ticks', ui.ticks],
      ['hash', ui.hash],
      ['cad_prog', ui.cadProg],
      ['cad_angle', ui.cadAngle],
      ['cad_clear', ui.cadClear],
      ['cad_conflicts', ui.cadConflicts],
      ['patch_status', ui.patchStatus],
      ['patch_pen', ui.patchPen],
      ['arena_score', ui.arenaScore],
      ['arena_orbs', ui.arenaOrbs],
      ['arena_combo', ui.arenaCombo],
      ['arena_mesh', ui.arenaMesh],
      ['room_status', ui.roomStatus],
      ['ls_status', ui.lsStatus],
    ]) {
      if (el) domReadouts[k] = el.textContent?.trim() || '—';
    }
    return {
      schema_version: 5,
      state_hash: state.lastHash,
      renderer: executor?.name || 'unknown',
      cartridge: {
        id: cart.id,
        name: cart.meta?.name || cart.id,
        kind: cart.desc.kind,
        caps: cart.desc.caps,
        abi_version: cart.abiVersion,
        imports: cart.importsCount,
      },
      patchbay: {
        active: state.patchbayActive,
        mode: state.patchbayMode,
        contact_active: state.patchTelemetry.contactActive,
        contact_pos: state.patchTelemetry.contactActive
          ? [Number(state.patchTelemetry.cx.toFixed(3)), Number(state.patchTelemetry.cy.toFixed(3)), Number(state.patchTelemetry.cz.toFixed(3))]
          : null,
        penetration_mm: Number(state.patchTelemetry.penetrationMm.toFixed(2)),
        live_clr_mm: Number(state.patchTelemetry.liveClrMm.toFixed(2)),
        constraint_err_mm: Number(state.patchTelemetry.constraintErrMm.toFixed(2)),
      },
      multiplayer: {
        lockstep_active: ls.active,
        room_connected: ls.roomConnected,
        room_code: ls.roomCode || null,
        room_peers: ls.roomPeers,
        spectate_remote: ls.spectateRemote,
      },
      viewport_css_px: { width: Math.round(r.width), height: Math.round(r.height) },
      active_focus_id: document.activeElement?.id || null,
      model: bloodModel,
      dom_controls: domControls,
      dom_readouts: domReadouts,
    };
  };

  const refreshSemanticDrawer = (force = false) => {
    if (!ui.semanticDrawer || ui.semanticDrawer.classList.contains('hidden')) return;
    const now = performance.now();
    if (!force && now - state.lastSemanticMs < 250) return;
    state.lastSemanticMs = now;
    const tree = buildSemanticTree();
    if (ui.semanticJson && tree) {
      ui.semanticJson.textContent = JSON.stringify(tree, null, 2);
    }
  };

  const loadBuiltin = async (id) => {
    if (cartCache.has(id)) return cartCache.get(id);
    const entry = builtinCarts.find((c) => c.id === id);
    if (!entry) throw new Error(`Unknown cartridge "${id}"`);
    const bytes = await fetchEntryBytes(entry, id);
    const cart = await loadCartridgeFromBytes(bytes, id, entry.gzipBytes ?? null);
    cartCache.set(id, cart);
    return cart;
  };

  const loadPatchbayCarts = async () => {
    if (fusedPatchbay && !fusedLoadFailed) {
      if (fusedPairCache) return fusedPairCache;
      try {
        const bytes = await fetchEntryBytes(fusedPatchbay, 'fused_patchbay');
        fusedPairCache = await loadFusedPatchbayFromBytes(bytes, 'cart_patchbay_fused', fusedPatchbay.gzipBytes ?? null);
        return fusedPairCache;
      } catch (err) {
        fusedLoadFailed = true;
        console.warn('Fused patchbay unavailable, falling back to dual cartridges:', err);
      }
    }
    const cad = await loadBuiltin('cad_kinematics');
    const part = await loadBuiltin('particles');
    return { cad, part, modeLabel: 'Dual-cart', rawBytes: cad.rawBytes + part.rawBytes, gzipBytes: null, importsCount: cad.importsCount + part.importsCount };
  };

  const applyCadJsonInternal = (rawText, silent = false) => {
    if (!active || active.cart.desc.kind !== CART_KIND_CAD_RIG) {
      throw new Error('Switch to CAD Motion Lab before applying an assembly JSON');
    }
    const f32 = loadCadJsonIntoSlot(active, rawText);
    if (ls.active && ls.peerB) {
      ls.queue = [];
      ls.seq = 0;
      ls.hashHistoryA.clear();
      ls.drifts = 0;
      resetSlot(active, state.unit, { zeroCtrl: true, gpuFlag: 0 });
      resetSlot(ls.peerB, state.unit, { zeroCtrl: true, gpuFlag: 0 });
      loadCadJsonIntoSlot(active, rawText);
      loadCadJsonIntoSlot(ls.peerB, rawText);
    }
    state.appliedCadJson = rawText;
    state.lastTimelineMask = '';
    clearSnapshots(false);
    if (ui.cadJsonStatus) {
      ui.cadJsonStatus.textContent = `Loaded: ${f32[1]}J / ${f32[2]}P / ${f32[3]}C (${f32.length} floats)`;
    }
    stepAndRender(0.016, true, { manualStep: true });
    if (!silent) announce(`Applied CAD JSON assembly (${f32[1]} joints, ${f32[2]} parts)`);
  };

  const mountCartridge = async (cart, isSwap, opts = {}) => {
    if (!opts.keepPatchbay && state.patchbayActive) {
      freeSlot(overlayPart);
      overlayPart = null;
      state.patchbayActive = false;
      state.patchbayMode = 'Off';
      updatePatchbayBadges();
    }
    clearError();
    const gpuCompute = getActiveGpuFlag() === 1;
    const nextActive = allocSlot(cart, gpuCompute);
    freeSlot(active);
    active = nextActive;

    state.planUsAvg = 0;
    state.lastTape = '';
    state.lastTimelineMask = '';
    state.lastActiveSample = -1;
    state.liveTickCounter = 0;
    state.recording = false;
    state.pendingAction = null;
    state.tape = [];
    state.recordedHashes = [];
    state.appliedCadJson = '';
    state.lastCadBoxCount = 0;
    executor?.clearCustomStorage?.();
    if (ui.btnRecord) ui.btnRecord.textContent = 'Record';
    if (ui.replayStatus) ui.replayStatus.textContent = 'Idle';
    clearSnapshots(true);

    const isCad = cart.desc.kind === CART_KIND_CAD_RIG;
    if (ui.cadBar) ui.cadBar.classList.toggle('hidden', !isCad);
    if (!isCad && ui.cadDrawer) {
      ui.cadDrawer.classList.add('hidden');
      setToggleStyle(ui.cadForgeToggle, false);
    }
    const isArena = (cart.desc.kind === CART_KIND_INDEXED_MESH) || ((cart.desc.caps & CAP_AUDIO_BUS) !== 0);
    if (ui.arenaBar) ui.arenaBar.classList.toggle('hidden', !isArena);
    if (isSwap) state.hotSwaps += 1;
    if (ui.swaps) ui.swaps.textContent = String(state.hotSwaps);

    applyCartMetaToUI(cart, gpuCompute);
    await compileCartCustomShader(cart);
    resetSim({ keepSnapshots: true });
    if (ls.active) {
      await syncLockstepPeer();
    }
    resizeCanvas();
    stepAndRender(0.016, true, { manualStep: true });
    if (!opts.fromRoom && ls.roomConnected && !ls.spectateRemote) {
      sendRoomControl('state_sync');
    }
    announce(`Loaded cartridge ${cart.meta?.name || cart.id}`);
  };

  const setPatchbayActive = async (enable) => {
    if (!enable) {
      freeSlot(overlayPart);
      overlayPart = null;
      state.patchbayActive = false;
      state.patchbayMode = 'Off';
      updatePatchbayBadges();
      if (active?.cart.fused) {
        try {
          const standaloneCad = await loadBuiltin('cad_kinematics');
          await mountCartridge(standaloneCad, true);
        } catch (_) {}
      } else if (active) {
        stepAndRender(0.016, true, { skipSnapshot: true });
      }
      announce('Patchbay disabled');
      return;
    }
    try {
      clearError();
      const gpuCompute = getActiveGpuFlag() === 1;
      const pair = await loadPatchbayCarts();
      const nextOverlay = allocSlot(pair.part, gpuCompute);
      freeSlot(overlayPart);
      overlayPart = nextOverlay;
      state.patchbayActive = true;
      state.patchbayMode = pair.modeLabel;
      await mountCartridge(pair.cad, active !== null, { keepPatchbay: true });
      resetSlot(overlayPart, getOverlayParticleCount(gpuCompute ? 1 : 0), { zeroCtrl: ls.active, gpuFlag: gpuCompute ? 1 : 0 });
      updatePatchbayBadges();
      stepAndRender(0.016, true, { manualStep: true });
      announce(`Patchbay active (${pair.modeLabel}): CAD to Sparks`);
    } catch (err) {
      freeSlot(overlayPart);
      overlayPart = null;
      state.patchbayActive = false;
      state.patchbayMode = 'Off';
      updatePatchbayBadges();
      showError(err?.message || String(err));
    }
  };

  const resizeCanvas = () => {
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(2, Math.round(r.width * dpr));
    const h = Math.max(2, Math.round(r.height * dpr));
    if (canvas.width !== w || canvas.height !== h) executor.resize(w, h);
    state.aspect = Math.max(0.25, w / Math.max(1, h));
  };

  const recoverGpu = async (reason) => {
    console.warn('Recovering from device loss:', reason);
    const prev = executor;
    if (prev) prev.dispose();
    const nextDev = active ? (active.cart.ex.cart_device_lost(active.ctrlPtr, active.ctrlElems, 0) >>> 0) : 2;
    if (overlayPart) overlayPart.cart.ex.cart_device_lost(overlayPart.ctrlPtr, overlayPart.ctrlElems, 0);
    await initFallback();
    if (ui.backend && executor) ui.backend.textContent = executor.name;
    if (ui.devGen) ui.devGen.textContent = `${nextDev}`;
    resizeCanvas();
    if (active) {
      const gpuCompute = getActiveGpuFlag() === 1;
      const nextActive = allocSlot(active.cart, gpuCompute);
      freeSlot(active);
      active = nextActive;
      resetSim();
      await compileCartCustomShader(active.cart);
      stepAndRender(0.016, true, { manualStep: true });
    }
    announce(`Recovered GPU device (generation ${nextDev})`);
  };

  const updateHudForFrame = (slot, cmdView, uniF, hashStr, tape, memBuf, opts = {}) => {
    const { cart, ctrlPtr, ctrlElems, auxPtr, auxElems } = slot;
    const curCtrl = new Uint32Array(memBuf, ctrlPtr, ctrlElems);
    if (ui.planUs) ui.planUs.textContent = `${state.planUsAvg.toFixed(state.planUsAvg < 10 ? 2 : 0)} µs`;
    if (ui.fps) ui.fps.textContent = `${Math.round(state.fpsAvg)}`;
    if (ui.unitOut) ui.unitOut.textContent = `${state.unit}`;
    if (ui.upload) ui.upload.textContent = formatBytes(cmdView[3]);
    if (ui.ring) ui.ring.textContent = `${cmdView[4]}/3`;
    if (ui.fences) ui.fences.textContent = `${curCtrl[5]} / ${curCtrl[6]}`;
    if (ui.devGen) ui.devGen.textContent = `${curCtrl[2]}`;
    if (ui.passes) ui.passes.textContent = `${cmdView[7]}`;
    if (ui.ticks) ui.ticks.textContent = `${Math.round(uniF[8])}`;
    if (ui.hash) ui.hash.textContent = hashStr;
    if (cart.desc.kind === CART_KIND_CAD_RIG) {
      const cmdCount = cmdView[2];
      for (let i = 0; i < cmdCount; i++) {
        const b = CMD_HDR_LEN + i * CMD_STRIDE;
        if (cmdView[b] === CMD_DRAW_INSTANCED && cmdView[b + 1] === PIPE_RENDER_CAD_RIG) {
          state.lastCadBoxCount = cmdView[b + 4];
          break;
        }
      }
      const progInt = Math.round(uniF[19]);
      if (ui.cadProg) ui.cadProg.textContent = `${progInt} / ${CAD_PROGRESS_MAX}`;
      if (ui.cadAngle) ui.cadAngle.textContent = `${uniF[20].toFixed(2)}°`;
      if (ui.cadClear) ui.cadClear.textContent = `${uniF[9].toFixed(2)} mm`;
      if (ui.cadConflicts) ui.cadConflicts.textContent = `${Math.round(uniF[10])} / ${CAD_SWEEP_SAMPLES}`;
      if (ui.cadFirst) ui.cadFirst.textContent = uniF[21] >= 65535 ? 'Clear' : `s=${Math.round(uniF[21])} (${Math.round(uniF[21]) * CAD_SWEEP_STEP})`;
      const activeSample = Math.max(0, Math.min(100, Math.round(progInt / CAD_SWEEP_STEP)));
      updateTimelineUI(memBuf, auxPtr, auxElems, activeSample);
    }
    const isArena = (cart.desc.kind === CART_KIND_INDEXED_MESH) || ((cart.desc.caps & CAP_AUDIO_BUS) !== 0);
    if (isArena && auxElems >= ARENA_BUS_OFF + 12) {
      const auxF = new Float32Array(memBuf, auxPtr, auxElems);
      const score = Math.round(auxF[ARENA_BUS_OFF]);
      const orbs = Math.round(auxF[ARENA_BUS_OFF + 1]);
      const orbsTotal = Math.round(auxF[ARENA_BUS_OFF + 2]);
      const combo = Math.round(auxF[ARENA_BUS_OFF + 3]);
      const soundMask = Math.round(auxF[ARENA_BUS_OFF + 6]);
      const soundInt = auxF[ARENA_BUS_OFF + 7];
      const vertCount = Math.round(auxF[ARENA_BUS_OFF + 8]);
      const triCount = Math.round(auxF[ARENA_BUS_OFF + 9]);
      if (ui.arenaScore) ui.arenaScore.textContent = `${score}`;
      if (ui.arenaOrbs) ui.arenaOrbs.textContent = `${orbs} / ${orbsTotal}`;
      if (ui.arenaCombo) ui.arenaCombo.textContent = `${combo}x`;
      if (ui.arenaMesh) ui.arenaMesh.textContent = `${vertCount} v / ${triCount} t`;
      if (!opts.suppressAudio && soundMask > 0) {
        clank.playArenaMask(soundMask, soundInt);
      }
    }
    if (ui.tape && tape !== state.lastTape) {
      ui.tape.textContent = tape;
      state.lastTape = tape;
    }
    refreshSemanticDrawer(false);
  };

  const scrubToSnapshot = (index) => {
    if (!active || tt.snaps.length === 0) return;
    const k = Math.max(0, Math.min(tt.snaps.length - 1, Math.round(index)));
    const snap = tt.snaps[k];
    const { cart, ctrlPtr, ctrlElems, cmdPtr, cmdElems, statePtr, stateElems, auxPtr, auxElems, uniPtr, uniElems } = active;
    const ex = cart.ex;
    if (
      snap.ctrlPre.length !== ctrlElems ||
      snap.statePre.byteLength !== stateElems * 4 ||
      snap.uniPre.byteLength !== uniElems * 4
    ) {
      return;
    }

    state.paused = true;
    if (ui.btnPause) ui.btnPause.textContent = 'Resume';
    tt.cursor = k;
    executor?.clearCustomStorage?.();

    // Restore pre-frame linear memory copy (re-fetching memory.buffer every time)
    const preMem = ex.memory.buffer;
    new Uint32Array(preMem, ctrlPtr, ctrlElems).set(snap.ctrlPre);
    new Uint8Array(preMem, statePtr, stateElems * 4).set(snap.statePre);
    new Uint8Array(preMem, uniPtr, uniElems * 4).set(snap.uniPre);

    const inp = snap.input;
    const gpuFlag = snap.gpuCompute;
    if (inp.action) {
      ex.cart_action(
        ctrlPtr, ctrlElems, statePtr, stateElems,
        inp.unit, inp.action.px, inp.action.py, inp.action.str, inp.action.rad, gpuFlag,
      );
    }
    const cc = ex.cart_plan_frame(
      ctrlPtr, ctrlElems, cmdPtr, cmdElems, statePtr, stateElems, auxPtr, auxElems, uniPtr, uniElems,
      inp.unit, inp.dt, inp.aspect, inp.px, inp.py, inp.pdown, inp.mode, inp.p0, inp.p1, inp.light, gpuFlag,
    ) >>> 0;
    if (cc === 0) return;

    const memBuf = ex.memory.buffer;
    const cmdView = new Uint32Array(memBuf, cmdPtr, cmdElems);
    const uniF = new Float32Array(memBuf, uniPtr, UNIFORM_LEN);
    const uniU = new Uint32Array(memBuf, uniPtr, UNIFORM_LEN);
    const hashStr = `0x${uniU[12].toString(16).padStart(8, '0')}${uniU[11].toString(16).padStart(8, '0')}`;
    state.lastHash = hashStr;
    const tape = decodeCommands(cmdView).join(' → ');

    executor.execute(cmdView, memBuf, { uniPtr, auxPtr }, (ep, dg, ser) => {
      if (active && active.cart === cart) ex.cart_retire_fence(ctrlPtr, ctrlElems, ep, dg, ser);
    }, { overlay: false });

    const postMem = ex.memory.buffer;
    const postCmd = new Uint32Array(postMem, cmdPtr, cmdElems);
    const postUniF = new Float32Array(postMem, uniPtr, UNIFORM_LEN);
    updateHudForFrame(active, postCmd, postUniF, hashStr, tape, postMem, { suppressAudio: true });
    updateTimeTravelUI();
    refreshSemanticDrawer(true);
  };

  const forkBranchHere = () => {
    if (!active || tt.snaps.length === 0) return;
    if (tt.cursor < 0) tt.cursor = tt.snaps.length - 1;
    const cur = tt.snaps[tt.cursor];
    truncateSnapshotsAfterCursor();
    tt.branchId += 1;
    tt.branchLabel = `Branch #${tt.branchId} @tick ${cur.tick}`;

    // If Lockstep is active, mirror Peer A's exact forked WASM memory into Peer B.
    if (ls.active && ls.peerB) {
      const aMem = active.cart.ex.memory.buffer;
      const bMem = ls.peerB.cart.ex.memory.buffer;
      if (active.ctrlElems === ls.peerB.ctrlElems && active.stateElems === ls.peerB.stateElems && active.uniElems === ls.peerB.uniElems) {
        new Uint32Array(bMem, ls.peerB.ctrlPtr, ls.peerB.ctrlElems).set(new Uint32Array(aMem, active.ctrlPtr, active.ctrlElems));
        new Uint8Array(bMem, ls.peerB.statePtr, ls.peerB.stateElems * 4).set(new Uint8Array(aMem, active.statePtr, active.stateElems * 4));
        new Uint8Array(bMem, ls.peerB.uniPtr, ls.peerB.uniElems * 4).set(new Uint8Array(aMem, active.uniPtr, active.uniElems * 4));
      }
      ls.queue = [];
      ls.hashHistoryA.clear();
    }

    state.paused = false;
    if (ui.btnPause) ui.btnPause.textContent = 'Pause';
    updateTimeTravelUI();
    announce(`Forked ${tt.branchLabel}`);
  };

  const stepAndRender = (dt, forceStep = false, opts = {}) => {
    if (!active || (state.paused && !forceStep)) return;
    if (!forceStep && ls.active && ls.spectateRemote && (performance.now() - ls.lastRemoteRxMs <= 5000)) return;
    const { cart, ctrlPtr, ctrlElems, cmdPtr, cmdElems, statePtr, stateElems, auxPtr, auxElems, uniPtr, uniElems } = active;
    const ex = cart.ex;
    const gpuCompute = getActiveGpuFlag();
    const hasKeys = (cart.desc.caps & CAP_KEYBOARD_INPUT) !== 0;
    const activeKeys = hasKeys ? (state.keysMask & 0x7e) : 0;
    const stepDt = Math.fround(dt);
    const pendingAct = state.pendingAction;
    state.pendingAction = null;

    let pktBytes = null;
    let inEvt;
    if (ls.active) {
      const seq = ls.seq & 0xffff;
      pktBytes = encodeInputPacket32({
        seq,
        dt: stepDt,
        px: state.px,
        py: state.py,
        p0: state.p0,
        p1: state.p1,
        mode: state.mode,
        pdown: state.pdown ? 1 : 0,
        keys: activeKeys,
        light: state.light ? 1 : 0,
        unit: state.unit,
        action: pendingAct,
      });
      const decoded = decodeInputPacket32(pktBytes);
      const effectivePdown = hasKeys ? ((decoded.pdown ? 1 : 0) | (decoded.keys ?? 0)) : (decoded.pdown ? 1 : 0);
      inEvt = {
        dt: decoded.dt,
        unit: Math.min(decoded.unit, cart.desc.maxCpuUnits),
        aspect: ls.aspect,
        px: decoded.px,
        py: decoded.py,
        pdown: effectivePdown,
        keys: decoded.keys ?? 0,
        mode: decoded.mode,
        p0: decoded.p0,
        p1: decoded.p1,
        light: decoded.light,
        action: decoded.action,
        seq: decoded.seq,
      };
      ls.seq = (ls.seq + 1) & 0xffff;
    } else {
      const effectivePdown = hasKeys ? ((state.pdown ? 1 : 0) | activeKeys) : (state.pdown ? 1 : 0);
      inEvt = {
        dt: stepDt,
        unit: state.unit,
        aspect: state.aspect,
        px: state.px,
        py: state.py,
        pdown: effectivePdown,
        keys: activeKeys,
        mode: state.mode,
        p0: state.p0,
        p1: state.p1,
        light: state.light ? 1 : 0,
        action: pendingAct,
      };
    }

    // Capture pre-frame WASM linear memory snapshot BEFORE cart_action & cart_plan_frame
    const isManualStep = Boolean(opts.manualStep);
    const shouldSnap = !opts.skipSnapshot && ((state.liveTickCounter % 2 === 0) || Boolean(inEvt.action) || isManualStep);
    let preSnap = null;
    if (shouldSnap) {
      const preBuf = ex.memory.buffer;
      const ctrlPre = new Uint32Array(preBuf, ctrlPtr, ctrlElems).slice();
      const statePre = new Uint8Array(preBuf, statePtr, stateElems * 4).slice();
      const uniPre = new Uint8Array(preBuf, uniPtr, uniElems * 4).slice();
      preSnap = {
        ctrlPre,
        statePre,
        uniPre,
        input: {
          dt: inEvt.dt,
          unit: inEvt.unit,
          aspect: inEvt.aspect,
          px: inEvt.px,
          py: inEvt.py,
          pdown: inEvt.pdown,
          mode: inEvt.mode,
          p0: inEvt.p0,
          p1: inEvt.p1,
          light: inEvt.light,
          action: inEvt.action ? { ...inEvt.action } : null,
        },
        gpuCompute,
        bytes: ctrlPre.byteLength + statePre.byteLength + uniPre.byteLength,
      };
    }

    if (inEvt.action) {
      ex.cart_action(
        ctrlPtr, ctrlElems, statePtr, stateElems,
        inEvt.unit, inEvt.action.px, inEvt.action.py, inEvt.action.str, inEvt.action.rad, gpuCompute,
      );
    }

    const t0 = performance.now();
    const cc = ex.cart_plan_frame(
      ctrlPtr, ctrlElems, cmdPtr, cmdElems, statePtr, stateElems, auxPtr, auxElems, uniPtr, uniElems,
      inEvt.unit, inEvt.dt, inEvt.aspect, inEvt.px, inEvt.py, inEvt.pdown,
      inEvt.mode, inEvt.p0, inEvt.p1, inEvt.light, gpuCompute,
    ) >>> 0;
    const us = (performance.now() - t0) * 1000;
    if (cc === 0) return;
    state.planUsAvg = state.planUsAvg === 0 ? us : state.planUsAvg * 0.85 + us * 0.15;

    const memBuf = ex.memory.buffer;
    const cmdView = new Uint32Array(memBuf, cmdPtr, cmdElems);
    const uniF = new Float32Array(memBuf, uniPtr, UNIFORM_LEN);
    const uniU = new Uint32Array(memBuf, uniPtr, UNIFORM_LEN);
    const hashStr = `0x${uniU[12].toString(16).padStart(8, '0')}${uniU[11].toString(16).padStart(8, '0')}`;
    const tickNum = Math.round(uniF[8]);
    state.lastHash = hashStr;
    const tape = decodeCommands(cmdView).join(' → ');

    if (preSnap) {
      preSnap.tick = tickNum;
      preSnap.hash = hashStr;
      pushSnapshot(preSnap);
    }
    state.liveTickCounter += 1;

    if (state.recording) {
      state.tape.push({
        dt: inEvt.dt, mode: inEvt.mode, unit: inEvt.unit, p0: inEvt.p0, p1: inEvt.p1,
        px: inEvt.px, py: inEvt.py, pdown: inEvt.pdown, light: inEvt.light,
        action: inEvt.action ? { ...inEvt.action } : null,
      });
      state.recordedHashes.push(hashStr);
      if (ui.replayStatus) ui.replayStatus.textContent = `Recording (${state.tape.length})`;
      if (state.tape.length >= 240) {
        state.recording = false;
        if (ui.btnRecord) ui.btnRecord.textContent = 'Record';
        if (ui.replayStatus) ui.replayStatus.textContent = `Recorded ${state.tape.length}t`;
      }
    }

    // 1. Execute primary cartridge frame
    executor.execute(cmdView, memBuf, { uniPtr, auxPtr }, (ep, dg, ser) => {
      if (active && active.cart === cart) ex.cart_retire_fence(ctrlPtr, ctrlElems, ep, dg, ser);
    }, { overlay: false });

    // 2. Patchbay CAD -> Sparks additive overlay
    if (state.patchbayActive && overlayPart && cart.desc.kind === CART_KIND_CAD_RIG && auxElems >= CAD_PATCH_BUS_OFFSET + 8) {
      const auxF = new Float32Array(ex.memory.buffer, auxPtr, auxElems);
      const contactActive = auxF[CAD_PATCH_BUS_OFFSET] > 0.5;
      const cx = auxF[CAD_PATCH_BUS_OFFSET + 1];
      const cy = auxF[CAD_PATCH_BUS_OFFSET + 2];
      const cz = auxF[CAD_PATCH_BUS_OFFSET + 3];
      const pen = auxF[CAD_PATCH_BUS_OFFSET + 4];
      const liveClr = auxF[CAD_PATCH_BUS_OFFSET + 5];
      const cErr = auxF[CAD_PATCH_BUS_OFFSET + 6];
      state.patchTelemetry = { contactActive, cx, cy, cz, penetrationMm: pen, liveClrMm: liveClr, constraintErrMm: cErr };

      const postUni = new Float32Array(ex.memory.buffer, uniPtr, UNIFORM_LEN);
      const proj = projectCadToParticleWorld(cx, cy, cz, postUni[16], postUni[17], postUni[18], inEvt.aspect);
      const ov = overlayPart;
      const ovCount = getOverlayParticleCount(gpuCompute);
      if (contactActive) {
        ov.cart.ex.cart_action(
          ov.ctrlPtr, ov.ctrlElems, ov.statePtr, ov.stateElems,
          ovCount, proj.x, proj.y, Math.min(3.5, 1.2 + Math.max(0, pen) * 0.25), 0.38, gpuCompute,
        );
        clank.trigger(Math.max(0, pen));
      }
      const ovCc = ov.cart.ex.cart_plan_frame(
        ov.ctrlPtr, ov.ctrlElems, ov.cmdPtr, ov.cmdElems, ov.statePtr, ov.stateElems,
        ov.auxPtr, ov.auxElems, ov.uniPtr, ov.uniElems,
        ovCount, inEvt.dt, inEvt.aspect, proj.x, proj.y, contactActive ? 1 : 0,
        0, 0.8, 1.8, inEvt.light, gpuCompute,
      ) >>> 0;
      if (ovCc > 0) {
        const ovMem = ov.cart.ex.memory.buffer;
        const ovCmd = new Uint32Array(ovMem, ov.cmdPtr, ov.cmdElems);
        executor.execute(ovCmd, ovMem, { uniPtr: ov.uniPtr, auxPtr: ov.auxPtr }, (ep, dg, ser) => {
          if (overlayPart && overlayPart === ov) ov.cart.ex.cart_retire_fence(ov.ctrlPtr, ov.ctrlElems, ep, dg, ser);
        }, { overlay: true });
      }

      if (ui.patchStatus) ui.patchStatus.textContent = contactActive ? 'CONTACT' : 'CLEAR';
      if (ui.patchContact) ui.patchContact.textContent = contactActive ? `${cx.toFixed(2)}, ${cy.toFixed(2)}, ${cz.toFixed(2)}` : '—';
      if (ui.patchPen) ui.patchPen.textContent = `${pen.toFixed(2)} mm`;
      if (ui.patchCerr) ui.patchCerr.textContent = `${cErr.toFixed(2)} mm`;
    }

    // 3. Lockstep 32-byte input packet dispatch & isolated Peer B mirror
    if (ls.active && pktBytes) {
      const nowMs = performance.now();
      ls.hashHistoryA.set(inEvt.seq, hashStr);
      ls.packets += 1;
      ls.bytesSent += pktBytes.byteLength;
      ls.bwWindow.push({ t: nowMs, b: pktBytes.byteLength });
      updateLockstepBw(nowMs);
      if (!ls.spectateRemote) sendLockstepPacket(pktBytes);

      const remoteActive = (nowMs - ls.lastRemoteRxMs) <= 2000;
      if (!remoteActive && ls.peerB) {
        const maxLag = ui.lsJitter?.checked ? LOCKSTEP_JITTER_TICKS : 0;
        ls.queue.push(pktBytes);
        if (ls.queue.length <= maxLag && ui.lsStatus) {
          ui.lsStatus.textContent = `DELAYED (${LOCKSTEP_JITTER_TICKS}t)`;
        }
        while (ls.queue.length > maxLag) {
          const nextPkt = ls.queue.shift();
          stepPeerBPacket(nextPkt);
        }
      }
    }

    const curMem = ex.memory.buffer;
    const curCmd = new Uint32Array(curMem, cmdPtr, cmdElems);
    const curUniF = new Float32Array(curMem, uniPtr, UNIFORM_LEN);
    updateHudForFrame(active, curCmd, curUniF, hashStr, tape, curMem);
  };

  const hotSwapTo = async (id, opts = {}) => {
    try {
      const cart = await loadBuiltin(id);
      await mountCartridge(cart, active !== null, opts);
    } catch (err) {
      showError(err?.message || String(err));
    }
  };

  const toggleDrawer = (btn, drawer, onOpen) => {
    if (!drawer) return;
    const willOpen = drawer.classList.contains('hidden');
    drawer.classList.toggle('hidden', !willOpen);
    setToggleStyle(btn, willOpen);
    if (btn) btn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
    if (willOpen && onOpen) onOpen();
  };

  // Initialize GPU/WebGL2/Canvas2D executor
  await initFallback();
  if (!executor) throw new Error('No supported canvas renderer available');
  if (ui.backend) ui.backend.textContent = executor.name;

  // Pointer & Keyboard events
  const pointerToWorld = (ev) => {
    const r = canvas.getBoundingClientRect();
    state.px = (((ev.clientX - r.left) / Math.max(1, r.width)) * 2 - 1) * state.aspect;
    state.py = 1 - ((ev.clientY - r.top) / Math.max(1, r.height)) * 2;
  };
  canvas.addEventListener('pointermove', pointerToWorld);
  canvas.addEventListener('pointerdown', (ev) => {
    pointerToWorld(ev);
    state.pdown = 1;
    if (active && ((active.cart.desc.caps & CAP_KEYBOARD_INPUT) === 0)) {
      state.pendingAction = { px: state.px, py: state.py, str: 2.3, rad: 0.85 };
      if (state.paused) stepAndRender(0.016, true, { manualStep: true });
    }
  });
  window.addEventListener('pointerup', () => { state.pdown = 0; });

  const KEY_CODE_BITS = {
    KeyW: INPUT_KEY_UP,
    ArrowUp: INPUT_KEY_UP,
    KeyS: INPUT_KEY_DOWN,
    ArrowDown: INPUT_KEY_DOWN,
    KeyA: INPUT_KEY_LEFT,
    ArrowLeft: INPUT_KEY_LEFT,
    KeyD: INPUT_KEY_RIGHT,
    ArrowRight: INPUT_KEY_RIGHT,
    Space: INPUT_KEY_JUMP,
    ShiftLeft: INPUT_KEY_BOOST,
    ShiftRight: INPUT_KEY_BOOST,
  };
  const PREVENT_DEFAULT_CODES = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']);
  const isTextEntryFocused = () => {
    const el = document.activeElement;
    if (!el) return false;
    const tag = el.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || Boolean(el.isContentEditable);
  };
  window.addEventListener('keydown', (ev) => {
    if (isTextEntryFocused()) return;
    const bit = KEY_CODE_BITS[ev.code];
    if (!bit) return;
    const hasKeys = Boolean(active && ((active.cart.desc.caps & CAP_KEYBOARD_INPUT) !== 0));
    if (hasKeys && PREVENT_DEFAULT_CODES.has(ev.code)) {
      ev.preventDefault();
    }
    state.keysMask |= bit;
  });
  window.addEventListener('keyup', (ev) => {
    const bit = KEY_CODE_BITS[ev.code];
    if (!bit) return;
    state.keysMask &= ~bit;
  });
  window.addEventListener('blur', () => { state.keysMask = 0; });

  // Cartridge switcher buttons & custom WASM upload
  for (const btn of ui.cartButtons) {
    btn.addEventListener('click', () => { hotSwapTo(btn.dataset.cart); });
  }
  ui.customFile?.addEventListener('change', async (ev) => {
    const file = ev.target.files?.[0];
    if (!file) return;
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const cart = await loadCartridgeFromBytes(bytes, file.name, null);
      await mountCartridge(cart, true);
    } catch (err) {
      showError(err?.message || String(err));
    } finally {
      ev.target.value = '';
    }
  });

  // Core simulation controls
  for (const btn of ui.modeButtons) {
    btn.addEventListener('click', () => {
      setMode(Number(btn.dataset.mode));
      if (ls.roomConnected && !ls.spectateRemote) {
        sendRoomControl('state_sync');
      }
      if (state.paused) stepAndRender(0.016, true, { manualStep: true });
    });
  }
  ui.unit?.addEventListener('input', () => {
    state.unit = Number(ui.unit.value);
    resetSim();
    stepAndRender(0.016, true, { manualStep: true });
  });
  ui.p0?.addEventListener('input', () => {
    state.p0 = Number(ui.p0.value);
    if (ui.p0Out) ui.p0Out.textContent = state.p0.toFixed(2);
    if (state.paused) stepAndRender(0.016, true, { manualStep: true });
  });
  ui.p1?.addEventListener('input', () => {
    state.p1 = Number(ui.p1.value);
    const step = Number(ui.p1.step || 0.05);
    if (ui.p1Out) ui.p1Out.textContent = state.p1.toFixed(step < 0.01 ? 3 : 2);
    if (state.paused) stepAndRender(0.016, true, { manualStep: true });
  });
  ui.btnAction?.addEventListener('click', () => {
    if (!active) return;
    state.pendingAction = { px: 0.0, py: 0.0, str: 2.6, rad: 1.05 };
    if (state.paused) stepAndRender(0.016, true, { manualStep: true });
  });

  // Deterministic Record & Replay Proof
  const runDeterministicTape = (tapeEvents, unitVal, aspectVal) => {
    const { cart, ctrlPtr, ctrlElems, cmdPtr, cmdElems, statePtr, stateElems, auxPtr, auxElems, uniPtr, uniElems } = active;
    const ex = cart.ex;
    const gpuCompute = getActiveGpuFlag();
    new Uint32Array(ex.memory.buffer, ctrlPtr, ctrlElems).fill(0);
    ex.cart_init(ctrlPtr, ctrlElems, statePtr, stateElems, auxPtr, auxElems, uniPtr, uniElems, unitVal, state.seed, gpuCompute);
    if (state.appliedCadJson && cart.desc.kind === CART_KIND_CAD_RIG) {
      try { loadCadJsonIntoSlot(active, state.appliedCadJson); } catch (_) {}
    }
    const epoch = new Uint32Array(ex.memory.buffer, ctrlPtr, ctrlElems)[1];
    const hashes = [];
    for (let i = 0; i < tapeEvents.length; i++) {
      const ev = tapeEvents[i];
      if (ev.action) {
        ex.cart_action(ctrlPtr, ctrlElems, statePtr, stateElems, ev.unit, ev.action.px, ev.action.py, ev.action.str, ev.action.rad, gpuCompute);
      }
      const cc = ex.cart_plan_frame(
        ctrlPtr, ctrlElems, cmdPtr, cmdElems, statePtr, stateElems, auxPtr, auxElems, uniPtr, uniElems,
        ev.unit, ev.dt, aspectVal, ev.px, ev.py, ev.pdown, ev.mode, ev.p0, ev.p1, ev.light, gpuCompute,
      ) >>> 0;
      if (cc === 0) break;
      const serial = new Uint32Array(ex.memory.buffer, cmdPtr, cmdElems)[5];
      ex.cart_retire_fence(ctrlPtr, ctrlElems, epoch, 1, serial);
      const u = new Uint32Array(ex.memory.buffer, uniPtr, UNIFORM_LEN);
      hashes.push(`0x${u[12].toString(16).padStart(8, '0')}${u[11].toString(16).padStart(8, '0')}`);
    }
    return hashes;
  };

  ui.btnRecord?.addEventListener('click', () => {
    if (!active) return;
    if (state.recording) {
      state.recording = false;
      ui.btnRecord.textContent = 'Record';
      if (ui.replayStatus) ui.replayStatus.textContent = `Recorded ${state.tape.length}t`;
      return;
    }
    zeroSlotCtrl(active);
    state.tape = [];
    state.recordedHashes = [];
    state.recordedUnit = state.unit;
    state.recordedAspect = ls.active ? ls.aspect : state.aspect;
    state.pendingAction = null;
    state.recording = true;
    resetSim();
    ui.btnRecord.textContent = 'Stop Rec';
    if (ui.replayStatus) ui.replayStatus.textContent = 'Recording (0)';
  });

  ui.btnReplay?.addEventListener('click', () => {
    if (!active) return;
    state.recording = false;
    if (ui.btnRecord) ui.btnRecord.textContent = 'Record';
    state.paused = true;
    if (ui.btnPause) ui.btnPause.textContent = 'Resume';

    let tapeEvents = state.tape;
    let expected = state.recordedHashes;
    let unitVal = state.recordedUnit || state.unit;
    let aspectVal = state.recordedAspect || (ls.active ? ls.aspect : state.aspect);

    if (tapeEvents.length === 0) {
      unitVal = state.unit;
      aspectVal = ls.active ? ls.aspect : state.aspect;
      const hasKeys = (active.cart.desc.caps & CAP_KEYBOARD_INPUT) !== 0;
      tapeEvents = [];
      for (let t = 0; t < 24; t++) {
        const keyMask = hasKeys
          ? ((t >= 2 && t <= 14 ? INPUT_KEY_UP : 0) | (t >= 6 && t <= 12 ? INPUT_KEY_RIGHT : 0) | (t === 10 ? INPUT_KEY_JUMP : 0))
          : 0;
        tapeEvents.push({
          dt: Math.fround(0.016),
          mode: state.mode,
          unit: unitVal,
          p0: state.p0,
          p1: state.p1,
          px: Math.sin(t * 0.35) * 0.35,
          py: Math.cos(t * 0.25) * 0.25,
          pdown: ((t >= 5 && t <= 10) ? 1 : 0) | keyMask,
          light: state.light ? 1 : 0,
          action: t === 8 ? { px: 0.0, py: 0.0, str: 2.4, rad: 0.9 } : null,
        });
      }
      expected = runDeterministicTape(tapeEvents, unitVal, aspectVal);
    }

    const actual = runDeterministicTape(tapeEvents, unitVal, aspectVal);
    let driftAt = -1;
    const minLen = Math.min(expected.length, actual.length);
    for (let i = 0; i < minLen; i++) {
      if (expected[i] !== actual[i]) { driftAt = i; break; }
    }
    if (driftAt < 0 && expected.length !== actual.length) driftAt = minLen;

    const statusText = driftAt >= 0
      ? `DRIFT @tick ${driftAt}`
      : `MATCH ${actual[actual.length - 1] || '0x0'} (${actual.length}t)`;
    if (ui.replayStatus) ui.replayStatus.textContent = statusText;
    announce(`Replay proof: ${statusText}`);
    clearSnapshots(false);

    const { cart, ctrlPtr, ctrlElems, cmdPtr, cmdElems, auxPtr, auxElems, uniPtr } = active;
    const memBuf = cart.ex.memory.buffer;
    const cmdView = new Uint32Array(memBuf, cmdPtr, cmdElems);
    const uniF = new Float32Array(memBuf, uniPtr, UNIFORM_LEN);
    const uniU = new Uint32Array(memBuf, uniPtr, UNIFORM_LEN);
    const hashStr = `0x${uniU[12].toString(16).padStart(8, '0')}${uniU[11].toString(16).padStart(8, '0')}`;
    state.lastHash = hashStr;
    const tape = decodeCommands(cmdView).join(' → ');
    executor.execute(cmdView, memBuf, { uniPtr, auxPtr }, (ep, dg, ser) => {
      if (active && active.cart === cart) cart.ex.cart_retire_fence(ctrlPtr, ctrlElems, ep, dg, ser);
    }, { overlay: false });
    const postMem = cart.ex.memory.buffer;
    updateHudForFrame(active, new Uint32Array(postMem, cmdPtr, cmdElems), new Float32Array(postMem, uniPtr, UNIFORM_LEN), hashStr, tape, postMem, { suppressAudio: true });
    refreshSemanticDrawer(true);
  });

  ui.btnPause?.addEventListener('click', () => {
    state.paused = !state.paused;
    ui.btnPause.textContent = state.paused ? 'Resume' : 'Pause';
  });
  ui.btnStep?.addEventListener('click', () => {
    state.paused = true;
    if (ui.btnPause) ui.btnPause.textContent = 'Resume';
    stepAndRender(0.016, true, { manualStep: true });
  });
  ui.btnReset?.addEventListener('click', () => {
    resetSim();
    stepAndRender(0.016, true, { manualStep: true });
  });
  ui.btnLoss?.addEventListener('click', () => {
    if (!active) return;
    if (executor.gpuCompute && !ls.active) {
      recoverGpu('simulated device loss').catch((err) => showError(err?.message || String(err)));
    } else {
      const nextDev = active.cart.ex.cart_device_lost(active.ctrlPtr, active.ctrlElems, 0) >>> 0;
      if (overlayPart) overlayPart.cart.ex.cart_device_lost(overlayPart.ctrlPtr, overlayPart.ctrlElems, 0);
      if (ls.active && ls.peerB) ls.peerB.cart.ex.cart_device_lost(ls.peerB.ctrlPtr, ls.peerB.ctrlElems, 0);
      if (ui.devGen) ui.devGen.textContent = `${nextDev}`;
      stepAndRender(0.016, true, { manualStep: true });
      announce(`Simulated device loss (generation ${nextDev})`);
    }
  });

  // Patchbay & Audio controls
  ui.patchbayToggle?.addEventListener('click', () => {
    setPatchbayActive(!state.patchbayActive);
  });
  ui.audioToggle?.addEventListener('click', () => {
    const on = clank.setEnabled(!clank.isEnabled());
    setToggleStyle(ui.audioToggle, on);
    ui.audioToggle.textContent = on ? 'Audio: On' : 'Audio: Off';
  });

  // Binary .STL export from active indexed mesh
  ui.exportStl?.addEventListener('click', () => {
    if (!active || active.auxElems < ARENA_BUS_OFF + 10) {
      showError('Active cartridge does not expose an indexed mesh to export');
      return;
    }
    try {
      const auxF = new Float32Array(active.cart.ex.memory.buffer, active.auxPtr, active.auxElems);
      const vertCount = Math.max(0, Math.round(auxF[ARENA_BUS_OFF + 8]));
      const triCount = Math.max(0, Math.round(auxF[ARENA_BUS_OFF + 9]));
      if (vertCount === 0 || triCount === 0) {
        showError('Arena mesh is empty — nothing to export');
        return;
      }
      const stlBuf = buildBinaryStlFromAux(auxF, vertCount, triCount * 3);
      const blob = new Blob([stlBuf], { type: 'model/stl' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `blood_gateway_v5_${active.cart.id}.stl`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      announce(`Exported ${triCount} triangles (${stlBuf.byteLength} bytes) to STL`);
    } catch (err) {
      showError(`STL export failed: ${err?.message || err}`);
    }
  });

  // Binary .STL export from active CAD Motion Lab rig boxes
  ui.cadExportStl?.addEventListener('click', () => {
    if (!active || active.cart.desc.kind !== CART_KIND_CAD_RIG) {
      showError('Switch to CAD Motion Lab to export a CAD assembly STL');
      return;
    }
    try {
      const auxF = new Float32Array(active.cart.ex.memory.buffer, active.auxPtr, active.auxElems);
      const boxCount = state.lastCadBoxCount;
      if (boxCount <= 0) {
        showError('CAD rig has no boxes to export');
        return;
      }
      const stlBuf = buildBinaryStlFromCadBoxes(auxF, boxCount);
      const blob = new Blob([stlBuf], { type: 'model/stl' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `blood_gateway_v5_cad_${state.appliedCadJson ? 'custom' : `mode${state.mode}`}.stl`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      announce(`Exported ${boxCount} CAD boxes (${boxCount * 12} triangles, ${stlBuf.byteLength} bytes) to STL`);
    } catch (err) {
      showError(`CAD STL export failed: ${err?.message || err}`);
    }
  });

  // Live Shader Editor drawer & controls (WGSL + GLSL + Compute WGSL)
  const getEditableComputeWgsl = () => {
    const orig = active?.cart?.originalShaders;
    if (!orig) return '';
    const raw = getCodeEl(ui.shaderCompute);
    const trimmed = raw.trim();
    if (!trimmed) return '';
    if (orig.computeBytes === 0 && trimmed.startsWith('// No cartridge-exported')) return '';
    return raw;
  };
  ui.shaderToggle?.addEventListener('click', () => {
    toggleDrawer(ui.shaderToggle, ui.shaderDrawer, () => updateShaderInspector(active?.cart));
  });
  ui.shaderCompile?.addEventListener('click', () => {
    applyLiveShaderEdit(getCodeEl(ui.shaderWgsl), getCodeEl(ui.shaderGlsl), {
      computeWgsl: getEditableComputeWgsl(),
      force: true,
    }).catch((err) => {
      showError(err?.message || String(err));
    });
  });
  ui.shaderReset?.addEventListener('click', () => {
    const orig = active?.cart?.originalShaders;
    if (!orig) {
      if (ui.shaderStatus) ui.shaderStatus.textContent = 'No custom shader pipe on this cartridge';
      return;
    }
    applyLiveShaderEdit(orig.wgsl, orig.glsl, {
      computeWgsl: orig.computeWgsl || '',
      populate: true,
      force: true,
      label: 'Reset',
    }).catch((err) => {
      showError(err?.message || String(err));
    });
  });
  ui.shaderFxCrt?.addEventListener('click', () => {
    const orig = active?.cart?.originalShaders;
    if (!orig) {
      if (ui.shaderStatus) ui.shaderStatus.textContent = 'Switch to Shader Forge for FX presets';
      return;
    }
    const wgslFx = transformWgslFx(orig.wgsl, 'crt');
    const glslFx = transformGlslFx(orig.glsl, 'crt');
    applyLiveShaderEdit(wgslFx, glslFx, {
      computeWgsl: active?.cart?.shaders?.computeWgsl ?? orig.computeWgsl ?? '',
      populate: true,
      force: true,
      label: 'CRT + Pulse FX',
    }).catch((err) => {
      showError(err?.message || String(err));
    });
  });
  ui.shaderFxInvert?.addEventListener('click', () => {
    const orig = active?.cart?.originalShaders;
    if (!orig) {
      if (ui.shaderStatus) ui.shaderStatus.textContent = 'Switch to Shader Forge for FX presets';
      return;
    }
    const wgslFx = transformWgslFx(orig.wgsl, 'invert');
    const glslFx = transformGlslFx(orig.glsl, 'invert');
    applyLiveShaderEdit(wgslFx, glslFx, {
      computeWgsl: active?.cart?.shaders?.computeWgsl ?? orig.computeWgsl ?? '',
      populate: true,
      force: true,
      label: 'Neon Invert FX',
    }).catch((err) => {
      showError(err?.message || String(err));
    });
  });

  // Time-Travel Scrubber controls
  ui.ttSlider?.addEventListener('input', () => {
    scrubToSnapshot(Number(ui.ttSlider.value));
  });
  ui.ttBack?.addEventListener('click', () => {
    if (tt.snaps.length === 0) return;
    const cur = tt.cursor >= 0 ? tt.cursor : tt.snaps.length - 1;
    scrubToSnapshot(Math.max(0, cur - 10));
  });
  ui.ttFork?.addEventListener('click', forkBranchHere);

  // Lockstep 32-Byte Peer Mirror + BroadcastChannel + WebRTC + Live Room Relay controls
  ui.lsToggle?.addEventListener('click', () => {
    setLockstepActive(!ls.active).catch((err) => showError(err?.message || String(err)));
  });
  ui.lsBcast?.addEventListener('click', toggleBroadcastChannel);
  ui.lsJitter?.addEventListener('change', () => {
    if (ls.active && ui.lsStatus) {
      ui.lsStatus.textContent = ui.lsJitter.checked ? `DELAYED (${LOCKSTEP_JITTER_TICKS}t)` : (ls.drifts > 0 ? `DRIFT (${ls.drifts})` : 'LOCKED · 0 drift');
    }
  });
  ui.roomConnect?.addEventListener('click', () => {
    if (ls.roomWs && (ls.roomWs.readyState === WebSocket.OPEN || ls.roomWs.readyState === WebSocket.CONNECTING)) {
      disconnectRoom('Offline');
    } else {
      connectRoom(ui.roomCode?.value || 'ROOM42').catch((err) => showError(err?.message || String(err)));
    }
  });
  ui.roomShare?.addEventListener('click', copyRoomLink);
  ui.roomSpectate?.addEventListener('click', () => {
    setSpectateRemote(!ls.spectateRemote);
  });
  ui.rtcOffer?.addEventListener('click', rtcCreateOffer);
  ui.rtcAnswer?.addEventListener('click', rtcAcceptOfferAndAnswer);
  ui.rtcApply?.addEventListener('click', rtcApplyAnswer);

  // Semantic & CAD Forge drawers
  ui.semanticToggle?.addEventListener('click', () => {
    toggleDrawer(ui.semanticToggle, ui.semanticDrawer, () => refreshSemanticDrawer(true));
  });
  ui.semanticCopy?.addEventListener('click', async () => {
    const tree = buildSemanticTree();
    if (!tree) return;
    const text = JSON.stringify(tree, null, 2);
    if (ui.semanticJson) ui.semanticJson.textContent = text;
    try {
      await navigator.clipboard?.writeText(text);
      announce('Semantic scene tree JSON copied to clipboard');
    } catch (_) {
      announce('Semantic scene tree refreshed');
    }
  });
  ui.cadForgeToggle?.addEventListener('click', () => {
    toggleDrawer(ui.cadForgeToggle, ui.cadDrawer);
  });

  // CAD JSON templates, apply, revert
  if (ui.cadJson && !ui.cadJson.value.trim()) {
    ui.cadJson.value = JSON.stringify(CAD_TEMPLATES.slide_hinge, null, 2);
  }
  for (const btn of ui.cadTemplateBtns) {
    btn.addEventListener('click', () => {
      const tpl = CAD_TEMPLATES[btn.dataset.cadTemplate];
      if (!tpl || !ui.cadJson) return;
      ui.cadJson.value = JSON.stringify(tpl, null, 2);
      if (ui.cadJsonStatus) ui.cadJsonStatus.textContent = `Template: ${tpl.name} (click Apply)`;
    });
  }
  ui.cadApply?.addEventListener('click', () => {
    if (!ui.cadJson) return;
    try {
      clearError();
      applyCadJsonInternal(ui.cadJson.value, false);
    } catch (err) {
      const msg = err?.message || String(err);
      if (ui.cadJsonStatus) ui.cadJsonStatus.textContent = `Error: ${msg}`;
      showError(`CAD JSON Forge: ${msg}`);
    }
  });
  ui.cadRevert?.addEventListener('click', () => {
    if (!active || active.cart.desc.kind !== CART_KIND_CAD_RIG) return;
    const ex = active.cart.ex;
    if (typeof ex.cart_load_assembly === 'function') {
      ex.cart_load_assembly(active.statePtr, active.stateElems, 0, 0);
    }
    if (ls.active && ls.peerB && typeof ls.peerB.cart.ex.cart_load_assembly === 'function') {
      ls.peerB.cart.ex.cart_load_assembly(ls.peerB.statePtr, ls.peerB.stateElems, 0, 0);
    }
    state.appliedCadJson = '';
    state.lastTimelineMask = '';
    clearSnapshots(false);
    if (ui.cadJsonStatus) ui.cadJsonStatus.textContent = 'Built-in preset active';
    clearError();
    stepAndRender(0.016, true, { manualStep: true });
    announce('Reverted CAD assembly to built-in preset');
  });

  // URL #gw5= sharing (backward-compatible reading #gw4= / #gw3=)
  ui.shareUrl?.addEventListener('click', async () => {
    if (!active) return;
    try {
      const payload = {
        v: 5,
        cart: active.cart.id,
        mode: state.mode,
        unit: state.unit,
        p0: Number(state.p0.toFixed(4)),
        p1: Number(state.p1.toFixed(4)),
        patchbay: state.patchbayActive,
      };
      if (state.appliedCadJson && active.cart.desc.kind === CART_KIND_CAD_RIG) {
        payload.cadJson = state.appliedCadJson;
      }
      if (active.cart.originalShaders && active.cart.shaders) {
        if (active.cart.shaders.wgsl !== active.cart.originalShaders.wgsl) {
          payload.customWgsl = active.cart.shaders.wgsl;
        }
        if (active.cart.shaders.glsl !== active.cart.originalShaders.glsl) {
          payload.customGlsl = active.cart.shaders.glsl;
        }
        if ((active.cart.shaders.computeWgsl || '') !== (active.cart.originalShaders.computeWgsl || '')) {
          payload.customComputeWgsl = active.cart.shaders.computeWgsl || '';
        }
      }
      const encoded = await encodeShareState(payload);
      const nextUrl = new URL(location.href);
      nextUrl.hash = `${HASH_PREFIX}${encoded}`;
      history.replaceState(null, '', nextUrl.toString());
      try { await navigator.clipboard?.writeText(location.href); } catch (_) {}
      if (ui.shareStatus) ui.shareStatus.textContent = `Shared ${encoded.length} B`;
      announce(`Share link updated (${encoded.length} bytes)`);
    } catch (err) {
      if (ui.shareStatus) ui.shareStatus.textContent = 'Share failed';
      showError(err?.message || String(err));
    }
  });

  window.addEventListener('resize', resizeCanvas);
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(resizeCanvas) : null;
  if (ro && canvas.parentElement) ro.observe(canvas.parentElement);
  window.addEventListener('themechange', () => {
    state.light = isLightTheme();
    stepAndRender(0.016, true, { skipSnapshot: true });
  });

  // Parse optional #gw5=, #gw4=, or legacy #gw3= initial share state before booting first cartridge
  let shared = null;
  try {
    shared = await decodeShareState(location.hash);
  } catch (err) {
    console.warn('Ignoring invalid #gw5=/#gw4=/#gw3= share hash:', err);
  }

  const firstId = (shared?.cart && builtinCarts.some((c) => c.id === shared.cart))
    ? shared.cart
    : builtinCarts[0]?.id;
  if (!firstId) throw new Error('No built-in cartridges provided');

  updatePatchbayBadges();
  updateTimeTravelUI();
  if (shared?.patchbay) {
    await setPatchbayActive(true);
  } else {
    const firstCart = await loadBuiltin(firstId);
    await mountCartridge(firstCart, false);
  }

  // Restore shared parameters safely clamped to cartridge bounds
  if (shared && active) {
    try {
      if (Number.isInteger(shared.mode) && shared.mode >= 0 && shared.mode <= 2) {
        setMode(shared.mode);
      }
      if (typeof shared.unit === 'number' && Number.isFinite(shared.unit) && ui.unit) {
        const clamped = Math.max(Number(ui.unit.min), Math.min(Number(ui.unit.max), shared.unit));
        state.unit = clamped;
        ui.unit.value = String(clamped);
        if (ui.unitOut) ui.unitOut.textContent = String(clamped);
      }
      if (typeof shared.p0 === 'number' && Number.isFinite(shared.p0) && ui.p0) {
        const clamped = Math.max(Number(ui.p0.min), Math.min(Number(ui.p0.max), shared.p0));
        state.p0 = clamped;
        ui.p0.value = String(clamped);
        if (ui.p0Out) ui.p0Out.textContent = clamped.toFixed(2);
      }
      if (typeof shared.p1 === 'number' && Number.isFinite(shared.p1) && ui.p1) {
        const clamped = Math.max(Number(ui.p1.min), Math.min(Number(ui.p1.max), shared.p1));
        state.p1 = clamped;
        ui.p1.value = String(clamped);
        const step = Number(ui.p1.step || 0.05);
        if (ui.p1Out) ui.p1Out.textContent = clamped.toFixed(step < 0.01 ? 3 : 2);
      }
      resetSim();
      if (shared.cadJson && active.cart.desc.kind === CART_KIND_CAD_RIG) {
        try {
          if (ui.cadJson) ui.cadJson.value = shared.cadJson;
          applyCadJsonInternal(shared.cadJson, true);
        } catch (err) {
          console.warn('Failed to restore shared CAD JSON:', err);
        }
      }
      if (
        (typeof shared.customWgsl === 'string'
          || typeof shared.customGlsl === 'string'
          || typeof shared.customComputeWgsl === 'string')
        && active.cart.originalShaders
      ) {
        const nextWgsl = typeof shared.customWgsl === 'string' ? shared.customWgsl : active.cart.originalShaders.wgsl;
        const nextGlsl = typeof shared.customGlsl === 'string' ? shared.customGlsl : active.cart.originalShaders.glsl;
        const nextCompute = typeof shared.customComputeWgsl === 'string'
          ? shared.customComputeWgsl
          : (active.cart.originalShaders.computeWgsl || '');
        await applyLiveShaderEdit(nextWgsl, nextGlsl, {
          computeWgsl: nextCompute,
          populate: true,
          force: true,
          label: 'Shared URL',
        });
      }
      stepAndRender(0.016, true, { manualStep: true });
      if (ui.shareStatus) ui.shareStatus.textContent = 'Restored';
    } catch (err) {
      console.warn('Error restoring #gw5=/#gw4=/#gw3= share state:', err);
    }
  }

  // Auto-join Cloudflare DO Live Room when ?room=CODE is present
  try {
    const roomParam = new URLSearchParams(location.search).get('room');
    if (roomParam) {
      const normalized = roomParam.trim().toUpperCase();
      if (ROOM_CODE_RE.test(normalized)) {
        if (ui.roomCode) ui.roomCode.value = normalized;
        connectRoom(normalized).catch(() => {});
      }
    }
  } catch (_) {}

  const frame = (now) => {
    const dt = Math.min(0.05, Math.max(0.001, (now - state.lastTime) / 1000));
    state.lastTime = now;
    state.fpsAvg = state.fpsAvg * 0.9 + (1 / dt) * 0.1;
    try { stepAndRender(dt, false); } catch (err) { showError(err?.message || String(err)); return; }
    state.raf = requestAnimationFrame(frame);
  };
  state.raf = requestAnimationFrame(frame);

  return {
    renderer: executor.name,
    hotSwapTo,
    setPatchbayActive,
    setLockstepActive,
    setSpectateRemote,
    connectRoom,
    disconnectRoom,
    scrubToSnapshot,
    forkBranchHere,
    buildSemanticTree,
    buildBinaryStlFromAux,
    buildBinaryStlFromCadBoxes,
    compileCadWorkshopJsonToF32,
    encodeInputPacket32,
    decodeInputPacket32,
  };
}
