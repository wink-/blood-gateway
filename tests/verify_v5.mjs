import { existsSync, readFileSync } from 'node:fs';
import { gzipSync, brotliCompressSync, constants as zconst } from 'node:zlib';
import {
  CAD_TEMPLATES,
  compileCadWorkshopJsonToF32,
  encodeInputPacket32,
  decodeInputPacket32,
  buildBinaryStlFromAux,
  buildBinaryStlFromCadBoxes,
  INPUT_KEY_UP,
  INPUT_KEY_DOWN,
  INPUT_KEY_LEFT,
  INPUT_KEY_RIGHT,
  INPUT_KEY_JUMP,
  INPUT_KEY_BOOST,
} from '../web/gateway_v5.js';

const ABI_MAGIC = 0x47575634;
const ABI_VERSION = 4;
const CMD_MAGIC = 0x47574332;
const CMD_VERSION = 2;
const CMD_HDR_LEN = 8;
const CMD_STRIDE = 8;
const CMD_DISPATCH_COMPUTE = 3;
const CMD_DRAW_INSTANCED = 5;
const CMD_RETIRE_RESOURCE = 8;
const CMD_DRAW_FULLSCREEN = 9;
const CMD_DRAW_INDEXED = 10;

const PIPE_RENDER_SDF = 30;
const PIPE_RENDER_WAVE_MESH = 40;
const PIPE_RENDER_CAD_RIG = 50;
const PIPE_RENDER_INDEXED_MESH = 60;
const PIPE_RENDER_CUSTOM_FS = 100;
const PIPE_CUSTOM_COMPUTE = 101;
const RING_SLOT_ALIGN = 256;

const CAP_CUSTOM_COMPUTE = 256;
const CAP_INDEXED_MESH = 512;
const CAP_AUDIO_BUS = 1024;
const CAP_KEYBOARD_INPUT = 2048;

const ARENA_BUS_OFF = 24000;
const MESH_INDEX_BYTE_OFF = 65536;
const MESH_VERT_STRIDE_FLOATS = 9;

const CAD_CONTACT_ACTIVE = 192;
const CAD_CONTACT_X = 193;
const CAD_CONTACT_Y = 194;
const CAD_CONTACT_Z = 195;
const CAD_PENETRATION_MM = 196;
const CAD_CONSTRAINT_ERR_MM = 198;
const CAD_CUSTOM_ACTIVE = 199;
const CAD_MASK_OFFSET = 200;

const EXPECTED_BASE_EXPORTS = [
  'memory', 'blood_alloc', 'blood_free',
  'cart_ctrl_len', 'cart_cmd_capacity', 'cart_desc', 'cart_meta_json',
  'cart_init', 'cart_action', 'cart_retire_fence', 'cart_device_lost', 'cart_plan_frame',
  'cart_semantic_json',
];

function assert(cond, msg) {
  if (!cond) throw new Error(`Assertion failed: ${msg}`);
}

function assertThrows(fn, label) {
  let threw = false;
  try {
    fn();
  } catch {
    threw = true;
  }
  assert(threw, `${label} expected to throw`);
}

function bytesEqual(a, b, label) {
  assert(a.length === b.length, `${label} len mismatch: ${a.length} vs ${b.length}`);
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) throw new Error(`${label} diff @${i}: 0x${a[i].toString(16)} != 0x${b[i].toString(16)}`);
  }
}

function popcount101(words) {
  let count = 0;
  let first = -1;
  for (let s = 0; s < 101; s++) {
    const bit = (words[s >> 5] >>> (s & 31)) & 1;
    if (bit) {
      count++;
      if (first === -1) first = s;
    }
  }
  return { count, first };
}

function instantiateCartModule(mod, path, expectNoRoot = true, extraExports = []) {
  const inst = new WebAssembly.Instance(mod, {});
  const ex = inst.exports;
  if (typeof ex.__wasm_call_ctors === 'function') ex.__wasm_call_ctors();
  for (const name of [...EXPECTED_BASE_EXPORTS, ...extraExports]) {
    assert(name in ex, `${path} missing export ${name}`);
  }
  if (expectNoRoot) assert(!('cart_root' in ex), `${path} should not export cart_root`);
  return ex;
}

function loadCart(path, expectNoRoot = true, extraExports = []) {
  const bytes = readFileSync(path);
  assert(WebAssembly.validate(bytes), `${path} failed WebAssembly.validate`);
  const mod = new WebAssembly.Module(bytes);
  const imps = WebAssembly.Module.imports(mod);
  assert(imps.length === 0, `${path} expected 0 imports, got ${imps.length}`);
  const ex = instantiateCartModule(mod, path, expectNoRoot, extraExports);
  const gz = gzipSync(bytes, { level: 9 }).length;
  const br = brotliCompressSync(bytes, { params: { [zconst.BROTLI_PARAM_QUALITY]: 11 } }).length;
  return { path, bytes, mod, raw: bytes.length, gz, br, ex };
}

function makeVirtualCart(ex, prefix) {
  const names = [
    'memory', '__wasm_call_ctors', 'blood_alloc', 'blood_free',
    'cart_ctrl_len', 'cart_cmd_capacity', 'cart_desc', 'cart_meta_json',
    'cart_init', 'cart_action', 'cart_retire_fence', 'cart_device_lost',
    'cart_plan_frame', 'cart_semantic_json', 'cart_load_assembly',
  ];
  const out = {};
  for (const n of names) {
    const key = `${prefix}${n}`;
    if (key in ex) out[n] = ex[key];
  }
  return out;
}

function readMetaAndDesc(ex) {
  const descPtr = ex.blood_alloc(16 * 4, 16) >>> 0;
  assert((ex.cart_desc(descPtr, 16) >>> 0) === 16, 'cart_desc != 16');
  const d = Array.from(new Uint32Array(ex.memory.buffer, descPtr, 16));
  ex.blood_free(descPtr, 16 * 4);
  assert(d[0] === ABI_MAGIC, `bad ABI_MAGIC 0x${d[0].toString(16)}`);
  assert(d[1] === ABI_VERSION, `bad ABI_VERSION ${d[1]}`);
  const metaLen = d[14];
  const metaPtr = ex.blood_alloc(metaLen + 16, 16) >>> 0;
  const written = ex.cart_meta_json(metaPtr, metaLen + 16) >>> 0;
  assert(written === metaLen, `meta bytes mismatch ${written} vs ${metaLen}`);
  const jsonStr = new TextDecoder().decode(new Uint8Array(ex.memory.buffer, metaPtr, written));
  ex.blood_free(metaPtr, metaLen + 16);
  const meta = JSON.parse(jsonStr);
  return {
    desc: {
      cartId: d[2], kind: d[3], caps: d[4],
      maxGpuUnits: d[5], maxCpuUnits: d[6],
      defaultGpuUnits: d[7], defaultCpuUnits: d[8],
      stateFloatsGpu: d[9], stateFloatsCpu: d[10],
      auxFloatsGpu: d[11], auxFloatsCpu: d[12],
      uniformFloats: d[13], metaBytes: d[14],
    },
    meta,
  };
}

function readSemanticJson(ex, ctrlPtr, ctrlElems, statePtr, stateElems, auxPtr, auxElems, uniPtr, uniElems, label) {
  const smallPtr = ex.blood_alloc(8, 16) >>> 0;
  assert(smallPtr !== 0, `${label} semantic small alloc failed`);
  const overflowRet = ex.cart_semantic_json(
    ctrlPtr, ctrlElems, statePtr, stateElems, auxPtr, auxElems, uniPtr, uniElems, smallPtr, 8,
  ) >>> 0;
  ex.blood_free(smallPtr, 8);
  assert(overflowRet === 0, `${label} semantic overflow(cap=8) expected 0, got ${overflowRet}`);

  const outPtr = ex.blood_alloc(4096, 16) >>> 0;
  assert(outPtr !== 0, `${label} semantic alloc(4096) failed`);
  try {
    const written = ex.cart_semantic_json(
      ctrlPtr, ctrlElems, statePtr, stateElems, auxPtr, auxElems, uniPtr, uniElems, outPtr, 4096,
    ) >>> 0;
    assert(written > 2 && written < 4096, `${label} semantic written out of range: ${written}`);
    const text = new TextDecoder().decode(new Uint8Array(ex.memory.buffer, outPtr, written));
    const parsed = JSON.parse(text);
    assert(typeof parsed.cartridge === 'string' && parsed.cartridge.length > 0, `${label} missing semantic cartridge`);
    assert(Number.isInteger(parsed.kind) && parsed.kind >= 1 && parsed.kind <= 6, `${label} bad semantic kind: ${parsed.kind}`);
    assert(typeof parsed.state_hash === 'string' && /^0x[0-9a-f]{16}$/.test(parsed.state_hash), `${label} bad semantic state_hash: ${parsed.state_hash}`);
    return parsed;
  } finally {
    ex.blood_free(outPtr, 4096);
  }
}

function readShaderTwoCall(ex, fnName, pipeId, label) {
  const fn = ex[fnName];
  assert(typeof fn === 'function', `${label} missing ${fnName}`);
  assert((fn(99, 0, 0) >>> 0) === 0, `${label} ${fnName}(99) should return 0`);
  const len = fn(pipeId, 0, 0) >>> 0;
  assert(len > 64, `${label} ${fnName}(${pipeId}, 0, 0) returned invalid len ${len}`);

  const smallPtr = ex.blood_alloc(16, 16) >>> 0;
  assert((fn(pipeId, smallPtr, 16) >>> 0) === 0, `${label} ${fnName} undersized buffer should return 0`);
  ex.blood_free(smallPtr, 16);

  const ptr = ex.blood_alloc(len + 16, 16) >>> 0;
  assert(ptr !== 0, `${label} ${fnName} alloc failed`);
  try {
    const written = fn(pipeId, ptr, len + 16) >>> 0;
    assert(written === len, `${label} ${fnName} written ${written} != ${len}`);
    return new TextDecoder().decode(new Uint8Array(ex.memory.buffer, ptr, written));
  } finally {
    ex.blood_free(ptr, len + 16);
  }
}

function findCmd(cmdArr, opcode) {
  const count = cmdArr[2] >>> 0;
  for (let i = 0; i < count; i++) {
    const b = CMD_HDR_LEN + i * CMD_STRIDE;
    if (cmdArr[b] === opcode) return b;
  }
  return -1;
}

function formatHash64(ex, uniPtr, uniElems) {
  const u = new Uint32Array(ex.memory.buffer, uniPtr, uniElems);
  return `0x${u[12].toString(16).padStart(8, '0')}${u[11].toString(16).padStart(8, '0')}`;
}

