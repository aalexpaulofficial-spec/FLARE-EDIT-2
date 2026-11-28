/*
 * Viral video effects — rendering core.
 *
 * Canvas port of the helpers in claude-video-effects/scripts/fx.py
 * (51 Free Video Effects for Claude, © 2026 Vibha Ramprakash, MIT licence):
 * compositing "behind you" through the person mask, face-guarded overlays,
 * camera moves that carry the mask and face along, colour grades, text,
 * cards, liquid glass and the small drawing primitives the effects share.
 *
 * A frame context `c` holds: W, H, g (2D context of the working frame `img`),
 * m (person mask canvas, alpha = you), fx/fy/fw (face centre + width), lt (seconds
 * into the effect), t (clip time) and u (= W / 1080, the repo's design unit).
 */

export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const easeOut = (x) => 1 - (1 - clamp(x)) ** 3;
export const easeInout = (x) => {
  x = clamp(x);
  return 3 * x * x - 2 * x * x * x;
};
export const easeBack = (x) => {
  x = clamp(x) - 1;
  const s = 1.7;
  return x * x * ((s + 1) * x + s) + 1;
};
export const ramp = (c, e, tin = 0.25, tout = 0.2) => clamp(c.lt / tin) * (tout ? clamp((e.d - c.lt) / tout) : 1);
export const fade = (c, e, t = 0.2) => clamp((e.d - c.lt) / t);
export const pop = (c, t0, dur = 0.3) => (c.lt > t0 ? easeBack((c.lt - t0) / dur) : 0);

/** Seeded random (mulberry32) — the same frame always renders the same, for exact exports. */
export function rng(seed) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const uniform = (r, a, b) => a + (b - a) * r();

/* ---------------- colours ---------------- */
export const CREAM = [244, 233, 216];
export const INK = [22, 22, 24];
export const PEACH = [255, 183, 165];
export const YELLOW = [255, 214, 10];
export const GREEN = [52, 211, 102];
export const BLUE = [10, 132, 255];
export const PURPLE = [124, 92, 255];
export const ORANGE = [217, 119, 87];
export const RED = [238, 34, 34];
export const INKY = [23, 23, 27];
export const CREAMY = [253, 246, 200];
export function rgb(v, def) {
  if (v == null || v === '') return def;
  if (Array.isArray(v)) return v.slice(0, 3).map(Number);
  const h = String(v).replace('#', '');
  if (!/^[0-9a-f]{6}$/i.test(h)) return def;
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
}
export const css = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

/* ---------------- canvases ---------------- */
const pool = new Map();
export function scratch(key, w, h) {
  let c = pool.get(key);
  if (!c) {
    c = document.createElement('canvas');
    pool.set(key, c);
  }
  w = Math.max(1, Math.round(w));
  h = Math.max(1, Math.round(h));
  if (c.width !== w || c.height !== h) {
    c.width = w;
    c.height = h;
  } else c.getContext('2d').clearRect(0, 0, w, h);
  const g = c.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-over';
  g.filter = 'none';
  return c;
}
export function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}
export const ctx2d = (c) => c.getContext('2d');
export function copyOf(src) {
  const c = canvas(src.width, src.height);
  ctx2d(c).drawImage(src, 0, 0);
  return c;
}

/* ---------------- fonts (bundled from the repo, /public/fonts/fx) ---------------- */
const FAM = {
  bold: [400, 'normal', 'FX Archivo Black'],
  serif: [400, 'italic', 'FX Instrument Serif'],
  mono: [700, 'normal', 'FX Space Mono'],
  ui: [640, 'normal', 'FX Inter'],
  uim: [540, 'normal', 'FX Inter'],
  uib: [860, 'normal', 'FX Inter'],
  anton: [400, 'normal', 'FX Anton'],
  didonei: [500, 'italic', 'FX Playfair Italic'],
};
export function F(kind, size) {
  const [w, st, fam] = FAM[kind] || FAM.ui;
  return `${st} ${w} ${Math.max(6, size).toFixed(1)}px "${fam}", Inter, sans-serif`;
}
let fontsP = null;
export function ensureFxFonts() {
  if (!fontsP) {
    fontsP = Promise.all(Object.keys(FAM).map((k) => document.fonts.load(F(k, 40), 'Ag')))
      .catch(() => {})
      .then(() => document.fonts.ready);
  }
  return fontsP;
}

