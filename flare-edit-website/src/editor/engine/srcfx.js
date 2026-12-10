/**
 * Source-frame AI & optical tools (Inspector › Video › AI tools):
 *   Lens Correction · AI Object Remover · Relight · AI Face Mosaic · Chroma Key · AI Portrait Cutout
 *
 * Each runs on the clip's own picture (source pixels, before transform / effects / colour), so the
 * preview and the exported video use exactly the same pixels. Settings live on the clip:
 *   clip.lens     = { on, device, profile, res, level }
 *   clip.erase    = { on, applied, strokes: [{ t:'brush'|'erase', size, pts:[[u,v]…] } | { t:'box', r:[u,v,w,h] }] }
 *   clip.relight  = { on, preset, face: { amount, angle, height, soft, color }, amb: { amount, bright, angle, color } }
 *   clip.mosaic   = { on, style, size, faces: 'all'|'picked', pick: [[u,v]…] }
 *   clip.chroma   = { on, color, tolerance, pedestal, spill, feather, thickness, alpha }   (keyframes 'chroma.*')
 *   clip.portrait = { preset, model:'fast'|'hd', mode, color }
 * Models (MediaPipe face detector / segmenters) are hooked in by ai/runtime.js through srcHooks.
 */
import { kfValue } from './keyframes.js';

export const srcHooks = {
  /** (clip, canvas, key) → [{ x, y, w, h }] faces in 0…1 of the frame */
  faces: null,
  /** (clip, canvas, key, model, lo, hi) → alpha mask canvas (any size, stretch to the frame) */
  mask: null,
  /** Load whatever models a project needs (export calls this first). */
  prepare: null,
};

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

/* ------------------------------------------------------------------ */
/* Catalogues (original FLARE EDIT names)                              */
/* ------------------------------------------------------------------ */
export const LENS_DEVICES = [
  { id: 'action5', name: 'Action Cam · Gen 5', k: 1.0 },
  { id: 'action4', name: 'Action Cam · Gen 4', k: 1.06 },
  { id: 'action3', name: 'Action Cam · Gen 3', k: 1.14 },
  { id: 'drone', name: 'Drone Camera', k: 0.72 },
  { id: 'phonewide', name: 'Phone Ultra-Wide', k: 0.62 },
  { id: 'dash', name: 'Dash Cam', k: 1.2 },
  { id: 'cam360', name: '360° Camera (single lens)', k: 1.35 },
  { id: 'custom', name: 'Custom lens', k: 1.0 },
];
export const LENS_PROFILES = [
  { id: 'ultra', name: 'Ultra Wide', k1: 0.34, k2: 0.12 },
  { id: 'wide', name: 'Wide', k1: 0.24, k2: 0.07 },
  { id: 'medium', name: 'Medium', k1: 0.14, k2: 0.03 },
  { id: 'narrow', name: 'Narrow', k1: 0.07, k2: 0.01 },
];
export const LENS_RES = [
  { id: '5k', name: '5.3K', k: 1.04 },
  { id: '4k', name: '4K', k: 1.0 },
  { id: '2.7k', name: '2.7K', k: 0.95 },
  { id: '1080', name: '1080p', k: 0.88 },
  { id: '720', name: '720p', k: 0.8 },
];

export const RELIGHT_PRESETS = [
  { id: 'none', name: 'None' },
  { id: 'soft-key', name: 'Soft Key', face: { amount: 0.45, angle: -35, height: 0.55, soft: 0.7, color: '#fff3e2' } },
  { id: 'side-drama', name: 'Side Drama', face: { amount: 0.85, angle: 0, height: 0.2, soft: 0.35, color: '#ffffff' }, amb: { amount: 0.2, bright: -0.25, angle: 0, color: '#1b2330' } },
  { id: 'top-glow', name: 'Top Glow', face: { amount: 0.55, angle: -90, height: 0.45, soft: 0.6, color: '#fff7ea' } },
  { id: 'golden', name: 'Golden Hour', face: { amount: 0.55, angle: -20, height: 0.35, soft: 0.6, color: '#ffb35c' }, amb: { amount: 0.35, bright: 0.05, angle: -20, color: '#ff9a3c' } },
  { id: 'moon', name: 'Moonlight', face: { amount: 0.5, angle: -150, height: 0.4, soft: 0.55, color: '#9cc4ff' }, amb: { amount: 0.4, bright: -0.2, angle: -150, color: '#3a5ea8' } },
  { id: 'neon-duo', name: 'Neon Duo', face: { amount: 0.7, angle: 0, height: 0.25, soft: 0.45, color: '#ff3dbb' }, amb: { amount: 0.55, bright: -0.1, angle: 180, color: '#2fd8e0' } },
  { id: 'rim', name: 'Back Rim', face: { amount: 0.6, angle: 120, height: -0.25, soft: 0.3, color: '#ffffff' }, amb: { amount: 0.15, bright: -0.15, angle: 120, color: '#20242c' } },
  { id: 'window', name: 'Window Light', face: { amount: 0.5, angle: 25, height: 0.4, soft: 0.8, color: '#eaf4ff' }, amb: { amount: 0.25, bright: 0.08, angle: 25, color: '#cfe3ff' } },
  { id: 'studio', name: 'Studio Bright', face: { amount: 0.3, angle: -60, height: 0.7, soft: 0.85, color: '#ffffff' }, amb: { amount: 0.1, bright: 0.18, angle: -90, color: '#ffffff' } },
  { id: 'club', name: 'Club Lights', face: { amount: 0.6, angle: 45, height: 0.3, soft: 0.5, color: '#8a5cff' }, amb: { amount: 0.6, bright: -0.18, angle: -135, color: '#ff3d6e' } },
  { id: 'campfire', name: 'Campfire', face: { amount: 0.6, angle: 90, height: 0.1, soft: 0.5, color: '#ff7a2b' }, amb: { amount: 0.45, bright: -0.22, angle: 90, color: '#ff5a1a' } },
  { id: 'forest', name: 'Forest Shade', face: { amount: 0.3, angle: -45, height: 0.5, soft: 0.75, color: '#e8ffd8' }, amb: { amount: 0.4, bright: -0.08, angle: -90, color: '#4f9b4a' } },
  { id: 'cyber', name: 'Cyber City', face: { amount: 0.55, angle: -10, height: 0.3, soft: 0.5, color: '#2fd8e0' }, amb: { amount: 0.5, bright: -0.12, angle: 170, color: '#b54dff' } },
];
export const FACE_DEFAULT = { amount: 0, angle: -35, height: 0.5, soft: 0.6, color: '#ffffff' };
export const AMB_DEFAULT = { amount: 0, bright: 0, angle: -90, color: '#ffd9a8' };