function assertValidIndexedMeshCmd(ex, cmdArr, auxPtr, auxElems, label) {
  const b = findCmd(cmdArr, CMD_DRAW_INDEXED);
  assert(b >= 0, `${label} missing CMD_DRAW_INDEXED`);
  assert(cmdArr[b + 1] === PIPE_RENDER_INDEXED_MESH, `${label} expected PIPE_RENDER_INDEXED_MESH=60, got ${cmdArr[b + 1]}`);
  const vertCount = cmdArr[b + 2] >>> 0;
  const idxCount = cmdArr[b + 3] >>> 0;
  const ringOff = cmdArr[b + 4] >>> 0;
  assert(vertCount > 100, `${label} vertCount=${vertCount} expected > 100`);
  assert(idxCount > 150 && idxCount % 3 === 0, `${label} bad idxCount=${idxCount}`);
  assert(ringOff === (cmdArr[4] >>> 0) * RING_SLOT_ALIGN, `${label} ring_off mismatch`);

  const verts = new Float32Array(ex.memory.buffer, auxPtr, vertCount * MESH_VERT_STRIDE_FLOATS);
  for (let i = 0; i < verts.length; i++) {
    assert(Number.isFinite(verts[i]), `${label} non-finite vertex float @${i}`);
  }
  const indices = new Uint32Array(ex.memory.buffer, auxPtr + MESH_INDEX_BYTE_OFF, idxCount);
  for (let i = 0; i < idxCount; i++) {
    assert(indices[i] < vertCount, `${label} index[${i}]=${indices[i]} >= vertCount=${vertCount}`);
  }
  assert(auxElems >= ARENA_BUS_OFF + 12, `${label} auxElems too small for ARENA_BUS_OFF`);
  const bus = new Float32Array(ex.memory.buffer, auxPtr + ARENA_BUS_OFF * 4, 12);
  for (let i = 0; i < 12; i++) {
    assert(Number.isFinite(bus[i]), `${label} non-finite bus float @${i}`);
  }
  assert(Math.round(bus[8]) === vertCount, `${label} bus vert_count ${bus[8]} != ${vertCount}`);
  assert(Math.round(bus[9]) === idxCount / 3, `${label} bus tri_count ${bus[9]} != ${idxCount / 3}`);
  return { vertCount, idxCount, triCount: idxCount / 3 };
}

function runScenario(ex, gpuCompute, label = 'cart') {
  const { desc, meta } = readMetaAndDesc(ex);
  const ctrlElems = ex.cart_ctrl_len() >>> 0;
  const cmdElems = ex.cart_cmd_capacity() >>> 0;
  const unit = gpuCompute ? desc.defaultGpuUnits : Math.min(desc.defaultCpuUnits, desc.kind === 1 ? 256 : desc.defaultCpuUnits);
  const stateElems = gpuCompute ? desc.stateFloatsGpu : desc.stateFloatsCpu;
  const auxElems = gpuCompute ? desc.auxFloatsGpu : desc.auxFloatsCpu;
  const uniElems = desc.uniformFloats;

  const ctrlPtr = ex.blood_alloc(ctrlElems * 4, 16) >>> 0;
  const cmdPtr = ex.blood_alloc(cmdElems * 4, 16) >>> 0;
  const statePtr = ex.blood_alloc(stateElems * 4, 16) >>> 0;
  const auxPtr = ex.blood_alloc(auxElems * 4, 16) >>> 0;
  const uniPtr = ex.blood_alloc(uniElems * 4, 16) >>> 0;
  assert(ctrlPtr && cmdPtr && statePtr && auxPtr && uniPtr, `${label} alloc failed`);

  try {
    const initRet = ex.cart_init(ctrlPtr, ctrlElems, statePtr, stateElems, auxPtr, auxElems, uniPtr, uniElems, unit, 2026, gpuCompute ? 1 : 0) >>> 0;
    assert(initRet === unit, `${label} cart_init expected ${unit}, got ${initRet}`);
    const ctrl = () => new Uint32Array(ex.memory.buffer, ctrlPtr, ctrlElems);
    const cmd = () => new Uint32Array(ex.memory.buffer, cmdPtr, cmdElems);
    const uniF = () => new Float32Array(ex.memory.buffer, uniPtr, uniElems);
    const epoch = ctrl()[1];

    const c0 = ex.cart_plan_frame(ctrlPtr, ctrlElems, cmdPtr, cmdElems, statePtr, stateElems, auxPtr, auxElems, uniPtr, uniElems, unit, 0.016, 1.6, 0.05, -0.05, 0, 0, meta.p0.def, meta.p1.def, 0, gpuCompute ? 1 : 0) >>> 0;
    assert(c0 >= 7, `${label} frame 0 failed (${c0})`);
    assert(cmd()[0] === CMD_MAGIC && cmd()[1] === CMD_VERSION, `${label} bad cmd header magic/ver`);
    if (desc.kind === 2) {
      assert(cmd()[CMD_HDR_LEN + 4 * CMD_STRIDE] === CMD_DRAW_FULLSCREEN, 'sdf expected DRAW_FULLSCREEN');
      assert(cmd()[CMD_HDR_LEN + 4 * CMD_STRIDE + 1] === PIPE_RENDER_SDF, 'sdf expected PIPE_RENDER_SDF');
    } else if (desc.kind === 3) {
      assert(cmd()[CMD_HDR_LEN + 4 * CMD_STRIDE] === CMD_DRAW_INSTANCED, 'wave expected DRAW_INSTANCED');
      assert(cmd()[CMD_HDR_LEN + 4 * CMD_STRIDE + 1] === PIPE_RENDER_WAVE_MESH, 'wave expected PIPE_RENDER_WAVE_MESH');
    } else if (desc.kind === 4) {
      assert(cmd()[CMD_HDR_LEN + 4 * CMD_STRIDE] === CMD_DRAW_INSTANCED, 'cad expected DRAW_INSTANCED');
      assert(cmd()[CMD_HDR_LEN + 4 * CMD_STRIDE + 1] === PIPE_RENDER_CAD_RIG, 'cad expected PIPE_RENDER_CAD_RIG');
    } else if (desc.kind === 5) {
      const b0 = findCmd(cmd(), CMD_DRAW_FULLSCREEN);
      assert(b0 >= 0, `${label} frame 0 missing CMD_DRAW_FULLSCREEN`);
      assert(cmd()[b0 + 1] === PIPE_RENDER_CUSTOM_FS, `${label} expected PIPE_RENDER_CUSTOM_FS=100, got ${cmd()[b0 + 1]}`);
      assert(cmd()[b0 + 5] === cmd()[4] * RING_SLOT_ALIGN, `${label} frame 0 ring_off mismatch: ${cmd()[b0 + 5]} vs ${cmd()[4] * RING_SLOT_ALIGN}`);
      assert(cmd()[b0 + 7] === Math.round(uniF()[7]) && cmd()[b0 + 7] > 0, `${label} frame 0 steps mismatch: ${cmd()[b0 + 7]} vs ${uniF()[7]}`);
      if ((desc.caps & CAP_CUSTOM_COMPUTE) !== 0) {
        const dc = findCmd(cmd(), CMD_DISPATCH_COMPUTE);
        if (gpuCompute) {
          assert(dc >= 0, `${label} gpu frame 0 missing CMD_DISPATCH_COMPUTE`);
          assert(cmd()[dc + 1] === PIPE_CUSTOM_COMPUTE, `${label} expected PIPE_CUSTOM_COMPUTE=101, got ${cmd()[dc + 1]}`);
          assert(cmd()[dc + 2] === 8 && cmd()[dc + 3] === 8 && cmd()[dc + 4] === 1, `${label} bad workgroups`);
          assert(cmd()[7] === 1, `${label} gpu frame 0 expected compute_passes=1, got ${cmd()[7]}`);
        } else {
          assert(dc === -1, `${label} cpu frame 0 should not emit CMD_DISPATCH_COMPUTE`);
          assert(cmd()[7] === 0, `${label} cpu frame 0 expected compute_passes=0, got ${cmd()[7]}`);
        }
      }
    } else if (desc.kind === 6) {
      assertValidIndexedMeshCmd(ex, cmd(), auxPtr, auxElems, `${label}.f0`);
    }

    ex.cart_action(ctrlPtr, ctrlElems, statePtr, stateElems, unit, 0.15, -0.1, 2.2, 0.85, gpuCompute ? 1 : 0);
    const c1 = ex.cart_plan_frame(ctrlPtr, ctrlElems, cmdPtr, cmdElems, statePtr, stateElems, auxPtr, auxElems, uniPtr, uniElems, unit, 0.016, 1.6, 0.15, -0.1, 1, 1, meta.p0.def, meta.p1.def, 0, gpuCompute ? 1 : 0) >>> 0;
    assert(c1 >= 7, `${label} frame 1 failed (${c1})`);
    if (desc.kind === 5) {
      const b1 = findCmd(cmd(), CMD_DRAW_FULLSCREEN);
      assert(b1 >= 0 && cmd()[b1 + 1] === PIPE_RENDER_CUSTOM_FS, `${label} frame 1 draw cmd invalid`);
      assert(cmd()[b1 + 5] === cmd()[4] * RING_SLOT_ALIGN, `${label} frame 1 ring_off mismatch`);
      assert(cmd()[b1 + 7] === Math.round(uniF()[7]) && cmd()[b1 + 7] > 0, `${label} frame 1 steps mismatch`);
    } else if (desc.kind === 6) {
      assertValidIndexedMeshCmd(ex, cmd(), auxPtr, auxElems, `${label}.f1`);
    }

    const c2 = ex.cart_plan_frame(ctrlPtr, ctrlElems, cmdPtr, cmdElems, statePtr, stateElems, auxPtr, auxElems, uniPtr, uniElems, unit, 0.016, 1.6, -0.1, 0.1, 0, 2, meta.p0.def, meta.p1.def, 1, gpuCompute ? 1 : 0) >>> 0;
    assert(c2 >= 7, `${label} frame 2 failed (${c2})`);
    if (desc.kind === 5) {
      const b2 = findCmd(cmd(), CMD_DRAW_FULLSCREEN);
      assert(b2 >= 0 && cmd()[b2 + 1] === PIPE_RENDER_CUSTOM_FS, `${label} frame 2 draw cmd invalid`);
      assert(cmd()[b2 + 5] === cmd()[4] * RING_SLOT_ALIGN, `${label} frame 2 ring_off mismatch`);
      assert(cmd()[b2 + 7] === Math.round(uniF()[7]) && cmd()[b2 + 7] > 0, `${label} frame 2 steps mismatch`);
    } else if (desc.kind === 6) {
      assertValidIndexedMeshCmd(ex, cmd(), auxPtr, auxElems, `${label}.f2`);
    }

    const sem = readSemanticJson(ex, ctrlPtr, ctrlElems, statePtr, stateElems, auxPtr, auxElems, uniPtr, uniElems, label);
    assert(sem.cartridge === meta.id, `${label} semantic cartridge ${sem.cartridge} != meta.id ${meta.id}`);
    assert(sem.kind === desc.kind, `${label} semantic kind ${sem.kind} != desc.kind ${desc.kind}`);

    const bp = ex.cart_plan_frame(ctrlPtr, ctrlElems, cmdPtr, cmdElems, statePtr, stateElems, auxPtr, auxElems, uniPtr, uniElems, unit, 0.016, 1.6, 0, 0, 0, 0, meta.p0.def, meta.p1.def, 0, gpuCompute ? 1 : 0) >>> 0;
    assert(bp === 0 && ctrl()[7] === 1, `${label} backpressure failed`);

    assert((ex.cart_retire_fence(ctrlPtr, ctrlElems, epoch, 1, 3) >>> 0) === 1, `${label} retire 3`);
    assert((ex.cart_retire_fence(ctrlPtr, ctrlElems, epoch, 1, 3) >>> 0) === 0, `${label} dup retire 3`);
    assert((ex.cart_retire_fence(ctrlPtr, ctrlElems, epoch, 1, 1) >>> 0) === 1, `${label} retire 1`);
    assert((ex.cart_retire_fence(ctrlPtr, ctrlElems, epoch, 1, 2) >>> 0) === 1, `${label} retire 2`);

    assert((ex.cart_device_lost(ctrlPtr, ctrlElems, 0) >>> 0) === 2, `${label} dev_gen != 2`);
    const rec = ex.cart_plan_frame(ctrlPtr, ctrlElems, cmdPtr, cmdElems, statePtr, stateElems, auxPtr, auxElems, uniPtr, uniElems, unit, 0.016, 1.6, 0, 0, 0, 0, meta.p0.def, meta.p1.def, 0, gpuCompute ? 1 : 0) >>> 0;
    if (gpuCompute || desc.kind !== 1) {
      assert(rec >= 8, `${label} recovery frame failed (${rec})`);
      assert(cmd()[CMD_HDR_LEN + 2 * CMD_STRIDE] === CMD_RETIRE_RESOURCE, `${label} missing RETIRE_RESOURCE`);
    } else {
      assert(rec === 7, `${label} cpu recovery frame failed (${rec})`);
    }
    assert((ex.cart_retire_fence(ctrlPtr, ctrlElems, epoch, 2, cmd()[5]) >>> 0) === 1, `${label} retire recovery fence`);

    const hash = formatHash64(ex, uniPtr, uniElems);
    const snapCmd = Buffer.from(new Uint8Array(ex.memory.buffer, cmdPtr, cmdElems * 4));
    const snapUni = Buffer.from(new Uint8Array(ex.memory.buffer, uniPtr, uniElems * 4));
    const snapCtrl = Buffer.from(new Uint8Array(ex.memory.buffer, ctrlPtr, ctrlElems * 4));
    return { desc, meta, sem, hash, snapCmd, snapUni, snapCtrl, uploadBytes: cmd()[3] };
  } finally {
    ex.blood_free(ctrlPtr, ctrlElems * 4);
    ex.blood_free(cmdPtr, cmdElems * 4);
    ex.blood_free(statePtr, stateElems * 4);
    ex.blood_free(auxPtr, auxElems * 4);
    ex.blood_free(uniPtr, uniElems * 4);
  }
}

