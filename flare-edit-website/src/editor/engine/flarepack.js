/*
 * FLARE EDIT Originals — renderers for the expanded Transitions and Effects libraries
 * (specs in ../flarelib.js). Pure Canvas 2D drawn from the real frames, shared by the live
 * preview, the library thumbnails / preview window and the exporter. No third-party assets.
 *
 * Transitions get (ctx, A, B, p, W, H, t): A = outgoing frame, B = incoming frame (null at a
 * clip's end → reveals black), p = progress 0…1. Effects get (o, F, W, H, t): F = the clip's
 * frame, o = an empty output canvas, t = seconds into the effect.
 */
import { FX_TRANSITIONS, FX_COMPOSERS, scratch as scratch0, clamp, ease, smooth } from './fxpack.js';
import { FLARE_TRANSITIONS, FLARE_EFFECTS } from '../flarelib.js';

const TAU = Math.PI * 2;
/** Scratch canvas with a clean drawing state (reused canvases keep blend modes / filters otherwise). */
function scratch(key, w, h) {
  const c = scratch0(key, w, h);
  const g = c.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = 1;
  g.filter = 'none';
  g.imageSmoothingEnabled = true;
  g.shadowColor = 'transparent';
  return c;
}
const lerp = (a, b, k) => a + (b - a) * k;
const fract = (x) => x - Math.floor(x);
const hash = (i, j = 0) => fract(Math.sin(i * 127.1 + j * 311.7) * 43758.5453);
const easeOutBack = (p) => {
  const x = p - 1;
  return 1 + x * x * (2.6 * x + 1.6);
};
const hexRgb = (h) => {
  const s = String(h).replace('#', '');
  const n = s.length === 3 ? [...s].map((c) => parseInt(c + c, 16)) : [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16));
  return n.map((v) => v || 0);
};
const rgba = (h, a) => `rgba(${hexRgb(h).join(',')},${a})`;

/* ---------------- shared drawing helpers ---------------- */
function full(c, img, W, H, a = 1) {
  if (!img || a <= 0.002) return;
  c.save();
  c.globalAlpha *= a;
  c.drawImage(img, 0, 0, W, H);
  c.restore();
}
/** Draw img centred at (W/2+dx, H/2+dy), scaled and rotated. */
function placed(c, img, W, H, { s = 1, r = 0, dx = 0, dy = 0, a = 1, round = 0 } = {}) {
  if (!img || a <= 0.002 || s <= 0.001) return;
  c.save();
  c.globalAlpha *= a;
  c.translate(W / 2 + dx, H / 2 + dy);
  c.rotate(r);
  c.scale(s, s);
  if (round) {
    c.beginPath();
    c.roundRect(-W / 2, -H / 2, W, H, round);
    c.clip();
  }
  c.drawImage(img, -W / 2, -H / 2, W, H);
  c.restore();
}
function blackout(c, W, H, col = '#000') {
  c.fillStyle = col;
  c.fillRect(0, 0, W, H);
}
/** Crossfade A→B into c between progress a and b. */
function crossAB(c, A, B, p, W, H, a = 0.4, b = 0.6) {
  const k = smooth(a, b, p);
  blackout(c, W, H);
  if (k < 1) full(c, A, W, H);
  if (k > 0) full(c, B, W, H, k);
}
/** Snapshot of a canvas into a scratch copy (to use the current picture as a source). */
function snap(src, W, H, key) {
  const c = scratch(key, W, H);
  c.getContext('2d').drawImage(src, 0, 0, W, H);
  return c;
}
/** Additive RGB split of `src` into c: red shifted by +d, green/blue by −d. */
function channelSplit(c, src, W, H, dx, dy = 0, key = 'fl:cs', scaleSplit = 0) {
  const R = scratch(`${key}:r`, W, H);
  const r = R.getContext('2d');
  r.drawImage(src, 0, 0, W, H);
  r.globalCompositeOperation = 'multiply';
  r.fillStyle = '#ff0000';
  r.fillRect(0, 0, W, H);
  r.globalCompositeOperation = 'destination-in';
  r.drawImage(src, 0, 0, W, H);
  const G = scratch(`${key}:g`, W, H);
  const g = G.getContext('2d');
  g.drawImage(src, 0, 0, W, H);
  g.globalCompositeOperation = 'multiply';
  g.fillStyle = '#00ffff';
  g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'destination-in';
  g.drawImage(src, 0, 0, W, H);
  c.save();
  c.fillStyle = '#000';
  c.fillRect(0, 0, W, H);
  c.globalCompositeOperation = 'lighter';
  if (scaleSplit) {
    placed(c, R, W, H, { s: 1 + scaleSplit });
    placed(c, G, W, H, { s: 1 - scaleSplit * 0.6 });
  } else {
    c.drawImage(R, dx, dy, W, H);
    c.drawImage(G, -dx, -dy, W, H);
  }
  c.restore();
}
/** Shared static noise tile (deterministic). */
let NOISE = null;
function noiseTile() {
  if (NOISE) return NOISE;
  NOISE = document.createElement('canvas');
  NOISE.width = NOISE.height = 256;
  const g = NOISE.getContext('2d');
  const d = g.createImageData(256, 256);
  let s = 12345;
  for (let i = 0; i < d.data.length; i += 4) {
    s = (s * 1103515245 + 12345) >>> 0;
    const v = (s >>> 16) & 255;
    d.data[i] = d.data[i + 1] = d.data[i + 2] = v;
    d.data[i + 3] = 255;
  }
  g.putImageData(d, 0, 0);
  return NOISE;
}
function drawNoise(c, W, H, alpha, seed, mode = 'overlay', scale = 1) {
  const N = noiseTile();
  c.save();
  c.globalAlpha = alpha;
  c.globalCompositeOperation = mode;
  const ox = Math.floor(hash(seed) * 256);
  const oy = Math.floor(hash(seed, 7) * 256);
  const step = 256 * scale;
  for (let y = -oy * scale; y < H; y += step) for (let x = -ox * scale; x < W; x += step) c.drawImage(N, x, y, step, step);
  c.restore();
}
/** Blurred copy (ctx.filter) at reduced resolution for speed. */
function blurCopy(src, W, H, px, key) {
  const d = 4;
  const w = Math.max(1, Math.round(W / d));
  const h = Math.max(1, Math.round(H / d));
  const c = scratch(key, w, h);
  const g = c.getContext('2d');
  g.drawImage(src, 0, 0, w, h); // opaque underlay: the blur filter fades the edges to transparent
  g.filter = `blur(${Math.max(0.1, px / d).toFixed(2)}px)`;
  g.drawImage(src, 0, 0, w, h);
  g.filter = 'none';
  return c;
}
const kx = (W) => W / 1920; // pixel sizes are designed at 1080p

/* ================================================================== */
/* Transitions                                                         */
/* ================================================================== */

/* ---------- reveal fields (value 0…1 = when each pixel switches) ---------- */
function vnoise(x, y) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  return lerp(lerp(hash(xi, yi), hash(xi + 1, yi), u), lerp(hash(xi, yi + 1), hash(xi + 1, yi + 1), u), v);
}
const fbm = (x, y) => vnoise(x, y) * 0.5 + vnoise(x * 2.03, y * 2.03) * 0.3 + vnoise(x * 4.1, y * 4.1) * 0.2;
function lin(x, y, a, ang) {
  const r = (ang * Math.PI) / 180;
  return (x - 0.5) * a * Math.cos(r) + (y - 0.5) * Math.sin(r);
}
/** Order of grid cells along a spiral from the outside in. */
function spiralOrder(cols, rows) {
  const ord = new Float32Array(cols * rows);
  let t = 0;
  let x0 = 0;
  let y0 = 0;
  let x1 = cols - 1;
  let y1 = rows - 1;
  while (x0 <= x1 && y0 <= y1) {
    for (let x = x0; x <= x1; x++) ord[y0 * cols + x] = t++;
    for (let y = y0 + 1; y <= y1; y++) ord[y * cols + x1] = t++;
    if (y0 < y1) for (let x = x1 - 1; x >= x0; x--) ord[y1 * cols + x] = t++;
    if (x0 < x1) for (let y = y1 - 1; y > y0; y--) ord[y * cols + x0] = t++;
    x0++;
    y0++;
    x1--;
    y1--;
  }
  return ord.map((v) => v / Math.max(1, t - 1));
}
const voronoiCache = new Map();
function seeds(n) {
  if (!voronoiCache.has(n)) voronoiCache.set(n, Array.from({ length: n }, (_, i) => [hash(i, 3), hash(i, 9), hash(i, 17)]));
  return voronoiCache.get(n);
}

