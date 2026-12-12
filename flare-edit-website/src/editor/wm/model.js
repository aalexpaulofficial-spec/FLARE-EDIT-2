/*
 * FLARE CLEAN 1.0 — inpainting network runner (runs inside the watermark worker).
 *
 * Weights are served by FLARE EDIT itself (/models/flare-clean/, see LICENSES.txt there) and
 * cached on the device after the first download. Nothing is uploaded: the frames never leave
 * this worker.
 *   fast  → flare-clean-1.0-fast.onnx   (MI-GAN, 28 MB, any input size, uint8 in/out)
 *   ultra → flare-clean-1.0-ultra.onnx  (LaMa, 208 MB in 5 parts, 512×512 float in/out)
 * WebGPU is used when the device has it, otherwise WebAssembly on the CPU.
 */
import * as ort from 'onnxruntime-web/webgpu';

let BASE = '/models/flare-clean/';
/** The Windows app doesn't bundle the networks: it downloads them from the website once. */
export function setModelBase(url) {
  if (url) BASE = url;
}
const CACHE = 'flare-clean-1.0';
export const MODEL_FILES = {
  fast: { files: ['flare-clean-1.0-fast.onnx'], bytes: 28079181, label: 'FLARE CLEAN 1.0 · Fast network' },
  ultra: { files: [0, 1, 2, 3, 4].map((i) => `flare-clean-1.0-ultra.onnx.part${i}`), bytes: 208044816, label: 'FLARE CLEAN 1.0 · Ultra network' },
};

let configured = false;
function configure() {
  if (configured) return;
  configured = true;
  const base = new URL('/ort/', self.location.origin).href;
  ort.env.wasm.wasmPaths = { mjs: `${base}ort-wasm-simd-threaded.asyncify.mjs`, wasm: `${base}ort-wasm-simd-threaded.asyncify.wasm` };
  ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 2) : 1;
  ort.env.logLevel = 'error';
}

/** Downloads (or reads from the device cache) the model bytes, reporting progress 0..1. */
async function fetchModel(kind, onProgress) {
  const spec = MODEL_FILES[kind];
  const cache = typeof caches !== 'undefined' ? await caches.open(CACHE).catch(() => null) : null;
  const parts = [];
  let done = 0;
  for (const name of spec.files) {
    const url = new URL(BASE + name, self.location.href).href;
    let res = cache ? await cache.match(url) : null;
    if (!res) {
      const net = await fetch(url);
      if (!net.ok) throw new Error(`The FLARE CLEAN network could not be downloaded (${net.status}). Check your connection and try again.`);
      const reader = net.body.getReader();
      const chunks = [];
      let got = 0;
      for (;;) {
        const { done: end, value } = await reader.read();
        if (end) break;
        chunks.push(value);
        got += value.length;
        onProgress?.((done + got) / spec.bytes);
      }
      const blob = new Blob(chunks);
      if (cache) await cache.put(url, new Response(blob)).catch(() => {});
      res = new Response(blob);
    }
    const buf = new Uint8Array(await res.arrayBuffer());
    done += buf.length;
    onProgress?.(done / spec.bytes);
    parts.push(buf);
  }
  if (parts.length === 1) return parts[0];
  const all = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let o = 0;
  for (const p of parts) all.set(p, o), (o += p.length);
  return all;
}

/** Is a model already on this device (no download needed)? */
export async function modelCached(kind) {
  try {
    const cache = await caches.open(CACHE);
    for (const name of MODEL_FILES[kind].files) if (!(await cache.match(new URL(BASE + name, self.location.href).href))) return false;
    return true;
  } catch {
    return false;
  }
}