function runReplayProof(ex, name) {
  const { desc, meta } = readMetaAndDesc(ex);
  const ctrlElems = ex.cart_ctrl_len() >>> 0;
  const cmdElems = ex.cart_cmd_capacity() >>> 0;
  const unit = Math.min(desc.defaultCpuUnits, desc.kind === 1 ? 256 : desc.defaultCpuUnits);
  const stateElems = desc.stateFloatsCpu;
  const auxElems = desc.auxFloatsCpu;
  const uniElems = desc.uniformFloats;

  const ctrlPtr = ex.blood_alloc(ctrlElems * 4, 16) >>> 0;
  const cmdPtr = ex.blood_alloc(cmdElems * 4, 16) >>> 0;
  const statePtr = ex.blood_alloc(stateElems * 4, 16) >>> 0;
  const auxPtr = ex.blood_alloc(auxElems * 4, 16) >>> 0;
  const uniPtr = ex.blood_alloc(uniElems * 4, 16) >>> 0;

  const runTape = () => {
    new Uint32Array(ex.memory.buffer, ctrlPtr, ctrlElems).fill(0);
    ex.cart_init(ctrlPtr, ctrlElems, statePtr, stateElems, auxPtr, auxElems, uniPtr, uniElems, unit, 2026, 0);
    const epoch = new Uint32Array(ex.memory.buffer, ctrlPtr, ctrlElems)[1];
    const hashes = [];
    for (let t = 0; t < 25; t++) {
      const mode = Math.floor(t / 8) % 3;
      const p0 = meta.p0.def + (t % 5) * meta.p0.step;
      const p1 = meta.p1.def;
      const px = Math.sin(t * 0.35) * 0.4;
      const py = Math.cos(t * 0.27) * 0.3;
      const pdown = (t >= 4 && t <= 9) ? 1 : 0;
      const keys = (desc.caps & CAP_KEYBOARD_INPUT)
        ? ((t >= 2 && t <= 8 ? INPUT_KEY_RIGHT : 0) | (t >= 5 && t <= 12 ? INPUT_KEY_UP : 0) | (t === 7 ? INPUT_KEY_JUMP : 0) | (t >= 10 && t <= 14 ? INPUT_KEY_BOOST : 0))
        : 0;
      const pdownMask = (desc.caps & CAP_KEYBOARD_INPUT) ? (pdown | keys) : pdown;
      const light = t >= 15 ? 1 : 0;
      if (t === 6 || t === 18) {
        ex.cart_action(ctrlPtr, ctrlElems, statePtr, stateElems, unit, px, py, 2.3, 0.85, 0);
      }
      const cc = ex.cart_plan_frame(ctrlPtr, ctrlElems, cmdPtr, cmdElems, statePtr, stateElems, auxPtr, auxElems, uniPtr, uniElems, unit, 0.016, 1.6, px, py, pdownMask, mode, p0, p1, light, 0) >>> 0;
      assert(cc >= 7, `${name} replay tick ${t} failed (${cc})`);
      const serial = new Uint32Array(ex.memory.buffer, cmdPtr, cmdElems)[5];
      ex.cart_retire_fence(ctrlPtr, ctrlElems, epoch, 1, serial);
      hashes.push(formatHash64(ex, uniPtr, uniElems));
    }
    return hashes;
  };

  try {
    const passA = runTape();
    const passB = runTape();
    for (let i = 0; i < passA.length; i++) {
      assert(passA[i] === passB[i], `${name} replay drift @tick ${i}: ${passA[i]} != ${passB[i]}`);
    }
    console.log(`OK replay proof ${name}: 25/25 ticks bit-exact final=${passA[passA.length - 1]}`);
  } finally {
    ex.blood_free(ctrlPtr, ctrlElems * 4);
    ex.blood_free(cmdPtr, cmdElems * 4);
    ex.blood_free(statePtr, stateElems * 4);
    ex.blood_free(auxPtr, auxElems * 4);
    ex.blood_free(uniPtr, uniElems * 4);
  }
}

function verifyInputPacket32Codec() {
  const allKeys = INPUT_KEY_UP | INPUT_KEY_DOWN | INPUT_KEY_LEFT | INPUT_KEY_RIGHT | INPUT_KEY_JUMP | INPUT_KEY_BOOST;
  const pktHigh = encodeInputPacket32({
    seq: 42,
    dt: 0.016,
    px: -0.375,
    py: 0.625,
    p0: 0.45,
    p1: 1.25,
    mode: 2,
    pdown: 1,
    keys: allKeys,
    light: 1,
    unit: 65536,
    action: { px: -0.25, py: 0.5 },
  });
  assert(pktHigh instanceof ArrayBuffer, 'encodeInputPacket32 must return ArrayBuffer');
  assert(pktHigh.byteLength === 32, `encodeInputPacket32 byteLength=${pktHigh.byteLength} != 32`);
  const decHigh = decodeInputPacket32(pktHigh);
  assert(decHigh.seq === 42, `codec seq mismatch: ${decHigh.seq}`);
  assert(decHigh.unit === 65536, `codec unit=65536 mismatch: ${decHigh.unit}`);
  assert(decHigh.mode === 2, `codec mode mismatch: ${decHigh.mode}`);
  assert(decHigh.pdown === 1, `codec pdown mismatch: ${decHigh.pdown}`);
  assert(decHigh.keys === allKeys, `codec keys mismatch: ${decHigh.keys} != ${allKeys}`);
  assert(decHigh.light === 1, `codec light mismatch: ${decHigh.light}`);
  assert(decHigh.action !== null, 'codec action expected non-null');
  assert(Math.abs(decHigh.action.px - (-0.25)) < 1e-3, `codec action.px mismatch: ${decHigh.action.px}`);
  assert(Math.abs(decHigh.action.py - 0.5) < 1e-3, `codec action.py mismatch: ${decHigh.action.py}`);

  for (const bit of [INPUT_KEY_UP, INPUT_KEY_DOWN, INPUT_KEY_LEFT, INPUT_KEY_RIGHT, INPUT_KEY_JUMP, INPUT_KEY_BOOST]) {
    const p = encodeInputPacket32({ seq: 7, mode: 1, pdown: 0, keys: bit, light: 0, unit: 100 });
    const d = decodeInputPacket32(p);
    assert(d.pdown === 0 && d.keys === bit && d.mode === 1 && d.unit === 100, `codec single key bit ${bit} corrupted`);
  }

  const pktIdle = encodeInputPacket32({
    seq: 65536,
    dt: 0.016,
    px: 0,
    py: 0,
    p0: 0.1,
    p1: 0.9,
    mode: 1,
    pdown: 0,
    keys: 0,
    light: 0,
    unit: 256,
    action: null,
  });
  assert(pktIdle.byteLength === 32, 'idle packet byteLength != 32');
  const decIdle = decodeInputPacket32(new Uint8Array(pktIdle));
  assert(decIdle.seq === 0, `codec seq wrap mismatch: ${decIdle.seq}`);
  assert(decIdle.unit === 256, `codec idle unit mismatch: ${decIdle.unit}`);
  assert(decIdle.mode === 1 && decIdle.pdown === 0 && decIdle.keys === 0 && decIdle.light === 0 && decIdle.action === null, 'codec idle flags mismatch');

  assertThrows(() => decodeInputPacket32(new ArrayBuffer(31)), 'decodeInputPacket32(31B)');
  const badMagic = new Uint8Array(pktIdle.slice(0));
  badMagic[0] = 0x00;
  assertThrows(() => decodeInputPacket32(badMagic.buffer), 'decodeInputPacket32(badMagic)');
  console.log('OK lockstep codec: ArrayBuffer(32) strict, unit=65536, mode/pdown/keys(6b)/light/action round-trip, bad len/magic rejected');
}

function allocPeerState(ex, unit) {
  const { desc, meta } = readMetaAndDesc(ex);
  const ctrlElems = ex.cart_ctrl_len() >>> 0;
  const cmdElems = ex.cart_cmd_capacity() >>> 0;
  const stateElems = desc.stateFloatsCpu;
  const auxElems = desc.auxFloatsCpu;
  const uniElems = desc.uniformFloats;
  const ctrlPtr = ex.blood_alloc(ctrlElems * 4, 16) >>> 0;
  const cmdPtr = ex.blood_alloc(cmdElems * 4, 16) >>> 0;
  const statePtr = ex.blood_alloc(stateElems * 4, 16) >>> 0;
  const auxPtr = ex.blood_alloc(auxElems * 4, 16) >>> 0;
  const uniPtr = ex.blood_alloc(uniElems * 4, 16) >>> 0;
  assert(ctrlPtr && cmdPtr && statePtr && auxPtr && uniPtr, 'peer alloc failed');
  ex.cart_init(ctrlPtr, ctrlElems, statePtr, stateElems, auxPtr, auxElems, uniPtr, uniElems, unit, 2026, 0);
  const epoch = new Uint32Array(ex.memory.buffer, ctrlPtr, ctrlElems)[1];
  return { desc, meta, unit, ctrlElems, cmdElems, stateElems, auxElems, uniElems, ctrlPtr, cmdPtr, statePtr, auxPtr, uniPtr, epoch };
}

function freePeerState(ex, s) {
  ex.blood_free(s.ctrlPtr, s.ctrlElems * 4);
  ex.blood_free(s.cmdPtr, s.cmdElems * 4);
  ex.blood_free(s.statePtr, s.stateElems * 4);
  ex.blood_free(s.auxPtr, s.auxElems * 4);
  ex.blood_free(s.uniPtr, s.uniElems * 4);
}