function fieldFn(s, a) {
  const n = s.n || 8;
  const cols = Math.max(1, Math.round(n * a));
  const cell = (x, y) => [Math.min(cols - 1, Math.floor(x * cols)), Math.min(n - 1, Math.floor(y * n)), fract(x * cols), fract(y * n)];
  switch (s.field) {
    case 'linear':
      return (x, y) => lin(x, y, a, s.ang);
    case 'barn':
      return (x, y) => (s.axis === 'h' ? Math.abs(x - 0.5) : Math.abs(y - 0.5));
    case 'wave':
      return (x, y) => lin(x, y, a, s.ang) + 0.05 * Math.sin((s.ang % 180 === 0 ? y : x) * TAU * 3);
    case 'zigzag':
      return (x, y) => lin(x, y, a, s.ang) + 0.06 * Math.abs(fract((s.ang % 180 === 0 ? y : x) * 8) - 0.5);
    case 'brush':
      return (x, y) => lin(x, y, a, s.ang) + 0.12 * (fbm((s.ang % 180 === 0 ? y : x) * 9, lin(x, y, a, s.ang) * 3) - 0.5);
    case 'noise':
      return (x, y) => hash(Math.floor(x * s.cells * a), Math.floor(y * s.cells));
    case 'fbm':
      return (x, y) => fbm(x * a * s.scale * 2, y * s.scale * 2);
    case 'streak':
      return (x, y) => hash(Math.floor(y * 220)) * 0.7 + x * 0.3;
    case 'rain':
      return (x, y) => hash(Math.floor(x * 120 * a)) * 0.45 + y * 0.55;
    case 'bloomfbm':
      return (x, y) => Math.hypot((x - 0.5) * a, y - 0.5) * 0.9 + fbm(x * 6, y * 6) * 0.45;
    case 'swirlfbm':
      return (x, y) => {
        const u = (x - 0.5) * a;
        const v = y - 0.5;
        const r = Math.hypot(u, v);
        const th = Math.atan2(v, u) + r * 6;
        return fbm(Math.cos(th) * r * 6 + 9, Math.sin(th) * r * 6 + 9);
      };
    case 'cells': {
      const S = seeds(s.n);
      return (x, y) => {
        let best = 9;
        let id = 0;
        for (let i = 0; i < S.length; i++) {
          const d = Math.hypot((x - S[i][0]) * a, y - S[i][1]);
          if (d < best) {
            best = d;
            id = i;
          }
        }
        return S[id][2] * 0.6 + best * (s.hard ? 0.4 : 1.2);
      };
    }
    /* shapes (u, v centred; normalised later) */
    case 'circle':
      return (x, y) => Math.hypot((x - 0.5) * a, y - 0.5);
    case 'oval':
      return (x, y) => Math.hypot(x - 0.5, y - 0.5);
    case 'diamond':
      return (x, y) => Math.abs((x - 0.5) * a) + Math.abs(y - 0.5);
    case 'square':
      return (x, y) => Math.max(Math.abs((x - 0.5) * a), Math.abs(y - 0.5));
    case 'squircle':
      return (x, y) => (((x - 0.5) * a) ** 4 + (y - 0.5) ** 4) ** 0.25;
    case 'hex':
      return (x, y) => {
        const u = Math.abs((x - 0.5) * a);
        const v = Math.abs(y - 0.5);
        return Math.max(u * 0.866 + v * 0.5, v);
      };
    case 'triangle':
      return (x, y) => {
        const u = Math.abs((x - 0.5) * a);
        const v = 0.38 - y;
        return Math.max(u * 0.866 + v * 0.5, -v);
      };
    case 'star':
      return (x, y) => {
        const u = (x - 0.5) * a;
        const v = y - 0.5;
        const th = Math.atan2(v, u) + Math.PI / 2;
        return Math.hypot(u, v) / (0.62 + 0.38 * Math.abs(Math.cos((th * 5) / 2)) ** 3);
      };
    case 'heart':
      return (x, y) => {
        const u = (x - 0.5) * a;
        const v = 0.47 - y; // up
        return Math.hypot(u, v) / heartRadius(Math.atan2(v, u));
      };
    case 'plus':
      return (x, y) => {
        const u = Math.abs((x - 0.5) * a);
        const v = Math.abs(y - 0.5);
        return Math.min(Math.max(u * 4, v), Math.max(u, v * 4));
      };
    case 'xcross':
      return (x, y) => {
        const u0 = (x - 0.5) * a;
        const v0 = y - 0.5;
        const u = Math.abs((u0 + v0) * 0.707);
        const v = Math.abs((u0 - v0) * 0.707);
        return Math.min(Math.max(u * 4, v), Math.max(u, v * 4));
      };
    case 'ring':
      return (x, y) => Math.abs(Math.hypot((x - 0.5) * a, y - 0.5) - 0.32);
    case 'clock':
      return (x, y) => {
        const th = (Math.atan2((x - 0.5) * a, -(y - 0.5)) + TAU) % TAU;
        return s.rev ? 1 - th / TAU : th / TAU;
      };
    case 'fan':
      return (x, y) => fract(((Math.atan2((x - 0.5) * a, -(y - 0.5)) + TAU) % TAU) * (s.n / TAU));
    case 'rays':
      return (x, y) => {
        const u = (x - 0.5) * a;
        const v = y - 0.5;
        const th = (Math.atan2(v, u) + TAU) % TAU;
        return Math.abs(fract((th * s.n) / TAU) - 0.5) * 1.4 + Math.hypot(u, v) * 0.5;
      };
    case 'spiral':
      return (x, y) => {
        const u = (x - 0.5) * a;
        const v = y - 0.5;
        const r = Math.hypot(u, v);
        const th = (Math.atan2(v, u) + TAU) % TAU;
        return r * 1.6 + (th / TAU) * 0.35;
      };
    case 'rings':
      return (x, y) => fract(Math.hypot((x - 0.5) * a, y - 0.5) * s.n * 1.2);
    case 'dots':
    case 'diadots':
      return (x, y) => {
        const [i, j, lx, ly] = cell(x, y);
        const loc = s.field === 'dots' ? Math.hypot(lx - 0.5, ly - 0.5) / 0.707 : (Math.abs(lx - 0.5) + Math.abs(ly - 0.5));
        return loc * 0.75 + Math.hypot(i / cols - 0.5, j / n - 0.5) * 0.35;
      };
    case 'corner':
      return (x, y) => Math.hypot((x - s.cx) * a, y - s.cy);
    case 'keyhole':
      return (x, y) => {
        const u = (x - 0.5) * a;
        const v = y - 0.5;
        return Math.min(Math.hypot(u, v + 0.07), Math.max(Math.abs(u) * 2.4 - v * 0.6, Math.abs(v - 0.08) * 1.4));
      };
    /* panels & tiles */
    case 'blinds':
      return (x, y) => fract((s.axis === 'h' ? y : x) * n) + (s.axis === 'h' ? y : x) * 0.001;
    case 'cblinds':
      return (x, y) => fract(y * n) * 0.6 + x * 0.4;
    case 'checker':
      return (x, y) => {
        const [i, j, lx] = cell(x, y);
        return ((i + j) % 2) * 0.5 + lx * 0.5;
      };
    case 'rtiles':
      return (x, y) => {
        const [i, j] = cell(x, y);
        return hash(i + 1, j + 1);
      };
    case 'dtiles':
      return (x, y) => {
        const [i, j, lx] = cell(x, y);
        return ((i / cols + j / n) / 2) * 0.88 + lx * 0.12;
      };
    case 'ctiles':
      return (x, y) => {
        const [i, j] = cell(x, y);
        return Math.hypot((i + 0.5) / cols - 0.5, (j + 0.5) / n - 0.5) + hash(i, j) * 0.12;
      };
    case 'stiles': {
      const ord = spiralOrder(cols, n);
      return (x, y) => {
        const [i, j] = cell(x, y);
        return ord[j * cols + i];
      };
    }
    case 'snake':
      return (x, y) => {
        const [i, j] = cell(x, y);
        return (j * cols + (j % 2 ? cols - 1 - i : i)) / (cols * n);
      };
    case 'rows':
      return (x, y) => Math.floor(y * n) / n * 0.7 + x * 0.3;
    case 'cols':
      return (x, y) => Math.floor(x * cols) / cols * 0.7 + y * 0.3;
    case 'zip':
      return (x, y) => (Math.floor(y * n) % 2 ? 1 - x : x);
    case 'zipc':
      return (x, y) => (Math.floor(x * n) % 2 ? 1 - y : y);
    case 'stairs':
      return (x, y) => (Math.floor(x * cols) / cols + Math.floor(y * n) / n) / 2;
    case 'rbars':
      return (x) => hash(Math.floor(x * n) + 3);
    case 'rstrips':
      return (x, y) => hash(Math.floor(y * n) + 5) * 0.6 + x * 0.4;
    case 'dstripes':
      return (x, y) => fract(((x * a + y) * n) / (a + 1)) * 0.7 + x * 0.3;
    case 'gsquares':
    case 'gcircles':
      return (x, y) => {
        const [i, j, lx, ly] = cell(x, y);
        const loc = s.field === 'gsquares' ? Math.max(Math.abs(lx - 0.5), Math.abs(ly - 0.5)) * 2 : Math.hypot(lx - 0.5, ly - 0.5) * 1.414;
        return loc * 0.7 + ((i / cols + j / n) / 2) * 0.3;
      };
    case 'bricks':
      return (x, y) => {
        const j = Math.floor(y * n);
        const i = Math.floor(x * cols + (j % 2) * 0.5);
        return hash(i + 11, j + 5);
      };
    case 'comb':
      return (x, y) => {
        const along = s.axis === 'h' ? x : y;
        const k = Math.floor((s.axis === 'h' ? y : x) * n);
        return (k % 2 ? 1 - along : along) * 0.8 + (k / n) * 0.2;
      };
    case 'quarters':
      return (x, y) => {
        const q = [0, 1, 3, 2][(y >= 0.5) * 2 + (x >= 0.5)];
        return q * 0.25 + fract(x * 2) * 0.12 + fract(y * 2) * 0.12;
      };
    case 'thirds':
      return (x, y) => [0, 0.66, 0.33][Math.min(2, Math.floor(x * 3))] + y * 0.33;
    case 'msweep':
      return (x, y) => {
        const [i, j] = cell(x, y);
        return (i / cols) * 0.7 + hash(i, j) * 0.3;
      };
    case 'prain':
      return (x, y) => {
        const i = Math.floor(x * n);
        return y * 0.5 + hash(i + 2) * 0.5;
      };
    default:
      return (x, y) => x;
  }
}

/** Radius of the classic heart curve by angle (lookup), so the heart grows uniformly. */
let HEART = null;
function heartRadius(th) {
  if (!HEART) {
    HEART = new Float32Array(360).fill(0);
    for (let i = 0; i < 4000; i++) {
      const t = (i / 4000) * TAU;
      const hx = 16 * Math.sin(t) ** 3;
      const hy = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t) + 2;
      const b = Math.floor((((Math.atan2(hy, hx) + TAU) % TAU) / TAU) * 360) % 360;
      HEART[b] = Math.max(HEART[b], Math.hypot(hx, hy) / 17);
    }
    for (let i = 0; i < 360; i++) if (!HEART[i]) HEART[i] = HEART[(i + 359) % 360] || 0.5;
  }
  return Math.max(0.05, HEART[Math.floor((((th + TAU) % TAU) / TAU) * 360) % 360]);
}

const fields = new Map();
function getField(s, rw, rh) {
  const key = `${s.id}:${rw}x${rh}`;
  let f = fields.get(key);
  if (f) return f;
  const fn = fieldFn(s, rw / rh);
  f = new Float32Array(rw * rh);
  let mn = Infinity;
  let mx = -Infinity;
  for (let y = 0; y < rh; y++)
    for (let x = 0; x < rw; x++) {
      const v = fn((x + 0.5) / rw, (y + 0.5) / rh);
      f[y * rw + x] = v;
      if (v < mn) mn = v;
      if (v > mx) mx = v;
    }
  const span = mx - mn || 1;
  for (let i = 0; i < f.length; i++) {
    const v = (f[i] - mn) / span;
    f[i] = s.inv ? 1 - v : v;
  }
  fields.set(key, f);
  return f;
}