const sessions = {};
/** → { session, device: 'webgpu' | 'wasm' } */
export async function loadModel(kind, onProgress) {
  if (sessions[kind]) return sessions[kind];
  configure();
  const bytes = await fetchModel(kind, onProgress);
  let session = null, device = 'wasm';
  if ('gpu' in navigator) {
    try {
      const adapter = await navigator.gpu.requestAdapter();
      if (adapter) {
        session = await ort.InferenceSession.create(bytes, { executionProviders: ['webgpu'], graphOptimizationLevel: 'all' });
        device = 'webgpu';
      }
    } catch (e) {
      console.warn('[FLARE CLEAN] WebGPU unavailable, using the CPU', e?.message);
      session = null;
    }
  }
  if (!session) session = await ort.InferenceSession.create(bytes, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
  return (sessions[kind] = { session, device, kind });
}

export function releaseModels() {
  for (const k of Object.keys(sessions)) {
    sessions[k].session.release?.().catch?.(() => {});
    delete sessions[k];
  }
}

/**
 * Inpaint an RGBA crop (w×h) where hole[i] = 1 marks pixels to synthesise.
 * The crop is scaled so its longest side is ≤ maxSide for the network, and only hole pixels
 * are written back (bilinear upscale). Returns a new RGBA buffer.
 */
export async function inpaint(m, rgba, w, h, hole, maxSide) {
  const out = new Uint8ClampedArray(rgba);
  // Hole pixels are pre-filled smoothly from their surroundings before the network sees them:
  // with many small holes (left over after propagation) the Fast network otherwise passes the
  // original overlay through (tested: 7 dB → 43 dB), and it costs nothing on solid holes.
  rgba = prefill(rgba, w, h, hole);
  if (m.kind === 'ultra') {
    const S = 512;
    const img = new Float32Array(3 * S * S), mk = new Float32Array(S * S);
    const sx = w / S, sy = h / S;
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const fx = (x + 0.5) * sx - 0.5, fy = (y + 0.5) * sy - 0.5;
        const ix = Math.min(w - 1, Math.max(0, Math.round(fx))), iy = Math.min(h - 1, Math.max(0, Math.round(fy)));
        // hole if any covered source pixel nearby is a hole (conservative at downscale)
        const isHole = holeNear(hole, w, h, ix, iy, Math.max(1, Math.ceil(Math.max(sx, sy) / 2)));
        mk[y * S + x] = isHole ? 1 : 0;
        for (let c = 0; c < 3; c++) img[c * S * S + y * S + x] = isHole ? 0 : sample(rgba, w, h, fx, fy, c) / 255;
      }
    }
    const r = await m.session.run({ image: new ort.Tensor('float32', img, [1, 3, S, S]), mask: new ort.Tensor('float32', mk, [1, 1, S, S]) });
    const o = r[m.session.outputNames[0]].data;
    writeBack(out, w, h, hole, (x, y, c) => sampleCHW(o, S, S, (x + 0.5) / sx - 0.5, (y + 0.5) / sy - 0.5, c));
    return out;
  }
  // fast: MI-GAN pipeline, uint8 NCHW, mask 255 = keep, 0 = hole
  // The pipeline crops and resizes around the hole itself, so native pixels go in unless the
  // crop is very large (then in steps of 32 px so nearby sizes share one compiled GPU program).
  const k = Math.min(1, maxSide / Math.max(w, h));
  const W = k === 1 ? w : Math.max(32, Math.round((w * k) / 32) * 32), H = k === 1 ? h : Math.max(32, Math.round((h * k) / 32) * 32);
  const sx = w / W, sy = h / H;
  const img = new Uint8Array(3 * W * H), mk = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const fx = (x + 0.5) * sx - 0.5, fy = (y + 0.5) * sy - 0.5;
      const ix = Math.min(w - 1, Math.max(0, Math.round(fx))), iy = Math.min(h - 1, Math.max(0, Math.round(fy)));
      const isHole = holeNear(hole, w, h, ix, iy, k === 1 ? 0 : Math.max(1, Math.ceil(Math.max(sx, sy) / 2)));
      mk[y * W + x] = isHole ? 0 : 255;
      // The MI-GAN pipeline masks the hole itself and expects the original pixels there
      // (blanking them measurably hurts: 42 → 17-23 dB in tests).
      for (let c = 0; c < 3; c++) img[c * W * H + y * W + x] = sample(rgba, w, h, fx, fy, c);
    }
  }
  const r = await m.session.run({ image: new ort.Tensor('uint8', img, [1, 3, H, W]), mask: new ort.Tensor('uint8', mk, [1, 1, H, W]) });
  const o = r[m.session.outputNames[0]].data;
  writeBack(out, w, h, hole, (x, y, c) => sampleCHW(o, W, H, (x + 0.5) / sx - 0.5, (y + 0.5) / sy - 0.5, c));
  return out;
}