export const MOSAIC_STYLES = [
  ['none', 'None'],
  ['particle', 'Particle'],
  ['scribble', 'Scribble'],
  ['pastel', 'Pastel'],
  ['sketch', 'Sketch'],
  ['blur', 'Blur'],
  ['cross', 'Cross'],
  ['ink', 'Ink'],
  ['classic', 'Classic'],
];

export const PORTRAIT_MODELS = [
  ['fast', 'Portrait · Fast', 'Light model for talking heads and close-ups — real-time on most devices.'],
  ['hd', 'Full Body · HD', 'Multi-class model (hair, skin, clothes) — cleaner edges on full-body shots.'],
];
export const CUTOUT_MODES = [
  ['standard', 'Standard'],
  ['hair', 'Hair detail'],
  ['soft', 'Soft edges'],
  ['hard', 'Hard edges'],
];
const MODE_RANGE = { standard: [0.35, 0.65, 1.5], hair: [0.18, 0.55, 1], soft: [0.3, 0.75, 5], hard: [0.48, 0.56, 0] };
export const PORTRAIT_PRESETS = [
  { id: 'none', name: 'None' },
  { id: 'human', name: 'Human', hint: 'Background removed' },
  { id: 'neon', name: 'Neon', hint: 'Colour-cycling neon outline' },
  { id: 'flashing', name: 'Flashing', hint: 'Strobing edge light' },
  { id: 'outline', name: 'Sticker', hint: 'White sticker border' },
  { id: 'glow', name: 'Aura Glow', hint: 'Soft warm aura' },
  { id: 'shadow', name: 'Pop Shadow', hint: 'Offset drop shadow' },
  { id: 'echo', name: 'Echo', hint: 'Colour echo copies' },
  { id: 'spot', name: 'Spotlight', hint: 'Subject lit, background dimmed' },
  { id: 'comic', name: 'Comic Pop', hint: 'Halftone burst background' },
];

/* ------------------------------------------------------------------ */
/* What is active                                                      */
/* ------------------------------------------------------------------ */
const lensOn = (c) => c.lens?.on && (c.lens.level ?? 0.6) > 0.001;
const eraseOn = (c) => c.erase?.on !== false && c.erase?.applied && c.erase.strokes?.some((s) => s.t !== 'erase');
const relightOn = (c) => c.relight?.on !== false && ((c.relight?.face?.amount || 0) > 0.001 || (c.relight?.amb?.amount || 0) > 0.001 || Math.abs(c.relight?.amb?.bright || 0) > 0.001);
const mosaicOn = (c) => c.mosaic?.on !== false && c.mosaic?.style && c.mosaic.style !== 'none';
const chromaOn = (c) => c.chroma?.on && c.chroma.color;
const portraitOn = (c) => c.portrait?.preset && c.portrait.preset !== 'none';
export const needsFaces = (c) => mosaicOn(c) || ((c.relight?.face?.amount || 0) > 0.001 && c.relight?.on !== false);
export const needsMask = (c) => portraitOn(c);
export function hasSrcFx(c) {
  if (!c || c.off?.ai) return false;
  return !!(lensOn(c) || eraseOn(c) || relightOn(c) || mosaicOn(c) || chromaOn(c) || portraitOn(c));
}

/** Chroma value at clip-local time (keyframes 'chroma.<key>'). */
export const CHROMA_DEFAULT = { tolerance: 0.35, pedestal: 0, spill: 0.5, feather: 0.2, thickness: 0 };
export function chromaValue(clip, k, local) {
  return kfValue(clip.keyframes?.[`chroma.${k}`], local, clip.chroma?.[k] ?? CHROMA_DEFAULT[k]);
}

/* ------------------------------------------------------------------ */
/* WebGL passes                                                        */
/* ------------------------------------------------------------------ */
const VS = `#version 300 es
in vec2 p; out vec2 uv;
void main(){ uv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }`;

const HEAD = `#version 300 es
precision highp float;
in vec2 uv; out vec4 o;
uniform sampler2D img; uniform vec2 px;
`;

const FS_LENS =
  HEAD +
  `uniform float k1; uniform float k2; uniform float asp;
float f(float r){ float r2 = r * r; return 1.0 + k1 * r2 + k2 * r2 * r2; }
void main(){
  vec2 p = (uv - 0.5) * 2.0;
  float r = length(p * vec2(asp, 1.0)) / length(vec2(asp, 1.0));
  vec2 q = p * f(r) / f(1.0);
  o = texture(img, q * 0.5 + 0.5);
}`;

const FS_CHROMA =
  HEAD +
  `uniform vec3 key; uniform float tol; uniform float ped; uniform float spill; uniform float feather; uniform float thick; uniform float showAlpha;
vec2 cbcr(vec3 c){ return vec2(-0.168736 * c.r - 0.331264 * c.g + 0.5 * c.b, 0.5 * c.r - 0.418688 * c.g - 0.081312 * c.b); }
float lum(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }
float matte(vec2 t){
  vec3 c = texture(img, t).rgb;
  float d = distance(cbcr(c), cbcr(key)) + abs(lum(c) - lum(key)) * 0.12;
  float t0 = 0.015 + tol * 0.3;
  return smoothstep(t0, t0 + 0.025 + feather * 0.12, d);
}
void main(){
  vec4 src = texture(img, uv);
  float a = matte(uv);
  // Edge thickness: shrink (+) or grow (−) the kept edge; feather: soften it spatially.
  float r = 1.0 + abs(thick) * 5.0 + feather * 3.0;
  float mn = a, mx = a, sum = a;
  for (int i = 0; i < 8; i++) {
    float ang = float(i) * 0.785398;
    float s = matte(uv + vec2(cos(ang), sin(ang)) * px * r);
    mn = min(mn, s); mx = max(mx, s); sum += s;
  }
  a = thick >= 0.0 ? mix(a, mn, clamp(thick, 0.0, 1.0)) : mix(a, mx, clamp(-thick, 0.0, 1.0));
  a = mix(a, sum / 9.0, clamp(feather, 0.0, 1.0));
  a = clamp((a - ped) / max(0.001, 1.0 - ped), 0.0, 1.0);
  a *= src.a;
  // Spill suppression: pull the key colour's tint out of what stays.
  vec3 c = src.rgb;
  vec2 kc = cbcr(key);
  float kl = length(kc);
  if (kl > 0.01 && spill > 0.001) {
    vec2 cc = cbcr(c); vec2 kn = kc / kl;
    float pr = max(0.0, dot(cc, kn));
    cc -= kn * pr * spill * 1.25;
    float y = lum(c);
    c = vec3(y + 1.402 * cc.y, y - 0.344136 * cc.x - 0.714136 * cc.y, y + 1.772 * cc.x);
    c = clamp(c, 0.0, 1.0);
  }
  if (showAlpha > 0.5) { o = vec4(vec3(a), 1.0); return; }
  o = vec4(c * a, a);
}`;