const masks = new Map();
function fieldTransition(c, A, B, p, W, H, s) {
  const rw = Math.max(16, Math.round(Math.min(W, s.hard ? 360 : 400)));
  const rh = Math.max(9, Math.round((rw * H) / W));
  const F = getField(s, rw, rh);
  const soft = s.soft ?? 0.03;
  const q = p * (1 + 2 * soft) - soft;
  const key = `${rw}x${rh}`;
  let m = masks.get(key);
  if (!m) {
    const M = document.createElement('canvas');
    M.width = rw;
    M.height = rh;
    const G = document.createElement('canvas');
    G.width = rw;
    G.height = rh;
    m = { M, G, md: M.getContext('2d').createImageData(rw, rh), gd: G.getContext('2d').createImageData(rw, rh) };
    masks.set(key, m);
  }
  const md = m.md.data;
  const glow = s.glow ? hexRgb(s.glow) : null;
  const gd = m.gd.data;
  const gw = 0.05;
  for (let i = 0, j = 0; i < F.length; i++, j += 4) {
    const v = F[i];
    const t = clamp((q - (v - soft)) / (2 * soft), 0, 1);
    md[j] = md[j + 1] = md[j + 2] = 255;
    md[j + 3] = (t * t * (3 - 2 * t) * 255) | 0;
    if (glow) {
      const b = Math.max(0, 1 - Math.abs(q - v) / gw) * (p > 0.02 && p < 0.98 ? 1 : 0);
      gd[j] = glow[0];
      gd[j + 1] = glow[1];
      gd[j + 2] = glow[2];
      gd[j + 3] = (b * b * 255) | 0;
    }
  }
  m.M.getContext('2d').putImageData(m.md, 0, 0);
  blackout(c, W, H);
  full(c, A, W, H);
  const T = scratch(`fl:ft:${W}`, W, H);
  const g = T.getContext('2d');
  if (B) g.drawImage(B, 0, 0, W, H);
  else blackout(g, W, H);
  g.globalCompositeOperation = 'destination-in';
  g.imageSmoothingEnabled = !s.hard;
  g.drawImage(m.M, 0, 0, W, H);
  g.globalCompositeOperation = 'source-over';
  c.drawImage(T, 0, 0);
  if (glow) {
    m.G.getContext('2d').putImageData(m.gd, 0, 0);
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.filter = `blur(${(6 * kx(W)).toFixed(1)}px)`;
    c.drawImage(m.G, 0, 0, W, H);
    c.filter = 'none';
    c.drawImage(m.G, 0, 0, W, H);
    c.restore();
  }
}

/* ---------- colour dips and blend-mode melts ---------- */
function dip(c, A, B, p, W, H, s) {
  blackout(c, W, H, s.color);
  if (p < 0.5) full(c, A, W, H, 1 - smooth(0.05, 0.5, p));
  else full(c, B, W, H, smooth(0.5, 0.95, p));
}
function melt(c, A, B, p, W, H, s) {
  const e = ease(p);
  blackout(c, W, H);
  full(c, A, W, H);
  c.save();
  c.globalCompositeOperation = s.op;
  full(c, B, W, H, Math.sin(Math.PI * Math.min(1, e * 1.4)) * 0.9);
  c.restore();
  full(c, B, W, H, smooth(0.45, 1, p));
}

/* ---------- glide & push ---------- */
function move(c, A, B, p, W, H, s) {
  const e = s.bounce ? easeOutBack(clamp(p, 0, 1) ** 1.6) : ease(p);
  blackout(c, W, H);
  if (s.mode === 'split') {
    const half = s.axis === 'h';
    full(c, B, W, H);
    const off = e * (half ? H / 2 : W / 2);
    for (const sgn of [-1, 1]) {
      c.save();
      c.beginPath();
      if (half) c.rect(0, sgn < 0 ? 0 : H / 2, W, H / 2);
      else c.rect(sgn < 0 ? 0 : W / 2, 0, W / 2, H);
      c.clip();
      c.drawImage(A, half ? 0 : sgn * off, half ? sgn * off : 0, W, H);
      c.restore();
    }
    return;
  }
  const r = (s.ang * Math.PI) / 180;
  const dx = Math.cos(r);
  const dy = Math.sin(r);
  const fx = Math.round(dx * 1000) / 1000;
  const fy = Math.round(dy * 1000) / 1000;
  const vx = fx * W;
  const vy = fy * H;
  const blurN = s.blur ? 6 : 1;
  const speed = Math.sin(Math.PI * p);
  const draw = (img, x, y, sc = 1, round = 0) => {
    if (!img) return;
    for (let k = 0; k < blurN; k++) {
      const o = blurN > 1 ? ((k - (blurN - 1) / 2) / blurN) * speed * 0.25 : 0;
      placed(c, img, W, H, { s: sc, dx: x + vx * o, dy: y + vy * o, a: blurN > 1 ? 1 / Math.sqrt(blurN) : 1, round });
    }
  };
  if (s.mode === 'push') {
    draw(A, vx * e, vy * e);
    draw(B, vx * (e - 1), vy * (e - 1));
  } else if (s.mode === 'cover') {
    full(c, A, W, H);
    c.save();
    c.shadowColor = 'rgba(0,0,0,0.5)';
    c.shadowBlur = 40 * kx(W);
    draw(B, vx * (e - 1), vy * (e - 1));
    c.restore();
  } else if (s.mode === 'uncover') {
    full(c, B, W, H);
    c.save();
    c.shadowColor = 'rgba(0,0,0,0.5)';
    c.shadowBlur = 40 * kx(W);
    draw(A, vx * e, vy * e);
    c.restore();
  } else if (s.mode === 'card') {
    const sc = 1 - 0.2 * Math.sin(Math.PI * p);
    const gap = 1 + 0.06;
    blackout(c, W, H, '#0d0e12');
    draw(A, vx * e * gap, vy * e * gap, sc, 28 * kx(W));
    draw(B, vx * (e - 1) * gap, vy * (e - 1) * gap, sc, 28 * kx(W));
  }
}

/* ---------- zoom & spin ---------- */
function zoom(c, A, B, p, W, H, s, t) {
  const e = ease(p);
  blackout(c, W, H);
  const rot = ((s.rot || 0) * Math.PI) / 180;
  const I = Math.sin(Math.PI * p);
  const shake = s.shake ? [Math.sin(t * 61) * 18 * I * kx(W), Math.cos(t * 53) * 12 * I * kx(W)] : [0, 0];
  const pulse = s.pulse ? 1 + 0.15 * Math.sin(Math.PI * p * 3) * I : 1;
  const orbit = s.orbit ? [Math.cos(p * Math.PI) * W * 0.12 * s.orbit, Math.sin(p * Math.PI) * H * 0.1] : [0, 0];
  const dy = (s.dy || 0) * H;
  if (s.keepB) {
    full(c, B, W, H);
    placed(c, A, W, H, { s: lerp(1, 0, e), r: rot * e });
    return;
  }
  if (s.overB) {
    full(c, A, W, H);
    placed(c, B, W, H, { s: lerp(0.001, 1, e), r: -rot * (1 - e) });
    return;
  }
  const kA = s.snap ? clamp(p * 2, 0, 1) : e;
  const kB = s.snap ? clamp(p * 2 - 1, 0, 1) : e;
  const sA = lerp(1, s.za, s.snap ? ease(kA) : kA) * pulse;
  const sB = lerp(s.zb, 1, s.snap ? ease(kB) : kB) * pulse;
  const mix = s.snap ? (p < 0.5 ? 0 : 1) : s.fade ? smooth(0.2, 0.8, p) : smooth(0.42, 0.58, p);
  const blur = s.blurfade ? I * 14 * kx(W) : 0;
  const layer = (img, sc, r, a, ox, oy) => {
    if (!img || a <= 0.002) return;
    if (blur > 0.3) c.filter = `blur(${blur.toFixed(1)}px)`;
    placed(c, img, W, H, { s: sc, r, a, dx: ox, dy: oy });
    if (s.radial) for (let k = 1; k <= 4; k++) placed(c, img, W, H, { s: sc * (1 + 0.04 * k * I), r, a: a * 0.22 * I, dx: ox, dy: oy });
    if (s.spinblur) for (let k = 1; k <= 4; k++) placed(c, img, W, H, { s: sc, r: r + 0.03 * k * I * Math.sign(s.rot), a: a * 0.22 * I, dx: ox, dy: oy });
    c.filter = 'none';
  };
  layer(A, sA, rot * e, 1 - mix, shake[0] + orbit[0] * e + dy * e, shake[1] + orbit[1] * e + dy * e);
  layer(B, sB, -rot * (1 - e), mix, shake[0] - orbit[0] * (1 - e) - dy * (1 - e), shake[1] - orbit[1] * (1 - e) - dy * (1 - e));
  if (s.flash) {
    const f = Math.max(0, 1 - Math.abs(p - 0.5) * 3.2);
    c.save();
    c.globalCompositeOperation = 'screen';
    c.fillStyle = rgba(s.tint || '#ffffff', f);
    c.fillRect(0, 0, W, H);
    c.restore();
  }
}