const mctx = document.createElement('canvas').getContext('2d');
export function textW(s, kind, size) {
  mctx.font = F(kind, size);
  return mctx.measureText(s).width;
}

/** Text as an image (with optional outline, soft shadow and glow), like fx.py text_img. */
export function textImg(s, size, kind = 'bold', fill = [255, 255, 255], { stroke = 0, strokeFill = INK, shadow = 0, glow = null, alpha = 1 } = {}) {
  s = String(s);
  mctx.font = F(kind, size);
  const m = mctx.measureText(s);
  const asc = m.actualBoundingBoxAscent || size * 0.8;
  const desc = m.actualBoundingBoxDescent || size * 0.2;
  const pad = Math.round(size * 0.2 + shadow * 2.5 + (glow ? glow[1] * 2.5 : 0)) + 4 + stroke;
  const w = Math.ceil(m.width + 2 * pad);
  const h = Math.ceil(asc + desc + 2 * pad);
  const c = canvas(w, h);
  const g = ctx2d(c);
  g.font = F(kind, size);
  g.textBaseline = 'alphabetic';
  const x = pad;
  const y = pad + asc;
  if (shadow) {
    g.save();
    g.shadowColor = 'rgba(0,0,0,0.63)';
    g.shadowBlur = shadow * 2;
    g.shadowOffsetY = shadow * 0.5;
    g.fillStyle = 'rgba(0,0,0,0.01)';
    g.fillText(s, x, y);
    g.restore();
  }
  if (glow) {
    g.save();
    g.shadowColor = css(glow[0]);
    g.shadowBlur = glow[1] * 2;
    g.fillStyle = css(glow[0]);
    g.fillText(s, x, y);
    g.fillText(s, x, y);
    g.restore();
  }
  if (stroke) {
    g.lineJoin = 'round';
    g.lineWidth = stroke * 2;
    g.strokeStyle = css(strokeFill);
    g.strokeText(s, x, y);
  }
  g.fillStyle = css(fill, alpha);
  g.fillText(s, x, y);
  c.pad = pad;
  return c;
}
export function fitText(s, maxW, kind = 'bold', start = 400, opts = {}) {
  let size = start;
  while (size > 10 && textW(s, kind, size) > maxW) size = Math.floor(size * 0.92);
  return textImg(s, size, kind, opts.fill || [255, 255, 255], opts);
}
export function linesFit(lines, maxW, kind, start) {
  let size = start;
  while (size > 10 && Math.max(...lines.map((l) => textW(l, kind, size))) > maxW) size = Math.floor(size * 0.94);
  return size;
}

/** Draw text with a PIL-style anchor ('la' default, 'mm', 'lm', 'rm', 'ra', 'md'). */
export function txt(g, s, x, y, font, fill, anchor = 'la') {
  g.font = font;
  g.fillStyle = typeof fill === 'string' ? fill : css(fill, fill[3] != null ? fill[3] / 255 : 1);
  g.textAlign = anchor[0] === 'm' ? 'center' : anchor[0] === 'r' ? 'right' : 'left';
  g.textBaseline = anchor[1] === 'm' ? 'middle' : anchor[1] === 'd' ? 'bottom' : anchor[1] === 's' ? 'alphabetic' : 'top';
  g.fillText(s, x, y);
}