const FS_RELIGHT =
  HEAD +
  `uniform vec4 faces[4]; uniform int nf;
uniform float fAmt; uniform vec3 fDir; uniform float fSoft; uniform vec3 fCol;
uniform float aAmt; uniform float aBright; uniform vec2 aDir; uniform vec3 aCol;
void main(){
  vec4 src = texture(img, uv);
  vec3 c = src.rgb;
  vec2 q = vec2(uv.x, 1.0 - uv.y);
  // Ambient: directional colour wash + overall brightness.
  if (aAmt > 0.001 || abs(aBright) > 0.001) {
    float g = clamp(dot(q - 0.5, aDir) * 1.6 + 0.5, 0.0, 1.0);
    vec3 lit = c * mix(vec3(1.0), aCol * 1.9, 0.85);
    c = mix(c, lit, aAmt * (0.35 + 0.65 * g));
    c *= 1.0 + aBright * (aBright > 0.0 ? 0.9 : 0.75);
  }
  // Facial: light the face as a sphere from the chosen direction.
  for (int i = 0; i < 4; i++) {
    if (i >= nf) break;
    vec4 f = faces[i];
    vec2 d = (q - f.xy) / (f.zw * vec2(0.62, 0.7));
    float r = length(d);
    float w = 1.0 - smoothstep(0.75, 1.15 + fSoft * 0.9, r);
    if (w <= 0.0) continue;
    vec2 dd = d / max(1.0, r);
    vec3 n = normalize(vec3(dd.x, -dd.y, sqrt(max(0.0, 1.0 - dot(dd, dd))) + 0.15));
    float lam = dot(n, fDir);
    float lt = mix(lam, smoothstep(-0.2, 0.9, lam), 1.0 - fSoft) - 0.28;
    vec3 tint = mix(vec3(1.0), fCol * 1.35, 0.75);
    c = mix(c, c * (1.0 + lt * 1.35 * tint) + max(lt, 0.0) * 0.06 * fCol, fAmt * w);
  }
  o = vec4(clamp(c, 0.0, 1.0) * src.a, src.a);
}`;

let G = null;
function gl0() {
  if (G !== null) return G;
  G = false;
  try {
    const cv = document.createElement('canvas');
    const gl = cv.getContext('webgl2', { premultipliedAlpha: true, preserveDrawingBuffer: true, antialias: false });
    if (!gl) return G;
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const tex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    G = { cv, gl, buf, progs: {} };
  } catch (e) {
    console.warn('AI tools (GPU) unavailable:', e);
    G = false;
  }
  return G;
}
function prog(name, fs) {
  const S = gl0();
  if (!S) return null;
  if (S.progs[name]) return S.progs[name];
  const { gl } = S;
  const sh = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  const pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS));
  gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
  const P = { pr, loc: gl.getAttribLocation(pr, 'p'), u: (n) => gl.getUniformLocation(pr, n) };
  S.progs[name] = P;
  return P;
}
/** Run one fragment pass over canvas A (in place). */
function pass(A, name, fs, setU) {
  const S = gl0();
  const P = S && prog(name, fs);
  if (!P) return false;
  const { cv, gl } = S;
  if (cv.width !== A.width || cv.height !== A.height) {
    cv.width = A.width;
    cv.height = A.height;
  }
  gl.viewport(0, 0, A.width, A.height);
  gl.useProgram(P.pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, S.buf);
  gl.enableVertexAttribArray(P.loc);
  gl.vertexAttribPointer(P.loc, 2, gl.FLOAT, false, 0, 0);
  gl.activeTexture(gl.TEXTURE0);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, A);
  gl.uniform1i(P.u('img'), 0);
  gl.uniform2f(P.u('px'), 1 / A.width, 1 / A.height);
  setU(gl, P.u);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  const a = A.getContext('2d');
  a.save();
  a.setTransform(1, 0, 0, 1, 0, 0);
  a.globalCompositeOperation = 'copy';
  a.filter = 'none';
  a.globalAlpha = 1;
  a.drawImage(cv, 0, 0);
  a.restore();
  return true;
}
const hex3 = (h = '#ffffff') => {
  const s = h.replace('#', '');
  return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16) / 255);
};

/* ------------------------------------------------------------------ */
/* Lens correction                                                     */
/* ------------------------------------------------------------------ */
export function lensCoeffs(lens) {
  const dev = LENS_DEVICES.find((d) => d.id === lens.device) || LENS_DEVICES[0];
  const pro = LENS_PROFILES.find((p) => p.id === lens.profile) || LENS_PROFILES[1];
  const res = LENS_RES.find((r) => r.id === lens.res) || LENS_RES[1];
  const k = dev.k * res.k * (lens.level ?? 0.6) * 1.6;
  return [pro.k1 * k, pro.k2 * k];
}
function doLens(A, lens) {
  const [k1, k2] = lensCoeffs(lens);
  pass(A, 'lens', FS_LENS, (gl, u) => {
    gl.uniform1f(u('k1'), k1);
    gl.uniform1f(u('k2'), k2);
    gl.uniform1f(u('asp'), A.width / A.height);
  });
}

/* ------------------------------------------------------------------ */
/* Object remover — painted mask + push-pull inpainting               */
/* ------------------------------------------------------------------ */
/** Rasterise the remover strokes into a mask canvas (white = remove) of size w×h. */
export function drawEraseMask(g, strokes, w, h, color = '#fff') {
  const m = Math.min(w, h);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  for (const s of strokes || []) {
    g.globalCompositeOperation = s.t === 'erase' ? 'destination-out' : 'source-over';
    g.fillStyle = color;
    g.strokeStyle = color;
    if (s.t === 'box') {
      const [x, y, bw, bh] = s.r;
      const r = Math.min(bw * w, bh * h) * 0.18;
      g.beginPath();
      g.roundRect?.(x * w, y * h, bw * w, bh * h, r) ?? g.rect(x * w, y * h, bw * w, bh * h);
      g.fill();
    } else {
      g.lineWidth = Math.max(1, s.size * m);
      g.beginPath();
      s.pts.forEach(([x, y], i) => (i ? g.lineTo(x * w, y * h) : g.moveTo(x * w, y * h)));
      if (s.pts.length === 1) g.lineTo(s.pts[0][0] * w + 0.1, s.pts[0][1] * h);
      g.stroke();
    }
  }
  g.globalCompositeOperation = 'source-over';
}