/* ---------- light bursts ---------- */
function light(c, A, B, p, W, H, s) {
  const I = Math.sin(Math.PI * p) ** 1.4;
  const col = s.color;
  crossAB(c, A, B, p, W, H, s.style === 'flash' ? 0.48 : 0.3, s.style === 'flash' ? 0.52 : 0.7);
  c.save();
  c.globalCompositeOperation = 'screen';
  const k = kx(W);
  switch (s.style) {
    case 'flash': {
      c.fillStyle = rgba(col, 0.85 * I);
      c.fillRect(0, 0, W, H);
      c.fillStyle = `rgba(255,255,255,${(0.8 * I ** 4).toFixed(3)})`;
      c.fillRect(0, 0, W, H);
      break;
    }
    case 'leak': {
      const x = lerp(-0.3, 1.3, p) * W;
      for (const [ox, oy, r] of [
        [0, 0.35, 0.9],
        [-0.25, 0.8, 0.6],
      ]) {
        const g = c.createRadialGradient(x + ox * W, oy * H, 0, x + ox * W, oy * H, r * W);
        g.addColorStop(0, rgba(col, 0.95 * I));
        g.addColorStop(0.45, rgba(col, 0.45 * I));
        g.addColorStop(1, rgba(col, 0));
        c.fillStyle = g;
        c.fillRect(0, 0, W, H);
      }
      break;
    }
    case 'streak': {
      const y = H * lerp(0.35, 0.6, p);
      const g = c.createLinearGradient(0, 0, W, 0);
      g.addColorStop(0, rgba(col, 0));
      g.addColorStop(0.5, rgba(col, I));
      g.addColorStop(1, rgba(col, 0));
      c.fillStyle = g;
      c.fillRect(0, y - 70 * k * I, W, 140 * k * I);
      c.fillStyle = `rgba(255,255,255,${I.toFixed(3)})`;
      c.fillRect(0, y - 3 * k, W, 6 * k);
      const r = c.createRadialGradient(W / 2, y, 0, W / 2, y, W * 0.4);
      r.addColorStop(0, rgba(col, 0.8 * I));
      r.addColorStop(1, rgba(col, 0));
      c.fillStyle = r;
      c.fillRect(0, 0, W, H);
      break;
    }
    case 'bloom': {
      const src = snap(c.canvas, W, H, `fl:lb:${W}`);
      const b = blurCopy(src, W, H, 40 * k, `fl:lbb:${W}`);
      c.globalAlpha = 0.75 * I;
      c.drawImage(b, 0, 0, W, H);
      c.fillStyle = rgba(col, 0.22 * I);
      c.fillRect(0, 0, W, H);
      break;
    }
    case 'bokeh': {
      for (let i = 0; i < 34; i++) {
        const x = hash(i, 1) * W;
        const y = (hash(i, 2) * 1.2 - 0.1 - p * 0.15) * H;
        const r = (20 + hash(i, 3) * 90) * k * (0.6 + I);
        const g = c.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, rgba(col, 0.7 * I));
        g.addColorStop(0.75, rgba(col, 0.45 * I));
        g.addColorStop(1, rgba(col, 0));
        c.fillStyle = g;
        c.beginPath();
        c.arc(x, y, r, 0, TAU);
        c.fill();
      }
      break;
    }
    case 'burn': {
      const g = c.createRadialGradient(W / 2, H / 2, H * 0.15 * (1 - I), W / 2, H / 2, W * 0.75);
      g.addColorStop(0, rgba(col, 0));
      g.addColorStop(0.6, rgba(col, 0.6 * I));
      g.addColorStop(1, `rgba(255,240,200,${(0.8 * I).toFixed(3)})`);
      c.fillStyle = g;
      c.fillRect(0, 0, W, H);
      for (let i = 0; i < 6; i++) {
        const x = hash(i, 5) * W;
        const y = hash(i, 6) * H;
        const r = (0.2 + hash(i, 7) * 0.35) * W * I;
        const b = c.createRadialGradient(x, y, 0, x, y, Math.max(1, r));
        b.addColorStop(0, rgba(col, 0.35 * I));
        b.addColorStop(1, rgba(col, 0));
        c.fillStyle = b;
        c.fillRect(0, 0, W, H);
      }
      break;
    }
  }
  c.restore();
}

/* ---------- glitch lab ---------- */
function glitch(c, A, B, p, W, H, s, t) {
  const I = Math.max(0, 1 - Math.abs(p - 0.5) * 2) ** 0.7 * s.k;
  const step = Math.floor(p * 24);
  const k = kx(W);
  const base = scratch(`fl:gb:${W}`, W, H);
  crossAB(base.getContext('2d'), A, B, p, W, H, 0.46, 0.54);
  blackout(c, W, H);
  switch (s.style) {
    case 'rgbshift':
      channelSplit(c, base, W, H, 40 * k * I, 0, `fl:g1:${W}`);
      break;
    case 'sliceshift':
    case 'columnshift': {
      c.drawImage(base, 0, 0);
      const n = 14;
      for (let i = 0; i < n; i++) {
        if (hash(i, step) > 0.6) continue;
        const off = (hash(i, step + 9) - 0.5) * 240 * k * I;
        if (s.style === 'sliceshift') {
          const y = hash(i, step + 3) * H;
          const h = (6 + hash(i, step + 4) * 70) * k;
          c.drawImage(base, 0, y, W, h, off, y, W, h);
        } else {
          const x = hash(i, step + 3) * W;
          const w = (6 + hash(i, step + 4) * 90) * k;
          c.drawImage(base, x, 0, w, H, x, off, w, H);
        }
      }
      break;
    }
    case 'blocknoise': {
      c.drawImage(base, 0, 0);
      for (let i = 0; i < 26 * I; i++) {
        const w = (30 + hash(i, step) * 220) * k;
        const h = (10 + hash(i, step + 1) * 80) * k;
        const x = hash(i, step + 2) * W;
        const y = hash(i, step + 3) * H;
        c.drawImage(base, hash(i, step + 4) * W, hash(i, step + 5) * H, w, h, x, y, w, h);
        if (hash(i, step + 6) > 0.7) {
          c.fillStyle = ['rgba(255,0,80,.5)', 'rgba(0,255,220,.5)', 'rgba(255,255,255,.4)'][i % 3];
          c.fillRect(x, y, w, h * 0.3);
        }
      }
      break;
    }
    case 'scanjitter': {
      const rows = 90;
      const h = H / rows;
      for (let r = 0; r < rows; r++) {
        const off = (vnoise(r * 0.3, step * 0.7) - 0.5) * 160 * k * I;
        c.drawImage(base, 0, r * h, W, h + 1, off, r * h, W, h + 1);
      }
      break;
    }
    case 'pixelmelt': {
      const n = Math.max(8, Math.round(W / (1 + I * 60 * k)));
      const sm = scratch(`fl:gp:${W}`, n, Math.max(1, Math.round((n * H) / W)));
      sm.getContext('2d').drawImage(base, 0, 0, sm.width, sm.height);
      c.imageSmoothingEnabled = false;
      c.drawImage(sm, 0, 0, W, H);
      c.imageSmoothingEnabled = true;
      break;
    }
    case 'taperoll': {
      const off = (I * H * 0.6 * (p < 0.5 ? 1 : -1)) % H;
      c.drawImage(base, 0, off);
      c.drawImage(base, 0, off - H * Math.sign(off || 1));
      c.fillStyle = `rgba(255,255,255,${0.25 * I})`;
      c.fillRect(0, (off + H) % H, W, 18 * k);
      drawNoise(c, W, H, 0.3 * I, step, 'overlay');
      break;
    }
    case 'signaltear': {
      const y = H * (0.3 + 0.4 * hash(step));
      c.drawImage(base, 0, 0, W, y, -120 * k * I, 0, W, y);
      c.drawImage(base, 0, y, W, H - y, 160 * k * I, y, W, H - y);
      c.fillStyle = `rgba(255,255,255,${0.6 * I})`;
      c.fillRect(0, y - 2 * k, W, 4 * k);
      break;
    }
    case 'chromawave': {
      const rows = 60;
      const h = H / rows;
      const T = scratch(`fl:gw:${W}`, W, H);
      const g = T.getContext('2d');
      for (let r = 0; r < rows; r++) g.drawImage(base, 0, r * h, W, h + 1, Math.sin(r * 0.35 + p * 12) * 70 * k * I, r * h, W, h + 1);
      channelSplit(c, T, W, H, 18 * k * I, 0, `fl:g2:${W}`);
      break;
    }
    case 'staticburst':
      c.drawImage(base, 0, 0);
      drawNoise(c, W, H, I, step, 'source-over', 0.5 + hash(step));
      break;
    case 'interlace': {
      c.drawImage(base, 0, 0);
      const h = 4 * k;
      for (let y = 0; y < H; y += h * 2) c.drawImage(p < 0.5 ? (B || base) : A, 0, y, W, h, (hash(y, step) - 0.5) * 60 * k * I, y, W, h);
      break;
    }
    case 'framestutter': {
      const q = Math.floor(p * 8) / 8;
      const sc = 1 + 0.08 * hash(Math.floor(p * 8)) * I;
      const b2 = scratch(`fl:gs:${W}`, W, H);
      crossAB(b2.getContext('2d'), A, B, q, W, H, 0.4, 0.6);
      placed(c, b2, W, H, { s: sc, dx: (hash(Math.floor(p * 8), 2) - 0.5) * 40 * k * I });
      break;
    }
    case 'colourcrush':
      c.filter = `contrast(${1 + 2 * I}) saturate(${1 + 2.5 * I}) hue-rotate(${Math.round(120 * I * (hash(step) - 0.5))}deg)`;
      c.drawImage(base, 0, 0);
      c.filter = 'none';
      break;
    case 'mirrorglitch': {
      c.drawImage(base, 0, 0);
      for (let i = 0; i < 6; i++) {
        if (hash(i, step) > I) continue;
        const y = hash(i, step + 1) * H;
        const h = (20 + hash(i, step + 2) * 120) * k;
        c.save();
        c.translate(W, 0);
        c.scale(-1, 1);
        c.drawImage(base, 0, y, W, h, 0, y, W, h);
        c.restore();
      }
      break;
    }
    case 'invertpop':
      c.filter = hash(step) < I ? 'invert(1)' : 'none';
      c.drawImage(base, 0, 0);
      c.filter = 'none';
      break;
    default:
      c.drawImage(base, 0, 0);
  }
}

const KINDS = { field: fieldTransition, dip, melt, move, zoom, light, glitch };
for (const s of FLARE_TRANSITIONS) {
  const fn = KINDS[s.kind];
  if (fn) FX_TRANSITIONS[s.id] = (c, A, B, p, W, H, t = 0) => fn(c, A, B, clamp(p, 0, 1), W, H, s, t);
}