function stepPeer(ex, s, pkt, label) {
  if (pkt.action) {
    ex.cart_action(s.ctrlPtr, s.ctrlElems, s.statePtr, s.stateElems, pkt.unit, pkt.action.px, pkt.action.py, pkt.action.str, pkt.action.rad, 0);
  }
  const pdownArg = (s.desc.caps & CAP_KEYBOARD_INPUT)
    ? ((pkt.pdown ? 1 : 0) | (pkt.keys ?? 0))
    : pkt.pdown;
  const cc = ex.cart_plan_frame(
    s.ctrlPtr, s.ctrlElems, s.cmdPtr, s.cmdElems,
    s.statePtr, s.stateElems, s.auxPtr, s.auxElems, s.uniPtr, s.uniElems,
    pkt.unit, pkt.dt, 1.6, pkt.px, pkt.py, pdownArg, pkt.mode, pkt.p0, pkt.p1, pkt.light, 0,
  ) >>> 0;
  assert(cc >= 7, `${label} lockstep tick ${pkt.seq} failed (${cc})`);
  const serial = new Uint32Array(ex.memory.buffer, s.cmdPtr, s.cmdElems)[5];
  ex.cart_retire_fence(s.ctrlPtr, s.ctrlElems, s.epoch, 1, serial);
  const hash = formatHash64(ex, s.uniPtr, s.uniElems);
  const uniBytes = new Uint8Array(ex.memory.buffer, s.uniPtr, s.uniElems * 4).slice();
  return { hash, uniBytes };
}

function runLockstepDualInstanceParity(mod, path, name, extraExports) {
  const peerA = instantiateCartModule(mod, `${path}#peerA`, true, extraExports);
  const peerB = instantiateCartModule(mod, `${path}#peerB`, true, extraExports);
  const { desc, meta } = readMetaAndDesc(peerA);
  const unit = Math.min(desc.defaultCpuUnits, desc.kind === 1 ? 256 : desc.defaultCpuUnits);

  const sA = allocPeerState(peerA, unit);
  const sB = allocPeerState(peerB, unit);
  let lastHash = '';

  try {
    for (let t = 0; t < 40; t++) {
      const mode = Math.floor(t / 10) % 3;
      const p0 = meta.p0.def + ((t % 7) - 3) * meta.p0.step;
      const p1 = meta.p1.def;
      const px = Math.sin(t * 0.29) * 0.45;
      const py = Math.cos(t * 0.23) * 0.35;
      const pdown = (t >= 5 && t <= 14) || (t >= 26 && t <= 31) ? 1 : 0;
      const keys = (desc.caps & CAP_KEYBOARD_INPUT)
        ? (
          (t >= 2 && t <= 11 ? INPUT_KEY_RIGHT : 0)
          | (t >= 6 && t <= 18 ? INPUT_KEY_UP : 0)
          | (t >= 20 && t <= 27 ? INPUT_KEY_LEFT : 0)
          | (t >= 28 && t <= 34 ? INPUT_KEY_DOWN : 0)
          | (t === 9 || t === 25 ? INPUT_KEY_JUMP : 0)
          | (t >= 12 && t <= 16 ? INPUT_KEY_BOOST : 0)
        )
        : 0;
      const light = t >= 20 ? 1 : 0;
      const action = (t === 8 || t === 24) ? { px, py } : null;

      const wire = encodeInputPacket32({ seq: t, dt: 0.016, px, py, p0, p1, mode, pdown, keys, light, unit, action });
      assert(wire instanceof ArrayBuffer && wire.byteLength === 32, `${name} tick ${t} packet != 32 B`);
      const pktA = decodeInputPacket32(wire);
      const pktB = decodeInputPacket32(wire.slice(0));
      assert(pktA.keys === keys && pktB.keys === keys, `${name} tick ${t} lockstep keys mismatch`);

      const outA = stepPeer(peerA, sA, pktA, `${name}.peerA`);
      const outB = stepPeer(peerB, sB, pktB, `${name}.peerB`);
      assert(outA.hash === outB.hash, `${name} lockstep hash drift @tick ${t}: ${outA.hash} != ${outB.hash}`);
      bytesEqual(outA.uniBytes, outB.uniBytes, `${name} lockstep uni @tick ${t}`);
      lastHash = outA.hash;
    }
    const kbNote = (desc.caps & CAP_KEYBOARD_INPUT) ? ' (+keyboard bits)' : '';
    console.log(`OK lockstep 32B dual-instance ${name}: 40/40 ticks bit-exact${kbNote} final=${lastHash}`);
  } finally {
    freePeerState(peerA, sA);
    freePeerState(peerB, sB);
  }
}

function runTimeTravelRewindTest(ex, name) {
  const { desc, meta } = readMetaAndDesc(ex);
  const unit = Math.min(desc.defaultCpuUnits, desc.kind === 1 ? 256 : desc.defaultCpuUnits);
  const s = allocPeerState(ex, unit);

  const makeTickInput = (t) => {
    const mode = Math.floor(t / 8) % 3;
    const p0 = meta.p0.def + (t % 5) * meta.p0.step;
    const p1 = meta.p1.def;
    const px = Math.sin(t * 0.37) * 0.42;
    const py = Math.cos(t * 0.31) * 0.28;
    const pdown = (t >= 3 && t <= 16) ? 1 : 0;
    const keys = (desc.caps & CAP_KEYBOARD_INPUT)
      ? ((t >= 12 && t <= 19 ? INPUT_KEY_RIGHT | INPUT_KEY_BOOST : 0) | (t === 15 ? INPUT_KEY_JUMP : 0))
      : 0;
    const light = t >= 14 ? 1 : 0;
    const action = (t === 6 || t === 12 || t === 20) ? { px, py, str: 2.3, rad: 0.85 } : null;
    return { seq: t, dt: 0.016, px, py, p0, p1, mode, pdown, keys, light, unit, action };
  };

  try {
    for (let t = 0; t <= 11; t++) {
      stepPeer(ex, s, makeTickInput(t), `${name}.tt.pre`);
    }

    const snapCtrl = new Uint8Array(ex.memory.buffer, s.ctrlPtr, s.ctrlElems * 4).slice();
    const snapState = new Uint8Array(ex.memory.buffer, s.statePtr, s.stateElems * 4).slice();
    const snapUni = new Uint8Array(ex.memory.buffer, s.uniPtr, s.uniElems * 4).slice();

    const hashesA = [];
    for (let t = 12; t <= 24; t++) {
      hashesA.push(stepPeer(ex, s, makeTickInput(t), `${name}.tt.passA`).hash);
    }
    const finalHashA = hashesA[hashesA.length - 1];

    new Uint8Array(ex.memory.buffer, s.ctrlPtr, s.ctrlElems * 4).set(snapCtrl);
    new Uint8Array(ex.memory.buffer, s.statePtr, s.stateElems * 4).set(snapState);
    new Uint8Array(ex.memory.buffer, s.uniPtr, s.uniElems * 4).set(snapUni);
    bytesEqual(new Uint8Array(ex.memory.buffer, s.ctrlPtr, s.ctrlElems * 4), snapCtrl, `${name} tt restore ctrl`);
    bytesEqual(new Uint8Array(ex.memory.buffer, s.statePtr, s.stateElems * 4), snapState, `${name} tt restore state`);
    bytesEqual(new Uint8Array(ex.memory.buffer, s.uniPtr, s.uniElems * 4), snapUni, `${name} tt restore uni`);

    const hashesB = [];
    for (let t = 12; t <= 24; t++) {
      hashesB.push(stepPeer(ex, s, makeTickInput(t), `${name}.tt.passB`).hash);
    }
    const finalHashB = hashesB[hashesB.length - 1];

    assert(hashesA.length === 13 && hashesB.length === 13, `${name} tt expected 13 ticks (12..24)`);
    for (let i = 0; i < 13; i++) {
      assert(hashesA[i] === hashesB[i], `${name} tt rewind drift @tick ${12 + i}: ${hashesA[i]} != ${hashesB[i]}`);
    }
    assert(finalHashB === finalHashA, `${name} tt finalHash mismatch: ${finalHashB} != ${finalHashA}`);
    console.log(`OK time-travel rewind ${name}: 13/13 ticks (12..24) bit-exact final=${finalHashB}`);
  } finally {
    freePeerState(ex, s);
  }
}

function verifyShaderForge(ex) {
  const { desc, meta } = readMetaAndDesc(ex);
  assert((desc.caps & CAP_CUSTOM_COMPUTE) !== 0, 'shader_forge missing CAP_CUSTOM_COMPUTE');

  const wgsl = readShaderTwoCall(ex, 'cart_shader_wgsl', PIPE_RENDER_CUSTOM_FS, 'shader_forge');
  const wgslBytes = Buffer.byteLength(wgsl, 'utf8');
  assert(wgslBytes === 5022, `shader_forge WGSL byte length ${wgslBytes} != 5022`);
  assert(!wgsl.includes('floor(q'), 'shader_forge WGSL must not contain discontinuous floor(q');
  assert(wgsl.includes('fn sCF('), 'shader_forge WGSL missing bilinear sCF sampler');
  assert(wgsl.includes('0.65') && wgsl.includes('abs(q.y+0.10)-1.02'), 'shader_forge WGSL missing relaxation or cap clamp');
  for (const tok of ['@vertex', '@fragment', 'vs_main', 'fs_main', 'FrameUniforms', '@binding(2)', 'computeField']) {
    assert(wgsl.includes(tok), `shader_forge WGSL missing token "${tok}"`);
  }

  const glsl = readShaderTwoCall(ex, 'cart_shader_glsl', PIPE_RENDER_CUSTOM_FS, 'shader_forge');
  const glslBytes = Buffer.byteLength(glsl, 'utf8');
  assert(glslBytes === 4057, `shader_forge GLSL byte length ${glslBytes} != 4057`);
  assert(glsl.startsWith('#version 300 es'), 'shader_forge GLSL must start with "#version 300 es" at byte 0');
  assert(!glsl.includes('floor(q'), 'shader_forge GLSL must not contain discontinuous floor(q');
  assert(glsl.includes('0.65') && glsl.includes('abs(q.y+0.10)-1.02'), 'shader_forge GLSL missing relaxation or cap clamp');
  for (const tok of ['uMeta[6]', 'uScene[16]', 'outColor']) {
    assert(glsl.includes(tok), `shader_forge GLSL missing token "${tok}"`);
  }

  const computeWgsl = readShaderTwoCall(ex, 'cart_compute_wgsl', PIPE_CUSTOM_COMPUTE, 'shader_forge');
  const computeBytes = Buffer.byteLength(computeWgsl, 'utf8');
  assert(computeBytes === 1387, `shader_forge compute WGSL byte length ${computeBytes} != 1387`);
  for (const tok of ['@compute', 'cs_main', 'fieldSrc', 'fieldDst']) {
    assert(computeWgsl.includes(tok), `shader_forge compute WGSL missing token "${tok}"`);
  }

  // Verify gpu_compute=1 emits CMD_DISPATCH_COMPUTE(101, 8, 8, 1, ping_pong, ring_off, 0) with compute_passes===1.
  const ctrlElems = ex.cart_ctrl_len() >>> 0;
  const cmdElems = ex.cart_cmd_capacity() >>> 0;
  const ctrlPtr = ex.blood_alloc(ctrlElems * 4, 16) >>> 0;
  const cmdPtr = ex.blood_alloc(cmdElems * 4, 16) >>> 0;
  const statePtr = ex.blood_alloc(desc.stateFloatsGpu * 4, 16) >>> 0;
  const auxPtr = ex.blood_alloc(desc.auxFloatsGpu * 4, 16) >>> 0;
  const uniPtr = ex.blood_alloc(desc.uniformFloats * 4, 16) >>> 0;
  try {
    ex.cart_init(ctrlPtr, ctrlElems, statePtr, desc.stateFloatsGpu, auxPtr, desc.auxFloatsGpu, uniPtr, desc.uniformFloats, desc.defaultGpuUnits, 2026, 1);
    const epoch = new Uint32Array(ex.memory.buffer, ctrlPtr, ctrlElems)[1];
    const pingPongs = [];
    for (let f = 0; f < 3; f++) {
      const cc = ex.cart_plan_frame(ctrlPtr, ctrlElems, cmdPtr, cmdElems, statePtr, desc.stateFloatsGpu, auxPtr, desc.auxFloatsGpu, uniPtr, desc.uniformFloats, desc.defaultGpuUnits, 0.016, 1.6, 0, 0, 0, 0, meta.p0.def, meta.p1.def, 0, 1) >>> 0;
      assert(cc >= 8, `shader_forge gpu frame ${f} failed (${cc})`);
      const cmd = new Uint32Array(ex.memory.buffer, cmdPtr, cmdElems);
      assert(cmd[7] === 1, `shader_forge gpu frame ${f} expected compute_passes=1, got ${cmd[7]}`);
      const dc = findCmd(cmd, CMD_DISPATCH_COMPUTE);
      assert(dc >= 0, `shader_forge gpu frame ${f} missing CMD_DISPATCH_COMPUTE`);
      assert(cmd[dc + 1] === PIPE_CUSTOM_COMPUTE, `shader_forge gpu frame ${f} pipe mismatch ${cmd[dc + 1]}`);
      assert(cmd[dc + 2] === 8 && cmd[dc + 3] === 8 && cmd[dc + 4] === 1, `shader_forge gpu frame ${f} wg mismatch`);
      assert(cmd[dc + 6] === cmd[4] * RING_SLOT_ALIGN, `shader_forge gpu frame ${f} ring_off mismatch`);
      pingPongs.push(cmd[dc + 5] & 1);
      ex.cart_retire_fence(ctrlPtr, ctrlElems, epoch, 1, cmd[5]);
    }
    assert(pingPongs[0] === 0 && pingPongs[1] === 1 && pingPongs[2] === 0, `shader_forge ping-pong sequence invalid: ${pingPongs.join(',')}`);
  } finally {
    ex.blood_free(ctrlPtr, ctrlElems * 4);
    ex.blood_free(cmdPtr, cmdElems * 4);
    ex.blood_free(statePtr, desc.stateFloatsGpu * 4);
    ex.blood_free(auxPtr, desc.auxFloatsGpu * 4);
    ex.blood_free(uniPtr, desc.uniformFloats * 4);
  }

  console.log(`OK shader_forge shaders+compute: wgsl=${wgslBytes}B (@binding(2)+computeField) glsl=${glslBytes}B (#version 300 es) compute=${computeBytes}B (DISPATCH 101 8x8x1, passes=1, pp=0,1,0)`);
}