const eraseCache = new Map(); // clipId -> { key, mask, box }
function eraseMask(clip, w, h) {
  const key = `${w}x${h}|${JSON.stringify(clip.erase.strokes)}`;
  const hit = eraseCache.get(clip.id);
  if (hit && hit.key === key) return hit;
  const mask = hit?.mask || document.createElement('canvas');
  mask.width = w;
  mask.height = h;
  const g = mask.getContext('2d', { willReadFrequently: true });
  g.clearRect(0, 0, w, h);
  drawEraseMask(g, clip.erase.strokes, w, h);
  // bounding box of what's painted
  const d = g.getImageData(0, 0, w, h).data;
  let x0 = w;
  let y0 = h;
  let x1 = -1;
  let y1 = -1;
  const step = Math.max(1, Math.floor(Math.min(w, h) / 360));
  for (let y = 0; y < h; y += step)
    for (let x = 0; x < w; x += step)
      if (d[(y * w + x) * 4 + 3] > 8) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  const box = x1 < 0 ? null : { x0: Math.max(0, x0 - step), y0: Math.max(0, y0 - step), x1: Math.min(w, x1 + step + 1), y1: Math.min(h, y1 + step + 1) };
  const e = { key, mask, box };
  eraseCache.set(clip.id, e);
  return e;
}