/* ================================================================== */
/* Effects — op interpreter                                            */
/* ================================================================== */
const frozen = new Map();
function cur(o, W, H) {
  return snap(o.canvas, W, H, `fl:cur:${W}`);
}
function lum(src, W, H, key, n) {
  // small luminance grid (for halftones)
  const w = Math.max(1, Math.round(W / n));
  const h = Math.max(1, Math.round(H / n));
  const c = scratch(key, w, h);
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(src, 0, 0, w, h);
  return { w, h, d: g.getImageData(0, 0, w, h).data };
}
function edgesOf(src, W, H, key) {
  const E = scratch(key, W, H);
  const g = E.getContext('2d');
  g.filter = 'grayscale(1)';
  g.drawImage(src, 0, 0, W, H);
  g.globalCompositeOperation = 'difference';
  g.drawImage(src, 2 * kx(W) + 0.5, 1.5 * kx(W) + 0.5, W, H);
  g.globalCompositeOperation = 'source-over';
  g.filter = 'none';
  const E2 = scratch(`${key}:2`, W, H);
  const g2 = E2.getContext('2d');
  g2.filter = 'grayscale(1) brightness(6) contrast(1.35)'; // amplify first: contrast pivots at mid-grey and would crush faint edges
  g2.drawImage(E, 0, 0);
  g2.filter = 'none';
  return E2;
}
function ringWarp(o, F, W, H, fnScale, fnRot, n = 28) {
  blackout(o, W, H);
  const R = Math.hypot(W, H) / 2;
  for (let i = n; i >= 1; i--) {
    const r = (i / n) * R;
    o.save();
    o.beginPath();
    o.arc(W / 2, H / 2, r, 0, TAU);
    o.clip();
    placed(o, F, W, H, { s: fnScale(i / n), r: fnRot(i / n) });
    o.restore();
  }
}
function particles(o, W, H, t, { n, color, seed = 1, kind }) {
  const k = kx(W);
  o.save();
  o.globalCompositeOperation = kind === 'rain' ? 'source-over' : 'screen';
  for (let i = 0; i < n; i++) {
    const a = hash(i, seed);
    const b = hash(i, seed + 1);
    const sp = 0.4 + hash(i, seed + 2);
    if (kind === 'bokeh') {
      const x = fract(a + t * 0.01 * sp) * W;
      const y = fract(b - t * 0.02 * sp) * H;
      const r = (30 + hash(i, seed + 3) * 90) * k;
      const g = o.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, rgba(color, 0.6));
      g.addColorStop(0.8, rgba(color, 0.42));
      g.addColorStop(1, rgba(color, 0));
      o.fillStyle = g;
      o.beginPath();
      o.arc(x, y, r, 0, TAU);
      o.fill();
    } else if (kind === 'embers') {
      const x = (a * W + Math.sin(t * sp + i) * 30 * k) % W;
      const y = H - fract(b + t * (kind === 'embers' ? 0.08 : 0.05) * sp) * H * 1.1;
      const r = (2 + hash(i, seed + 3) * 4) * k;
      const g = o.createRadialGradient(x, y, 0, x, y, r * 4);
      g.addColorStop(0, rgba(color, 0.95));
      g.addColorStop(0.3, rgba(color, 0.5));
      g.addColorStop(1, rgba(color, 0));
      o.fillStyle = g;
      o.fillRect(x - r * 4, y - r * 4, r * 8, r * 8);
    } else if (kind === 'sparkle') {
      const x = a * W;
      const y = b * H;
      const tw = 0.5 + 0.5 * Math.sin(t * (2 + sp * 3) + i);
      const r = (5 + hash(i, seed + 3) * 14) * k * tw;
      o.fillStyle = rgba(color, 0.9 * tw);
      o.beginPath();
      o.moveTo(x - r * 2.2, y);
      o.lineTo(x - r * 0.25, y - r * 0.25);
      o.lineTo(x, y - r * 2.2);
      o.lineTo(x + r * 0.25, y - r * 0.25);
      o.lineTo(x + r * 2.2, y);
      o.lineTo(x + r * 0.25, y + r * 0.25);
      o.lineTo(x, y + r * 2.2);
      o.lineTo(x - r * 0.25, y + r * 0.25);
      o.fill();
    } else if (kind === 'snow') {
      const x = (a * W + Math.sin(t * sp + i) * 40 * k + W) % W;
      const y = fract(b + t * 0.06 * sp) * H;
      o.fillStyle = `rgba(255,255,255,${0.5 + 0.4 * sp / 1.4})`;
      o.beginPath();
      o.arc(x, y, (1.5 + sp * 3) * k, 0, TAU);
      o.fill();
    } else if (kind === 'rain') {
      const x = a * W;
      const y = fract(b + t * 0.9 * sp) * H;
      o.strokeStyle = 'rgba(210,225,255,0.35)';
      o.lineWidth = 1.5 * k;
      o.beginPath();
      o.moveTo(x, y);
      o.lineTo(x - 6 * k, y + 40 * k * sp);
      o.stroke();
    }
  }
  o.restore();
}