/* ---------------- shapes ---------------- */
export function rrectPath(g, x, y, w, h, r) {
  g.beginPath();
  g.roundRect(x, y, Math.max(0, w), Math.max(0, h), Math.max(0, Math.min(r, w / 2, h / 2)));
}
export function rrect(w, h, r, fill, outline = null, width = 0) {
  const c = canvas(w, h);
  const g = ctx2d(c);
  rrectPath(g, width / 2, width / 2, c.width - width, c.height - width, r);
  if (fill) {
    g.fillStyle = typeof fill === 'string' ? fill : css(fill, fill[3] != null ? fill[3] / 255 : 1);
    g.fill();
  }
  if (outline && width) {
    g.strokeStyle = typeof outline === 'string' ? outline : css(outline, outline[3] != null ? outline[3] / 255 : 1);
    g.lineWidth = width;
    g.stroke();
  }
  return c;
}
/** A copy of `im` with a soft drop shadow (fx.py shadowed). */
export function shadowed(im, blur = 18, dy = 10, alpha = 120) {
  const pad = blur * 2 + Math.abs(dy);
  const c = canvas(im.width + 2 * pad, im.height + 2 * pad);
  const g = ctx2d(c);
  g.shadowColor = `rgba(0,0,0,${alpha / 255})`;
  g.shadowBlur = blur * 2;
  g.shadowOffsetY = dy;
  g.drawImage(im, pad, pad);
  return c;
}
export function heart(size, color = [255, 48, 64]) {
  const s = Math.max(2, Math.round(size));
  const c = canvas(s, s);
  const g = ctx2d(c);
  g.beginPath();
  for (let i = 0; i <= 60; i++) {
    const t = (i / 60) * Math.PI * 2;
    const x = s / 2 + (s * 0.48 * 16 * Math.sin(t) ** 3) / 16;
    const y = s * 0.46 - (s * 0.46 * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))) / 16;
    i ? g.lineTo(x, y) : g.moveTo(x, y);
  }
  g.fillStyle = css(color);
  g.fill();
  return c;
}
export function cursor(size) {
  const s = size;
  const c = canvas(s * 0.95, s * 1.45);
  const g = ctx2d(c);
  const pts = [
    [3, 3],
    [3, s * 1.12],
    [s * 0.3, s * 0.87],
    [s * 0.5, s * 1.33],
    [s * 0.66, s * 1.26],
    [s * 0.46, s * 0.8],
    [s * 0.82, s * 0.8],
  ];
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
  g.fillStyle = '#fff';
  g.fill();
  g.lineJoin = 'round';
  g.lineWidth = Math.max(2, s / 14);
  g.strokeStyle = '#000';
  g.stroke();
  return shadowed(c, 6, 3, 110);
}
export function tick(g, x, y, s, color = 'rgba(255,255,255,1)', w = null) {
  g.beginPath();
  g.moveTo(x, y + s * 0.5);
  g.lineTo(x + s * 0.36, y + s * 0.85);
  g.lineTo(x + s, y + s * 0.1);
  g.strokeStyle = color;
  g.lineWidth = w || Math.max(3, s / 5);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.stroke();
}
export function star(size, color = [255, 244, 222]) {
  const s = Math.max(8, Math.round(size));
  const h = s / 2;
  const t = s * 0.075;
  const c = canvas(s, s);
  const g = ctx2d(c);
  g.shadowColor = css(color);
  g.shadowBlur = s * 0.14;
  g.beginPath();
  [
    [h, s * 0.02],
    [h + t, h - t],
    [s * 0.98, h],
    [h + t, h + t],
    [h, s * 0.98],
    [h - t, h + t],
    [s * 0.02, h],
    [h - t, h - t],
  ].forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
  g.fillStyle = css(color);
  g.fill();
  g.fill();
  g.shadowBlur = 0;
  g.beginPath();
  g.arc(h, h, s * 0.07, 0, Math.PI * 2);
  g.fillStyle = '#fff';
  g.fill();
  return c;
}
/** Polyline drawn up to `frac` of its points (hand-drawn marker strokes). */
export function handPath(g, pts, color, width, frac) {
  const n = Math.max(2, Math.floor(pts.length * clamp(frac)));
  if (frac > 0) {
    g.beginPath();
    pts.slice(0, n).forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.strokeStyle = color;
    g.lineWidth = width;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.stroke();
  }
  return pts[n - 1];
}
export function arrowPts(x0, y0, x1, y1, bend = 0.25, n = 40) {
  const mx = (x0 + x1) / 2 - (y1 - y0) * bend;
  const my = (y0 + y1) / 2 + (x1 - x0) * bend;
  return Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1);
    return [(1 - t) ** 2 * x0 + 2 * (1 - t) * t * mx + t * t * x1, (1 - t) ** 2 * y0 + 2 * (1 - t) * t * my + t * t * y1];
  });
}
export function arrowHead(g, pts, color, width, size) {
  const [xa, ya] = pts[pts.length - 4];
  const [xb, yb] = pts[pts.length - 1];
  const a = Math.atan2(yb - ya, xb - xa);
  g.strokeStyle = color;
  g.lineWidth = width;
  g.lineCap = 'round';
  for (const s of [2.6, -2.6]) {
    g.beginPath();
    g.moveTo(xb, yb);
    g.lineTo(xb + size * Math.cos(a + s), yb + size * Math.sin(a + s));
    g.stroke();
  }
}

