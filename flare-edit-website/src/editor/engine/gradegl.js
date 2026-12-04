/**
 * Advanced colour grading — HSL · Curves · Color Wheels · HDR (Inspector › Color modes).
 *
 * One WebGL pass over the clip's layer canvas, run by the renderer after the clip is drawn,
 * so the live preview and the export use the same pixels. Settings live in clip.grade:
 *   hsl:    { red: [hue, sat, lum], orange, yellow, green, aqua, blue, purple, magenta }   (−1…1)
 *   curves: { m, r, g, b: [[x, y], …] }  control points 0…1 (master, then per channel)
 *   wheels: { shadows, midtones, highlights, global: [x, y, lum] }  x/y inside the unit disc
 *   hdr:    { exposure, tonemap, highlights, shadows, detail, vibrance }   (−1…1, tonemap 0…1)
 */

export const HSL_BANDS = [
  ['red', 'Red', 0, '#ff3b3b'],
  ['orange', 'Orange', 30, '#ff9a2b'],
  ['yellow', 'Yellow', 60, '#f6e63a'],
  ['green', 'Green', 120, '#3ddc5a'],
  ['aqua', 'Aqua', 180, '#2fd8e0'],
  ['blue', 'Blue', 225, '#3d6bff'],
  ['purple', 'Purple', 270, '#a54dff'],
  ['magenta', 'Magenta', 315, '#ff3dbb'],
];
export const WHEELS = [
  ['shadows', 'Shadows'],
  ['midtones', 'Midtones'],
  ['highlights', 'Highlights'],
  ['global', 'Global'],
];
export const HDR_ROWS = [
  ['exposure', 'Exposure', -1, 1],
  ['tonemap', 'Tone Mapping', 0, 1],
  ['highlights', 'Highlight Recovery', -1, 1],
  ['shadows', 'Shadow Detail', -1, 1],
  ['detail', 'Local Contrast', -1, 1],
  ['vibrance', 'Vibrance', -1, 1],
];

const near0 = (v) => Math.abs(v || 0) < 1e-4;
const isLine = (pts) => !pts || pts.length < 2 || pts.every(([x, y]) => Math.abs(x - y) < 1e-3);

/** Does this clip use any of the advanced modes (so the GL pass must run)? */
export function hasGrade(g) {
  if (!g || g.off) return false;
  if (g.hsl && Object.values(g.hsl).some((v) => v && v.some((x) => !near0(x)))) return true;
  if (g.curves && ['m', 'r', 'g', 'b'].some((k) => !isLine(g.curves[k]))) return true;
  if (g.wheels && Object.values(g.wheels).some((v) => v && v.some((x) => !near0(x)))) return true;
  if (g.hdr && Object.values(g.hdr).some((x) => !near0(x))) return true;
  return false;
}

/** Monotone cubic (Fritsch–Carlson) through the points → 256-entry table 0…1. */
export function curveTable(pts) {
  const p = (pts && pts.length >= 2 ? pts : [[0, 0], [1, 1]]).slice().sort((a, b) => a[0] - b[0]);
  const n = p.length;
  const xs = p.map((q) => q[0]);
  const ys = p.map((q) => q[1]);
  const d = [];
  const m = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i] || 1e-6));
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) {
      m[i] = m[i + 1] = 0;
      continue;
    }
    const a = m[i] / d[i];
    const b = m[i + 1] / d[i];
    const s = a * a + b * b;
    if (s > 9) {
      const t = 3 / Math.sqrt(s);
      m[i] = t * a * d[i];
      m[i + 1] = t * b * d[i];
    }
  }
  const out = new Float32Array(256);
  for (let k = 0; k < 256; k++) {
    const x = k / 255;
    let i = 0;
    while (i < n - 2 && x > xs[i + 1]) i++;
    if (x <= xs[0]) out[k] = ys[0];
    else if (x >= xs[n - 1]) out[k] = ys[n - 1];
    else {
      const h = xs[i + 1] - xs[i] || 1e-6;
      const t = (x - xs[i]) / h;
      const t2 = t * t;
      const t3 = t2 * t;
      out[k] = (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
    }
    out[k] = Math.max(0, Math.min(1, out[k]));
  }
  return out;
}

/** Wheel position → RGB offset (zero-sum, so the wheel tints without changing brightness). */
export function wheelRGB([x = 0, y = 0] = []) {
  const r = Math.min(1, Math.hypot(x, y));
  if (r < 1e-4) return [0, 0, 0];
  const a = Math.atan2(-y, x); // screen y points down
  const c = [Math.cos(a), Math.cos(a - (2 * Math.PI) / 3), Math.cos(a + (2 * Math.PI) / 3)];
  return c.map((v) => (v * r * 2) / 3);
}

const VS = `#version 300 es
in vec2 p; out vec2 uv;
void main(){ uv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }`;