const OPS = {
  base(o, F, W, H, t, a) {
    o.save();
    if (a.filter) o.filter = a.filter;
    o.globalAlpha = a.alpha ?? 1;
    o.drawImage(F, 0, 0, W, H);
    o.restore();
  },
  grad(o, F, W, H, t, a) {
    const g = a.dir === 'v' ? o.createLinearGradient(0, 0, 0, H) : o.createLinearGradient(0, H, W, 0);
    g.addColorStop(0, a.colors[0]);
    g.addColorStop(1, a.colors[1]);
    o.save();
    o.globalCompositeOperation = a.blend || 'soft-light';
    o.globalAlpha = a.alpha ?? 0.5;
    o.fillStyle = g;
    o.fillRect(0, 0, W, H);
    o.restore();
  },
  vignette(o, F, W, H, t, a) {
    const g = o.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, Math.hypot(W, H) * 0.55);
    g.addColorStop(0, rgba(a.color || '#000000', 0));
    g.addColorStop(1, rgba(a.color || '#000000', a.k ?? 0.8));
    o.fillStyle = g;
    o.fillRect(0, 0, W, H);
  },
  grain(o, F, W, H, t, a) {
    drawNoise(o, W, H, a.k ?? 0.3, Math.floor(t * 24), 'overlay', Math.max(0.5, kx(W)));
  },
  static(o, F, W, H, t, a) {
    drawNoise(o, W, H, a.k ?? 0.4, Math.floor(t * 30), 'source-over', Math.max(0.5, kx(W)));
  },
  scratch(o, F, W, H, t, a) {
    const s = Math.floor(t * 12);
    o.save();
    o.strokeStyle = 'rgba(255,255,255,0.35)';
    o.lineWidth = 1.5 * kx(W);
    for (let i = 0; i < (a.n || 3); i++) {
      if (hash(i, s) > 0.6) continue;
      const x = hash(i, s + 1) * W;
      o.beginPath();
      o.moveTo(x, 0);
      o.lineTo(x + (hash(i, s + 2) - 0.5) * 20, H);
      o.stroke();
    }
    o.restore();
  },
  dust(o, F, W, H, t, a) {
    const s = Math.floor(t * 12);
    o.save();
    for (let i = 0; i < (a.n || 30); i++) {
      if (hash(i, s) > 0.5) continue;
      o.fillStyle = hash(i, s + 3) > 0.5 ? 'rgba(0,0,0,0.55)' : 'rgba(255,255,255,0.45)';
      o.beginPath();
      o.arc(hash(i, s + 1) * W, hash(i, s + 2) * H, (0.8 + hash(i, s + 4) * 2.5) * kx(W), 0, TAU);
      o.fill();
    }
    o.restore();
  },
  flicker(o, F, W, H, t, a) {
    const v = (hash(Math.floor(t * 18)) - 0.5) * 2 * (a.k ?? 0.1);
    o.save();
    o.fillStyle = v > 0 ? `rgba(255,255,255,${v})` : `rgba(0,0,0,${-v})`;
    o.fillRect(0, 0, W, H);
    o.restore();
  },
  weave(o, F, W, H, t, a) {
    const c = cur(o, W, H);
    blackout(o, W, H);
    const k = (a.k ?? 1) * kx(W);
    placed(o, c, W, H, { s: 1.01, dx: (vnoise(t * 8, 1) - 0.5) * 4 * k, dy: (vnoise(t * 8, 5) - 0.5) * 6 * k });
  },
  jitter(o, F, W, H, t, a) {
    const s = Math.floor(t * 10);
    if (hash(s) > 0.35) return;
    const c = cur(o, W, H);
    blackout(o, W, H);
    o.drawImage(c, (hash(s, 2) - 0.5) * (a.k ?? 6) * 4 * kx(W), 0);
  },
  scan(o, F, W, H, t, a) {
    const step = Math.max(2, Math.round(3 * (H / 540)));
    o.save();
    o.fillStyle = `rgba(0,0,0,${a.k ?? 0.25})`;
    for (let y = 0; y < H; y += step) o.fillRect(0, y, W, Math.max(1, step / 2.5));
    o.restore();
  },
  chroma(o, F, W, H, t, a) {
    const c = cur(o, W, H);
    const px = (a.px ?? 4) * kx(W) * (a.pulse ? 0.4 + 0.6 * Math.abs(Math.sin(t * 5)) : 1);
    channelSplit(o, c, W, H, px, 0, `fl:ch:${W}`, a.radial ? 0.012 : 0);
  },
  tapeband(o, F, W, H, t, a) {
    const y = fract(t * (a.fast ? 0.6 : 0.15)) * H * 1.2 - H * 0.1;
    const h = 40 * kx(W);
    const c = cur(o, W, H);
    o.drawImage(c, 0, y, W, h, 20 * kx(W), y, W, h);
    o.save();
    o.globalAlpha = 0.35;
    o.beginPath();
    o.rect(0, y, W, h);
    o.clip();
    drawNoise(o, W, H, 0.6, Math.floor(t * 30), 'screen');
    o.restore();
  },
  stamp(o, F, W, H, t, a) {
    const k = kx(W);
    o.save();
    o.font = `600 ${Math.round(38 * k)}px "JetBrains Mono", monospace`;
    o.fillStyle = 'rgba(255,255,255,0.9)';
    o.shadowColor = 'rgba(0,0,0,0.6)';
    o.shadowBlur = 6 * k;
    o.textBaseline = 'top';
    const blink = Math.floor(t * 2) % 2 === 0;
    o.fillText(a.text.replace('●', blink ? '●' : ' '), 60 * k, 50 * k);
    if (a.date) {
      o.textBaseline = 'bottom';
      o.fillText('JAN 01 2000  12:00 PM', 60 * k, H - 50 * k);
    }
    o.restore();
  },
  bloom(o, F, W, H, t, a) {
    const c = cur(o, W, H);
    const b = blurCopy(c, W, H, (a.blur ?? 18) * kx(W), `fl:bl:${W}`);
    o.save();
    o.globalCompositeOperation = a.mode || 'screen';
    o.globalAlpha = (a.k ?? 0.5) * (a.pulse ? 0.5 + 0.5 * Math.sin(t * 3) : 1);
    o.drawImage(b, 0, 0, W, H);
    o.restore();
  },
  pixelate(o, F, W, H, t, a) {
    const src = o.canvas.width && OPS._hasBase ? cur(o, W, H) : F;
    let n = a.n ?? 48;
    if (a.pulse) n = Math.round(n * (1 + 0.5 * Math.sin(t * 3)) + 24);
    const w = Math.max(4, Math.round(n));
    const h = Math.max(3, Math.round((w * H) / W));
    const s = scratch(`fl:px:${W}`, w, h);
    s.getContext('2d').drawImage(src, 0, 0, w, h);
    blackout(o, W, H);
    o.imageSmoothingEnabled = !!a.smooth;
    o.drawImage(s, 0, 0, W, H);
    o.imageSmoothingEnabled = true;
  },
  tilegrid(o, F, W, H, t, a) {
    const n = a.n ?? 64;
    const cw = W / Math.max(4, Math.round(n));
    o.save();
    o.strokeStyle = a.lead ? 'rgba(10,10,10,0.9)' : 'rgba(0,0,0,0.25)';
    o.lineWidth = (a.lead ? 4 : 1) * kx(W);
    o.beginPath();
    for (let x = 0; x <= W; x += cw) {
      o.moveTo(x, 0);
      o.lineTo(x, H);
    }
    for (let y = 0; y <= H; y += cw) {
      o.moveTo(0, y);
      o.lineTo(W, y);
    }
    o.stroke();
    o.restore();
  },
  frame(o, F, W, H, t, a) {
    const k = kx(W);
    o.save();
    if (a.style === 'film') {
      const bw = 90 * k;
      o.fillStyle = '#0b0b0b';
      o.fillRect(0, 0, bw, H);
      o.fillRect(W - bw, 0, bw, H);
      o.fillStyle = '#e9e2d2';
      const off = (t * 220 * k) % (70 * k);
      for (let y = -70 * k + off; y < H; y += 70 * k) {
        o.beginPath();
        o.roundRect(28 * k, y, 34 * k, 40 * k, 6 * k);
        o.roundRect(W - 62 * k, y, 34 * k, 40 * k, 6 * k);
        o.fill();
      }
    } else if (a.style === 'instant' || a.style === 'postcard') {
      const c = cur(o, W, H);
      const m = (a.style === 'instant' ? 70 : 40) * k;
      blackout(o, W, H, a.style === 'instant' ? '#f4f1ea' : '#fbf7ee');
      const bottom = a.style === 'instant' ? 140 * k : m;
      o.drawImage(c, m, m, W - 2 * m, H - m - bottom);
      if (a.style === 'postcard') {
        o.strokeStyle = '#c9392b';
        o.lineWidth = 6 * k;
        o.setLineDash([24 * k, 14 * k]);
        o.strokeRect(m / 2, m / 2, W - m, H - m);
        o.setLineDash([]);
        o.fillStyle = '#c9392b';
        o.fillRect(W - m - 160 * k, m + 20 * k, 130 * k, 150 * k);
      }
    } else if (a.style === 'iris') {
      const g = o.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.62);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(1, 'rgba(0,0,0,1)');
      o.fillStyle = g;
      o.fillRect(0, 0, W, H);
    }
    o.restore();
  },
  leak(o, F, W, H, t, a) {
    const x = ((a.x ?? 0.1) + 0.12 * Math.sin(t * 0.7 + (a.phase || 0))) * W;
    const y = (a.y ?? 0.3) * H + 0.1 * H * Math.cos(t * 0.5 + (a.phase || 0));
    const r = W * (0.55 + 0.1 * Math.sin(t * 1.3));
    const g = o.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rgba(a.color, 0.75));
    g.addColorStop(0.5, rgba(a.color, 0.28));
    g.addColorStop(1, rgba(a.color, 0));
    o.save();
    o.globalCompositeOperation = 'screen';
    o.fillStyle = g;
    o.fillRect(0, 0, W, H);
    o.restore();
  },
  letterbox(o, F, W, H, t, a) {
    o.fillStyle = '#000';
    const h = H * (a.k ?? 0.12);
    o.fillRect(0, 0, W, h);
    o.fillRect(0, H - h, W, h);
  },
  halftone(o, F, W, H, t, a) {
    const size = (a.size ?? 7) * kx(W) * 1.5;
    const L = lum(cur(o, W, H), W, H, `fl:ht:${W}`, size);
    o.save();
    if (!a.blend) {
      o.fillStyle = '#f3ecdd';
      o.fillRect(0, 0, W, H);
    }
    o.globalCompositeOperation = a.blend || 'source-over';
    o.globalAlpha = a.alpha ?? 1;
    o.fillStyle = a.color || '#000';
    o.beginPath();
    const cw = W / L.w;
    const ch = H / L.h;
    for (let y = 0; y < L.h; y++)
      for (let x = 0; x < L.w; x++) {
        const i = (y * L.w + x) * 4;
        const l = (L.d[i] * 0.3 + L.d[i + 1] * 0.59 + L.d[i + 2] * 0.11) / 255;
        const r = (1 - l) * cw * 0.62;
        if (r < 0.3) continue;
        const cx = (x + 0.5 + (y % 2) * 0.5) * cw;
        o.moveTo(cx + r, (y + 0.5) * ch);
        o.arc(cx, (y + 0.5) * ch, r, 0, TAU);
      }
    o.fill();
    o.restore();
  },
  paper(o, F, W, H, t, a) {
    o.save();
    if (a.tint) {
      o.globalCompositeOperation = 'multiply';
      o.fillStyle = a.tint;
      o.globalAlpha = 0.6;
      o.fillRect(0, 0, W, H);
    }
    o.restore();
    drawNoise(o, W, H, a.alpha ?? 0.25, 3, 'multiply', 2 * Math.max(0.5, kx(W)));
  },
  burn(o, F, W, H, t, a) {
    const g = o.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, Math.hypot(W, H) * 0.55);
    const p = 0.6 + 0.2 * Math.sin(t * 1.7);
    g.addColorStop(0, rgba(a.color, 0));
    g.addColorStop(0.7, rgba(a.color, 0.45 * p));
    g.addColorStop(1, `rgba(255,235,180,${0.85 * p})`);
    o.save();
    o.globalCompositeOperation = 'screen';
    o.fillStyle = g;
    o.fillRect(0, 0, W, H);
    o.restore();
  },
  beam(o, F, W, H, t) {
    const g = o.createRadialGradient(W / 2, -H * 0.2, 0, W / 2, -H * 0.2, H * 1.3);
    g.addColorStop(0, 'rgba(255,245,220,0.35)');
    g.addColorStop(1, 'rgba(255,245,220,0)');
    o.save();
    o.globalCompositeOperation = 'screen';
    o.fillStyle = g;
    o.fillRect(0, 0, W, H);
    o.restore();
    particles(o, W, H, t, { n: 30, color: '#fff7e0', kind: 'snow', seed: 41 });
  },
  slices(o, F, W, H, t, a) {
    const s = Math.floor(t * 10);
    if (hash(s, 1) > 0.55) return;
    const c = cur(o, W, H);
    for (let i = 0; i < 10; i++) {
      const y = hash(i, s) * H;
      const h = (8 + hash(i, s + 1) * 60) * kx(W);
      o.drawImage(c, 0, y, W, h, (hash(i, s + 2) - 0.5) * 160 * kx(W) * (a.k ?? 1), y, W, h);
    }
  },
  blocks(o, F, W, H, t, a) {
    const s = Math.floor(t * 12);
    const c = cur(o, W, H);
    for (let i = 0; i < 18 * (a.k ?? 1); i++) {
      if (hash(i, s) > 0.5) continue;
      const w = (30 + hash(i, s + 1) * 200) * kx(W);
      const h = (10 + hash(i, s + 2) * 60) * kx(W);
      o.drawImage(c, hash(i, s + 3) * W, hash(i, s + 4) * H, w, h, hash(i, s + 5) * W, hash(i, s + 6) * H, w, h);
    }
  },
  flare(o, F, W, H, t, a) {
    const k = kx(W);
    const x = W * (0.15 + 0.7 * fract(t * 0.12));
    const y = H * 0.3;
    o.save();
    o.globalCompositeOperation = 'lighter';
    const g = o.createRadialGradient(x, y, 0, x, y, 260 * k);
    g.addColorStop(0, 'rgba(255,255,255,0.9)');
    g.addColorStop(0.15, rgba(a.color, 0.6));
    g.addColorStop(1, rgba(a.color, 0));
    o.fillStyle = g;
    o.fillRect(0, 0, W, H);
    const s = o.createLinearGradient(0, 0, W, 0);
    s.addColorStop(0, rgba(a.color, 0));
    s.addColorStop(x / W, rgba(a.color, 0.55));
    s.addColorStop(1, rgba(a.color, 0));
    o.fillStyle = s;
    o.fillRect(0, y - 3 * k, W, 6 * k);
    for (let i = 1; i <= 4; i++) {
      const gx = W / 2 + (W / 2 - x) * i * 0.45;
      const gy = H / 2 + (H / 2 - y) * i * 0.45;
      o.fillStyle = rgba(a.color, 0.12);
      o.beginPath();
      o.arc(gx, gy, (30 + i * 22) * k, 0, TAU);
      o.fill();
    }
    o.restore();
  },
  rays(o, F, W, H, t, a) {
    const n = a.n ?? 14;
    const sx = W * 0.15;
    const sy = -H * 0.1;
    o.save();
    o.globalCompositeOperation = 'screen';
    for (let i = 0; i < n; i++) {
      const ang = 0.2 + (i / n) * 1.3 + Math.sin(t * 0.4 + i) * 0.03;
      const w = 0.02 + hash(i, 4) * 0.04;
      const g = o.createRadialGradient(sx, sy, 0, sx, sy, Math.hypot(W, H));
      g.addColorStop(0, rgba(a.color, 0.4 * (0.5 + 0.5 * Math.sin(t * 0.8 + i * 1.7))));
      g.addColorStop(1, rgba(a.color, 0));
      o.fillStyle = g;
      o.beginPath();
      o.moveTo(sx, sy);
      o.arc(sx, sy, Math.hypot(W, H) * 1.2, ang, ang + w);
      o.closePath();
      o.fill();
    }
    o.restore();
  },
  bokeh(o, F, W, H, t, a) {
    particles(o, W, H, t, { n: a.n ?? 24, color: a.color, seed: a.seed ?? 1, kind: 'bokeh' });
  },
  sparkle(o, F, W, H, t, a) {
    particles(o, W, H, t, { n: a.n ?? 40, color: a.color, seed: 5, kind: 'sparkle' });
  },
  embers(o, F, W, H, t, a) {
    particles(o, W, H, a.slow ? t * 0.4 : t, { n: a.n ?? 50, color: a.color, seed: 11, kind: 'embers' });
  },
  snow(o, F, W, H, t, a) {
    particles(o, W, H, t, { n: a.n ?? 100, color: '#fff', seed: 21, kind: 'snow' });
  },
  rain(o, F, W, H, t, a) {
    particles(o, W, H, t, { n: a.n ?? 120, color: '#fff', seed: 31, kind: 'rain' });
  },
  spot(o, F, W, H, t, a) {
    const x = a.move ? W * (0.5 + 0.28 * Math.sin(t * 0.8)) : W / 2;
    const y = a.move ? H * (0.5 + 0.18 * Math.cos(t * 0.6)) : H / 2;
    const g = o.createRadialGradient(x, y, H * 0.18, x, y, H * 0.55);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, `rgba(0,0,0,${a.k ?? 0.85})`);
    o.fillStyle = g;
    o.fillRect(0, 0, W, H);
  },
  edges(o, F, W, H, t, a) {
    const src = OPS._hasBase ? cur(o, W, H) : F;
    const E = edgesOf(src, W, H, `fl:ed:${W}`);
    if (a.paper || a.bg || a.black) blackout(o, W, H, a.paper ? '#f7f4ec' : a.bg || '#000');
    o.save();
    if (a.grid) {
      o.strokeStyle = 'rgba(255,255,255,0.12)';
      o.lineWidth = 1;
      o.beginPath();
      for (let x = 0; x < W; x += 40 * kx(W)) (o.moveTo(x, 0), o.lineTo(x, H));
      for (let y = 0; y < H; y += 40 * kx(W)) (o.moveTo(0, y), o.lineTo(W, y));
      o.stroke();
    }
    const C = scratch(`fl:edc:${W}`, W, H);
    const g = C.getContext('2d');
    g.drawImage(E, 0, 0);
    g.globalCompositeOperation = 'multiply';
    g.fillStyle = a.color;
    g.fillRect(0, 0, W, H);
    if (a.paper) {
      o.globalCompositeOperation = 'multiply';
      o.filter = 'invert(1)';
      o.drawImage(E, 0, 0);
      o.filter = 'none';
    } else {
      o.globalCompositeOperation = 'screen';
      o.globalAlpha = a.alpha ?? 1;
      o.drawImage(C, 0, 0);
      if (a.glow) {
        o.drawImage(blurCopy(C, W, H, 10 * kx(W), `fl:edb:${W}`), 0, 0, W, H);
        o.drawImage(C, 0, 0);
      }
    }
    o.restore();
  },
  shimmer(o, F, W, H, t) {
    const x = (fract(t * 0.35) * 1.6 - 0.3) * W;
    const g = o.createLinearGradient(x - W * 0.15, 0, x + W * 0.15, H * 0.3);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.5, 'rgba(255,250,230,0.45)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    o.save();
    o.globalCompositeOperation = 'overlay';
    o.fillStyle = g;
    o.fillRect(0, 0, W, H);
    o.restore();
  },
  aurora(o, F, W, H, t) {
    o.save();
    o.globalCompositeOperation = 'screen';
    for (const [col, ph, yy] of [
      ['#3dffb0', 0, 0.18],
      ['#7a4bff', 2, 0.28],
      ['#2de2ff', 4, 0.12],
    ]) {
      o.beginPath();
      o.moveTo(0, 0);
      for (let x = 0; x <= W; x += W / 40) o.lineTo(x, H * (yy + 0.08 * Math.sin(x / W * 6 + t * 0.6 + ph)));
      o.lineTo(W, 0);
      o.closePath();
      const g = o.createLinearGradient(0, 0, 0, H * 0.45);
      g.addColorStop(0, rgba(col, 0));
      g.addColorStop(0.6, rgba(col, 0.35));
      g.addColorStop(1, rgba(col, 0));
      o.fillStyle = g;
      o.fill();
    }
    o.restore();
  },
  tiltshift(o, F, W, H, t, a) {
    const b = blurCopy(F, W, H, 14 * kx(W), `fl:ts:${W}`);
    o.drawImage(b, 0, 0, W, H);
    const S = scratch(`fl:tss:${W}`, W, H);
    const g = S.getContext('2d');
    g.drawImage(F, 0, 0, W, H);
    const v = a.axis === 'v';
    const m = v ? g.createLinearGradient(0, 0, W, 0) : g.createLinearGradient(0, 0, 0, H);
    m.addColorStop(0, 'rgba(0,0,0,0)');
    m.addColorStop(0.32, 'rgba(0,0,0,1)');
    m.addColorStop(0.68, 'rgba(0,0,0,1)');
    m.addColorStop(1, 'rgba(0,0,0,0)');
    g.globalCompositeOperation = 'destination-in';
    g.fillStyle = m;
    g.fillRect(0, 0, W, H);
    o.drawImage(S, 0, 0);
    o.save();
    o.globalCompositeOperation = 'saturation';
    o.fillStyle = 'hsl(0,80%,50%)';
    o.globalAlpha = 0.12;
    o.fillRect(0, 0, W, H);
    o.restore();
  },
  focus(o, F, W, H, t, a) {
    const b = blurCopy(F, W, H, 16 * kx(W) * (a.k ?? 1), `fl:fo:${W}`);
    o.drawImage(b, 0, 0, W, H);
    const S = scratch(`fl:fos:${W}`, W, H);
    const g = S.getContext('2d');
    g.drawImage(F, 0, 0, W, H);
    const m = g.createRadialGradient(W / 2, H / 2, H * 0.2, W / 2, H / 2, H * 0.6);
    m.addColorStop(0, 'rgba(0,0,0,1)');
    m.addColorStop(1, 'rgba(0,0,0,0)');
    g.globalCompositeOperation = 'destination-in';
    g.fillStyle = m;
    g.fillRect(0, 0, W, H);
    o.drawImage(S, 0, 0);
  },
  zoomblur(o, F, W, H, t, a) {
    blackout(o, W, H);
    o.drawImage(F, 0, 0, W, H);
    for (let i = 1; i <= 7; i++) placed(o, F, W, H, { s: 1 + i * 0.018 * (a.k ?? 1), a: 0.22 });
  },
  motionblur(o, F, W, H, t, a) {
    blackout(o, W, H);
    o.drawImage(F, 0, 0, W, H);
    for (let i = -4; i <= 4; i++) {
      if (!i) continue;
      const d = i * 7 * kx(W) * (a.k ?? 1);
      placed(o, F, W, H, { s: 1.02, dx: a.axis === 'v' ? 0 : d, dy: a.axis === 'v' ? d : 0, a: 0.2 });
    }
  },
  defocus(o, F, W, H, t, a) {
    const amt = a.rack ? 10 * Math.abs(Math.sin(t * 0.7)) : 6 * (0.5 + 0.5 * Math.sin(t * 2.2));
    o.save();
    o.filter = `blur(${(amt * kx(W)).toFixed(2)}px)`;
    o.drawImage(F, 0, 0, W, H);
    o.restore();
  },
  ken(o, F, W, H, t, a) {
    const k = a.breathe ? 0.5 + 0.5 * Math.sin(t * 1.4) : smooth(0, 1, clamp(t / 6, 0, 1));
    const z = a.breathe ? 1.02 + 0.03 * k : lerp(a.z0 ?? 1, a.z1 ?? 1.2, k);
    const x = lerp(a.x0 ?? 0.5, a.x1 ?? 0.5, k);
    const y = lerp(a.y0 ?? 0.5, a.y1 ?? 0.5, k);
    const r = (lerp(a.r0 ?? 0, a.r1 ?? 0, k) * Math.PI) / 180;
    blackout(o, W, H);
    placed(o, F, W, H, { s: z * (r ? 1.08 : 1), r, dx: (0.5 - x) * W * (z - 1) * 2, dy: (0.5 - y) * H * (z - 1) * 2 });
  },
  shake(o, F, W, H, t, a) {
    const f = a.fast ? 3 : 1;
    const k = (a.k ?? 1) * kx(W);
    const dx = (vnoise(t * 3 * f, 0) - 0.5) * 30 * k + Math.sin(t * 13 * f) * 4 * k;
    const dy = (vnoise(t * 3 * f, 9) - 0.5) * 24 * k + Math.cos(t * 11 * f) * 3 * k;
    blackout(o, W, H);
    placed(o, F, W, H, { s: 1.06 + 0.02 * (a.k ?? 1), dx, dy, r: (vnoise(t * 2 * f, 4) - 0.5) * 0.02 * (a.k ?? 1) });
  },
  punch(o, F, W, H, t, a) {
    const ph = fract(t / 0.5);
    blackout(o, W, H);
    placed(o, F, W, H, { s: 1 + (a.k ?? 0.1) * Math.exp(-ph * 8) });
  },
  bulge(o, F, W, H, t, a) {
    const k = a.k ?? 0.3;
    ringWarp(o, F, W, H, (r) => 1 + k * (1 - r) ** 2, () => 0);
  },
  twirl(o, F, W, H, t, a) {
    ringWarp(o, F, W, H, () => 1.05, (r) => (1 - r) ** 2 * 1.6 * (a.k ?? 1) * Math.sin(t * 0.8), 40);
  },
  ripple(o, F, W, H, t, a) {
    ringWarp(o, F, W, H, (r) => 1.03 + 0.02 * (a.k ?? 1) * Math.sin(r * 30 - t * 5), () => 0, 46);
  },
  wave(o, F, W, H, t, a) {
    blackout(o, W, H);
    const rows = 120;
    const h = H / rows;
    const f = a.fast ? 3 : 1;
    for (let r = 0; r < rows; r++) o.drawImage(F, 0, (r * h * F.height) / H, F.width, (h * F.height) / H + 1, Math.sin(r * 0.12 * f + t * 2.5 * f) * 26 * kx(W) * (a.k ?? 1), r * h, W * 1.02, h + 1);
  },
  mirror(o, F, W, H, t, a) {
    blackout(o, W, H);
    o.drawImage(F, 0, 0, W, H);
    o.save();
    if (a.mode === 'l' || a.mode === 'quad') {
      o.translate(W, 0);
      o.scale(-1, 1);
      o.drawImage(F, 0, 0, F.width / 2, F.height, 0, 0, W / 2, H);
      o.setTransform(1, 0, 0, 1, 0, 0);
    }
    if (a.mode === 't' || a.mode === 'quad') {
      const c = cur(o, W, H);
      o.translate(0, H);
      o.scale(1, -1);
      o.drawImage(c, 0, 0, W, H / 2, 0, 0, W, H / 2);
    }
    o.restore();
  },
  kaleido(o, F, W, H, t, a) {
    const n = a.n ?? 6;
    const R = Math.hypot(W, H) / 2;
    const seg = TAU / n;
    blackout(o, W, H);
    for (let i = 0; i < n; i++) {
      o.save();
      o.translate(W / 2, H / 2);
      o.rotate(i * seg + (a.spin ? t * 0.3 : 0));
      if (i % 2) o.scale(1, -1);
      o.beginPath();
      o.moveTo(0, 0);
      o.arc(0, 0, R, -seg / 2 - 0.01, seg / 2 + 0.01);
      o.closePath();
      o.clip();
      o.drawImage(F, -W * 0.25, -H / 2, W, H);
      o.restore();
    }
  },
  stretch(o, F, W, H, t, a) {
    blackout(o, W, H);
    const sy = a.bounce ? 1 + 0.12 * Math.sin(t * 6) : a.sy ?? 1;
    const sx = a.bounce ? 1 / sy : a.sx ?? 1;
    o.save();
    o.translate(W / 2, H);
    o.scale(sx, sy);
    o.drawImage(F, -W / 2, -H, W, H);
    o.restore();
  },
  scanglitch(o, F, W, H, t) {
    const y = fract(t * 0.4) * H;
    const h = 60 * kx(W);
    const c = cur(o, W, H);
    o.drawImage(c, 0, y, W, h, 30 * kx(W) * Math.sin(t * 40), y, W, h);
    o.save();
    o.globalCompositeOperation = 'screen';
    o.fillStyle = 'rgba(120,255,240,0.18)';
    o.fillRect(0, y, W, h);
    o.restore();
  },
  smear(o, F, W, H, t) {
    o.drawImage(F, 0, 0, W, H);
    const s = Math.floor(t * 6);
    for (let i = 0; i < 6; i++) {
      const y = hash(i, s) * H;
      const h = (20 + hash(i, s + 1) * 120) * kx(W);
      const x = hash(i, s + 2) * W * 0.8;
      o.drawImage(F, (x * F.width) / W, (y * F.height) / H, 2, (h * F.height) / H, x, y, W - x, h);
    }
  },
  echo(o, F, W, H, t, a) {
    blackout(o, W, H);
    const n = a.n ?? 6;
    for (let i = 0; i < n; i++) placed(o, F, W, H, { s: 1 - i * 0.12 + 0.02 * Math.sin(t * 2 + i), a: i ? 0.85 : 1, r: i * 0.03 * Math.sin(t) });
  },
  trail(o, F, W, H, t, a) {
    blackout(o, W, H);
    const n = a.n ?? 5;
    for (let i = n; i >= 1; i--) placed(o, F, W, H, { dx: Math.sin(t * 2 - i * 0.25) * 40 * kx(W) * i * 0.4, a: 0.18 });
    o.drawImage(F, 0, 0, W, H);
  },
  panes(o, F, W, H, t, a) {
    blackout(o, W, H);
    const n = a.n ?? 3;
    const cols = n === 9 ? 3 : n;
    const rows = n === 9 ? 3 : 1;
    const gap = 6 * kx(W);
    const cw = (W - gap * (cols + 1)) / cols;
    const ch = (H - gap * (rows + 1)) / rows;
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++) {
        const x = gap + i * (cw + gap);
        const y = gap + j * (ch + gap);
        o.save();
        o.beginPath();
        o.rect(x, y, cw, ch);
        o.clip();
        const sc = Math.max(cw / W, ch / H);
        o.drawImage(F, x + cw / 2 - (W * sc) / 2, y + ch / 2 - (H * sc) / 2, W * sc, H * sc);
        o.restore();
      }
  },
  invertflash(o, F, W, H, t) {
    if (fract(t) > 0.12) return;
    const c = cur(o, W, H);
    o.save();
    o.filter = 'invert(1)';
    o.drawImage(c, 0, 0);
    o.restore();
  },
  strobe(o, F, W, H, t) {
    if (fract(t * 4) > 0.3) return;
    o.save();
    o.globalCompositeOperation = 'screen';
    o.fillStyle = 'rgba(255,255,255,0.55)';
    o.fillRect(0, 0, W, H);
    o.restore();
  },
  interlace(o, F, W, H, t) {
    const c = cur(o, W, H);
    const h = Math.max(2, 3 * kx(W));
    const off = Math.sin(t * 7) * 8 * kx(W);
    for (let y = 0; y < H; y += h * 2) o.drawImage(c, 0, y, W, h, off, y, W, h);
  },
  freeze(o, F, W, H, t) {
    const key = `${W}`;
    const step = Math.floor(t * 2.5);
    let f = frozen.get(key);
    if (!f || f.step !== step || f.c.width !== W) {
      const c = f?.c || document.createElement('canvas');
      c.width = W;
      c.height = H;
      if (step % 3 !== 2 || !f) c.getContext('2d').drawImage(F, 0, 0, W, H);
      f = { c, step };
      frozen.set(key, f);
    }
    o.drawImage(f.c, 0, 0);
  },
  sketch(o, F, W, H, t, a) {
    const E = edgesOf(F, W, H, `fl:sk:${W}`);
    if (a.invert) {
      blackout(o, W, H, '#1e2a24');
      o.save();
      o.globalCompositeOperation = 'screen';
      o.globalAlpha = 0.9;
      o.drawImage(E, 0, 0);
      o.restore();
      drawNoise(o, W, H, 0.15, 7, 'overlay', 2);
      return;
    }
    o.save();
    o.filter = `grayscale(1) brightness(${a.dark ? 1.05 : 1.35}) contrast(${a.dark ? 1.4 : 0.7})`;
    o.drawImage(F, 0, 0, W, H);
    o.filter = 'invert(1)';
    o.globalCompositeOperation = 'multiply';
    o.drawImage(E, 0, 0);
    if (a.dark) o.drawImage(E, 0, 0);
    o.restore();
    drawNoise(o, W, H, 0.18, 7, 'multiply', 2);
  },
  popgrid(o, F, W, H) {
    const tints = ['saturate(2) hue-rotate(0deg)', 'saturate(2.4) hue-rotate(90deg)', 'saturate(2.4) hue-rotate(200deg)', 'saturate(2.6) hue-rotate(300deg)'];
    tints.forEach((f, i) => {
      o.save();
      o.filter = `${f} contrast(1.3)`;
      o.drawImage(F, (i % 2) * (W / 2), Math.floor(i / 2) * (H / 2), W / 2, H / 2);
      o.restore();
    });
  },
  emboss(o, F, W, H, t, a) {
    const d = 2 * kx(W) + 0.5;
    const S = scratch(`fl:em:${W}`, W, H);
    const g = S.getContext('2d');
    g.filter = 'grayscale(1)';
    g.drawImage(F, -d, -d, W, H);
    g.filter = 'grayscale(1) invert(1)';
    g.globalAlpha = 0.5;
    g.drawImage(F, d, d, W, H);
    g.globalAlpha = 1;
    g.filter = 'none';
    o.save();
    if ((a.k ?? 1) < 1) {
      o.globalCompositeOperation = 'overlay';
      o.globalAlpha = a.k;
    }
    o.filter = 'contrast(2.2)';
    o.drawImage(S, 0, 0);
    o.filter = 'none';
    if (a.tint) {
      o.globalCompositeOperation = 'multiply';
      o.fillStyle = a.tint;
      o.fillRect(0, 0, W, H);
    }
    o.restore();
  },
  hatch(o, F, W, H) {
    const c = cur(o, W, H);
    blackout(o, W, H, '#fbf8f1');
    o.save();
    o.strokeStyle = '#1b1b1b';
    o.lineWidth = 1.6 * kx(W);
    const step = 9 * kx(W);
    o.beginPath();
    for (let x = -H; x < W; x += step) (o.moveTo(x, H), o.lineTo(x + H, 0));
    for (let x = 0; x < W + H; x += step * 1.6) (o.moveTo(x, H), o.lineTo(x - H, 0));
    o.stroke();
    o.globalCompositeOperation = 'lighten';
    o.filter = 'contrast(1.6) brightness(1.05)';
    o.drawImage(c, 0, 0);
    o.restore();
  },
  riso(o, F, W, H, t, a) {
    blackout(o, W, H, '#f6f1e6');
    const plate = (col, dx, dy, f, key) => {
      const P = scratch(key, W, H);
      const g = P.getContext('2d');
      g.filter = f;
      g.drawImage(F, 0, 0, W, H);
      g.filter = 'none';
      g.globalCompositeOperation = 'screen';
      g.fillStyle = col;
      g.fillRect(0, 0, W, H);
      o.save();
      o.globalCompositeOperation = 'multiply';
      o.drawImage(P, dx, dy);
      o.restore();
    };
    const k = kx(W);
    plate(a.colors[0], 5 * k, 3 * k, 'grayscale(1) contrast(1.6) brightness(1.1)', `fl:r1:${W}`);
    plate(a.colors[1], -4 * k, -2 * k, 'grayscale(1) contrast(2.2) brightness(1.25)', `fl:r2:${W}`);
    drawNoise(o, W, H, 0.12, 9, 'multiply', 1.5);
  },
  thermal(o, F, W, H) {
    const w = Math.max(8, Math.round(W / 2));
    const h = Math.max(8, Math.round(H / 2));
    const S = scratch(`fl:th:${W}`, w, h);
    const g = S.getContext('2d', { willReadFrequently: true });
    g.drawImage(o.canvas, 0, 0, w, h);
    const id = g.getImageData(0, 0, w, h);
    const d = id.data;
    const stops = [
      [0, [10, 0, 60]],
      [0.3, [120, 0, 160]],
      [0.55, [255, 40, 40]],
      [0.8, [255, 200, 0]],
      [1, [255, 255, 230]],
    ];
    const lut = new Uint8ClampedArray(256 * 3);
    for (let v = 0; v < 256; v++) {
      const x = v / 255;
      let i = 0;
      while (i < stops.length - 2 && x > stops[i + 1][0]) i++;
      const [x0, c0] = stops[i];
      const [x1, c1] = stops[i + 1];
      const k = (x - x0) / (x1 - x0);
      for (let c = 0; c < 3; c++) lut[v * 3 + c] = c0[c] + (c1[c] - c0[c]) * k;
    }
    for (let i = 0; i < d.length; i += 4) {
      const v = d[i];
      d[i] = lut[v * 3];
      d[i + 1] = lut[v * 3 + 1];
      d[i + 2] = lut[v * 3 + 2];
    }
    g.putImageData(id, 0, 0);
    o.drawImage(S, 0, 0, W, H);
  },
  blurbars(o, F, W, H) {
    o.drawImage(blurCopy(F, W, H, 30 * kx(W), `fl:bb:${W}`), 0, 0, W, H);
    o.fillStyle = 'rgba(0,0,0,0.25)';
    o.fillRect(0, 0, W, H);
    const w = W * 0.56;
    o.drawImage(F, (F.width - (F.width * 0.56)) / 2, 0, F.width * 0.56, F.height, (W - w) / 2, 0, w, H);
  },
  blurfill(o, F, W, H) {
    placed(o, blurCopy(F, W, H, 30 * kx(W), `fl:bf:${W}`), W, H, { s: 1.1 });
    o.save();
    o.shadowColor = 'rgba(0,0,0,0.55)';
    o.shadowBlur = 40 * kx(W);
    o.drawImage(F, W * 0.1, H * 0.1, W * 0.8, H * 0.8);
    o.restore();
  },
};

function runEffect(spec) {
  return (o, F, W, H, t = 0) => {
    OPS._hasBase = false;
    for (const a of spec.ops) {
      const fn = OPS[a.op];
      if (!fn) continue;
      o.save();
      fn(o, F, W, H, t, a);
      o.restore();
      OPS._hasBase = true;
    }
  };
}
for (const s of FLARE_EFFECTS) FX_COMPOSERS[s.id] = runEffect(s);