/* ---------------- compositing ---------------- */
/** Mask of "your face" inside the person mask (guard = only hide where it would cover your face). */
function guardMask(c) {
  if (c._guard) return c._guard;
  const G = scratch('vfx:guard', c.W, c.H);
  const g = ctx2d(G);
  g.drawImage(c.m, 0, 0);
  g.globalCompositeOperation = 'destination-in';
  g.save();
  g.translate(c.fx, c.fy);
  g.scale(c.fw * 0.95, c.fw * 1.35);
  const rg = g.createRadialGradient(0, 0, 0, 0, 0, 1.1);
  rg.addColorStop(0, 'rgba(0,0,0,1)');
  rg.addColorStop(0.82, 'rgba(0,0,0,1)');
  rg.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = rg;
  g.fillRect(-2, -2, 4, 4);
  g.restore();
  g.globalCompositeOperation = 'source-over';
  c._guard = G;
  return G;
}

/** Composite `im` with its top-left at (x, y). behind = hidden wherever you are; guard = never over your face. */
export function comp(c, im, x, y, alpha = 1, behind = false, guard = false) {
  if (!im || alpha <= 0.002) return;
  x = Math.round(x);
  y = Math.round(y);
  if (x >= c.W || y >= c.H || x + im.width <= 0 || y + im.height <= 0) return;
  let src = im;
  if (behind || guard) {
    const O = scratch('vfx:comp', im.width, im.height);
    const og = ctx2d(O);
    og.drawImage(im, 0, 0);
    og.globalCompositeOperation = 'destination-out';
    og.drawImage(behind ? c.m : guardMask(c), x, y, im.width, im.height, 0, 0, im.width, im.height);
    src = O;
  }
  c.g.save();
  c.g.globalAlpha = clamp(alpha);
  c.g.drawImage(src, x, y);
  c.g.restore();
}

/** Draw `im` centred on (cx, cy), scaled and rotated (degrees, counter-clockwise), like fx.py place(). */
export function place(c, im, cx, cy, scale = 1, rot = 0, alpha = 1, behind = false, guard = false) {
  if (!im || scale <= 0.01 || alpha <= 0.002) return;
  if (Math.abs(scale - 1) < 0.005 && Math.abs(rot) < 0.05) return comp(c, im, cx - im.width / 2, cy - im.height / 2, alpha, behind, guard);
  const w = im.width * scale;
  const h = im.height * scale;
  const r = (-rot * Math.PI) / 180;
  const bw = Math.abs(w * Math.cos(r)) + Math.abs(h * Math.sin(r));
  const bh = Math.abs(w * Math.sin(r)) + Math.abs(h * Math.cos(r));
  const O = scratch('vfx:place', bw + 2, bh + 2);
  const og = ctx2d(O);
  og.imageSmoothingQuality = 'high';
  og.translate(O.width / 2, O.height / 2);
  og.rotate(r);
  og.drawImage(im, -w / 2, -h / 2, w, h);
  og.setTransform(1, 0, 0, 1, 0, 0);
  comp(c, O, cx - O.width / 2, cy - O.height / 2, alpha, behind, guard);
}