const FS = `#version 300 es
precision highp float;
in vec2 uv; out vec4 o;
uniform sampler2D img; uniform sampler2D lut; uniform vec2 px;
uniform float hsl[24];
uniform vec3 lift; uniform vec3 gam; uniform vec3 gain; uniform vec3 offs;
uniform float exposure; uniform float tonemap; uniform float hiRec; uniform float shDet; uniform float detail; uniform float vib;
uniform float useCurve;
vec3 rgb2hsl(vec3 c){
  float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b));
  float l = (mx + mn) * 0.5; float h = 0.0, s = 0.0; float d = mx - mn;
  if (d > 1e-5) {
    s = l > 0.5 ? d / (2.0 - mx - mn) : d / (mx + mn);
    if (mx == c.r) h = (c.g - c.b) / d + (c.g < c.b ? 6.0 : 0.0);
    else if (mx == c.g) h = (c.b - c.r) / d + 2.0;
    else h = (c.r - c.g) / d + 4.0;
    h /= 6.0;
  }
  return vec3(h, s, l);
}
float h2r(float p, float q, float t){ t = fract(t); if (t < 1.0/6.0) return p + (q - p) * 6.0 * t; if (t < 0.5) return q; if (t < 2.0/3.0) return p + (q - p) * (2.0/3.0 - t) * 6.0; return p; }
vec3 hsl2rgb(vec3 c){
  if (c.y < 1e-5) return vec3(c.z);
  float q = c.z < 0.5 ? c.z * (1.0 + c.y) : c.z + c.y - c.z * c.y; float p = 2.0 * c.z - q;
  return vec3(h2r(p, q, c.x + 1.0/3.0), h2r(p, q, c.x), h2r(p, q, c.x - 1.0/3.0));
}
float luma(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
const float CEN[8] = float[8](0.0, 30.0, 60.0, 120.0, 180.0, 225.0, 270.0, 315.0);
void main(){
  vec4 src = texture(img, uv);
  float a = src.a;
  if (a < 0.002) { o = vec4(0.0); return; }
  vec3 c = src.rgb;
  // HDR: exposure, local contrast (detail), tone mapping, highlight recovery / shadow detail
  c *= exp2(exposure * 2.0);
  if (abs(detail) > 0.001) {
    float b = 0.0;
    for (int i = -2; i <= 2; i++) for (int j = -2; j <= 2; j++) b += luma(texture(img, uv + vec2(float(i), float(j)) * px * 3.0).rgb);
    b /= 25.0;
    float l0 = luma(src.rgb);
    c += (l0 - b) * detail * 1.6;
  }
  if (tonemap > 0.001) { vec3 t = c * (1.0 + c / 4.0) / (1.0 + c); c = mix(c, t * 1.08, tonemap); }
  float L = clamp(luma(c), 0.0, 1.0);
  c += hiRec * -0.45 * smoothstep(0.45, 1.0, L) * (L - 0.45);
  c += shDet * 0.35 * (1.0 - smoothstep(0.0, 0.55, L)) * (0.55 - L) * 2.0;
  c = max(c, 0.0);
  // Color wheels: lift (shadows) · gamma (midtones) · gain (highlights) · offset (global)
  c = clamp(c * gain + lift * (1.0 - c), 0.0, 1.0);
  c = pow(c, 1.0 / max(gam, vec3(0.05)));
  c = clamp(c + offs, 0.0, 1.0);
  // Curves: per-channel tables (master already folded in)
  if (useCurve > 0.5) c = vec3(texture(lut, vec2(c.r * 255.0 / 256.0 + 0.5 / 256.0, 0.5)).r, texture(lut, vec2(c.g * 255.0 / 256.0 + 0.5 / 256.0, 0.5)).g, texture(lut, vec2(c.b * 255.0 / 256.0 + 0.5 / 256.0, 0.5)).b);
  // HSL: eight hue bands with soft overlap
  vec3 h = rgb2hsl(c);
  float dh = 0.0, ds = 0.0, dl = 0.0, wsum = 0.0;
  for (int k = 0; k < 8; k++) {
    float d = abs(h.x * 360.0 - CEN[k]); d = min(d, 360.0 - d);
    float w = 1.0 - smoothstep(0.0, 45.0, d);
    dh += hsl[k * 3] * w; ds += hsl[k * 3 + 1] * w; dl += hsl[k * 3 + 2] * w; wsum += w;
  }
  if (wsum > 0.0) {
    float sw = clamp(h.y * 2.0, 0.0, 1.0); // greys are left alone
    h.x = fract(h.x + dh * (30.0 / 360.0) * sw + 1.0);
    h.y = clamp(h.y * (1.0 + ds * sw), 0.0, 1.0);
    h.z = clamp(h.z + dl * 0.25 * sw * h.y * 2.0, 0.0, 1.0);
    c = hsl2rgb(h);
  }
  // Vibrance: boosts muted colours more than vivid ones
  if (abs(vib) > 0.001) {
    float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b));
    float sat = mx - mn; float l = luma(c);
    c = mix(vec3(l), c, 1.0 + vib * (1.0 - sat) * 1.2);
  }
  c = clamp(c, 0.0, 1.0);
  o = vec4(c * a, a);
}`;