function verifyHelloCartShaders(ex) {
  const wgsl = readShaderTwoCall(ex, 'cart_shader_wgsl', PIPE_RENDER_CUSTOM_FS, 'hello_cart');
  const wgslBytes = Buffer.byteLength(wgsl, 'utf8');
  for (const tok of ['@vertex', '@fragment', 'vs_main', 'fs_main', 'FrameUniforms']) {
    assert(wgsl.includes(tok), `hello_cart WGSL missing "${tok}"`);
  }
  assert(!wgsl.includes('@binding(2)'), 'hello_cart WGSL should not require @binding(2)');
  const glsl = readShaderTwoCall(ex, 'cart_shader_glsl', PIPE_RENDER_CUSTOM_FS, 'hello_cart');
  const glslBytes = Buffer.byteLength(glsl, 'utf8');
  assert(glsl.startsWith('#version 300 es'), 'hello_cart GLSL must start with "#version 300 es" at byte 0');
  console.log(`OK hello_cart shaders: wgsl=${wgslBytes}B glsl=${glslBytes}B (#version 300 es @byte 0)`);
}

function verifyMarbleArena(ex) {
  const { desc, meta } = readMetaAndDesc(ex);
  assert(desc.kind === 6, `marble_arena expected kind=6, got ${desc.kind}`);
  assert((desc.caps & (CAP_INDEXED_MESH | CAP_AUDIO_BUS | CAP_KEYBOARD_INPUT)) === (CAP_INDEXED_MESH | CAP_AUDIO_BUS | CAP_KEYBOARD_INPUT), 'marble_arena missing v4 game caps');

  const ctrlElems = ex.cart_ctrl_len() >>> 0;
  const cmdElems = ex.cart_cmd_capacity() >>> 0;
  const unit = desc.defaultCpuUnits;
  const stateElems = desc.stateFloatsCpu;
  const auxElems = desc.auxFloatsCpu;
  const uniElems = desc.uniformFloats;

  const ctrlPtr = ex.blood_alloc(ctrlElems * 4, 16) >>> 0;
  const cmdPtr = ex.blood_alloc(cmdElems * 4, 16) >>> 0;
  const statePtr = ex.blood_alloc(stateElems * 4, 16) >>> 0;
  const auxPtr = ex.blood_alloc(auxElems * 4, 16) >>> 0;
  const uniPtr = ex.blood_alloc(uniElems * 4, 16) >>> 0;

  const runTicks = (mode, keyMask, ticks = 14) => {
    new Uint32Array(ex.memory.buffer, ctrlPtr, ctrlElems).fill(0);
    ex.cart_init(ctrlPtr, ctrlElems, statePtr, stateElems, auxPtr, auxElems, uniPtr, uniElems, unit, 2026, 0);
    const epoch = new Uint32Array(ex.memory.buffer, ctrlPtr, ctrlElems)[1];
    let mesh = null;
    for (let t = 0; t < ticks; t++) {
      const cc = ex.cart_plan_frame(ctrlPtr, ctrlElems, cmdPtr, cmdElems, statePtr, stateElems, auxPtr, auxElems, uniPtr, uniElems, unit, 0.016, 1.6, 0, 0, keyMask, mode, meta.p0.def, meta.p1.def, 0, 0) >>> 0;
      assert(cc >= 7, `marble_arena mode=${mode} key=${keyMask} t=${t} failed (${cc})`);
      const cmd = new Uint32Array(ex.memory.buffer, cmdPtr, cmdElems);
      mesh = assertValidIndexedMeshCmd(ex, cmd, auxPtr, auxElems, `marble_arena.m${mode}.t${t}`);
      ex.cart_retire_fence(ctrlPtr, ctrlElems, epoch, 1, cmd[5]);
    }
    const st = new Float32Array(ex.memory.buffer, statePtr, stateElems);
    const auxF = new Float32Array(ex.memory.buffer, auxPtr, auxElems);
    const hash = formatHash64(ex, uniPtr, uniElems);
    return { x: st[0], y: st[1], z: st[2], vy: st[4], hash, mesh, auxCopy: auxF.slice() };
  };

  try {
    // 1. All 3 modes emit valid indexed meshes + binary .STL export check.
    const modeSummaries = [];
    for (let mode = 0; mode < 3; mode++) {
      const r = runTicks(mode, 0, 4);
      const stlBuf = buildBinaryStlFromAux(r.auxCopy, r.mesh.vertCount, r.mesh.idxCount);
      assert(stlBuf instanceof ArrayBuffer, `marble_arena mode=${mode} STL must be ArrayBuffer`);
      const expectedBytes = 84 + 50 * r.mesh.triCount;
      assert(stlBuf.byteLength === expectedBytes, `marble_arena mode=${mode} STL byteLength=${stlBuf.byteLength} != ${expectedBytes}`);
      const hdr = new TextDecoder().decode(new Uint8Array(stlBuf, 0, 80)).replace(/\0+$/, '');
      assert(hdr.startsWith('Blood Gateway v5 STL export'), `marble_arena mode=${mode} bad STL header: "${hdr}"`);
      const dv = new DataView(stlBuf);
      assert(dv.getUint32(80, true) === r.mesh.triCount, `marble_arena mode=${mode} STL triCount mismatch`);
      for (let t = 0; t < Math.min(r.mesh.triCount, 32); t++) {
        const off = 84 + t * 50;
        for (let k = 0; k < 12; k++) {
          assert(Number.isFinite(dv.getFloat32(off + k * 4, true)), `marble_arena mode=${mode} non-finite STL float`);
        }
      }
      modeSummaries.push(`M${mode}:${r.mesh.vertCount}v/${r.mesh.triCount}t/${stlBuf.byteLength}B`);
    }

    // 2. Settle marble onto floor, then verify keyboard steering mutates position & deterministic hash.
    const runSettled = (keyMask, activeTicks = 14) => {
      new Uint32Array(ex.memory.buffer, ctrlPtr, ctrlElems).fill(0);
      ex.cart_init(ctrlPtr, ctrlElems, statePtr, stateElems, auxPtr, auxElems, uniPtr, uniElems, unit, 2026, 0);
      const epoch = new Uint32Array(ex.memory.buffer, ctrlPtr, ctrlElems)[1];
      for (let t = 0; t < 40; t++) {
        const cc = ex.cart_plan_frame(ctrlPtr, ctrlElems, cmdPtr, cmdElems, statePtr, stateElems, auxPtr, auxElems, uniPtr, uniElems, unit, 0.016, 1.6, 0, 0, 0, 0, meta.p0.def, meta.p1.def, 0, 0) >>> 0;
        assert(cc >= 7, `marble_arena settle t=${t} failed (${cc})`);
        const cmd = new Uint32Array(ex.memory.buffer, cmdPtr, cmdElems);
        ex.cart_retire_fence(ctrlPtr, ctrlElems, epoch, 1, cmd[5]);
      }
      const grounded = new Float32Array(ex.memory.buffer, statePtr, stateElems)[6];
      assert(grounded > 0.5, `marble_arena expected grounded=1 after settle, got ${grounded}`);
      for (let t = 0; t < activeTicks; t++) {
        const cc = ex.cart_plan_frame(ctrlPtr, ctrlElems, cmdPtr, cmdElems, statePtr, stateElems, auxPtr, auxElems, uniPtr, uniElems, unit, 0.016, 1.6, 0, 0, keyMask, 0, meta.p0.def, meta.p1.def, 0, 0) >>> 0;
        assert(cc >= 7, `marble_arena active key=${keyMask} t=${t} failed (${cc})`);
        const cmd = new Uint32Array(ex.memory.buffer, cmdPtr, cmdElems);
        assertValidIndexedMeshCmd(ex, cmd, auxPtr, auxElems, `marble_arena.steer.t${t}`);
        ex.cart_retire_fence(ctrlPtr, ctrlElems, epoch, 1, cmd[5]);
      }
      const st = new Float32Array(ex.memory.buffer, statePtr, stateElems);
      return { x: st[0], y: st[1], z: st[2], vy: st[4], hash: formatHash64(ex, uniPtr, uniElems) };
    };

    const base = runSettled(0, 14);
    const right = runSettled(INPUT_KEY_RIGHT, 14);
    const up = runSettled(INPUT_KEY_UP, 14);
    const jump = runSettled(INPUT_KEY_JUMP, 8);
    const jumpBase = runSettled(0, 8);
    const rightBoost = runSettled(INPUT_KEY_RIGHT | INPUT_KEY_BOOST, 14);

    assert(right.x > base.x + 0.05 && right.hash !== base.hash, `marble_arena INPUT_KEY_RIGHT ineffective: ${base.x} -> ${right.x}`);
    assert(up.z < base.z - 0.05 && up.hash !== base.hash, `marble_arena INPUT_KEY_UP ineffective: ${base.z} -> ${up.z}`);
    assert(jump.y > jumpBase.y + 0.05 && jump.hash !== jumpBase.hash, `marble_arena INPUT_KEY_JUMP ineffective: ${jumpBase.y} -> ${jump.y}`);
    assert(rightBoost.x > right.x + 0.02 && rightBoost.hash !== right.hash, `marble_arena INPUT_KEY_BOOST ineffective: ${right.x} -> ${rightBoost.x}`);

    // 3. Mode 2 (Sky Islands) horizontal side-wall collision bounces instead of clipping into Island 1.
    new Uint32Array(ex.memory.buffer, ctrlPtr, ctrlElems).fill(0);
    ex.cart_init(ctrlPtr, ctrlElems, statePtr, stateElems, auxPtr, auxElems, uniPtr, uniElems, unit, 2026, 0);
    const epWall = new Uint32Array(ex.memory.buffer, ctrlPtr, ctrlElems)[1];
    // Switch to Mode 2 so mode init runs cleanly.
    const cInitM2 = ex.cart_plan_frame(ctrlPtr, ctrlElems, cmdPtr, cmdElems, statePtr, stateElems, auxPtr, auxElems, uniPtr, uniElems, unit, 0.016, 1.6, 0, 0, 0, 2, meta.p0.def, meta.p1.def, 0, 0) >>> 0;
    assert(cInitM2 >= 7, 'marble_arena mode 2 init failed');
    ex.cart_retire_fence(ctrlPtr, ctrlElems, epWall, 1, new Uint32Array(ex.memory.buffer, cmdPtr, cmdElems)[5]);
    const stWall = new Float32Array(ex.memory.buffer, statePtr, stateElems);
    stWall[0] = -0.35; // ST_MX (just east of Island 1 east face x = -0.8)
    stWall[1] = 0.20;  // ST_MY (below top y_top = 0.42, overlapping slab edge)
    stWall[2] = -0.80; // ST_MZ (within z in [-2.5, 0.4])
    stWall[3] = -6.0;  // ST_VX (heading directly west into Island 1)
    stWall[4] = 0.0;   // ST_VY
    stWall[5] = 0.0;   // ST_VZ
    for (let t = 0; t < 4; t++) {
      const cc = ex.cart_plan_frame(ctrlPtr, ctrlElems, cmdPtr, cmdElems, statePtr, stateElems, auxPtr, auxElems, uniPtr, uniElems, unit, 0.016, 1.6, 0, 0, 0, 2, meta.p0.def, meta.p1.def, 0, 0) >>> 0;
      assert(cc >= 7, `marble_arena mode 2 wall tick ${t} failed`);
      ex.cart_retire_fence(ctrlPtr, ctrlElems, epWall, 1, new Uint32Array(ex.memory.buffer, cmdPtr, cmdElems)[5]);
    }
    const postWall = new Float32Array(ex.memory.buffer, statePtr, stateElems);
    assert(postWall[0] >= -0.8 + 0.28 - 0.02, `marble_arena Mode 2 clipped into Island 1: mx=${postWall[0]}`);
    assert(postWall[3] > 0, `marble_arena Mode 2 did not bounce off Island 1: vx=${postWall[3]}`);

    console.log(`OK marble_arena: ${modeSummaries.join(' ')} keys(+X/-Z/+Y/boost) Mode2 wall bounce(mx=${postWall[0].toFixed(2)},vx=${postWall[3].toFixed(2)}) STL valid`);
  } finally {
    ex.blood_free(ctrlPtr, ctrlElems * 4);
    ex.blood_free(cmdPtr, cmdElems * 4);
    ex.blood_free(statePtr, stateElems * 4);
    ex.blood_free(auxPtr, auxElems * 4);
    ex.blood_free(uniPtr, uniElems * 4);
  }
}