let ipA;
let ipM;
/** Fine detail of an RGBA image: pixel − box blur (radius r), per channel. */
function highpass(d, w, h, r) {
  const n = w * h;
  const out = new Float32Array(n * 3);
  const tmp = new Float32Array(n * 3);
  for (let c = 0; c < 3; c++) {
    for (let y = 0; y < h; y++) {
      let acc = 0;
      for (let x = -r; x <= r; x++) acc += d[(y * w + Math.min(w - 1, Math.max(0, x))) * 4 + c];
      for (let x = 0; x < w; x++) {
        tmp[(y * w + x) * 3 + c] = acc / (2 * r + 1);
        acc += d[(y * w + Math.min(w - 1, x + r + 1)) * 4 + c] - d[(y * w + Math.max(0, x - r)) * 4 + c];
      }
    }
    for (let x = 0; x < w; x++) {
      let acc = 0;
      for (let y = -r; y <= r; y++) acc += tmp[(Math.min(h - 1, Math.max(0, y)) * w + x) * 3 + c];
      for (let y = 0; y < h; y++) {
        const i = y * w + x;
        out[i * 3 + c] = d[i * 4 + c] - acc / (2 * r + 1);
        acc += tmp[(Math.min(h - 1, y + r + 1) * w + x) * 3 + c] - tmp[(Math.max(0, y - r) * w + x) * 3 + c];
      }
    }
  }
  return out;
}
/** Fill the masked area from its surroundings (multi-scale push-pull), with matching grain. */
export function inpaint(A, mask, box, memo = {}) {
  if (!box) return;
  const W = A.width;
  const H = A.height;
  const pad = Math.round(Math.max(box.x1 - box.x0, box.y1 - box.y0) * 0.35 + 12);
  const rx = Math.max(0, box.x0 - pad);
  const ry = Math.max(0, box.y0 - pad);
  const rw = Math.min(W, box.x1 + pad) - rx;
  const rh = Math.min(H, box.y1 + pad) - ry;
  if (rw < 2 || rh < 2) return;
  const k = Math.min(1, 200 / Math.max(rw, rh));
  const w = Math.max(2, Math.round(rw * k));
  const h = Math.max(2, Math.round(rh * k));
  ipA ||= document.createElement('canvas');
  ipM ||= document.createElement('canvas');
  ipA.width = w;
  ipA.height = h;
  ipM.width = w;
  ipM.height = h;
  const ga = ipA.getContext('2d', { willReadFrequently: true });
  const gm = ipM.getContext('2d', { willReadFrequently: true });
  ga.drawImage(A, rx, ry, rw, rh, 0, 0, w, h);
  // grow the mask a little so the object's soft edge goes too
  gm.filter = 'blur(1.5px)';
  gm.drawImage(mask, rx, ry, rw, rh, 0, 0, w, h);
  gm.filter = 'none';
  const img = ga.getImageData(0, 0, w, h);
  const md = gm.getImageData(0, 0, w, h).data;
  const n = w * h;
  // level 0
  const levels = [];
  let cw = w;
  let ch = h;
  let C = new Float32Array(n * 3);
  let Wt = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const keep = md[i * 4 + 3] < 10 ? 1 : 0;
    Wt[i] = keep;
    C[i * 3] = img.data[i * 4] * keep;
    C[i * 3 + 1] = img.data[i * 4 + 1] * keep;
    C[i * 3 + 2] = img.data[i * 4 + 2] * keep;
  }
  levels.push({ C, Wt, w: cw, h: ch });
  // pull: premultiplied box-downsample until 1×1
  while (cw > 1 || ch > 1) {
    const nw = Math.max(1, cw >> 1);
    const nh = Math.max(1, ch >> 1);
    const NC = new Float32Array(nw * nh * 3);
    const NW = new Float32Array(nw * nh);
    for (let y = 0; y < nh; y++)
      for (let x = 0; x < nw; x++) {
        let r = 0;
        let g = 0;
        let b = 0;
        let ww = 0;
        for (let dy = 0; dy < 2; dy++)
          for (let dx = 0; dx < 2; dx++) {
            const sx = Math.min(cw - 1, x * 2 + dx);
            const sy = Math.min(ch - 1, y * 2 + dy);
            const j = sy * cw + sx;
            r += C[j * 3];
            g += C[j * 3 + 1];
            b += C[j * 3 + 2];
            ww += Wt[j];
          }
        const o = y * nw + x;
        const f = ww > 0 ? Math.min(1, ww) / ww : 0;
        NC[o * 3] = r * f;
        NC[o * 3 + 1] = g * f;
        NC[o * 3 + 2] = b * f;
        NW[o] = Math.min(1, ww);
      }
    C = NC;
    Wt = NW;
    cw = nw;
    ch = nh;
    levels.push({ C, Wt, w: cw, h: ch });
  }
  // push: fill each level's holes from the (bilinear) coarser level
  for (let L = levels.length - 2; L >= 0; L--) {
    const fine = levels[L];
    const co = levels[L + 1];
    for (let y = 0; y < fine.h; y++)
      for (let x = 0; x < fine.w; x++) {
        const i = y * fine.w + x;
        const a = fine.Wt[i];
        if (a >= 1) continue;
        const fx = Math.min(co.w - 1, Math.max(0, (x + 0.5) / 2 - 0.5));
        const fy = Math.min(co.h - 1, Math.max(0, (y + 0.5) / 2 - 0.5));
        const x0 = Math.floor(fx);
        const y0 = Math.floor(fy);
        const x1 = Math.min(co.w - 1, x0 + 1);
        const y1 = Math.min(co.h - 1, y0 + 1);
        const tx = fx - x0;
        const ty = fy - y0;
        for (let c = 0; c < 3; c++) {
          const v00 = co.C[(y0 * co.w + x0) * 3 + c];
          const v10 = co.C[(y0 * co.w + x1) * 3 + c];
          const v01 = co.C[(y1 * co.w + x0) * 3 + c];
          const v11 = co.C[(y1 * co.w + x1) * 3 + c];
          const v = (v00 * (1 - tx) + v10 * tx) * (1 - ty) + (v01 * (1 - tx) + v11 * tx) * ty;
          fine.C[i * 3 + c] = fine.C[i * 3 + c] + (1 - a) * v; // premultiplied: C already = a·colour
        }
        fine.Wt[i] = 1;
      }
  }
  // Texture: borrow fine detail from the neighbouring area whose colours match best,
  // on top of the smooth fill (fill + (N − blur(N))) — so grass stays grassy, not plastic.
  const F = levels[0].C;
  const hx0 = Math.floor((box.x0 - rx) * k);
  const hy0 = Math.floor((box.y0 - ry) * k);
  const hw = Math.max(1, Math.ceil((box.x1 - box.x0) * k));
  const hh = Math.max(1, Math.ceil((box.y1 - box.y0) * k));
  let mean = [0, 0, 0];
  let hn = 0;
  for (let i = 0; i < n; i++)
    if (md[i * 4 + 3] >= 10) {
      mean[0] += F[i * 3];
      mean[1] += F[i * 3 + 1];
      mean[2] += F[i * 3 + 2];
      hn++;
    }
  mean = mean.map((v) => v / Math.max(1, hn));
  let best = null;
  const gx = Math.round(hw + 3);
  const gy = Math.round(hh + 3);
  // The texture source is chosen once per selection (then reused every frame).
  const cands = memo.off ? [memo.off] : [[-gx, 0], [gx, 0], [0, gy], [0, -gy], [-gx, gy], [gx, gy]];
  for (const [dx, dy] of cands) {
    const fx = dx / k;
    const fy = dy / k;
    if (box.x0 + fx < 0 || box.x1 + fx > W || box.y0 + fy < 0 || box.y1 + fy > H) continue;
    const cand = document.createElement('canvas');
    cand.width = w;
    cand.height = h;
    const gc = cand.getContext('2d', { willReadFrequently: true });
    gc.drawImage(A, rx + fx, ry + fy, rw, rh, 0, 0, w, h);
    const nd = gc.getImageData(0, 0, w, h).data;
    let m0 = 0;
    let m1 = 0;
    let m2 = 0;
    let c = 0;
    for (let y = hy0; y < Math.min(h, hy0 + hh); y++)
      for (let x = hx0; x < Math.min(w, hx0 + hw); x++) {
        const i = (y * w + x) * 4;
        m0 += nd[i];
        m1 += nd[i + 1];
        m2 += nd[i + 2];
        c++;
      }
    if (!c) continue;
    const score = Math.abs(m0 / c - mean[0]) + Math.abs(m1 / c - mean[1]) + Math.abs(m2 / c - mean[2]);
    if (!best || score < best.score) best = { score, nd, off: [dx, dy] };
  }
  if (best) memo.off = best.off;
  const detail = best ? highpass(best.nd, w, h, Math.max(2, Math.round(Math.min(hw, hh) / 5))) : null;
  for (let i = 0; i < n; i++) {
    const hole = md[i * 4 + 3] >= 10;
    const d0 = hole && detail ? detail[i * 3] : 0;
    const d1 = hole && detail ? detail[i * 3 + 1] : 0;
    const d2 = hole && detail ? detail[i * 3 + 2] : 0;
    img.data[i * 4] = clamp(F[i * 3] + d0, 0, 255);
    img.data[i * 4 + 1] = clamp(F[i * 3 + 1] + d1, 0, 255);
    img.data[i * 4 + 2] = clamp(F[i * 3 + 2] + d2, 0, 255);
    img.data[i * 4 + 3] = 255;
  }
  ga.putImageData(img, 0, 0);
  // composite the fill back through a feathered mask
  const T = document.createElement('canvas');
  T.width = rw;
  T.height = rh;
  const gt = T.getContext('2d');
  gt.imageSmoothingQuality = 'high';
  gt.drawImage(ipA, 0, 0, rw, rh);
  gt.globalCompositeOperation = 'destination-in';
  gt.filter = `blur(${Math.max(1.5, Math.min(rw, rh) * 0.012)}px)`;
  gt.drawImage(mask, rx, ry, rw, rh, 0, 0, rw, rh);
  gt.drawImage(mask, rx, ry, rw, rh, 0, 0, rw, rh);
  gt.filter = 'none';
  const a = A.getContext('2d');
  a.drawImage(T, rx, ry);
}