let G = null;
function setup() {
  if (G !== null) return G;
  G = false;
  try {
    const cv = document.createElement('canvas');
    const gl = cv.getContext('webgl2', { premultipliedAlpha: true, preserveDrawingBuffer: true, antialias: false });
    if (!gl) return G;
    const sh = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    };
    const pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
    gl.useProgram(pr);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const tex = (unit) => {
      const t = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    };
    const imgTex = tex(0);
    const lutTex = tex(1);
    const u = (n) => gl.getUniformLocation(pr, n);
    gl.uniform1i(u('img'), 0);
    gl.uniform1i(u('lut'), 1);
    G = { cv, gl, imgTex, lutTex, u, lutKey: '' };
  } catch (e) {
    console.warn('Colour grading (GPU) unavailable:', e);
    G = false;
  }
  return G;
}

/** Run the HSL / Curves / Wheels / HDR pass on layer canvas L in place. Returns false if WebGL is unavailable. */
export function applyGrade(L, g) {
  const S = setup();
  if (!S) return false;
  const { cv, gl, u } = S;
  const W = L.width;
  const H = L.height;
  if (cv.width !== W || cv.height !== H) {
    cv.width = W;
    cv.height = H;
  }
  gl.viewport(0, 0, W, H);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, S.imgTex);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, L);
  gl.uniform2f(u('px'), 1 / W, 1 / H);
  // HSL
  const hsl = new Float32Array(24);
  HSL_BANDS.forEach(([id], i) => {
    const v = g.hsl?.[id] || [0, 0, 0];
    hsl[i * 3] = v[0] || 0;
    hsl[i * 3 + 1] = v[1] || 0;
    hsl[i * 3 + 2] = v[2] || 0;
  });
  gl.uniform1fv(u('hsl'), hsl);
  // Curves → one RGBA table (master folded into each channel)
  const cv2 = g.curves || {};
  const useCurve = ['m', 'r', 'g', 'b'].some((k) => !isLine(cv2[k]));
  gl.uniform1f(u('useCurve'), useCurve ? 1 : 0);
  if (useCurve) {
    const key = JSON.stringify(cv2);
    if (key !== S.lutKey) {
      const m = curveTable(cv2.m);
      const ch = ['r', 'g', 'b'].map((k) => curveTable(cv2[k]));
      const data = new Uint8Array(256 * 4);
      for (let i = 0; i < 256; i++) {
        const mi = Math.round(m[i] * 255);
        data[i * 4] = Math.round(ch[0][mi] * 255);
        data[i * 4 + 1] = Math.round(ch[1][mi] * 255);
        data[i * 4 + 2] = Math.round(ch[2][mi] * 255);
        data[i * 4 + 3] = 255;
      }
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, S.lutTex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
      S.lutKey = key;
    }
  }
  // Wheels
  const w = g.wheels || {};
  const sh = wheelRGB(w.shadows);
  const md = wheelRGB(w.midtones);
  const hi = wheelRGB(w.highlights);
  const gb = wheelRGB(w.global);
  const ls = (w.shadows?.[2] || 0) * 0.3;
  const lm = (w.midtones?.[2] || 0) * 0.5;
  const lh = (w.highlights?.[2] || 0) * 0.5;
  const lg = (w.global?.[2] || 0) * 0.25;
  gl.uniform3f(u('lift'), sh[0] * 0.3 + ls, sh[1] * 0.3 + ls, sh[2] * 0.3 + ls);
  gl.uniform3f(u('gam'), 1 + md[0] * 0.6 + lm, 1 + md[1] * 0.6 + lm, 1 + md[2] * 0.6 + lm);
  gl.uniform3f(u('gain'), 1 + hi[0] * 0.5 + lh, 1 + hi[1] * 0.5 + lh, 1 + hi[2] * 0.5 + lh);
  gl.uniform3f(u('offs'), gb[0] * 0.2 + lg, gb[1] * 0.2 + lg, gb[2] * 0.2 + lg);
  // HDR
  const h = g.hdr || {};
  gl.uniform1f(u('exposure'), h.exposure || 0);
  gl.uniform1f(u('tonemap'), h.tonemap || 0);
  gl.uniform1f(u('hiRec'), h.highlights || 0);
  gl.uniform1f(u('shDet'), h.shadows || 0);
  gl.uniform1f(u('detail'), h.detail || 0);
  gl.uniform1f(u('vib'), h.vibrance || 0);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  const l = L.getContext('2d');
  l.save();
  l.setTransform(1, 0, 0, 1, 0, 0);
  l.globalAlpha = 1;
  l.filter = 'none';
  l.globalCompositeOperation = 'copy';
  l.drawImage(cv, 0, 0);
  l.restore();
  return true;
}