/** Zoom the whole frame (and your mask and face) towards (cx, cy). Capped at 2× like the repo. */
export function camera(c, zoom, cx, cy) {
  zoom = Math.min(zoom, 2);
  if (zoom <= 1.002) return;
  const cw = c.W / zoom;
  const ch = c.H / zoom;
  const x0 = clamp(cx - cw / 2, 0, c.W - cw);
  const y0 = clamp(cy - ch / 2, 0, c.H - ch);
  const T = scratch('vfx:cam', c.W, c.H);
  const tg = ctx2d(T);
  tg.imageSmoothingQuality = 'high';
  tg.drawImage(c.img, x0, y0, cw, ch, 0, 0, c.W, c.H);
  c.g.clearRect(0, 0, c.W, c.H);
  c.g.drawImage(T, 0, 0);
  const M = scratch('vfx:camm', c.W, c.H);
  ctx2d(M).drawImage(c.m, x0, y0, cw, ch, 0, 0, c.W, c.H);
  const mg = ctx2d(c.m);
  mg.clearRect(0, 0, c.W, c.H);
  mg.drawImage(M, 0, 0);
  c.fx = (c.fx - x0) * zoom;
  c.fy = (c.fy - y0) * zoom;
  c.fw *= zoom;
  c._guard = null;
}
export function faceCam(c, zoom, headAt = 0.4) {
  const z = Math.min(zoom, 2);
  camera(c, z, c.fx, c.fy + (c.H / z) * (0.5 - headAt));
}
/** Slide the whole picture (and you) down by dy pixels. */
export function shift(c, dy) {
  if (Math.abs(dy) < 0.5) return;
  const T = copyOf(c.img);
  c.g.save();
  c.g.clearRect(0, 0, c.W, c.H);
  c.g.drawImage(T, 0, 0, c.W, 1, 0, 0, c.W, Math.max(0, dy)); // replicate the top edge
  c.g.drawImage(T, 0, dy);
  c.g.restore();
  const M = copyOf(c.m);
  const mg = ctx2d(c.m);
  mg.clearRect(0, 0, c.W, c.H);
  mg.drawImage(M, 0, dy);
  c.fy += dy;
  c._guard = null;
}

/** Just you, cut out of the current frame. */
export function personLayer(c, key = 'vfx:me') {
  const P = scratch(key, c.W, c.H);
  const g = ctx2d(P);
  g.drawImage(c.img, 0, 0);
  g.globalCompositeOperation = 'destination-in';
  g.drawImage(c.m, 0, 0);
  return P;
}
/** Paint a replacement background behind you (amount k). */
export function backdrop(c, paint, k = 1) {
  if (k <= 0) return;
  const B = scratch('vfx:bg', c.W, c.H);
  const g = ctx2d(B);
  paint(g, c.W, c.H);
  g.globalCompositeOperation = 'destination-out';
  g.drawImage(c.m, 0, 0);
  c.g.save();
  c.g.globalAlpha = clamp(k);
  c.g.drawImage(B, 0, 0);
  c.g.restore();
}
/** Darken / tint everything except you with a canvas painter (multiply), amount k. */
export function lightPool(c, paint, k = 1, op = 'multiply') {
  if (k <= 0) return;
  const B = scratch('vfx:pool', c.W, c.H);
  const g = ctx2d(B);
  paint(g, c.W, c.H);
  g.globalCompositeOperation = 'destination-out';
  g.drawImage(c.m, 0, 0);
  c.g.save();
  c.g.globalAlpha = clamp(k);
  c.g.globalCompositeOperation = op;
  c.g.drawImage(B, 0, 0);
  c.g.restore();
}