/* ------------------------------------------------------------------ */
/* Face mosaic                                                         */
/* ------------------------------------------------------------------ */
let fmT;
let fmS;
function mosaicFace(A, f, style, size, seed) {
  const W = A.width;
  const H = A.height;
  const cx = f.x * W;
  const cy = f.y * H;
  const rw = f.w * W * 0.72 * (0.9 + size * 0.5);
  const rh = f.h * H * 0.85 * (0.9 + size * 0.5);
  const x0 = Math.max(0, Math.floor(cx - rw));
  const y0 = Math.max(0, Math.floor(cy - rh));
  const w = Math.min(W, Math.ceil(cx + rw)) - x0;
  const h = Math.min(H, Math.ceil(cy + rh)) - y0;
  if (w < 4 || h < 4) return;
  fmT ||= document.createElement('canvas');
  fmS ||= document.createElement('canvas');
  fmT.width = w;
  fmT.height = h;
  const g = fmT.getContext('2d');
  const cells = Math.round(7 + (1 - size) * 9);
  const cellW = w / cells;
  const small = (n) => {
    fmS.width = n;
    fmS.height = Math.max(1, Math.round((n * h) / w));
    const gs = fmS.getContext('2d', { willReadFrequently: true });
    gs.drawImage(A, x0, y0, w, h, 0, 0, fmS.width, fmS.height);
    return gs.getImageData(0, 0, fmS.width, fmS.height);
  };
  let s = (seed * 7919 + 17) % 233280 || 1;
  const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280;
  g.save();
  switch (style) {
    case 'blur':
      g.filter = `blur(${Math.max(6, w * (0.06 + size * 0.06))}px)`;
      g.drawImage(A, x0 - 20, y0 - 20, w + 40, h + 40, -20, -20, w + 40, h + 40);
      break;
    case 'classic': {
      small(cells);
      g.imageSmoothingEnabled = false;
      g.drawImage(fmS, 0, 0, w, h);
      break;
    }
    case 'particle': {
      const d = small(cells * 2);
      g.fillStyle = '#101014';
      g.fillRect(0, 0, w, h);
      const cs = w / fmS.width;
      for (let y = 0; y < fmS.height; y++)
        for (let x = 0; x < fmS.width; x++) {
          const i = (y * fmS.width + x) * 4;
          g.fillStyle = `rgb(${d.data[i]},${d.data[i + 1]},${d.data[i + 2]})`;
          g.beginPath();
          g.arc((x + 0.5) * cs + (rnd() - 0.5) * cs * 0.3, (y + 0.5) * cs + (rnd() - 0.5) * cs * 0.3, cs * (0.32 + rnd() * 0.22), 0, Math.PI * 2);
          g.fill();
        }
      break;
    }
    case 'cross': {
      const d = small(cells * 2);
      const cs = w / fmS.width;
      g.fillStyle = '#f2ead8';
      g.fillRect(0, 0, w, h);
      g.lineWidth = Math.max(1, cs * 0.22);
      g.lineCap = 'round';
      for (let y = 0; y < fmS.height; y++)
        for (let x = 0; x < fmS.width; x++) {
          const i = (y * fmS.width + x) * 4;
          g.strokeStyle = `rgb(${d.data[i]},${d.data[i + 1]},${d.data[i + 2]})`;
          const px = x * cs;
          const py = y * cs;
          g.beginPath();
          g.moveTo(px + cs * 0.15, py + cs * 0.15);
          g.lineTo(px + cs * 0.85, py + cs * 0.85);
          g.moveTo(px + cs * 0.85, py + cs * 0.15);
          g.lineTo(px + cs * 0.15, py + cs * 0.85);
          g.stroke();
        }
      break;
    }
    case 'scribble': {
      const d = small(cells);
      g.filter = 'blur(6px)';
      g.drawImage(fmS, 0, 0, w, h);
      g.filter = 'none';
      g.lineCap = 'round';
      const cs = w / fmS.width;
      for (let k = 0; k < cells * cells * 2.2; k++) {
        const x = rnd() * fmS.width;
        const y = rnd() * fmS.height;
        const i = (Math.min(fmS.height - 1, y | 0) * fmS.width + Math.min(fmS.width - 1, x | 0)) * 4;
        g.strokeStyle = `rgba(${d.data[i] * 0.8},${d.data[i + 1] * 0.8},${d.data[i + 2] * 0.8},0.9)`;
        g.lineWidth = Math.max(1.2, cs * 0.16);
        g.beginPath();
        let px = x * cs;
        let py = y * cs;
        g.moveTo(px, py);
        for (let j = 0; j < 4; j++) {
          px += (rnd() - 0.5) * cs * 2.2;
          py += (rnd() - 0.5) * cs * 2.2;
          g.quadraticCurveTo(px + (rnd() - 0.5) * cs, py + (rnd() - 0.5) * cs, px, py);
        }
        g.stroke();
      }
      break;
    }
    case 'pastel': {
      small(Math.max(4, cells - 2));
      g.filter = `blur(${Math.max(4, w * 0.05)}px) saturate(1.5) brightness(1.18)`;
      g.drawImage(fmS, 0, 0, w, h);
      g.filter = 'none';
      g.globalCompositeOperation = 'soft-light';
      g.fillStyle = 'rgba(255,214,236,0.55)';
      g.fillRect(0, 0, w, h);
      break;
    }
    case 'sketch': {
      // Pencil sketch: grey · colour-dodge with its blurred negative, then heavy simplification.
      g.filter = `grayscale(1) blur(${Math.max(2, w * 0.025)}px)`;
      g.drawImage(A, x0, y0, w, h, 0, 0, w, h);
      g.filter = `grayscale(1) invert(1) blur(${Math.max(3, w * 0.05)}px)`;
      g.globalCompositeOperation = 'color-dodge';
      g.drawImage(A, x0, y0, w, h, 0, 0, w, h);
      g.globalCompositeOperation = 'multiply';
      g.filter = 'none';
      g.fillStyle = 'rgba(235,228,214,1)';
      g.fillRect(0, 0, w, h);
      break;
    }
    case 'ink': {
      small(Math.max(5, cells));
      g.filter = `grayscale(1) contrast(5) brightness(1.1) blur(${Math.max(2, w * 0.03)}px)`;
      g.drawImage(fmS, 0, 0, w, h);
      g.filter = 'none';
      g.globalCompositeOperation = 'multiply';
      g.fillStyle = '#2a3d6e';
      g.globalAlpha = 0.55;
      g.fillRect(0, 0, w, h);
      break;
    }
    default:
      break;
  }
  g.restore();
  // soft oval
  g.save();
  g.globalCompositeOperation = 'destination-in';
  const rg = g.createRadialGradient(0, 0, 0, 0, 0, 1);
  rg.addColorStop(0, 'rgba(0,0,0,1)');
  rg.addColorStop(0.82, 'rgba(0,0,0,1)');
  rg.addColorStop(1, 'rgba(0,0,0,0)');
  g.translate(cx - x0, cy - y0);
  g.scale(rw, rh);
  g.fillStyle = rg;
  g.fillRect(-1, -1, 2, 2);
  g.restore();
  A.getContext('2d').drawImage(fmT, x0, y0);
}