function verifyCadKinematics(ex) {
  const { desc } = readMetaAndDesc(ex);
  const ctrlElems = ex.cart_ctrl_len() >>> 0;
  const cmdElems = ex.cart_cmd_capacity() >>> 0;
  const unit = 0;
  const stateElems = desc.stateFloatsCpu;
  const auxElems = desc.auxFloatsCpu;
  const uniElems = desc.uniformFloats;

  const ctrlPtr = ex.blood_alloc(ctrlElems * 4, 16) >>> 0;
  const cmdPtr = ex.blood_alloc(cmdElems * 4, 16) >>> 0;
  const statePtr = ex.blood_alloc(stateElems * 4, 16) >>> 0;
  const auxPtr = ex.blood_alloc(auxElems * 4, 16) >>> 0;
  const uniPtr = ex.blood_alloc(uniElems * 4, 16) >>> 0;

  const stepAndRetire = (mode, p0, p1 = 0) => {
    const cc = ex.cart_plan_frame(ctrlPtr, ctrlElems, cmdPtr, cmdElems, statePtr, stateElems, auxPtr, auxElems, uniPtr, uniElems, unit, 0.016, 1.6, 0, 0, 0, mode, p0, p1, 0, 0) >>> 0;
    assert(cc >= 7, `cad plan_frame mode=${mode} p0=${p0} failed (${cc})`);
    const ctrl = new Uint32Array(ex.memory.buffer, ctrlPtr, ctrlElems);
    const cmd = new Uint32Array(ex.memory.buffer, cmdPtr, cmdElems);
    ex.cart_retire_fence(ctrlPtr, ctrlElems, ctrl[1], 1, cmd[5]);
    const auxF = new Float32Array(ex.memory.buffer, auxPtr, auxElems);
    const maskWords = new Uint32Array(ex.memory.buffer, auxPtr + CAD_MASK_OFFSET * 4, 4);
    const pop = popcount101(maskWords);
    const sem = readSemanticJson(ex, ctrlPtr, ctrlElems, statePtr, stateElems, auxPtr, auxElems, uniPtr, uniElems, 'cad_kinematics');
    return { auxF, pop, sem };
  };

  const loadTemplate = (obj, label) => {
    const f32 = compileCadWorkshopJsonToF32(obj);
    const ptr = ex.blood_alloc(f32.byteLength, 16) >>> 0;
    assert(ptr !== 0, `${label} descriptor alloc failed`);
    try {
      new Float32Array(ex.memory.buffer, ptr, f32.length).set(f32);
      const rc = ex.cart_load_assembly(statePtr, stateElems, ptr, f32.length) >>> 0;
      assert(rc > 0, `${label} cart_load_assembly returned 0`);
      return f32.length;
    } finally {
      ex.blood_free(ptr, f32.byteLength);
    }
  };

  try {
    ex.cart_init(ctrlPtr, ctrlElems, statePtr, stateElems, auxPtr, auxElems, uniPtr, uniElems, unit, 2026, 0);

    const expectedModes = [
      { mode: 0, conflicts: 29, first: 36 },
      { mode: 1, conflicts: 2, first: 0 },
      { mode: 2, conflicts: 11, first: 69 },
    ];
    for (const em of expectedModes) {
      const r = stepAndRetire(em.mode, 0.45, 0);
      assert(r.pop.count === em.conflicts, `cad mode ${em.mode} mask popcount ${r.pop.count} != ${em.conflicts}`);
      assert(r.pop.first === em.first, `cad mode ${em.mode} mask first ${r.pop.first} != ${em.first}`);
      assert(r.sem.conflicts === em.conflicts, `cad mode ${em.mode} semantic conflicts ${r.sem.conflicts} != ${em.conflicts}`);
      assert(r.sem.first_conflict === em.first, `cad mode ${em.mode} semantic first_conflict ${r.sem.first_conflict} != ${em.first}`);
      assert(r.sem.custom_assembly === false, `cad mode ${em.mode} expected custom_assembly=false`);
    }
    console.log('OK cad_kinematics built-in parity: M0=29/101(s=36) M1=2/101(s=0) M2=11/101(s=69) + 101-bit masks');

    const shLen = loadTemplate(CAD_TEMPLATES.slide_hinge, 'slide_hinge');
    for (let s = 0; s <= 100; s += 25) {
      const r = stepAndRetire(0, s / 100, 0);
      for (let i = CAD_CONTACT_ACTIVE; i <= CAD_CUSTOM_ACTIVE; i++) {
        assert(Number.isFinite(r.auxF[i]), `slide_hinge aux[${i}] not finite at s=${s}`);
      }
      assert(r.auxF[CAD_CUSTOM_ACTIVE] > 0.5, 'slide_hinge aux[199] expected 1');
      assert(r.sem.custom_assembly === true, 'slide_hinge semantic custom_assembly expected true');
    }
    console.log(`OK cad_kinematics slide_hinge (${shLen} f32): 101-sample sweep NaN-free, custom_assembly=true`);

    const fbLen = loadTemplate(CAD_TEMPLATES.four_bar_lift, 'four_bar_lift');
    const fbInit = stepAndRetire(0, 0.0, 0);
    assert(fbInit.sem.custom_assembly === true, 'four_bar_lift semantic custom_assembly expected true');
    assert(fbInit.pop.count > 0 && fbInit.pop.first >= 0, `four_bar_lift expected conflicts > 0, got ${fbInit.pop.count}`);
    let maxCerr = 0;
    let sawContact = false;
    for (let s = 0; s <= 100; s++) {
      const r = stepAndRetire(0, s / 100, 0);
      if (r.auxF[CAD_CONSTRAINT_ERR_MM] > maxCerr) maxCerr = r.auxF[CAD_CONSTRAINT_ERR_MM];
      if (r.auxF[CAD_CONTACT_ACTIVE] > 0.5) sawContact = true;
    }
    const rFirst = stepAndRetire(0, fbInit.pop.first / 100, 0);
    assert(rFirst.auxF[CAD_CONTACT_ACTIVE] > 0.5, `four_bar_lift aux[192] expected contact active at s=${fbInit.pop.first}`);
    assert(sawContact || maxCerr > 0, 'four_bar_lift expected SAT clash and/or constraint telemetry');

    // Verify CAD binary .STL exporter on the active four_bar_lift pose.
    const cmdViewCad = new Uint32Array(ex.memory.buffer, cmdPtr, cmdElems);
    const drawIdx = findCmd(cmdViewCad, CMD_DRAW_INSTANCED);
    assert(drawIdx >= 0 && cmdViewCad[drawIdx + 1] === PIPE_RENDER_CAD_RIG, 'four_bar_lift missing PIPE_RENDER_CAD_RIG draw');
    const cadBoxCount = cmdViewCad[drawIdx + 4] >>> 0;
    assert(cadBoxCount >= 4 && cadBoxCount <= 16, `unexpected CAD box count ${cadBoxCount}`);
    const cadStl = buildBinaryStlFromCadBoxes(rFirst.auxF, cadBoxCount);
    assert(cadStl.byteLength === 84 + 50 * cadBoxCount * 12, `CAD STL byteLength mismatch: ${cadStl.byteLength}`);
    const cadHdr = new TextDecoder().decode(new Uint8Array(cadStl, 0, 80)).replace(/\0+$/, '');
    assert(cadHdr === 'Blood Gateway v5 CAD STL export', `CAD STL bad header: "${cadHdr}"`);
    const cadDv = new DataView(cadStl);
    assert(cadDv.getUint32(80, true) === cadBoxCount * 12, 'CAD STL triCount mismatch');
    for (let t = 0; t < cadBoxCount * 12; t++) {
      const off = 84 + t * 50;
      const nx = cadDv.getFloat32(off, true);
      const ny = cadDv.getFloat32(off + 4, true);
      const nz = cadDv.getFloat32(off + 8, true);
      const nlen = Math.hypot(nx, ny, nz);
      assert(Math.abs(nlen - 1.0) < 1e-3, `CAD STL tri ${t} non-unit normal len=${nlen}`);
      for (let k = 3; k < 12; k++) {
        assert(Number.isFinite(cadDv.getFloat32(off + k * 4, true)), `CAD STL tri ${t} non-finite coord`);
      }
    }

    // Verify 25-tick deterministic Replay Proof on custom four_bar_lift assembly.
    const runFourBarReplay = () => {
      new Uint32Array(ex.memory.buffer, ctrlPtr, ctrlElems).fill(0);
      ex.cart_init(ctrlPtr, ctrlElems, statePtr, stateElems, auxPtr, auxElems, uniPtr, uniElems, 0, 2026, 0);
      loadTemplate(CAD_TEMPLATES.four_bar_lift, 'four_bar_lift_replay');
      const ep = new Uint32Array(ex.memory.buffer, ctrlPtr, ctrlElems)[1];
      const hashes = [];
      for (let t = 0; t < 25; t++) {
        const cc = ex.cart_plan_frame(ctrlPtr, ctrlElems, cmdPtr, cmdElems, statePtr, stateElems, auxPtr, auxElems, uniPtr, uniElems, 100, 0.016, 1.6, 0, 0, 0, 0, t / 24, 0, 0, 0) >>> 0;
        assert(cc >= 7, `four_bar_lift replay tick ${t} failed`);
        ex.cart_retire_fence(ctrlPtr, ctrlElems, ep, 1, new Uint32Array(ex.memory.buffer, cmdPtr, cmdElems)[5]);
        hashes.push(formatHash64(ex, uniPtr, uniElems));
      }
      return hashes;
    };
    const fbHashesA = runFourBarReplay();
    const fbHashesB = runFourBarReplay();
    for (let i = 0; i < 25; i++) {
      assert(fbHashesA[i] === fbHashesB[i], `four_bar_lift replay drift @tick ${i}`);
    }
    console.log(`OK cad_kinematics four_bar_lift (${fbLen} f32): conflicts=${fbInit.pop.count}/101 first=${fbInit.pop.first} aux[192]=${rFirst.auxF[CAD_CONTACT_ACTIVE]} max_cerr=${maxCerr.toFixed(2)}mm STL=${cadStl.byteLength}B replay=25/25 bit-exact`);

    assert((ex.cart_load_assembly(statePtr, stateElems, 0, 0) >>> 0) === 0, 'cad revert expected return 0');
    const reverted = stepAndRetire(0, 0.45, 0);
    assert(reverted.sem.custom_assembly === false, 'cad revert expected custom_assembly=false');
    assert(reverted.pop.count === 29 && reverted.pop.first === 36, `cad revert mode 0 mismatch: ${reverted.pop.count}/${reverted.pop.first}`);
    console.log('OK cad_kinematics revert: built-in Mode 0 restored (29/101 s=36, custom_assembly=false)');
  } finally {
    ex.blood_free(ctrlPtr, ctrlElems * 4);
    ex.blood_free(cmdPtr, cmdElems * 4);
    ex.blood_free(statePtr, stateElems * 4);
    ex.blood_free(auxPtr, auxElems * 4);
    ex.blood_free(uniPtr, uniElems * 4);
  }
}