/** Push-pull fill: hole pixels get a smooth estimate from the known pixels around them. */
function prefill(rgba, w, h, hole) {
  let L = { w, h, v: new Float32Array(w * h * 3), m: new Float32Array(w * h) };
  let any = false;
  for (let i = 0; i < w * h; i++) {
    if (hole[i]) any = true;
    L.m[i] = hole[i] ? 0 : 1;
    if (!hole[i]) for (let c = 0; c < 3; c++) L.v[i * 3 + c] = rgba[i * 4 + c];
  }
  if (!any) return rgba;
  const levels = [L];
  while (L.w > 1 || L.h > 1) {
    const W2 = Math.ceil(L.w / 2), H2 = Math.ceil(L.h / 2), v = new Float32Array(W2 * H2 * 3), m = new Float32Array(W2 * H2);
    for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {
      const i = y * L.w + x, j = (y >> 1) * W2 + (x >> 1), a = L.m[i];
      if (!a) continue;
      m[j] += a;
      for (let c = 0; c < 3; c++) v[j * 3 + c] += L.v[i * 3 + c] * a;
    }
    for (let j = 0; j < W2 * H2; j++) {
      if (m[j] > 0) for (let c = 0; c < 3; c++) v[j * 3 + c] /= m[j];
      m[j] = Math.min(1, m[j]);
    }
    L = { w: W2, h: H2, v, m };
    levels.push(L);
  }
  for (let l = levels.length - 2; l >= 0; l--) {
    const A = levels[l], U = levels[l + 1];
    for (let y = 0; y < A.h; y++) for (let x = 0; x < A.w; x++) {
      const i = y * A.w + x, a = A.m[i];
      if (a >= 1) continue;
      const j = (y >> 1) * U.w + (x >> 1);
      for (let c = 0; c < 3; c++) A.v[i * 3 + c] = A.v[i * 3 + c] * a + U.v[j * 3 + c] * (1 - a);
    }
  }
  const res = new Uint8ClampedArray(rgba);
  const v = levels[0].v;
  for (let i = 0; i < w * h; i++) if (hole[i]) for (let c = 0; c < 3; c++) res[i * 4 + c] = v[i * 3 + c];
  return res;
}

function holeNear(hole, w, h, x, y, r) {
  for (let dy = -r; dy <= r; dy++) {
    const yy = y + dy;
    if (yy < 0 || yy >= h) continue;
    for (let dx = -r; dx <= r; dx++) {
      const xx = x + dx;
      if (xx >= 0 && xx < w && hole[yy * w + xx]) return true;
    }
  }
  return false;
}
function sample(rgba, w, h, x, y, c) {
  const x0 = Math.max(0, Math.min(w - 1, Math.floor(x))), y0 = Math.max(0, Math.min(h - 1, Math.floor(y)));
  const x1 = Math.min(w - 1, x0 + 1), y1 = Math.min(h - 1, y0 + 1);
  const fx = Math.max(0, Math.min(1, x - x0)), fy = Math.max(0, Math.min(1, y - y0));
  return (rgba[(y0 * w + x0) * 4 + c] * (1 - fx) + rgba[(y0 * w + x1) * 4 + c] * fx) * (1 - fy) + (rgba[(y1 * w + x0) * 4 + c] * (1 - fx) + rgba[(y1 * w + x1) * 4 + c] * fx) * fy;
}
function sampleCHW(o, W, H, x, y, c) {
  const x0 = Math.max(0, Math.min(W - 1, Math.floor(x))), y0 = Math.max(0, Math.min(H - 1, Math.floor(y)));
  const x1 = Math.min(W - 1, x0 + 1), y1 = Math.min(H - 1, y0 + 1);
  const fx = Math.max(0, Math.min(1, x - x0)), fy = Math.max(0, Math.min(1, y - y0));
  const P = c * W * H;
  return (o[P + y0 * W + x0] * (1 - fx) + o[P + y0 * W + x1] * fx) * (1 - fy) + (o[P + y1 * W + x0] * (1 - fx) + o[P + y1 * W + x1] * fx) * fy;
}
function writeBack(out, w, h, hole, get) {
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (!hole[i]) continue;
    for (let c = 0; c < 3; c++) out[i * 4 + c] = get(x, y, c);
  }
}