/** Faces a mosaic should cover: all, or only the ones nearest each picked point (tracked). */
const pickTrack = new Map(); // clipId -> { pts:[[u,v]], key }
function pickFaces(clip, faces, key) {
  if (clip.mosaic?.faces !== 'picked') return faces;
  const pick = clip.mosaic.pick;
  if (!pick?.length) return [];
  let st = pickTrack.get(clip.id);
  const sig = JSON.stringify(pick);
  if (!st || st.sig !== sig || Math.abs(key - st.key) > 0.6) st = { sig, pts: pick.map((p) => [...p]), key };
  const out = [];
  st.pts.forEach((p) => {
    let best = null;
    let bd = Infinity;
    for (const f of faces) {
      const d = Math.hypot(f.x - p[0], f.y - p[1]);
      if (d < bd) {
        bd = d;
        best = f;
      }
    }
    if (best && bd < Math.max(0.25, best.w * 2.5)) {
      p[0] = best.x;
      p[1] = best.y;
      if (!out.includes(best)) out.push(best);
    }
  });
  st.key = key;
  pickTrack.set(clip.id, st);
  return out;
}

/* ------------------------------------------------------------------ */
/* Portrait cutout                                                     */
/* ------------------------------------------------------------------ */
let pcS;
function silhouette(mask, w, h, color, grow = 0) {
  pcS ||= document.createElement('canvas');
  pcS.width = w;
  pcS.height = h;
  const g = pcS.getContext('2d');
  g.clearRect(0, 0, w, h);
  g.imageSmoothingQuality = 'high';
  if (grow > 0) {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      g.drawImage(mask, Math.cos(a) * grow, Math.sin(a) * grow, w, h);
    }
  }
  g.drawImage(mask, 0, 0, w, h);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = color;
  g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'source-over';
  return pcS;
}
function renderPortrait(A, mask, P, local, e) {
  const W = A.width;
  const H = A.height;
  const u = Math.min(W, H) / 540;
  // person only
  const pcP = (e.P ||= document.createElement('canvas'));
  pcP.width = W;
  pcP.height = H;
  const gp = pcP.getContext('2d');
  gp.clearRect(0, 0, W, H);
  gp.drawImage(A, 0, 0);
  gp.globalCompositeOperation = 'destination-in';
  gp.imageSmoothingQuality = 'high';
  gp.drawImage(mask, 0, 0, W, H);
  gp.globalCompositeOperation = 'source-over';
  const preset = P.preset;
  if (preset === 'human') return pcP;
  const pcO = (e.O ||= document.createElement('canvas'));
  pcO.width = W;
  pcO.height = H;
  const o = pcO.getContext('2d');
  o.clearRect(0, 0, W, H);
  const col = P.color || null;
  if (preset === 'comic') {
    o.fillStyle = col || '#ffd23f';
    o.fillRect(0, 0, W, H);
    o.save();
    o.translate(W / 2, H / 2);
    o.fillStyle = '#ff4d6d';
    for (let i = 0; i < 18; i++) {
      o.rotate((Math.PI * 2) / 18);
      o.beginPath();
      o.moveTo(0, 0);
      o.lineTo(Math.max(W, H), -Math.max(W, H) * 0.09);
      o.lineTo(Math.max(W, H), Math.max(W, H) * 0.09);
      o.closePath();
      o.globalAlpha = 0.35;
      o.fill();
    }
    o.restore();
    o.fillStyle = 'rgba(0,0,0,0.18)';
    const st = 14 * u;
    for (let y = 0; y < H; y += st) for (let x = ((y / st) % 2) * st * 0.5; x < W; x += st) (o.beginPath(), o.arc(x, y, st * 0.22, 0, 7), o.fill());
    o.drawImage(silhouette(mask, W, H, '#111', 5 * u), 0, 0);
    o.drawImage(pcP, 0, 0);
    return pcO;
  }
  // everything else keeps the original background
  if (preset === 'spot') {
    o.filter = 'brightness(0.35) saturate(0.6) blur(2px)';
    o.drawImage(A, 0, 0);
    o.filter = 'none';
    o.drawImage(silhouette(mask, W, H, 'rgba(255,240,210,0.55)', 0), 0, 0); // light spill
    o.filter = `blur(${18 * u}px)`;
    o.drawImage(silhouette(mask, W, H, 'rgba(255,236,200,0.6)', 6 * u), 0, 0);
    o.filter = 'none';
    o.drawImage(pcP, 0, 0);
    return pcO;
  }
  o.drawImage(A, 0, 0);
  if (preset === 'neon') {
    const hue = (local * 90) % 360;
    const c = col || `hsl(${hue},100%,60%)`;
    const ring = silhouette(mask, W, H, c, 5 * u);
    o.filter = `blur(${10 * u}px)`;
    o.drawImage(ring, 0, 0);
    o.drawImage(ring, 0, 0);
    o.filter = 'none';
    o.drawImage(ring, 0, 0);
    o.drawImage(silhouette(mask, W, H, '#fff', 1.6 * u), 0, 0);
  } else if (preset === 'flashing') {
    const beat = (local * 4) % 1;
    const on = beat < 0.45 ? 1 - beat / 0.45 : 0;
    if (on > 0.02) {
      const ring = silhouette(mask, W, H, col || '#ffffff', (4 + on * 6) * u);
      o.globalAlpha = on;
      o.filter = `blur(${(8 + on * 14) * u}px)`;
      o.drawImage(ring, 0, 0);
      o.filter = 'none';
      o.drawImage(ring, 0, 0);
      o.globalAlpha = 1;
    }
  } else if (preset === 'outline') {
    o.filter = `drop-shadow(0 ${4 * u}px ${6 * u}px rgba(0,0,0,0.45))`;
    o.drawImage(silhouette(mask, W, H, col || '#ffffff', 7 * u), 0, 0);
    o.filter = 'none';
  } else if (preset === 'glow') {
    const ring = silhouette(mask, W, H, col || '#ffc46b', 10 * u);
    o.filter = `blur(${26 * u}px)`;
    o.drawImage(ring, 0, 0);
    o.drawImage(ring, 0, 0);
    o.filter = 'none';
  } else if (preset === 'shadow') {
    o.filter = `blur(${6 * u}px)`;
    o.globalAlpha = 0.65;
    o.drawImage(silhouette(mask, W, H, col || '#000000', 0), 22 * u, 16 * u);
    o.globalAlpha = 1;
    o.filter = 'none';
  } else if (preset === 'echo') {
    const cols = col ? [col, col, col] : ['#ff3dbb', '#2fd8e0', '#f6e63a'];
    const sway = Math.sin(local * 3) * 6 * u;
    cols.forEach((c, i) => {
      o.globalAlpha = 0.55 - i * 0.12;
      o.drawImage(silhouette(mask, W, H, c, 0), (i + 1) * (14 * u + sway), -(i + 1) * 3 * u);
    });
    o.globalAlpha = 1;
  }
  o.drawImage(pcP, 0, 0);
  return pcO;
}