function projectCadContactToParticleXY(cx, cy, cz, yaw, pitch, dist, aspect) {
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const cyaw = Math.cos(yaw), syaw = Math.sin(yaw);
  const camX = dist * cp * syaw;
  const camY = dist * sp + 0.45;
  const camZ = dist * cp * cyaw;
  const fx0 = -camX, fy0 = 0.25 - camY, fz0 = -camZ;
  const fl = Math.hypot(fx0, fy0, fz0) || 1;
  const fx = fx0 / fl, fy = fy0 / fl, fz = fz0 / fl;
  const rx0 = -fz, rz0 = fx;
  const rl = Math.hypot(rx0, rz0) || 1;
  const rx = rx0 / rl, rz = rz0 / rl;
  const ux = -fy * rz;
  const uy = rz * fx - rx * fz;
  const uz = fy * rx;
  const dx = cx - camX, dy = cy - camY, dz = cz - camZ;
  const viewZ = Math.max(0.25, dx * fx + dy * fy + dz * fz);
  const ndcX = (dx * rx + dz * rz) * 1.8 / (viewZ * Math.max(aspect, 0.25));
  const ndcY = (dx * ux + dy * uy + dz * uz) * 1.8 / viewZ;
  return [ndcX * Math.max(aspect, 0.25), ndcY];
}

function verifyFusedPatchbay(path) {
  const bytes = readFileSync(path);
  assert(WebAssembly.validate(bytes), `${path} failed WebAssembly.validate`);
  const mod = new WebAssembly.Module(bytes);
  const imps = WebAssembly.Module.imports(mod);
  assert(imps.length === 0, `${path} expected 0 imports, got ${imps.length}`);
  const expNames = new Set(WebAssembly.Module.exports(mod).map((e) => e.name));
  assert(expNames.has('cad_memory') && expNames.has('part_memory'), `${path} missing cad_memory/part_memory (2 memories required)`);

  const runOnce = () => {
    const inst = new WebAssembly.Instance(mod, {});
    const rawEx = inst.exports;
    const cad = makeVirtualCart(rawEx, 'cad_');
    const part = makeVirtualCart(rawEx, 'part_');
    if (typeof cad.__wasm_call_ctors === 'function') cad.__wasm_call_ctors();
    if (typeof part.__wasm_call_ctors === 'function') part.__wasm_call_ctors();

    const cadMeta = readMetaAndDesc(cad);
    const partMeta = readMetaAndDesc(part);
    assert(cadMeta.desc.kind === 4 && partMeta.desc.kind === 1, 'fused patchbay wrong cartridge kinds');

    const cadCtrlLen = cad.cart_ctrl_len() >>> 0;
    const cadCmdLen = cad.cart_cmd_capacity() >>> 0;
    const cadStateLen = cadMeta.desc.stateFloatsCpu;
    const cadAuxLen = cadMeta.desc.auxFloatsCpu;
    const cadUniLen = cadMeta.desc.uniformFloats;

    const cCtrl = cad.blood_alloc(cadCtrlLen * 4, 16) >>> 0;
    const cCmd = cad.blood_alloc(cadCmdLen * 4, 16) >>> 0;
    const cState = cad.blood_alloc(cadStateLen * 4, 16) >>> 0;
    const cAux = cad.blood_alloc(cadAuxLen * 4, 16) >>> 0;
    const cUni = cad.blood_alloc(cadUniLen * 4, 16) >>> 0;

    const partCtrlLen = part.cart_ctrl_len() >>> 0;
    const partCmdLen = part.cart_cmd_capacity() >>> 0;
    const partUnit = 512;
    const partStateLen = partMeta.desc.stateFloatsCpu;
    const partAuxLen = partMeta.desc.auxFloatsCpu;
    const partUniLen = partMeta.desc.uniformFloats;

    const pCtrl = part.blood_alloc(partCtrlLen * 4, 16) >>> 0;
    const pCmd = part.blood_alloc(partCmdLen * 4, 16) >>> 0;
    const pState = part.blood_alloc(partStateLen * 4, 16) >>> 0;
    const pAux = part.blood_alloc(partAuxLen * 4, 16) >>> 0;
    const pUni = part.blood_alloc(partUniLen * 4, 16) >>> 0;

    try {
      cad.cart_init(cCtrl, cadCtrlLen, cState, cadStateLen, cAux, cadAuxLen, cUni, cadUniLen, 0, 2026, 0);
      part.cart_init(pCtrl, partCtrlLen, pState, partStateLen, pAux, partAuxLen, pUni, partUniLen, partUnit, 2026, 0);

      cad.cart_action(cCtrl, cadCtrlLen, cState, cadStateLen, 0, 0, 0, 1.0, 0.5, 0);
      const cc = cad.cart_plan_frame(cCtrl, cadCtrlLen, cCmd, cadCmdLen, cState, cadStateLen, cAux, cadAuxLen, cUni, cadUniLen, 0, 0.016, 1.6, 0, 0, 0, 0, 0.36, 0, 0, 0) >>> 0;
      assert(cc >= 7, `fused cad plan_frame failed (${cc})`);

      const cadAuxF = new Float32Array(cad.memory.buffer, cAux, cadAuxLen);
      const cadUniF = new Float32Array(cad.memory.buffer, cUni, cadUniLen);
      const contactActive = cadAuxF[CAD_CONTACT_ACTIVE];
      assert(contactActive > 0.5, `fused cad expected contact aux[192] > 0.5 at Snap Worst, got ${contactActive}`);

      const cx = cadAuxF[CAD_CONTACT_X];
      const cy = cadAuxF[CAD_CONTACT_Y];
      const cz = cadAuxF[CAD_CONTACT_Z];
      const pen = cadAuxF[CAD_PENETRATION_MM];
      const [sparkX, sparkY] = projectCadContactToParticleXY(cx, cy, cz, cadUniF[16], cadUniF[17], cadUniF[18], 1.6);

      part.cart_action(pCtrl, partCtrlLen, pState, partStateLen, partUnit, sparkX, sparkY, Math.min(3.5, 1.2 + pen * 0.25), 0.38, 0);
      const pc = part.cart_plan_frame(pCtrl, partCtrlLen, pCmd, partCmdLen, pState, partStateLen, pAux, partAuxLen, pUni, partUniLen, partUnit, 0.016, 1.6, sparkX, sparkY, 0, 0, 0.8, 1.8, 0, 0) >>> 0;
      assert(pc >= 7, `fused part plan_frame failed (${pc})`);

      const cadHash = formatHash64(cad, cUni, cadUniLen);
      const partHash = formatHash64(part, pUni, partUniLen);
      return { cadHash, partHash, contactActive, cx, cy, cz, pen, sparkX, sparkY };
    } finally {
      cad.blood_free(cCtrl, cadCtrlLen * 4);
      cad.blood_free(cCmd, cadCmdLen * 4);
      cad.blood_free(cState, cadStateLen * 4);
      cad.blood_free(cAux, cadAuxLen * 4);
      cad.blood_free(cUni, cadUniLen * 4);
      part.blood_free(pCtrl, partCtrlLen * 4);
      part.blood_free(pCmd, partCmdLen * 4);
      part.blood_free(pState, partStateLen * 4);
      part.blood_free(pAux, partAuxLen * 4);
      part.blood_free(pUni, partUniLen * 4);
    }
  };

  const r1 = runOnce();
  const r2 = runOnce();
  assert(r1.cadHash === r2.cadHash && r1.partHash === r2.partHash, `fused patchbay non-deterministic: ${JSON.stringify(r1)} vs ${JSON.stringify(r2)}`);
  const gz = gzipSync(bytes, { level: 9 }).length;
  const br = brotliCompressSync(bytes, { params: { [zconst.BROTLI_PARAM_QUALITY]: 11 } }).length;
  console.log(`OK cart_patchbay_fused (2 memories): raw=${bytes.length}B gz=${gz}B br11=${br}B contact=(${r1.cx.toFixed(2)},${r1.cy.toFixed(2)},${r1.cz.toFixed(2)}) spark=(${r1.sparkX.toFixed(2)},${r1.sparkY.toFixed(2)}) cad=${r1.cadHash} part=${r1.partHash}`);
}