/* ---------------- colour grades ---------------- */
const GRADE = {
  bw: 'grayscale(1) contrast(1.25)',
  warm: 'sepia(0.16) saturate(1.12) brightness(1.03)',
  cool: 'saturate(0.92) hue-rotate(-10deg) brightness(0.98)',
  pop: 'saturate(1.35) contrast(1.12)',
  moody: 'saturate(0.6) brightness(0.8) contrast(1.12)',
};
/** A graded copy of `src` (moody adds teal shadows + warm highlights, like fx.py grade()). */
export function graded(src, kind = 'moody', key = 'vfx:grade') {
  const G = scratch(key, src.width, src.height);
  const g = ctx2d(G);
  g.filter = GRADE[kind] || GRADE.moody;
  g.drawImage(src, 0, 0);
  g.filter = 'none';
  if (kind === 'moody') {
    g.globalCompositeOperation = 'soft-light';
    g.fillStyle = 'rgba(0,90,110,0.35)';
    g.fillRect(0, 0, G.width, G.height);
    g.globalCompositeOperation = 'source-over';
  } else if (kind === 'cool') {
    g.globalCompositeOperation = 'soft-light';
    g.fillStyle = 'rgba(40,110,255,0.25)';
    g.fillRect(0, 0, G.width, G.height);
    g.globalCompositeOperation = 'source-over';
  }
  g.globalCompositeOperation = 'destination-in';
  g.drawImage(src, 0, 0);
  g.globalCompositeOperation = 'source-over';
  return G;
}
export function gradeFrame(c, kind, k = 1) {
  if (k <= 0) return;
  const G = graded(c.img, kind);
  c.g.save();
  c.g.globalAlpha = clamp(k);
  c.g.drawImage(G, 0, 0);
  c.g.restore();
}
export function vignette(c, s = 0.35) {
  if (s <= 0) return;
  const g = c.g;
  const rg = g.createRadialGradient(c.W / 2, c.H / 2, Math.min(c.W, c.H) * 0.25, c.W / 2, c.H / 2, Math.hypot(c.W, c.H) * 0.62);
  rg.addColorStop(0, 'rgba(0,0,0,0)');
  rg.addColorStop(1, `rgba(0,0,0,${clamp(s)})`);
  g.save();
  g.fillStyle = rg;
  g.fillRect(0, 0, c.W, c.H);
  g.restore();
}
export function blurred(src, px, key = 'vfx:blur') {
  const B = scratch(key, src.width, src.height);
  const g = ctx2d(B);
  g.filter = `blur(${Math.max(0, px).toFixed(1)}px)`;
  g.drawImage(src, 0, 0);
  g.filter = 'none';
  return B;
}