/* ------------------------------------------------------------------ */
/* Pipeline                                                            */
/* ------------------------------------------------------------------ */
let loadingFaces = false;
let loadingRuntime = false;
/** The AI runtime (and its models) load on first use; the frame redraws once they're ready. */
function ensureModels(clip) {
  if (needsFaces(clip) && !srcHooks.faces && !loadingFaces) {
    loadingFaces = true;
    import('../ai/runtime.js').then((m) => m.loadFaceDetector()).catch((e) => console.warn('Face model failed to load', e)).finally(() => (loadingFaces = false));
  }
  if (needsMask(clip) && !srcHooks.mask && !loadingRuntime) {
    loadingRuntime = true;
    import('../ai/runtime.js').finally(() => (loadingRuntime = false));
  }
}
const work = new Map(); // clipId -> { A, key }
/**
 * Process one source frame → a canvas (same aspect as the source, maybe smaller).
 * `t` = media time used to key caches (video currentTime), `local` = clip-local time.
 */
export function processSource(clip, src, sw, sh, t, local, offline) {
  const cap = offline ? 10240 : 1920; // export / snapshot: full source detail up to 10K
  const k = Math.min(1, cap / Math.max(sw, sh));
  const W = Math.max(2, Math.round(sw * k));
  const H = Math.max(2, Math.round(sh * k));
  const chroma = chromaOn(clip)
    ? { color: clip.chroma.color, alpha: !!clip.chroma.alpha, ...Object.fromEntries(Object.keys(CHROMA_DEFAULT).map((n) => [n, chromaValue(clip, n, local)])) }
    : null;
  const sig = JSON.stringify([t, W, H, lensOn(clip) && clip.lens, eraseOn(clip) && clip.erase, relightOn(clip) && clip.relight, mosaicOn(clip) && clip.mosaic, chroma, portraitOn(clip) && clip.portrait, portraitOn(clip) && clip.portrait.preset !== 'human' ? Math.round(local * 30) : 0]);
  let e = work.get(clip.id);
  if (e && e.sig === sig && e.out) return e.out;
  e ||= { A: document.createElement('canvas') };
  const A = e.A;
  if (A.width !== W || A.height !== H) {
    A.width = W;
    A.height = H;
  }
  const a = A.getContext('2d', { willReadFrequently: false });
  a.setTransform(1, 0, 0, 1, 0, 0);
  a.globalCompositeOperation = 'copy';
  a.drawImage(src, 0, 0, sw, sh, 0, 0, W, H);
  a.globalCompositeOperation = 'source-over';
  let pending = false;
  ensureModels(clip);
  try {
    if (lensOn(clip)) doLens(A, clip.lens);
    if (eraseOn(clip)) {
      const m = eraseMask(clip, W, H);
      inpaint(A, m.mask, m.box, m);
    }
    let faces = null;
    if (needsFaces(clip)) {
      faces = srcHooks.faces ? srcHooks.faces(clip, A, t) : null;
      if (!faces) pending = true;
    }
    if (relightOn(clip)) {
      const R = clip.relight;
      const F = { ...FACE_DEFAULT, ...(R.face || {}) };
      const M = { ...AMB_DEFAULT, ...(R.amb || {}) };
      const fl = (faces || []).slice(0, 4);
      const ang = (F.angle * Math.PI) / 180;
      const lz = clamp(F.height, -0.6, 1);
      const dir = [Math.cos(ang), -Math.sin(ang), lz];
      const dl = Math.hypot(...dir) || 1;
      const aa = (M.angle * Math.PI) / 180;
      pass(A, 'relight', FS_RELIGHT, (gl, u) => {
        const arr = new Float32Array(16);
        fl.forEach((f, i) => arr.set([f.x, f.y, f.w, f.h], i * 4));
        gl.uniform4fv(u('faces'), arr);
        gl.uniform1i(u('nf'), fl.length);
        gl.uniform1f(u('fAmt'), F.amount);
        gl.uniform3f(u('fDir'), dir[0] / dl, dir[1] / dl, dir[2] / dl);
        gl.uniform1f(u('fSoft'), clamp(F.soft));
        gl.uniform3f(u('fCol'), ...hex3(F.color));
        gl.uniform1f(u('aAmt'), M.amount);
        gl.uniform1f(u('aBright'), M.bright || 0);
        gl.uniform2f(u('aDir'), Math.cos(aa), Math.sin(aa));
        gl.uniform3f(u('aCol'), ...hex3(M.color));
      });
    }
    if (mosaicOn(clip) && faces?.length) {
      const list = pickFaces(clip, faces, t);
      list.forEach((f, i) => mosaicFace(A, f, clip.mosaic.style, clip.mosaic.size ?? 0.5, Math.floor(t * 8) + i * 31));
    }
    if (chroma) {
      pass(A, 'chroma', FS_CHROMA, (gl, u) => {
        gl.uniform3f(u('key'), ...hex3(chroma.color));
        gl.uniform1f(u('tol'), chroma.tolerance);
        gl.uniform1f(u('ped'), chroma.pedestal);
        gl.uniform1f(u('spill'), chroma.spill);
        gl.uniform1f(u('feather'), chroma.feather);
        gl.uniform1f(u('thick'), chroma.thickness);
        gl.uniform1f(u('showAlpha'), chroma.alpha ? 1 : 0);
      });
    }
    e.out = A;
    if (portraitOn(clip)) {
      const [lo, hi, blur] = MODE_RANGE[clip.portrait.mode] || MODE_RANGE.standard;
      const mask = srcHooks.mask ? srcHooks.mask(clip, A, t, clip.portrait.model || 'fast', lo, hi, blur) : null;
      if (mask) e.out = renderPortrait(A, mask, clip.portrait, local, e);
      else pending = true;
    }
  } catch (err) {
    console.warn('AI tools failed on this frame', err);
  }
  // Models still loading → don't cache, so the next frame tries again.
  e.sig = pending ? null : sig;
  work.set(clip.id, e);
  return e.out;
}

/** Forget cached frames for a clip (after settings change outside the render path). */
export function dropSrcCache(clipId) {
  work.delete(clipId);
  eraseCache.delete(clipId);
  pickTrack.delete(clipId);
}