const carts = [
  { name: 'particles', raw: 'dist/raw/cart_particles.wasm', shaken: 'dist/cart_particles.wasm', specGpu: 'dist/cart_particles_gpu.wasm', extraExports: [] },
  { name: 'sdf_raymarch', raw: 'dist/raw/cart_sdf_raymarch.wasm', shaken: 'dist/cart_sdf_raymarch.wasm', extraExports: [] },
  { name: 'wave_mesh', raw: 'dist/raw/cart_wave_mesh.wasm', shaken: 'dist/cart_wave_mesh.wasm', extraExports: [] },
  { name: 'cad_kinematics', raw: 'dist/raw/cart_cad_kinematics.wasm', shaken: 'dist/cart_cad_kinematics.wasm', extraExports: ['cart_load_assembly'] },
  { name: 'shader_forge', raw: 'dist/raw/cart_shader_forge.wasm', shaken: 'dist/cart_shader_forge.wasm', extraExports: ['cart_shader_wgsl', 'cart_shader_glsl', 'cart_compute_wgsl'] },
  { name: 'marble_arena', raw: 'dist/raw/cart_marble_arena.wasm', shaken: 'dist/cart_marble_arena.wasm', extraExports: [] },
  { name: 'hello_cart', raw: null, shaken: 'examples/hello_cart/hello_cart.wasm', extraExports: ['cart_shader_wgsl', 'cart_shader_glsl'], isExample: true },
];

verifyInputPacket32Codec();

for (const c of carts) {
  const displayName = c.isExample ? `examples/${c.name}` : `cart_${c.name}`;
  const hasRaw = Boolean(c.raw) && existsSync(c.raw);
  const sh = loadCart(c.shaken, true, c.extraExports);
  const sGpu = runScenario(sh.ex, true, `${displayName}.shaken.gpu`);
  const sCpu = runScenario(sh.ex, false, `${displayName}.shaken.cpu`);
  const sCpu2 = runScenario(sh.ex, false, `${displayName}.shaken.cpu2`);
  assert(sCpu.hash === sCpu2.hash, `${displayName} shaken cpu determinism`);
  bytesEqual(sCpu.snapUni, sCpu2.snapUni, `${displayName} shaken cpu uni`);
  bytesEqual(sCpu.snapCmd, sCpu2.snapCmd, `${displayName} shaken cpu cmd`);

  if (hasRaw) {
    const raw = loadCart(c.raw, false, c.extraExports);
    const rGpu = runScenario(raw.ex, true, `${displayName}.raw.gpu`);
    bytesEqual(sGpu.snapCmd, rGpu.snapCmd, `${displayName} gpu cmd`);
    bytesEqual(sGpu.snapUni, rGpu.snapUni, `${displayName} gpu uni`);
    bytesEqual(sGpu.snapCtrl, rGpu.snapCtrl, `${displayName} gpu ctrl`);

    const rCpu = runScenario(raw.ex, false, `${displayName}.raw.cpu`);
    assert(sCpu.hash === rCpu.hash, `${displayName} raw vs shaken cpu hash mismatch`);
    bytesEqual(sCpu.snapUni, rCpu.snapUni, `${displayName} cpu uni`);
    bytesEqual(sCpu.snapCmd, rCpu.snapCmd, `${displayName} cpu cmd`);
    console.log(`OK ${displayName}: id=${sGpu.desc.cartId} kind=${sGpu.desc.kind} raw=${raw.raw}B->${sh.raw}B gz=${sh.gz}B br11=${sh.br}B cpu_hash=${sCpu.hash}`);
  } else {
    if (c.raw) console.log(`INFO raw skipped (not checked in): ${c.raw}`);
    console.log(`OK ${displayName}: id=${sGpu.desc.cartId} kind=${sGpu.desc.kind} shaken=${sh.raw}B gz=${sh.gz}B br11=${sh.br}B cpu_hash=${sCpu.hash}`);
  }

  runReplayProof(sh.ex, displayName);
  runLockstepDualInstanceParity(sh.mod, c.shaken, displayName, c.extraExports);
  runTimeTravelRewindTest(sh.ex, displayName);

  if (c.specGpu) {
    const sp = loadCart(c.specGpu, true, c.extraExports);
    const spGpu = runScenario(sp.ex, true, `${displayName}.spec.gpu`);
    bytesEqual(spGpu.snapCmd, sGpu.snapCmd, `${displayName}_gpu cmd`);
    bytesEqual(spGpu.snapUni, sGpu.snapUni, `${displayName}_gpu uni`);
    bytesEqual(spGpu.snapCtrl, sGpu.snapCtrl, `${displayName}_gpu ctrl`);
    console.log(`OK ${displayName}_gpu (specialized): raw=${sp.raw}B gz=${sp.gz}B br11=${sp.br}B bit-exact GPU parity`);
  }

  if (c.name === 'shader_forge') verifyShaderForge(sh.ex);
  if (c.name === 'cad_kinematics') verifyCadKinematics(sh.ex);
  if (c.name === 'marble_arena') verifyMarbleArena(sh.ex);
  if (c.name === 'hello_cart') verifyHelloCartShaders(sh.ex);
}

verifyFusedPatchbay('dist/cart_patchbay_fused.wasm');

{
  // Particle CPU/GPU struct parity ([x, y, vx, vy, phase, size, hue, energy])
  const pm = loadCart('dist/cart_particles.wasm', true);
  const { desc } = readMetaAndDesc(pm.ex);
  const n = 64;
  const ctrlElems = pm.ex.cart_ctrl_len() >>> 0;
  const cmdElems = pm.ex.cart_cmd_capacity() >>> 0;
  const cPtr = pm.ex.blood_alloc(ctrlElems * 4, 16) >>> 0;
  const mPtr = pm.ex.blood_alloc(cmdElems * 4, 16) >>> 0;
  const sPtr = pm.ex.blood_alloc(desc.stateFloatsCpu * 4, 16) >>> 0;
  const aPtr = pm.ex.blood_alloc(desc.auxFloatsCpu * 4, 16) >>> 0;
  const uPtr = pm.ex.blood_alloc(desc.uniformFloats * 4, 16) >>> 0;
  try {
    pm.ex.cart_init(cPtr, ctrlElems, sPtr, desc.stateFloatsCpu, aPtr, desc.auxFloatsCpu, uPtr, desc.uniformFloats, n, 2026, 0);
    pm.ex.cart_plan_frame(cPtr, ctrlElems, mPtr, cmdElems, sPtr, desc.stateFloatsCpu, aPtr, desc.auxFloatsCpu, uPtr, desc.uniformFloats, n, 0.016, 1.6, 0, 0, 0, 2, 0.25, 1.15, 0, 0);
    const auxF = new Float32Array(pm.ex.memory.buffer, aPtr, n * 8);
    for (let i = 0; i < n; i++) {
      const b = i * 8;
      assert(auxF[b + 5] >= 0.64 && auxF[b + 5] <= 1.61, `particle[${i}] size aux[b+5]=${auxF[b + 5]} out of [0.65,1.6]`);
      assert(auxF[b + 6] >= 0.0 && auxF[b + 6] <= 1.0, `particle[${i}] hue aux[b+6]=${auxF[b + 6]} out of [0,1]`);
      assert(auxF[b + 7] >= 0.0 && auxF[b + 7] <= 1.5, `particle[${i}] energy aux[b+7]=${auxF[b + 7]} out of [0,1.5]`);
    }
  } finally {
    pm.ex.blood_free(cPtr, ctrlElems * 4);
    pm.ex.blood_free(mPtr, cmdElems * 4);
    pm.ex.blood_free(sPtr, desc.stateFloatsCpu * 4);
    pm.ex.blood_free(aPtr, desc.auxFloatsCpu * 4);
    pm.ex.blood_free(uPtr, desc.uniformFloats * 4);
  }
  const hostSrc = readFileSync('web/gateway_v5.js', 'utf8');
  assert(hostSrc.includes('uniform float uMode;'), 'GLSL_PART_VS missing uniform float uMode;');
  for (const name of ['WGSL_WAVE', 'WGSL_CAD', 'GLSL_WAVE_VS', 'GLSL_CAD_VS']) {
    const start = hostSrc.indexOf(`const ${name} =`);
    assert(start >= 0, `missing shader ${name}`);
    const end = hostSrc.indexOf('`;', start);
    const block = hostSrc.slice(start, end);
    assert(block.includes('clipZ, cz'), `${name} missing homogeneous clipZ, cz projection`);
  }
  const WGSL_RESERVED = new Set([
    'target', 'ref', 'self', 'super', 'type', 'using', 'virtual', 'void', 'volatile',
    'sample', 'smooth', 'filter', 'pass', 'patch', 'layout', 'match', 'namespace',
    'new', 'null', 'private', 'public', 'static', 'this', 'union', 'unsafe', 'use',
    'where', 'with', 'yield',
  ]);
  const checkWgslReserved = (label, src) => {
    const clean = src.replace(/\/\/.*$/gm, '');
    for (const m of clean.matchAll(/\b(?:let|var|const|fn|struct)\s+([A-Za-z_]\w*)\b/g)) {
      assert(!WGSL_RESERVED.has(m[1]), `${label} declares WGSL reserved word "${m[1]}"`);
    }
    for (const m of clean.matchAll(/[(,]\s*([A-Za-z_]\w*)\s*:/g)) {
      assert(!WGSL_RESERVED.has(m[1]), `${label} uses WGSL reserved word "${m[1]}" as parameter name`);
    }
  };
  for (const m of hostSrc.matchAll(/const (WGSL_[A-Z0-9_]+)\s*=\s*\/\* wgsl \*\/\s*`([\s\S]*?)`;/g)) {
    checkWgslReserved(m[1], m[2]);
  }
  const forgeMod = loadCart('dist/cart_shader_forge.wasm', true);
  checkWgslReserved('shader_forge_wgsl', readShaderTwoCall(forgeMod.ex, 'cart_shader_wgsl', PIPE_RENDER_CUSTOM_FS, 'shader_forge'));
  checkWgslReserved('shader_forge_compute_wgsl', readShaderTwoCall(forgeMod.ex, 'cart_compute_wgsl', PIPE_CUSTOM_COMPUTE, 'shader_forge'));
  const helloMod = loadCart('examples/hello_cart/hello_cart.wasm', true);
  checkWgslReserved('hello_cart_wgsl', readShaderTwoCall(helloMod.ex, 'cart_shader_wgsl', PIPE_RENDER_CUSTOM_FS, 'hello_cart'));
  console.log('OK particle CPU/GPU struct parity ([phase,size,hue,energy]), homogeneous shader & WGSL reserved-word checks');
}

const seq = ['particles', 'sdf_raymarch', 'wave_mesh', 'cad_kinematics', 'shader_forge', 'marble_arena', 'particles'];
let swaps = 0;
for (const name of seq) {
  const m = loadCart(`dist/cart_${name}.wasm`, true);
  const out = runScenario(m.ex, false, `swap.${name}`);
  assert(out.meta.id === name, `hot-swap meta id mismatch: ${out.meta.id} != ${name}`);
  swaps++;
}
console.log(`OK hot-swap sequence (${seq.join(' -> ')}): ${swaps} cartridges validated cleanly`);