/* ---------------- cards, chips, glass ---------------- */
/** A reel-shaped (9:16) rounded card with a soft shadow, cover-cropped from `im`. */
export function card(im, w, radius = 0.07) {
  w = Math.round(w);
  const h = Math.round((w * 16) / 9);
  const c = canvas(w, h);
  const g = ctx2d(c);
  rrectPath(g, 0, 0, w, h, w * radius);
  g.save();
  g.clip();
  cover(g, im, 0, 0, w, h);
  g.restore();
  rrectPath(g, 1, 1, w - 2, h - 2, w * radius);
  g.strokeStyle = 'rgba(0,0,0,0.27)';
  g.lineWidth = 2;
  g.stroke();
  return shadowed(c, Math.max(6, w / 16), w / 22, 150);
}
export function cover(g, im, x, y, w, h, fy = 0.5) {
  const iw = im.videoWidth || im.naturalWidth || im.width;
  const ih = im.videoHeight || im.naturalHeight || im.height;
  if (!iw || !ih) return;
  const s = Math.max(w / iw, h / ih);
  const sw = w / s;
  const sh = h / s;
  g.drawImage(im, (iw - sw) / 2, (ih - sh) * fy, sw, sh, x, y, w, h);
}
const VARY = ['pop', 'bw', 'warm', 'cool', 'moody'];
/** Give each card its own look, so a pile of frames reads as different reels. */
export function vary(im, i) {
  return copyOf(graded(im, VARY[i % 5], 'vfx:vary'));
}
/** A round avatar cut from your face (grabbed once, at the start of the effect). */
export function faceChip(c, e, size) {
  if (!e.state.face) {
    const r = c.fw * 0.9;
    const x0 = Math.max(0, c.fx - r);
    const y0 = Math.max(0, c.fy - r * 1.05);
    const f = canvas(2 * r, 2 * r);
    ctx2d(f).drawImage(c.img, x0, y0, 2 * r, 2 * r, 0, 0, 2 * r, 2 * r);
    e.state.face = f;
  }
  const s = Math.max(2, Math.round(size));
  const out = canvas(s, s);
  const g = ctx2d(out);
  g.beginPath();
  g.arc(s / 2, s / 2, s / 2, 0, Math.PI * 2);
  g.clip();
  g.drawImage(e.state.face, 0, 0, s, s);
  return out;
}
/** A glass panel made from whatever sits behind it (blur, tint, specular rim). */
export function glass(c, w, h, r, cx, cy, { amt = 0.22, tint = [255, 255, 255], dark = 0, blur = null } = {}) {
  w = Math.max(4, Math.round(w));
  h = Math.max(4, Math.round(h));
  const out = canvas(w, h);
  const g = ctx2d(out);
  rrectPath(g, 0, 0, w, h, r);
  g.save();
  g.clip();
  const b = blur || Math.max(8, c.W / 40);
  g.filter = `blur(${(b * 0.45).toFixed(1)}px)`;
  g.drawImage(c.img, cx - w / 2 - b, cy - h / 2 - b, w + 2 * b, h + 2 * b, -b, -b, w + 2 * b, h + 2 * b);
  g.filter = 'none';
  if (dark) {
    g.fillStyle = `rgba(0,0,0,${dark * 0.6})`;
    g.fillRect(0, 0, w, h);
  }
  g.fillStyle = css(tint, amt * 0.6);
  g.fillRect(0, 0, w, h);
  const lg = g.createLinearGradient(0, 0, 0, h);
  lg.addColorStop(0, 'rgba(255,255,255,0.10)');
  lg.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = lg;
  g.fillRect(0, 0, w, h);
  g.restore();
  const sg = g.createLinearGradient(0, 0, w, h);
  sg.addColorStop(0, 'rgba(255,255,255,0.85)');
  sg.addColorStop(0.45, 'rgba(255,255,255,0.18)');
  sg.addColorStop(1, 'rgba(255,255,255,0.4)');
  rrectPath(g, 1, 1, w - 2, h - 2, r);
  g.strokeStyle = sg;
  g.lineWidth = Math.max(1.5, c.W / 540);
  g.stroke();
  return out;
}
/** Thumbnails of your clip (reels / covers for card effects); falls back to graded copies of this frame. */
export function cardsFor(c, e) {
  if (!e.state.cards) {
    const src = c.cards?.length ? c.cards : [copyOf(c.img)];
    e.state.cards = src.length >= 4 ? src : Array.from({ length: 6 }, (_, i) => src[i % src.length]);
  }
  return e.state.cards;
}
export const cached = (e, key, fn) => (key in e.state ? e.state[key] : (e.state[key] = fn()));

/** Parse '197K' → [197, 'K', 0 decimals]. */
export function numParts(s) {
  const m = /^\s*([\d.,]+)\s*(.*)$/.exec(String(s));
  const n = m ? m[1].replace(/,/g, '') : '0';
  return [parseFloat(n) || 0, m ? m[2] : '', n.includes('.') ? n.split('.')[1].length : 0];
}
export const fmtNum = (v, dp) => v.toFixed(dp);
