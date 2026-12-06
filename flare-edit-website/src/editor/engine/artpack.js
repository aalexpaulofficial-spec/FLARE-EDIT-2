/*
 * FLARE EDIT Originals — "art" transitions: themed overlays drawn across the cut
 * (snow, glitter, fireworks, rangoli, colour powder, speed lines, cel fire, beams, lightning,
 * torn paper, page peels, leaves and petals, sports graphics, camera overlays …).
 * Everything is generated procedurally — no third-party artwork. Specs live in ../flarelib.js
 * (kind: 'art'); this file registers one renderer per spec into FX_TRANSITIONS, so preview,
 * thumbnails, render cache and export all use the same drawing.
 *
 * Signature of every style: (c, A, B, p, W, H, s, t) — A = outgoing frame, B = incoming frame
 * (null on a transition out → black), p = progress 0…1.
 */
import { FX_TRANSITIONS, scratch as scratch0, clamp, smooth } from './fxpack.js';
import { FLARE_TRANSITIONS } from '../flarelib.js';

const TAU = Math.PI * 2;
const lerp = (a, b, k) => a + (b - a) * k;
const fract = (x) => x - Math.floor(x);
const hash = (i, j = 0) => fract(Math.sin(i * 127.1 + j * 311.7) * 43758.5453);
const kx = (W) => W / 1920;
const bell = (p, a = 0, b = 1) => Math.sin(Math.PI * clamp((p - a) / (b - a), 0, 1)); // 0 → 1 → 0
const eio = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
function hexRgb(h) {
  const s = String(h || '#fff').replace('#', '');
  const n = s.length === 3 ? [...s].map((c) => parseInt(c + c, 16)) : [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16));
  return n.map((v) => v || 0);
}
const rgba = (h, a) => `rgba(${hexRgb(h).join(',')},${clamp(a, 0, 1).toFixed(3)})`;
const mix = (h1, h2, k) => {
  const a = hexRgb(h1);
  const b = hexRgb(h2);
  return `rgb(${a.map((v, i) => Math.round(lerp(v, b[i], k))).join(',')})`;
};

function scratch(key, w, h) {
  const c = scratch0(key, w, h);
  const g = c.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = 1;
  g.filter = 'none';
  g.shadowColor = 'transparent';
  g.clearRect(0, 0, w, h);
  return c;
}
/** Frame (or black when the incoming frame is missing). */
function img(c, X, W, H, a = 1) {
  if (a <= 0.002) return;
  c.save();
  c.globalAlpha *= a;
  if (X) c.drawImage(X, 0, 0, W, H);
  else {
    c.fillStyle = '#000';
    c.fillRect(0, 0, W, H);
  }
  c.restore();
}
function zoomed(c, X, W, H, s, a = 1, r = 0) {
  if (a <= 0.002) return;
  c.save();
  c.globalAlpha *= a;
  c.translate(W / 2, H / 2);
  c.rotate(r);
  c.scale(s, s);
  if (X) c.drawImage(X, -W / 2, -H / 2, W, H);
  else {
    c.fillStyle = '#000';
    c.fillRect(-W / 2, -H / 2, W, H);
  }
  c.restore();
}
/** Base reveals under an overlay. */
function base(c, A, B, p, W, H, mode = 'cross') {
  c.fillStyle = '#000';
  c.fillRect(0, 0, W, H);
  if (mode === 'cut') return img(c, p < 0.5 ? A : B, W, H);
  if (mode === 'zoom') {
    // punch through: A pushes in, B settles from a slight zoom
    if (p < 0.5) zoomed(c, A, W, H, 1 + 0.35 * eio(p * 2) ** 2);
    else zoomed(c, B, W, H, 1 + 0.25 * (1 - eio((p - 0.5) * 2)));
    return;
  }
  img(c, A, W, H);
  img(c, B, W, H, smooth(0.36, 0.64, p));
}

/* ------------------------------------------------------------------ */
/* Sprites (drawn once, reused every frame)                            */
/* ------------------------------------------------------------------ */
const sprites = new Map();
function sprite(key, size, draw) {
  let s = sprites.get(key);
  if (!s) {
    s = document.createElement('canvas');
    s.width = s.height = size;
    draw(s.getContext('2d'), size);
    sprites.set(key, s);
  }
  return s;
}
/** Draw sprite centred at x,y with diameter d, rotation r, alpha a, optional x-squash. */
function put(c, S, x, y, d, r = 0, a = 1, sx = 1) {
  if (a <= 0.003 || d <= 0.5) return;
  c.save();
  c.globalAlpha *= a;
  c.translate(x, y);
  if (r) c.rotate(r);
  if (sx !== 1) c.scale(sx, 1);
  c.drawImage(S, -d / 2, -d / 2, d, d);
  c.restore();
}
const SP = {
  glow: (col) =>
    sprite(`glow:${col}`, 128, (g, n) => {
      const r = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
      r.addColorStop(0, rgba('#ffffff', 1));
      r.addColorStop(0.18, rgba(col, 0.95));
      r.addColorStop(0.5, rgba(col, 0.3));
      r.addColorStop(1, rgba(col, 0));
      g.fillStyle = r;
      g.fillRect(0, 0, n, n);
    }),
  bokeh: (col) =>
    sprite(`bokeh:${col}`, 128, (g, n) => {
      const r = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
      r.addColorStop(0, rgba(col, 0.55));
      r.addColorStop(0.82, rgba(col, 0.45));
      r.addColorStop(0.92, rgba(col, 0.75));
      r.addColorStop(1, rgba(col, 0));
      g.fillStyle = r;
      g.fillRect(0, 0, n, n);
    }),
  spark: (col) =>
    sprite(`spark:${col}`, 128, (g, n) => {
      const h = n / 2;
      const r = g.createRadialGradient(h, h, 0, h, h, h * 0.55);
      r.addColorStop(0, '#fff');
      r.addColorStop(0.3, rgba(col, 0.9));
      r.addColorStop(1, rgba(col, 0));
      g.fillStyle = r;
      g.fillRect(0, 0, n, n);
      g.globalCompositeOperation = 'lighter';
      for (const [w, l] of [
        [n * 0.035, h],
        [n * 0.02, h * 0.55],
      ]) {
        for (let i = 0; i < (l === h ? 2 : 2); i++) {
          g.save();
          g.translate(h, h);
          g.rotate((i * Math.PI) / 2 + (l === h ? 0 : Math.PI / 4));
          const lg = g.createLinearGradient(-l, 0, l, 0);
          lg.addColorStop(0, rgba(col, 0));
          lg.addColorStop(0.5, '#fff');
          lg.addColorStop(1, rgba(col, 0));
          g.fillStyle = lg;
          g.beginPath();
          g.ellipse(0, 0, l, w, 0, 0, TAU);
          g.fill();
          g.restore();
        }
      }
    }),
  flake: () =>
    sprite('flake', 160, (g, n) => {
      const h = n / 2;
      g.translate(h, h);
      g.shadowColor = 'rgba(170,215,255,0.9)';
      g.shadowBlur = n * 0.06;
      g.strokeStyle = '#ffffff';
      g.lineCap = 'round';
      for (let i = 0; i < 6; i++) {
        g.save();
        g.rotate((i * TAU) / 6);
        g.lineWidth = n * 0.04;
        g.beginPath();
        g.moveTo(0, 0);
        g.lineTo(0, -h * 0.86);
        g.stroke();
        g.lineWidth = n * 0.03;
        for (const [y, l] of [
          [0.32, 0.22],
          [0.55, 0.18],
          [0.74, 0.12],
        ]) {
          g.beginPath();
          g.moveTo(0, -h * y);
          g.lineTo(-h * l, -h * (y + l * 0.9));
          g.moveTo(0, -h * y);
          g.lineTo(h * l, -h * (y + l * 0.9));
          g.stroke();
        }
        g.restore();
      }
      g.fillStyle = '#fff';
      g.beginPath();
      g.arc(0, 0, n * 0.06, 0, TAU);
      g.fill();
    }),
  star5: (col = '#ffcf4a') =>
    sprite(`star5:${col}`, 256, (g, n) => {
      const h = n / 2;
      const R = h * 0.92;
      const r = R * 0.42;
      g.translate(h, h);
      g.shadowColor = rgba(col, 0.9);
      g.shadowBlur = n * 0.08;
      const pts = [];
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        pts.push([Math.cos(a) * (i % 2 ? r : R), Math.sin(a) * (i % 2 ? r : R)]);
      }
      // bevelled facets: each point has a light and a dark half
      for (let i = 0; i < 10; i++) {
        const [x1, y1] = pts[i];
        const [x2, y2] = pts[(i + 1) % 10];
        g.beginPath();
        g.moveTo(0, 0);
        g.lineTo(x1, y1);
        g.lineTo(x2, y2);
        g.closePath();
        g.fillStyle = i % 2 ? mix(col, '#7a4a00', 0.35) : mix(col, '#ffffff', 0.45);
        g.fill();
      }
    }),
  petal: (col) =>
    sprite(`petal:${col}`, 96, (g, n) => {
      const h = n / 2;
      g.translate(h, h);
      const r = g.createLinearGradient(0, -h, 0, h);
      r.addColorStop(0, mix(col, '#ffffff', 0.55));
      r.addColorStop(1, col);
      g.fillStyle = r;
      g.beginPath();
      g.moveTo(0, h * 0.85);
      g.bezierCurveTo(h * 0.95, h * 0.2, h * 0.55, -h * 0.85, h * 0.12, -h * 0.7);
      g.lineTo(0, -h * 0.5);
      g.lineTo(-h * 0.12, -h * 0.7);
      g.bezierCurveTo(-h * 0.55, -h * 0.85, -h * 0.95, h * 0.2, 0, h * 0.85);
      g.fill();
    }),
  maple: (col) =>
    sprite(`maple:${col}`, 160, (g, n) => {
      const h = n / 2;
      g.translate(h, h * 1.05);
      // 5-lobed leaf from a polar outline
      g.beginPath();
      const N = 200;
      for (let i = 0; i <= N; i++) {
        const a = (i / N) * TAU;
        const lobes = Math.abs(Math.cos((a - Math.PI / 2) * 2.5));
        const teeth = 0.06 * Math.abs(Math.sin(a * 18));
        let rr = h * (0.42 + 0.48 * lobes ** 2.2 + teeth);
        if (Math.sin(a) > 0.55) rr *= 0.45; // stem side
        const x = Math.cos(a) * rr;
        const y = -Math.sin(a) * rr * 0.95;
        if (i) g.lineTo(x, y);
        else g.moveTo(x, y);
      }
      const r = g.createRadialGradient(0, -h * 0.2, 0, 0, 0, h);
      r.addColorStop(0, mix(col, '#ffe08a', 0.45));
      r.addColorStop(1, mix(col, '#5a1000', 0.25));
      g.fillStyle = r;
      g.fill();
      g.strokeStyle = rgba('#5a1a00', 0.45);
      g.lineWidth = n * 0.012;
      for (const a of [90, 30, 150, -20, 200]) {
        g.beginPath();
        g.moveTo(0, h * 0.15);
        g.lineTo(Math.cos((a * Math.PI) / 180) * h * 0.75, -Math.sin((a * Math.PI) / 180) * h * 0.75);
        g.stroke();
      }
      g.lineWidth = n * 0.02;
      g.beginPath();
      g.moveTo(0, h * 0.15);
      g.lineTo(0, h * 0.75);
      g.stroke();
    }),
  palm: (col) =>
    sprite(`palm:${col}`, 256, (g, n) => {
      const h = n / 2;
      g.translate(h * 0.15, h);
      g.rotate(-0.35);
      const L = n * 0.95;
      g.strokeStyle = mix(col, '#1a2a00', 0.4);
      g.lineWidth = n * 0.018;
      g.beginPath();
      g.moveTo(0, 0);
      g.quadraticCurveTo(L * 0.5, -L * 0.08, L, L * 0.06);
      g.stroke();
      for (let i = 1; i < 26; i++) {
        const t = i / 26;
        const x = L * t;
        const y = -L * 0.08 * 4 * t * (1 - t) * 0.5 + L * 0.06 * t * t;
        const len = n * 0.36 * Math.sin(Math.PI * Math.min(1, t * 1.1)) + n * 0.04;
        for (const side of [-1, 1]) {
          g.save();
          g.translate(x, y);
          g.rotate(side * (0.9 - t * 0.35));
          const lg = g.createLinearGradient(0, 0, len, 0);
          lg.addColorStop(0, mix(col, '#0e3d0a', 0.3));
          lg.addColorStop(1, mix(col, '#c6f27a', 0.25));
          g.fillStyle = lg;
          g.beginPath();
          g.ellipse(len / 2, 0, len / 2, n * 0.016, 0, 0, TAU);
          g.fill();
          g.restore();
        }
      }
    }),
  monstera: (col) =>
    sprite(`monstera:${col}`, 256, (g, n) => {
      const h = n / 2;
      g.translate(h, h);
      const r = g.createLinearGradient(-h, -h, h, h);
      r.addColorStop(0, mix(col, '#9be36a', 0.3));
      r.addColorStop(1, mix(col, '#0c3a12', 0.35));
      g.fillStyle = r;
      g.beginPath();
      g.moveTo(0, h * 0.92);
      g.bezierCurveTo(h * 1.05, h * 0.55, h * 1.0, -h * 0.75, 0, -h * 0.9);
      g.bezierCurveTo(-h * 1.0, -h * 0.75, -h * 1.05, h * 0.55, 0, h * 0.92);
      g.fill();
      // slits and holes
      g.globalCompositeOperation = 'destination-out';
      for (const side of [-1, 1])
        for (let i = 0; i < 5; i++) {
          const y = -h * 0.55 + i * h * 0.3;
          g.beginPath();
          g.moveTo(side * h * 1.1, y - h * 0.02);
          g.quadraticCurveTo(side * h * 0.6, y + h * 0.03, side * h * 0.22, y + h * 0.1);
          g.lineWidth = n * 0.03;
          g.stroke();
          g.beginPath();
          g.ellipse(side * h * 0.42, y + h * 0.17, h * 0.07, h * 0.04, side * 0.4, 0, TAU);
          g.fill();
        }
      g.globalCompositeOperation = 'source-over';
      g.strokeStyle = rgba('#0b2e0e', 0.5);
      g.lineWidth = n * 0.014;
      g.beginPath();
      g.moveTo(0, h * 0.92);
      g.lineTo(0, -h * 0.8);
      g.stroke();
    }),
  butterfly: (col) =>
    sprite(`butterfly:${col}`, 128, (g, n) => {
      const h = n / 2;
      g.translate(h, h);
      for (const side of [-1, 1]) {
        const r = g.createRadialGradient(side * h * 0.35, -h * 0.2, 0, side * h * 0.35, -h * 0.2, h * 0.7);
        r.addColorStop(0, mix(col, '#ffffff', 0.5));
        r.addColorStop(0.7, col);
        r.addColorStop(1, mix(col, '#200030', 0.5));
        g.fillStyle = r;
        g.beginPath();
        g.ellipse(side * h * 0.42, -h * 0.22, h * 0.44, h * 0.36, side * 0.5, 0, TAU);
        g.fill();
        g.beginPath();
        g.ellipse(side * h * 0.3, h * 0.3, h * 0.26, h * 0.22, -side * 0.6, 0, TAU);
        g.fill();
      }
      g.fillStyle = '#2a1a10';
      g.beginPath();
      g.ellipse(0, 0, h * 0.06, h * 0.5, 0, 0, TAU);
      g.fill();
    }),
  ball: () =>
    sprite('ball', 256, (g, n) => {
      const h = n / 2;
      const R = h * 0.96;
      g.translate(h, h);
      g.save();
      g.beginPath();
      g.arc(0, 0, R, 0, TAU);
      g.clip();
      g.fillStyle = '#f7f7f7';
      g.fillRect(-h, -h, n, n);
      // panels: centre pentagon + ring of pentagons, seams
      const pent = (cx, cy, r, rot) => {
        g.beginPath();
        for (let i = 0; i < 5; i++) {
          const a = rot + (i * TAU) / 5;
          g[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * r, cy + Math.sin(a) * r);
        }
        g.closePath();
      };
      g.fillStyle = '#16181d';
      pent(0, 0, R * 0.3, -Math.PI / 2);
      g.fill();
      g.strokeStyle = '#9aa0a8';
      g.lineWidth = n * 0.008;
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI / 2 + (i * TAU) / 5;
        const x = Math.cos(a) * R * 0.3;
        const y = Math.sin(a) * R * 0.3;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(Math.cos(a) * R * 0.62, Math.sin(a) * R * 0.62);
        g.stroke();
        const b = a + Math.PI / 5;
        g.fillStyle = '#16181d';
        pent(Math.cos(b) * R * 0.86, Math.sin(b) * R * 0.86, R * 0.26, b + Math.PI);
        g.fill();
      }
      g.restore();
      const sh = g.createRadialGradient(-R * 0.35, -R * 0.4, R * 0.1, 0, 0, R);
      sh.addColorStop(0, 'rgba(255,255,255,0.45)');
      sh.addColorStop(0.6, 'rgba(255,255,255,0)');
      sh.addColorStop(1, 'rgba(0,0,0,0.45)');
      g.fillStyle = sh;
      g.beginPath();
      g.arc(0, 0, R, 0, TAU);
      g.fill();
    }),
};

/* ------------------------------------------------------------------ */
/* Reveal primitives                                                   */
/* ------------------------------------------------------------------ */
/**
 * A band sweeps across the frame along angle `ang` (degrees, 0 = to the right). Behind the band
 * the incoming shot is revealed; `drawBand(c, f, band, D, I)` paints the band in a rotated frame
 * where the sweep runs along +u and the band is centred at u = f.
 */
function sweep(c, A, B, p, W, H, ang, bandFrac, drawBand, { covers = false } = {}) {
  const D = Math.hypot(W, H);
  const band = D * bandFrac;
  const f = lerp(-D / 2 - band / 2, D / 2 + band / 2, eio(p));
  const a = (ang * Math.PI) / 180;
  c.fillStyle = '#000';
  c.fillRect(0, 0, W, H);
  img(c, A, W, H);
  c.save();
  c.translate(W / 2, H / 2);
  c.rotate(a);
  c.beginPath();
  c.rect(-D, -D, D + f - (covers ? 0 : band * 0.25), 2 * D);
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clip();
  img(c, B, W, H);
  c.restore();
  c.save();
  c.translate(W / 2, H / 2);
  c.rotate(a);
  drawBand(c, f, band, D, bell(p));
  c.restore();
}

/** Overlay that grows to cover the frame, then opens a hole in its centre to reveal B. */
function coverOpen(c, A, B, p, W, H, drawCover, { holeAt = 0.5, cut = 0.5 } = {}) {
  base(c, A, B, p, W, H, 'cut');
  if (p < cut) img(c, A, W, H);
  const S = scratch(`art:co:${W}`, W, H);
  const g = S.getContext('2d');
  drawCover(g, p, W, H);
  if (p > holeAt) {
    const r = Math.hypot(W, H) * 0.6 * eio(clamp((p - holeAt) / (1 - holeAt), 0, 1));
    g.globalCompositeOperation = 'destination-out';
    const rg = g.createRadialGradient(W / 2, H / 2, r * 0.75, W / 2, H / 2, Math.max(1, r));
    rg.addColorStop(0, 'rgba(0,0,0,1)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = rg;
    g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'source-over';
  }
  c.drawImage(S, 0, 0);
}

/* Noise-field mask reveals (ink, frost, spray, drips …) at low resolution, scaled up. */
function vnoise(x, y) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const h = (i, j) => hash(i * 1.37 + 91.1, j * 7.13 + 13.7);
  return lerp(lerp(h(xi, yi), h(xi + 1, yi), u), lerp(h(xi, yi + 1), h(xi + 1, yi + 1), u), v);
}
const fbm = (x, y) => vnoise(x, y) * 0.5 + vnoise(x * 2.1, y * 2.1) * 0.3 + vnoise(x * 4.3, y * 4.3) * 0.2;
const fields = new Map();
const FIELDS = {
  // ink blots spreading from a few centres
  blots: (x, y, s) => {
    let m = 9;
    for (let i = 0; i < (s.n || 5); i++) {
      const cx = 0.1 + hash(i, 3 + (s.seed || 0)) * 0.8;
      const cy = 0.15 + hash(i, 9 + (s.seed || 0)) * 0.7;
      const r = 0.35 + hash(i, 5) * 0.4;
      m = Math.min(m, Math.hypot((x - cx) * 1.78, y - cy) / r);
    }
    return m * 0.75 + fbm(x * 7, y * 7) * 0.45;
  },
  // frost creeping in from every edge
  frost: (x, y) => {
    const e = Math.min(x, 1 - x, y, 1 - y) * 2;
    return 1 - e * 0.85 - fbm(x * 9, y * 9) * 0.35 + 0.1;
  },
  // spray paint: speckled burst from the centre
  spray: (x, y) => Math.hypot((x - 0.5) * 1.78, y - 0.5) * 1.1 + (hash(Math.floor(x * 260), Math.floor(y * 150)) - 0.5) * 0.35 + fbm(x * 5, y * 5) * 0.2,
  // paint drips running down from the top
  drips: (x, y) => {
    const col = Math.floor(x * 26);
    const len = 0.25 + hash(col, 4) * 0.75;
    const w = Math.abs(fract(x * 26) - 0.5) * 2;
    return y / (len * (1 - w * 0.55)) * 0.6 + fbm(x * 6, y * 3) * 0.2;
  },
  // diagonal brush strokes (staggered, ragged edges)
  strokes: (x, y, s) => {
    const n = s.n || 4;
    const a = ((s.ang || 0) * Math.PI) / 180;
    const u = (x - 0.5) * Math.cos(a) * 1.78 + (y - 0.5) * Math.sin(a);
    const v = -(x - 0.5) * Math.sin(a) * 1.78 + (y - 0.5) * Math.cos(a);
    const row = Math.floor((v + 1) * n * 0.5);
    const lag = hash(row, 21) * 0.35;
    return clamp((u + 1.1) / 2.2, 0, 1) * 0.65 + lag + fbm(x * 3, y * 22) * 0.18;
  },
  // single chalk swipe with grainy edge
  chalk: (x, y) => x * 0.8 + (hash(Math.floor(x * 300), Math.floor(y * 170)) - 0.5) * 0.18 + fbm(x * 2, y * 30) * 0.15,
  // colour powder burst
  powder: (x, y, s) => Math.hypot((x - (s.cx ?? 0.5)) * 1.78, y - (s.cy ?? 0.5)) * 0.9 + fbm(x * 4, y * 4) * 0.45,
};
function fieldFor(name, s, rw, rh) {
  const key = `${name}:${s.n || ''}:${s.ang || ''}:${s.seed || ''}:${s.cx ?? ''}:${s.cy ?? ''}:${rw}`;
  let F = fields.get(key);
  if (!F) {
    F = new Float32Array(rw * rh);
    let lo = Infinity;
    let hi = -Infinity;
    for (let y = 0; y < rh; y++)
      for (let x = 0; x < rw; x++) {
        const v = FIELDS[name](x / rw, y / rh, s);
        F[y * rw + x] = v;
        lo = Math.min(lo, v);
        hi = Math.max(hi, v);
      }
    for (let i = 0; i < F.length; i++) F[i] = (F[i] - lo) / (hi - lo || 1);
    fields.set(key, F);
  }
  return F;
}
const maskBufs = new Map();
/**
 * Reveal B through a thresholded field; the edge gets a rim (ink, frost, paint, glow).
 * rim: { color, w (field units), mode: 'source-over' | 'lighter', a }
 */
function fieldReveal(c, A, B, p, W, H, name, s, rim) {
  const rw = 320;
  const rh = Math.max(9, Math.round((rw * H) / W));
  const F = fieldFor(name, s, rw, rh);
  const key = `${rw}x${rh}`;
  let m = maskBufs.get(key);
  if (!m) {
    const M = document.createElement('canvas');
    M.width = rw;
    M.height = rh;
    const R = document.createElement('canvas');
    R.width = rw;
    R.height = rh;
    m = { M, R, md: M.getContext('2d').createImageData(rw, rh), rd: R.getContext('2d').createImageData(rw, rh) };
    maskBufs.set(key, m);
  }
  const soft = s.soft ?? 0.02;
  const rimW = rim?.w ?? 0;
  const q = lerp(-soft - rimW, 1 + soft, eio(p));
  const md = m.md.data;
  const rd = m.rd.data;
  const rc = rim ? hexRgb(rim.color) : [0, 0, 0];
  const ra = (rim?.a ?? 1) * 255;
  for (let i = 0, j = 0; i < F.length; i++, j += 4) {
    const v = F[i];
    const t = clamp((q - v) / (2 * soft) + 0.5, 0, 1);
    md[j] = md[j + 1] = md[j + 2] = 255;
    md[j + 3] = t * 255;
    if (rim) {
      const d = v - q; // 0 … rimW ahead of the reveal edge
      const k = d > 0 && d < rimW ? 1 - d / rimW : d <= 0 && d > -soft * 2 ? 1 : 0;
      rd[j] = rc[0];
      rd[j + 1] = rc[1];
      rd[j + 2] = rc[2];
      rd[j + 3] = k * ra * (p > 0.01 && p < 0.99 ? 1 : 0);
    }
  }
  m.M.getContext('2d').putImageData(m.md, 0, 0);
  c.fillStyle = '#000';
  c.fillRect(0, 0, W, H);
  img(c, A, W, H);
  const T = scratch(`art:fr:${W}`, W, H);
  const g = T.getContext('2d');
  img(g, B, W, H);
  g.globalCompositeOperation = 'destination-in';
  g.drawImage(m.M, 0, 0, W, H);
  c.drawImage(T, 0, 0);
  if (rim) {
    m.R.getContext('2d').putImageData(m.rd, 0, 0);
    c.save();
    c.globalCompositeOperation = rim.mode || 'source-over';
    if (rim.blur) c.filter = `blur(${(rim.blur * kx(W)).toFixed(1)}px)`;
    c.drawImage(m.R, 0, 0, W, H);
    c.filter = 'none';
    if (rim.mode === 'lighter') c.drawImage(m.R, 0, 0, W, H);
    c.restore();
  }
}

/* Half-plane polygon clip (Sutherland–Hodgman) — for page peels and slices. */
function clipHalf(poly, nx, ny, d) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const P = poly[i];
    const Q = poly[(i + 1) % poly.length];
    const dp = P[0] * nx + P[1] * ny - d;
    const dq = Q[0] * nx + Q[1] * ny - d;
    if (dp >= 0) out.push(P);
    if (dp >= 0 !== dq >= 0) {
      const k = dp / (dp - dq);
      out.push([lerp(P[0], Q[0], k), lerp(P[1], Q[1], k)]);
    }
  }
  return out;
}
function pathPoly(c, poly) {
  c.beginPath();
  poly.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
}

/* ------------------------------------------------------------------ */
/* Styles                                                              */
/* ------------------------------------------------------------------ */
const S = {};

/* ---- snow ---- */
S.snow = (c, A, B, p, W, H, s) => {
  const k = kx(W);
  const F = SP.flake();
  const I = bell(p);
  const mode = s.mode || 'fall';
  if (mode === 'wipe')
    return sweep(c, A, B, p, W, H, s.ang || 0, 0.5, (g, f, band, D) => {
      const lg = g.createLinearGradient(f - band / 2, 0, f + band / 2, 0);
      lg.addColorStop(0, 'rgba(235,245,255,0)');
      lg.addColorStop(0.5, 'rgba(235,245,255,0.85)');
      lg.addColorStop(1, 'rgba(235,245,255,0)');
      g.fillStyle = lg;
      g.fillRect(f - band / 2, -D / 2, band, D);
      for (let i = 0; i < 70; i++) put(g, F, f + (hash(i, 1) - 0.5) * band, (hash(i, 2) - 0.5) * D, (26 + hash(i, 3) ** 2 * 120) * k, p * 4 * (hash(i, 4) - 0.5), 0.95);
    });
  base(c, A, B, p, W, H, 'cross');
  c.fillStyle = `rgba(232,243,255,${(0.28 * I).toFixed(3)})`;
  c.fillRect(0, 0, W, H);
  if (mode === 'burst') {
    for (let i = 0; i < 90; i++) {
      const a = hash(i, 1) * TAU;
      const d = (0.04 + hash(i, 2)) * eio(p) * W * 0.85;
      put(c, F, W / 2 + Math.cos(a) * d, H / 2 + Math.sin(a) * d * 0.7, (18 + hash(i, 3) ** 2 * 110) * k * (0.5 + I), p * 5 * (hash(i, 4) - 0.5), I);
    }
  } else if (mode === 'fly') {
    for (let i = 0; i < 9; i++) {
      const z = fract(p * 1.1 + hash(i, 1));
      const d = (60 + z ** 3 * 2600) * k;
      put(c, F, W / 2 + (hash(i, 2) - 0.5) * W * (0.3 + z), H / 2 + (hash(i, 3) - 0.5) * H * (0.3 + z), d, z * 2 + i, I * Math.min(1, (1 - z) * 6));
    }
  } else {
    const n = s.n || 110;
    for (let i = 0; i < n; i++) {
      const sp = 0.6 + hash(i, 3) * 0.9;
      const x = (hash(i, 1) * 1.2 - 0.1) * W + Math.sin(p * 6 + i) * 30 * k;
      const y = ((hash(i, 2) + p * sp) % 1.2) * H - 0.1 * H;
      put(c, F, x, y, (12 + hash(i, 4) ** 2 * 110) * k, p * 6 * (hash(i, 5) - 0.5), I * (0.55 + 0.45 * hash(i, 6)));
    }
  }
};

/* ---- glitter / sparkle particles along shapes ---- */
function glitterPos(shape, i, p, W, H, k) {
  const h1 = hash(i, 1);
  const h2 = hash(i, 2);
  const e = eio(p);
  switch (shape) {
    case 'swoosh': {
      const head = lerp(-0.25, 1.25, e);
      const o = h1 * 0.55;
      const u = head - o;
      if (u < -0.05 || u > 1.05) return null;
      return [lerp(-0.05, 1.05, u) * W, H * (0.78 - 0.55 * u + 0.1 * Math.sin(u * TAU)) + (h2 - 0.5) * (40 + o * 380) * k, 1 - o * 1.4];
    }
    case 'ring': {
      const a = h1 * TAU + p * 3;
      const R = (0.12 + 0.42 * e + (h2 - 0.5) * 0.08) * H;
      return [W / 2 + Math.cos(a) * R * 1.35, H / 2 + Math.sin(a) * R, 1];
    }
    case 'columns': {
      const col = i % 3;
      return [W * (0.2 + col * 0.3) + (h1 - 0.5) * 120 * k, ((((h2 - p * (0.8 + h1)) % 1.2) + 1.2) % 1.2) * H - 0.1 * H, 1];
    }
    case 'wave':
      return [h1 * W, H * (0.5 + 0.22 * Math.sin(h1 * TAU * 1.5 + p * 8)) + (h2 - 0.5) * 150 * k, 1];
    case 'border': {
      const per = h1 * 4;
      const side = Math.floor(per);
      const u = per - side;
      const inset = (0.03 + h2 * 0.1 + e * 0.25) * H;
      const pts = [
        [u * W, inset],
        [W - inset, u * H],
        [W - u * W, H - inset],
        [inset, H - u * H],
      ];
      return [...pts[side], 1];
    }
    case 'heart': {
      const a = h1 * TAU;
      const x = 16 * Math.sin(a) ** 3;
      const y = -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a));
      const sc = (0.012 + 0.026 * e) * H;
      return [W / 2 + x * sc + (h2 - 0.5) * 30 * k, H / 2 + y * sc, 1];
    }
    case 'spiral': {
      const a = h1 * TAU * 3 + p * 6;
      const R = h1 * (0.2 + 0.7 * e) * W * 0.6;
      return [W / 2 + Math.cos(a) * R, H / 2 + Math.sin(a) * R * 0.6, 1];
    }
    case 'rain':
      return [h1 * W, ((h2 + p * (1 + h1)) % 1.15) * H - 0.08 * H, 1];
    default:
      return [h1 * W + Math.sin(p * 4 + i) * 40 * k, h2 * H + Math.cos(p * 3 + i) * 30 * k, 1];
  }
}
S.glitter = (c, A, B, p, W, H, s) => {
  const k = kx(W);
  const I = bell(p);
  const col = s.color || '#ffcf4a';
  base(c, A, B, p, W, H, s.base || 'cross');
  c.save();
  c.fillStyle = rgba(s.dark ? '#000000' : col, (s.dark ? 0.35 : 0.12) * I);
  c.fillRect(0, 0, W, H);
  c.globalCompositeOperation = 'lighter';
  const SPK = SP.spark(col);
  const DOT = SP.glow(col);
  for (let i = 0; i < (s.n || 260); i++) {
    const q = glitterPos(s.shape, i, p, W, H, k);
    if (!q) continue;
    const tw = 0.35 + 0.65 * Math.abs(Math.sin((p * 7 + hash(i, 7)) * Math.PI));
    const big = hash(i, 3) < 0.18;
    const d = (big ? 70 : 16 + hash(i, 4) * 26) * k * Math.max(0.2, q[2]);
    put(c, big ? SPK : DOT, q[0], q[1], d, hash(i, 5) * 3, I * tw * Math.max(0, q[2]));
  }
  if (s.shape === 'swoosh') {
    const u = lerp(-0.25, 1.25, eio(p));
    if (u > 0 && u < 1) put(c, SPK, lerp(-0.05, 1.05, u) * W, H * (0.78 - 0.55 * u + 0.1 * Math.sin(u * TAU)), 260 * k, p * 4, I);
  }
  c.restore();
};

/* ---- gold star: fly-through, shower, starburst ---- */
S.star = (c, A, B, p, W, H, s) => {
  const k = kx(W);
  const I = bell(p);
  const col = s.color || '#ffcf4a';
  const ST = SP.star5(col);
  if (s.mode === 'shower') {
    base(c, A, B, p, W, H, 'cross');
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 46; i++) {
      const x = (hash(i, 1) * 1.4 - 0.2 + p * 0.5) * W;
      const y = ((hash(i, 2) + p * (0.8 + hash(i, 3))) % 1.25) * H - 0.12 * H;
      put(c, ST, x, y, (24 + hash(i, 4) ** 2 * 120) * k, p * 6 * (hash(i, 5) - 0.5), I);
      put(c, SP.glow(col), x - 40 * k, y - 40 * k, 50 * k, 0, I * 0.6);
    }
    c.restore();
    return;
  }
  if (s.mode === 'burst') {
    base(c, A, B, p, W, H, 'cross');
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.translate(W / 2, H / 2);
    c.rotate(p * 0.8);
    for (let i = 0; i < 64; i++) {
      const a = (i / 64) * TAU + hash(i, 1) * 0.05;
      const L = (0.3 + hash(i, 2) * 0.9) * W * (0.3 + I);
      const lg = c.createLinearGradient(0, 0, Math.cos(a) * L, Math.sin(a) * L);
      lg.addColorStop(0, rgba('#ffffff', I));
      lg.addColorStop(0.3, rgba(col, 0.8 * I));
      lg.addColorStop(1, rgba(col, 0));
      c.strokeStyle = lg;
      c.lineWidth = (2 + hash(i, 3) * 6) * k;
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(Math.cos(a) * L, Math.sin(a) * L);
      c.stroke();
    }
    c.setTransform(1, 0, 0, 1, 0, 0);
    put(c, SP.glow(col), W / 2, H / 2, W * 0.7 * I, 0, I);
    c.restore();
    return;
  }
  base(c, A, B, p, W, H, 'cut');
  const z = eio(p);
  const m = Math.min(1, z * 1.6);
  const size = H * 0.12 * 60 ** z;
  const x = lerp(-0.1, 0.5, m) * W;
  const y = lerp(1.05, 0.5, m) * H;
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 70; i++) {
    const o = hash(i, 1);
    put(c, SP.spark(col), x - o * W * 0.45 * (1 - z), y + o * H * 0.45 * (1 - z) + (hash(i, 2) - 0.5) * 120 * k, (14 + hash(i, 3) * 40) * k, 0, (1 - o) * I);
  }
  c.restore();
  put(c, ST, x, y, size, p * 2.2, p < 0.85 ? 1 : (1 - p) / 0.15);
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.fillStyle = rgba(col, 0.5 * bell(p, 0.35, 0.65));
  c.fillRect(0, 0, W, H);
  c.restore();
};

/* ---- fireworks ---- */
S.fireworks = (c, A, B, p, W, H, s) => {
  const k = kx(W);
  const I = bell(p);
  const cols = s.colors || ['#ffd36b', '#ffb02e', '#fff3c4'];
  base(c, A, B, p, W, H, 'cross');
  c.fillStyle = `rgba(4,4,14,${(0.45 * I).toFixed(3)})`;
  c.fillRect(0, 0, W, H);
  c.save();
  c.globalCompositeOperation = 'lighter';
  const nb = s.n || 6;
  for (let b = 0; b < nb; b++) {
    const t0 = 0.04 + (b / nb) * 0.5;
    const e = (p - t0) / 0.42;
    if (e <= 0 || e >= 1) continue;
    const cx = (0.15 + hash(b, 11) * 0.7) * W;
    const cy = (0.18 + hash(b, 12) * 0.45) * H;
    const R = (0.16 + hash(b, 13) * 0.14) * H * (s.big ? 1.8 : 1);
    const col = cols[b % cols.length];
    const SPK = SP.glow(col);
    const fade = (1 - e) ** 1.3;
    const e0 = Math.max(0, e - 0.06);
    for (let j = 0; j < 56; j++) {
      const a = (j / 56) * TAU + hash(b, j) * 0.1;
      const v = 0.75 + hash(j, b + 3) * 0.3;
      const d = R * v * (1 - (1 - e) ** 3);
      const d0 = R * v * (1 - (1 - e0) ** 3);
      const x = cx + Math.cos(a) * d;
      const y = cy + Math.sin(a) * d + e * e * R * 0.35;
      c.strokeStyle = rgba(col, 0.55 * fade);
      c.lineWidth = 3 * k;
      c.beginPath();
      c.moveTo(cx + Math.cos(a) * d0, cy + Math.sin(a) * d0 + e0 * e0 * R * 0.35);
      c.lineTo(x, y);
      c.stroke();
      put(c, SPK, x, y, 26 * k, 0, fade);
    }
    put(c, SP.glow(col), cx, cy, R * 1.4, 0, (1 - e) ** 3 * 0.8);
  }
  c.restore();
};

/* ---- confetti ---- */
S.confetti = (c, A, B, p, W, H, s) => {
  const k = kx(W);
  const I = bell(p);
  const cols = s.colors || ['#ffd23f', '#ff4f8b', '#3ec7ff', '#7cf27a', '#ffffff', '#ff8a2a'];
  base(c, A, B, p, W, H, 'cross');
  for (let i = 0; i < (s.n || 170); i++) {
    let x;
    let y;
    if (s.mode === 'pop') {
      const a = -Math.PI / 2 + (hash(i, 1) - 0.5) * 1.6;
      const v = (0.7 + hash(i, 2) * 0.6) * H * 1.5;
      x = W / 2 + Math.cos(a) * v * p;
      y = H * 1.05 + Math.sin(a) * v * p + H * 1.6 * p * p;
    } else {
      x = (hash(i, 1) * 1.1 - 0.05) * W + Math.sin(p * 5 + i) * 40 * k;
      y = lerp(-0.25 - hash(i, 2) * 0.6, 1.15 + hash(i, 3) * 0.3, p) * H;
    }
    const w = (10 + hash(i, 4) * 14) * k;
    c.save();
    c.translate(x, y);
    c.rotate(p * 12 * (hash(i, 5) - 0.5) + i);
    c.scale(1, Math.cos(p * 18 * hash(i, 6) + i));
    c.globalAlpha = Math.min(1, I * 1.6);
    c.fillStyle = cols[i % cols.length];
    c.fillRect(-w / 2, -w * 0.3, w, w * 0.6);
    c.restore();
  }
};

/* ---- petals, leaves, butterflies ---- */
S.flora = (c, A, B, p, W, H, s) => {
  const k = kx(W);
  const I = bell(p);
  const cols = s.colors || ['#ffb7d2'];
  const make = (col) => SP[s.sprite || 'petal'](col);
  if (s.mode === 'sweep' || s.mode === 'pile')
    return sweep(
      c, A, B, p, W, H,
      s.mode === 'pile' ? 270 : s.ang || 0,
      s.mode === 'pile' ? 0.75 : 0.95,
      (g, f, band, D) => {
        for (let i = 0; i < (s.n || 46); i++) {
          const u = f + (hash(i, 1) - 0.5) * band * 0.95;
          const v = (hash(i, 2) - 0.5) * D;
          const d = (s.size ? s.size * (0.7 + hash(i, 3) * 0.8) : s.mode === 'pile' ? 0.16 + hash(i, 3) * 0.14 : 0.42 + hash(i, 3) * 0.4) * H;
          put(g, make(cols[i % cols.length]), u, v, d, hash(i, 4) * TAU + p * (hash(i, 5) - 0.5) * 2, 1);
        }
      },
      { covers: true },
    );
  base(c, A, B, p, W, H, 'cross');
  for (let i = 0; i < (s.n || 120); i++) {
    let x;
    let y;
    let r;
    if (s.mode === 'swirl') {
      const a = hash(i, 1) * TAU + p * 5 * (0.6 + hash(i, 2));
      const R = (0.15 + hash(i, 3) * 0.75) * W * 0.55 * (0.4 + I);
      x = W / 2 + Math.cos(a) * R;
      y = H / 2 + Math.sin(a) * R * 0.62;
      r = a;
    } else {
      const wind = s.mode === 'drift' ? 0.6 : 0.15;
      x = (hash(i, 1) * 1.4 - 0.2 + p * wind) * W + Math.sin(p * 7 + i) * 50 * k;
      y = lerp(-0.2 - hash(i, 2) * 0.8, 1.2 + hash(i, 3) * 0.2, p) * H;
      r = p * 8 * (hash(i, 4) - 0.5) + i;
    }
    const d = (s.sprite === 'butterfly' ? 110 + hash(i, 5) * 120 : s.sprite === 'maple' ? 46 + hash(i, 5) * 90 : 22 + hash(i, 5) * 40) * k;
    const flap = s.sprite === 'butterfly' ? 0.25 + 0.75 * Math.abs(Math.sin(p * 40 + i)) : Math.cos(p * 10 * hash(i, 6) + i);
    put(c, make(cols[i % cols.length]), x, y, d, r, Math.min(1, I * 1.8), flap);
  }
};

/* ---- rangoli mandala bloom ---- */
function rangoliSprite(pal, diya) {
  return sprite(`rangoli:${pal.join('')}:${diya ? 1 : 0}`, 900, (g, n) => {
    const h = n / 2;
    g.translate(h, h);
    const ring = (count, r0, len, wid, col, rot = 0, shape = 'petal') => {
      for (let i = 0; i < count; i++) {
        g.save();
        g.rotate(rot + (i * TAU) / count);
        g.fillStyle = col;
        g.beginPath();
        if (shape === 'dot') g.arc(0, -r0, wid, 0, TAU);
        else if (shape === 'point') {
          g.moveTo(-wid, -r0);
          g.quadraticCurveTo(-wid * 0.9, -r0 - len * 0.6, 0, -r0 - len);
          g.quadraticCurveTo(wid * 0.9, -r0 - len * 0.6, wid, -r0);
        } else g.ellipse(0, -r0 - len / 2, wid, len / 2, 0, 0, TAU);
        g.fill();
        g.restore();
      }
    };
    const disc = (r, col) => {
      g.fillStyle = col;
      g.beginPath();
      g.arc(0, 0, r, 0, TAU);
      g.fill();
    };
    disc(h * 0.99, pal[0]);
    ring(32, h * 0.62, h * 0.34, h * 0.06, pal[1]);
    ring(32, h * 0.66, h * 0.22, h * 0.032, pal[3], Math.PI / 32);
    ring(64, h * 0.95, 0, h * 0.013, '#ffffff', 0, 'dot');
    disc(h * 0.62, pal[2]);
    ring(20, h * 0.36, h * 0.24, h * 0.07, pal[4], 0, 'point');
    ring(40, h * 0.58, 0, h * 0.016, '#ffffff', 0, 'dot');
    disc(h * 0.38, pal[1]);
    ring(12, h * 0.12, h * 0.24, h * 0.07, pal[3]);
    ring(12, h * 0.14, h * 0.16, h * 0.035, pal[0], Math.PI / 12);
    disc(h * 0.13, pal[4]);
    if (diya) {
      g.fillStyle = '#b5521b';
      g.beginPath();
      g.ellipse(0, h * 0.03, h * 0.11, h * 0.055, 0, 0, Math.PI);
      g.fill();
      const fg = g.createRadialGradient(0, -h * 0.05, 0, 0, -h * 0.05, h * 0.12);
      fg.addColorStop(0, 'rgba(255,255,220,1)');
      fg.addColorStop(0.35, 'rgba(255,200,60,0.95)');
      fg.addColorStop(1, 'rgba(255,120,0,0)');
      g.fillStyle = fg;
      g.beginPath();
      g.moveTo(0, -h * 0.16);
      g.quadraticCurveTo(h * 0.05, -h * 0.02, 0, h * 0.02);
      g.quadraticCurveTo(-h * 0.05, -h * 0.02, 0, -h * 0.16);
      g.fill();
    } else ring(8, h * 0.02, h * 0.07, h * 0.025, '#ffffff');
  });
}
const RANGOLI_PAL = ['#c2185b', '#ff9800', '#ffeb3b', '#00a8a8', '#7b1fa2'];
S.rangoli = (c, A, B, p, W, H, s) => {
  const R = rangoliSprite(s.pal || RANGOLI_PAL, s.diya);
  if (s.mode === 'kaleido')
    return coverOpen(c, A, B, p, W, H, (g, q) => {
      const cell = H / 3;
      for (let y = -0.5; y < 3.5; y++)
        for (let x = -0.5; x < W / cell + 0.5; x++) {
          const cx = x * cell + cell / 2;
          const cy = y * cell + cell / 2;
          const dl = Math.hypot(cx - W / 2, cy - H / 2) / W;
          const e = eio(clamp((q - dl * 0.4) / 0.35, 0, 1));
          put(g, R, cx, cy, cell * 1.5 * e, q * 3 * ((Math.round(x + y) % 2) ? 1 : -1), 1);
        }
    });
  coverOpen(c, A, B, p, W, H, (g, q) => {
    const d = H * lerp(0.05, 3.2, eio(clamp(q / 0.5, 0, 1))) * (q > 0.5 ? 1 + (q - 0.5) * 1.6 : 1);
    put(g, R, W / 2, H / 2, d, q * (s.spin ?? 2.4), 1);
  });
};

/* ---- colour powder (festival) ---- */
function puffSprite(col) {
  return sprite(`puff:${col}`, 256, (g, n) => {
    const h = n / 2;
    for (let i = 0; i < 60; i++) {
      const a = hash(i, 1) * TAU;
      const d = hash(i, 2) ** 0.7 * h * 0.62;
      const r = h * (0.08 + hash(i, 3) * 0.26);
      const x = h + Math.cos(a) * d;
      const y = h + Math.sin(a) * d;
      const rg = g.createRadialGradient(x, y, 0, x, y, r);
      rg.addColorStop(0, rgba(col, 0.55));
      rg.addColorStop(1, rgba(col, 0));
      g.fillStyle = rg;
      g.fillRect(0, 0, n, n);
    }
    const id = g.getImageData(0, 0, n, n);
    const d = id.data;
    for (let i = 0; i < d.length; i += 4) d[i + 3] = Math.min(255, d[i + 3] * (0.35 + hash(i, 9) * 1.1) * 1.8);
    g.putImageData(id, 0, 0);
  });
}
S.powder = (c, A, B, p, W, H, s) => {
  const cols = s.colors || ['#ff2d8a', '#ffd400', '#18c964', '#2f7bff', '#ff7a00'];
  base(c, A, B, p, W, H, 'cut');
  const n = s.n || 18;
  const grow = eio(clamp(p / 0.5, 0, 1));
  const fade = 1 - smooth(0.5, 0.98, p);
  for (let i = 0; i < n; i++) {
    const fromEdge = s.mode !== 'center';
    const a = (i / n) * TAU + hash(i, 1);
    const sx = fromEdge ? W / 2 + Math.cos(a) * W * 0.75 : W / 2;
    const sy = fromEdge ? H / 2 + Math.sin(a) * H * 0.75 : H / 2;
    const tx = (0.1 + hash(i, 2) * 0.8) * W;
    const ty = (0.1 + hash(i, 3) * 0.8) * H;
    const after = p > 0.5 ? p - 0.5 : 0;
    const x = lerp(sx, tx, grow) + (tx - W / 2) * after;
    const y = lerp(sy, ty, grow) + (ty - H / 2) * after;
    const d = W * (0.12 + 0.72 * grow + after * 1.2) * (0.7 + hash(i, 4) * 0.6);
    put(c, puffSprite(cols[i % cols.length]), x, y, d, hash(i, 5) * TAU, fade * Math.min(1, p * 6));
  }
};

/* ---- manga speed lines ---- */
S.speedlines = (c, A, B, p, W, H, s) => {
  const k = kx(W);
  const I = bell(p);
  const col = s.color || '#ffffff';
  base(c, A, B, p, W, H, 'zoom');
  c.save();
  if (s.mode === 'dir') {
    const step = Math.floor(p * 30);
    for (let i = 0; i < 90; i++) {
      const y = hash(i, step) * H;
      const L = (0.2 + hash(i, step + 1) * 0.6) * W;
      const x = ((((hash(i, 2) - p * 3) % 1.4) + 1.4) % 1.4) * W * 1.2 - 0.2 * W;
      c.fillStyle = rgba(col, 0.85 * I);
      c.fillRect(x, y, L, (2 + hash(i, 3) * 7) * k);
    }
    c.restore();
    return;
  }
  const step = s.mode === 'rotate' ? 0 : Math.floor(p * 18);
  const R = Math.hypot(W, H) * 0.75;
  c.translate(W / 2, H / 2);
  if (s.mode === 'rotate') c.rotate(p * 2.4);
  c.fillStyle = rgba(col, Math.min(1, I * 1.3));
  for (let i = 0; i < 170; i++) {
    const a = hash(i, 1 + step * 0.01) * TAU;
    const r0 = R * (0.26 + 0.42 * hash(i, 2 + step)) * (1 - 0.45 * I);
    const w = 0.004 + 0.014 * hash(i, 3 + step);
    c.beginPath();
    c.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
    c.lineTo(Math.cos(a - w) * R * 1.2, Math.sin(a - w) * R * 1.2);
    c.lineTo(Math.cos(a + w) * R * 1.2, Math.sin(a + w) * R * 1.2);
    c.fill();
  }
  c.restore();
  if (s.flash) {
    c.fillStyle = `rgba(255,255,255,${(0.9 * bell(p, 0.4, 0.6) ** 2).toFixed(3)})`;
    c.fillRect(0, 0, W, H);
  }
};

/* ---- energy burst (core + rays + shockwave) ---- */
S.energy = (c, A, B, p, W, H, s) => {
  const k = kx(W);
  const I = bell(p);
  const col = s.color || '#ffd84a';
  base(c, A, B, p, W, H, 'cut');
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.translate(W / 2, H / 2);
  c.rotate(p * 0.6);
  const R = Math.hypot(W, H) * 0.7;
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * TAU + hash(i, 1) * 0.08;
    const w = (0.01 + 0.035 * hash(i, 2)) * (0.4 + I);
    const L = R * (0.4 + 0.8 * hash(i, 3)) * (0.2 + I);
    const lg = c.createRadialGradient(0, 0, 0, 0, 0, L);
    lg.addColorStop(0, rgba('#ffffff', I));
    lg.addColorStop(0.4, rgba(col, 0.75 * I));
    lg.addColorStop(1, rgba(col, 0));
    c.fillStyle = lg;
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(Math.cos(a - w) * L, Math.sin(a - w) * L);
    c.lineTo(Math.cos(a + w) * L, Math.sin(a + w) * L);
    c.fill();
  }
  c.setTransform(1, 0, 0, 1, 0, 0);
  put(c, SP.glow(col), W / 2, H / 2, W * 1.6 * I ** 1.5, 0, I);
  const r = eio(p) * W * 0.8;
  c.strokeStyle = rgba(col, 0.7 * (1 - p));
  c.lineWidth = Math.max(0.1, 26 * k * (1 - p));
  c.beginPath();
  c.ellipse(W / 2, H / 2, Math.max(0.1, r), Math.max(0.1, r * 0.62), 0, 0, TAU);
  c.stroke();
  c.fillStyle = `rgba(255,255,255,${(bell(p, 0.42, 0.58) ** 2).toFixed(3)})`;
  c.fillRect(0, 0, W, H);
  c.restore();
};

/* ---- cel-shaded fire / ice / energy wave ---- */
S.celfire = (c, A, B, p, W, H, s) => {
  const k = kx(W);
  const pal = s.pal || ['#e8200c', '#ff8a00', '#ffe14a'];
  sweep(c, A, B, p, W, H, s.ang || 0, 0.62, (g, f, band, D) => {
    const ph = p * 26;
    for (let L = 0; L < pal.length; L++) {
      const inset = L * band * 0.1;
      const back = f - band / 2 + inset;
      const front = f + band * 0.28 - inset;
      g.beginPath();
      const N = 60;
      for (let i = 0; i <= N; i++) {
        const v = -D / 2 + (i / N) * D;
        const tongue = Math.abs(Math.sin(v * 0.006 + ph + L)) ** 3 * band * 0.32 + Math.abs(Math.sin(v * 0.017 - ph * 1.3)) ** 2 * band * 0.12;
        g[i ? 'lineTo' : 'moveTo'](front + tongue, v);
      }
      for (let i = N; i >= 0; i--) {
        const v = -D / 2 + (i / N) * D;
        g.lineTo(back - Math.abs(Math.sin(v * 0.008 - ph + L * 2)) ** 3 * band * 0.22, v);
      }
      g.closePath();
      g.fillStyle = pal[L];
      g.fill();
      if (L === 0) {
        g.strokeStyle = s.outline || '#3a0a00';
        g.lineWidth = 7 * k;
        g.stroke();
      }
    }
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 40; i++) put(g, SP.glow(pal[pal.length - 1]), f + band * 0.35 + hash(i, 1) * band * 0.4 + p * 200 * k, (hash(i, 2) - 0.5) * D, (8 + hash(i, 3) * 26) * k, 0, 0.9);
    g.globalCompositeOperation = 'source-over';
  }, { covers: true });
};

/* ---- cartoon smoke puffs ---- */
S.smoke = (c, A, B, p, W, H, s) => {
  const k = kx(W);
  const col = s.color || '#ffffff';
  const shade = s.shade || mix(col, '#7a8290', 0.35);
  sweep(c, A, B, p, W, H, s.ang || 0, 0.7, (g, f, band, D) => {
    const puffs = [];
    for (let i = 0; i < 70; i++) {
      const u = f + (hash(i, 1) - 0.5) * band * 0.9;
      const v = (hash(i, 2) - 0.5) * D;
      const edge = 1 - Math.abs(u - f) / (band * 0.5);
      puffs.push([u, v, (0.06 + 0.12 * hash(i, 3)) * D * (0.55 + edge * 0.6)]);
    }
    const layer = (fill, dx, dy, sc, add) => {
      g.fillStyle = fill;
      for (const [u, v, r] of puffs) {
        g.beginPath();
        g.arc(u + dx * r, v + dy * r, Math.max(0.5, r * sc + add), 0, TAU);
        g.fill();
      }
    };
    layer(s.outline || '#1d1d24', 0, 0, 1, 6 * k);
    layer(shade, 0, 0, 1, 0);
    layer(col, -0.12, -0.16, 0.86, 0);
  }, { covers: true });
};

/* ---- lightning ---- */
function boltPath(x0, y0, x1, y1, seed, rough) {
  let pts = [
    [x0, y0],
    [x1, y1],
  ];
  let amp = rough;
  for (let d = 0; d < 6; d++) {
    const next = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay] = pts[i];
      const [bx, by] = pts[i + 1];
      const len = Math.hypot(bx - ax, by - ay) || 1;
      const off = (hash(seed + i * 3.1, d + 1) - 0.5) * amp;
      next.push([(ax + bx) / 2 + (-(by - ay) / len) * off, (ay + by) / 2 + ((bx - ax) / len) * off], pts[i + 1]);
    }
    pts = next;
    amp *= 0.55;
  }
  return pts;
}
function strokeBolt(c, pts, col, k, a) {
  c.lineJoin = 'round';
  c.lineCap = 'round';
  for (const [w, al, cc] of [
    [22, 0.18, col],
    [9, 0.5, col],
    [3, 1, '#ffffff'],
  ]) {
    c.strokeStyle = rgba(cc, al * a);
    c.lineWidth = w * k;
    c.beginPath();
    pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.stroke();
  }
}
S.lightning = (c, A, B, p, W, H, s) => {
  const k = kx(W);
  const I = bell(p);
  const cols = s.colors || ['#7ec8ff'];
  base(c, A, B, p, W, H, 'cross');
  c.fillStyle = `rgba(8,10,30,${(0.35 * I).toFixed(3)})`;
  c.fillRect(0, 0, W, H);
  c.save();
  c.globalCompositeOperation = 'lighter';
  const step = Math.floor(p * 16);
  if (I > 0.12 && (step % 3 !== 1 || I > 0.7))
    for (let b = 0; b < (s.n || 4); b++) {
      const x0 = (0.1 + hash(b, step) * 0.8) * W;
      const x1 = x0 + (hash(b + 7, step) - 0.5) * W * 0.4;
      const pts = boltPath(x0, -0.05 * H, x1, H * (0.7 + hash(b, 3) * 0.35), b * 13 + step, W * 0.18);
      strokeBolt(c, pts, cols[b % cols.length], k, I);
      const [bx, by] = pts[Math.floor(pts.length * (0.3 + hash(b, step + 5) * 0.4))];
      strokeBolt(c, boltPath(bx, by, bx + (hash(b, 9) - 0.5) * W * 0.4, by + H * 0.3, b * 5 + step + 1, W * 0.1), cols[b % cols.length], k * 0.6, I * 0.8);
    }
  c.fillStyle = rgba(cols[0], 0.5 * bell(p, 0.4, 0.6) ** 3);
  c.fillRect(0, 0, W, H);
  c.restore();
};

/* ---- energy blade slice: halves slide apart ---- */
S.beam = (c, A, B, p, W, H, s) => {
  const k = kx(W);
  const col = s.color || '#7fd8ff';
  const a = ((s.ang ?? -28) * Math.PI) / 180;
  const nx = -Math.sin(a);
  const ny = Math.cos(a);
  const cx = W / 2;
  const cy = H / 2;
  const d0 = nx * cx + ny * cy;
  const open = eio(clamp((p - 0.28) / 0.72, 0, 1)) * Math.hypot(W, H) * 0.62;
  c.fillStyle = '#000';
  c.fillRect(0, 0, W, H);
  img(c, B, W, H);
  const frame = [
    [0, 0],
    [W, 0],
    [W, H],
    [0, H],
  ];
  for (const sg of [1, -1]) {
    const poly = clipHalf(frame, nx * sg, ny * sg, d0 * sg);
    if (poly.length < 3) continue;
    c.save();
    c.translate(nx * sg * open, ny * sg * open);
    pathPoly(c, poly);
    c.clip();
    img(c, A, W, H);
    c.restore();
  }
  const grow = smooth(0, 0.3, p);
  const fade = 1 - smooth(0.55, 0.95, p);
  const L = Math.hypot(W, H);
  const dx = Math.cos(a) * L;
  const dy = Math.sin(a) * L;
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.lineCap = 'round';
  for (const off of open > 1 ? [open, -open] : [0]) {
    for (const [w, al, cc] of [
      [70, 0.22, col],
      [26, 0.55, col],
      [8, 1, '#ffffff'],
    ]) {
      c.strokeStyle = rgba(cc, al * fade);
      c.lineWidth = w * k * (0.4 + grow * 0.6);
      c.beginPath();
      c.moveTo(cx + nx * off - dx * grow, cy + ny * off - dy * grow);
      c.lineTo(cx + nx * off + dx * grow, cy + ny * off + dy * grow);
      c.stroke();
    }
  }
  c.restore();
};

/* ---- neon laser / scan line ---- */
S.laser = (c, A, B, p, W, H, s) => {
  const k = kx(W);
  const col = s.color || '#36d6ff';
  sweep(c, A, B, p, W, H, s.ang || 0, 0.05, (g, f, band, D, I) => {
    g.globalCompositeOperation = 'lighter';
    const lg = g.createLinearGradient(f - band * 3, 0, f + band, 0);
    lg.addColorStop(0, rgba(col, 0));
    lg.addColorStop(0.75, rgba(col, 0.45));
    lg.addColorStop(1, rgba(col, 0));
    g.fillStyle = lg;
    g.fillRect(f - band * 3, -D / 2, band * 4, D);
    g.fillStyle = rgba(col, 0.9);
    g.fillRect(f - 9 * k, -D / 2, 18 * k, D);
    g.fillStyle = rgba('#ffffff', 0.95);
    g.fillRect(f - 2 * k, -D / 2, 4 * k, D);
    if (s.grid) {
      g.strokeStyle = rgba(col, 0.35 * I);
      g.lineWidth = 2 * k;
      g.beginPath();
      for (let u = f - band * 6; u < f; u += 48 * k) {
        g.moveTo(u, -D / 2);
        g.lineTo(u, D / 2);
      }
      for (let v = -D / 2; v < D / 2; v += 48 * k) {
        g.moveTo(f - band * 6, v);
        g.lineTo(f, v);
      }
      g.stroke();
    }
    for (let i = 1; i <= 3; i++) {
      g.fillStyle = rgba(col, 0.35 / i);
      g.fillRect(f + i * 60 * k, -D / 2, 3 * k, D);
    }
  });
};

/* ---- glass shatter ---- */
const shardSets = new Map();
function shards(W, H) {
  const key = `${W}x${H}`;
  let set = shardSets.get(key);
  if (set) return set;
  const nx = 9;
  const ny = 6;
  const P = [];
  for (let j = 0; j <= ny; j++)
    for (let i = 0; i <= nx; i++) {
      const edge = i === 0 || j === 0 || i === nx || j === ny;
      P.push([(i / nx) * W + (edge ? 0 : (hash(i, j) - 0.5) * (W / nx) * 0.7), (j / ny) * H + (edge ? 0 : (hash(j, i + 40) - 0.5) * (H / ny) * 0.7)]);
    }
  set = [];
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const a = P[j * (nx + 1) + i];
      const b = P[j * (nx + 1) + i + 1];
      const cc = P[(j + 1) * (nx + 1) + i + 1];
      const d = P[(j + 1) * (nx + 1) + i];
      const tris = (i + j) % 2 ? [[a, b, cc], [a, cc, d]] : [[a, b, d], [b, cc, d]];
      for (const t of tris) set.push({ t, cx: (t[0][0] + t[1][0] + t[2][0]) / 3, cy: (t[0][1] + t[1][1] + t[2][1]) / 3, r: hash(set.length, 77) });
    }
  shardSets.set(key, set);
  return set;
}
S.shatter = (c, A, B, p, W, H, s) => {
  const k = kx(W);
  c.fillStyle = '#000';
  c.fillRect(0, 0, W, H);
  img(c, B, W, H);
  const crack = smooth(0, 0.2, p);
  const fly = smooth(0.18, 1, p);
  for (const sh of shards(W, H)) {
    const dx = sh.cx - W / 2;
    const dy = sh.cy - H / 2;
    const dist = Math.hypot(dx, dy) || 1;
    const go = clamp((fly - (1 - dist / (W * 0.6)) * 0.25) / 0.75, 0, 1);
    if (go >= 1) continue;
    c.save();
    c.translate(sh.cx + (dx / dist) * go * W * 0.5, sh.cy + (dy / dist) * go * W * 0.3 + go * go * H * 0.9);
    c.rotate(go * (sh.r - 0.5) * 6);
    c.scale(1 - go * 0.3, 1 - go * 0.3);
    c.translate(-sh.cx, -sh.cy);
    pathPoly(c, sh.t);
    c.clip();
    img(c, A, W, H, 1 - go ** 3);
    if (s.color) {
      c.fillStyle = rgba(s.color, 0.25 * crack);
      c.fill();
    }
    c.strokeStyle = `rgba(255,255,255,${(0.85 * crack * (1 - go)).toFixed(3)})`;
    c.lineWidth = 2.5 * k;
    c.stroke();
    c.restore();
  }
  c.fillStyle = `rgba(255,255,255,${(0.6 * bell(p, 0.12, 0.3)).toFixed(3)})`;
  c.fillRect(0, 0, W, H);
};

/* ---- torn paper ---- */
S.tear = (c, A, B, p, W, H, s) => {
  const k = kx(W);
  const paper = s.paper || '#f3efe6';
  const D = Math.hypot(W, H);
  const a = ((s.ang || 0) * Math.PI) / 180;
  const f = lerp(-D / 2 - 120 * k, D / 2 + 120 * k, eio(p));
  const N = 140;
  const jag = (v) => (fbm(v * 0.004 + 3, 1.7) - 0.5) * 160 * k + (hash(Math.floor(v / (9 * k)), 5) - 0.5) * 16 * k;
  const rim = (v) => (16 + 22 * fbm(v * 0.01, 4.2)) * k;
  c.fillStyle = '#000';
  c.fillRect(0, 0, W, H);
  img(c, A, W, H);
  c.save();
  c.translate(W / 2, H / 2);
  c.rotate(a);
  const edge = [];
  for (let i = 0; i <= N; i++) {
    const v = -D / 2 + (i / N) * D;
    edge.push([f + jag(v), v]);
  }
  c.beginPath();
  c.moveTo(-D, -D / 2);
  edge.forEach(([u, v]) => c.lineTo(u, v));
  c.lineTo(-D, D / 2);
  c.closePath();
  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clip();
  img(c, B, W, H);
  c.restore();
  c.shadowColor = 'rgba(0,0,0,0.45)';
  c.shadowBlur = 24 * k;
  c.shadowOffsetX = 8 * k;
  c.fillStyle = paper;
  c.beginPath();
  edge.forEach(([u, v], i) => (i ? c.lineTo(u, v) : c.moveTo(u, v)));
  for (let i = N; i >= 0; i--) c.lineTo(edge[i][0] + rim(edge[i][1]), edge[i][1]);
  c.closePath();
  c.fill();
  c.shadowColor = 'transparent';
  c.strokeStyle = rgba(paper, 0.8);
  c.lineWidth = 1.2 * k;
  c.beginPath();
  for (let i = 0; i < 120; i++) {
    const v = (hash(i, 3) - 0.5) * D;
    const u = f + jag(v);
    c.moveTo(u, v);
    c.lineTo(u - (4 + hash(i, 4) * 10) * k, v + (hash(i, 5) - 0.5) * 8 * k);
  }
  c.stroke();
  c.restore();
};
S.tearhole = (c, A, B, p, W, H, s) => {
  const k = kx(W);
  const paper = s.paper || '#f3efe6';
  const R = eio(p) * Math.hypot(W, H) * 0.62;
  c.fillStyle = '#000';
  c.fillRect(0, 0, W, H);
  img(c, A, W, H);
  if (R < 1) return;
  const pts = [];
  for (let i = 0; i < 160; i++) {
    const a = (i / 160) * TAU;
    const r = R * (1 + (fbm(Math.cos(a) * 2 + 5, Math.sin(a) * 2 + 5) - 0.5) * 0.45) + (hash(i, 2) - 0.5) * 10 * k;
    pts.push([W / 2 + Math.cos(a) * r, H / 2 + Math.sin(a) * r * 0.85, a]);
  }
  c.save();
  c.shadowColor = 'rgba(0,0,0,0.5)';
  c.shadowBlur = 26 * k;
  c.fillStyle = paper;
  pathPoly(c, pts.map(([x, y, a]) => [x + Math.cos(a) * 26 * k, y + Math.sin(a) * 22 * k]));
  c.fill();
  c.restore();
  c.save();
  pathPoly(c, pts);
  c.clip();
  img(c, B, W, H);
  c.restore();
};

/* ---- page peel from a corner ---- */
S.peel = (c, A, B, p, W, H, s) => {
  const k = kx(W);
  const corner = s.corner || 'br';
  const K = [corner.includes('r') ? W : 0, corner.includes('b') ? H : 0];
  const O = [W - K[0], H - K[1]];
  const len = Math.hypot(K[0] - O[0], K[1] - O[1]);
  const nx = (K[0] - O[0]) / len;
  const ny = (K[1] - O[1]) / len;
  const dK = K[0] * nx + K[1] * ny;
  const dO = O[0] * nx + O[1] * ny;
  const d = lerp(dK + 2, dO - (dK - dO) * 0.02, eio(p));
  const frame = [
    [0, 0],
    [W, 0],
    [W, H],
    [0, H],
  ];
  c.fillStyle = '#000';
  c.fillRect(0, 0, W, H);
  img(c, B, W, H);
  const keep = clipHalf(frame, -nx, -ny, -d);
  if (keep.length > 2) {
    c.save();
    pathPoly(c, keep);
    c.clip();
    img(c, A, W, H);
    c.restore();
  }
  const lifted = clipHalf(frame, nx, ny, d);
  if (lifted.length > 2) {
    const flap = lifted.map(([x, y]) => {
      const q = x * nx + y * ny - d;
      return [x - 2 * q * nx, y - 2 * q * ny];
    });
    c.save();
    c.shadowColor = 'rgba(0,0,0,0.5)';
    c.shadowBlur = 40 * k;
    const lg = c.createLinearGradient(d * nx, d * ny, d * nx - nx * len * 0.35, d * ny - ny * len * 0.35);
    lg.addColorStop(0, s.paper || '#d9d6d0');
    lg.addColorStop(0.25, '#ffffff');
    lg.addColorStop(1, '#e9e6e0');
    c.fillStyle = lg;
    pathPoly(c, flap);
    c.fill();
    c.restore();
  }
};

/* ---- halftone dot reveal ---- */
S.halftone = (c, A, B, p, W, H, s) => {
  const cell = (s.cell || 40) * kx(W);
  c.fillStyle = '#000';
  c.fillRect(0, 0, W, H);
  img(c, A, W, H);
  const e = eio(p);
  c.save();
  c.beginPath();
  for (let y = cell / 2; y < H + cell; y += cell)
    for (let x = cell / 2; x < W + cell; x += cell) {
      const o = s.from === 'center' ? Math.hypot(x - W / 2, y - H / 2) / Math.hypot(W / 2, H / 2) : x / W;
      const r = clamp((e * 1.7 - o * 0.7) * cell * 0.85, 0, cell * 0.75);
      if (r <= 0.3) continue;
      c.moveTo(x + r, y);
      c.arc(x, y, r, 0, TAU);
    }
  c.clip();
  img(c, B, W, H);
  c.restore();
};

/* ---- ball fly-through and swarm ---- */
S.ball = (c, A, B, p, W, H, s) => {
  const k = kx(W);
  const BL = SP.ball();
  if (s.mode === 'swarm')
    return sweep(c, A, B, p, W, H, s.ang || 0, 0.7, (g, f, band, D) => {
      for (let i = 0; i < 26; i++) put(g, BL, f + (hash(i, 1) - 0.5) * band * 0.9, (hash(i, 2) - 0.5) * D * 0.8, (0.16 + hash(i, 3) * 0.2) * H, p * 14 + i, 1);
    }, { covers: true });
  base(c, A, B, p, W, H, 'cut');
  const z = p < 0.5 ? eio(p * 2) : 1 + (p - 0.5) * 3;
  const m = Math.min(1, z);
  const d = H * 0.08 * 40 ** Math.min(1.25, z);
  const x = lerp(W * 0.85, W / 2, m);
  const y = lerp(H * 0.2, H / 2, m);
  c.save();
  c.strokeStyle = `rgba(255,255,255,${(0.5 * bell(p, 0, 0.5)).toFixed(3)})`;
  c.lineWidth = 4 * k;
  c.beginPath();
  for (let i = 0; i < 18; i++) {
    const a = Math.atan2(y - H * 0.2, x - W * 0.85) + Math.PI + (hash(i, 1) - 0.5) * 0.5;
    const r0 = d * 0.55;
    const r1 = r0 + 200 * k * (1 + hash(i, 2));
    c.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0);
    c.lineTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1);
  }
  c.stroke();
  c.restore();
  put(c, BL, x, y, d, p * 9, p < 0.5 ? 1 : Math.max(0, 1 - (p - 0.5) * 2.6));
};

/* ---- broadcast stripes ---- */
S.stripes = (c, A, B, p, W, H, s) => {
  const pal = s.pal || ['#e3172b', '#ffffff', '#1546c8'];
  const k = kx(W);
  sweep(c, A, B, p, W, H, s.ang ?? -18, 0.95, (g, f, band, D) => {
    const n = pal.length;
    const sk = band * 0.18;
    for (let i = 0; i < n; i++) {
      const u0 = f - band / 2 + (i / n) * band;
      const u1 = u0 + band / n;
      g.fillStyle = pal[i];
      g.beginPath();
      g.moveTo(u0 - sk, -D / 2);
      g.lineTo(u1 - sk + 1, -D / 2);
      g.lineTo(u1 + sk + 1, D / 2);
      g.lineTo(u0 + sk, D / 2);
      g.fill();
    }
    const e = f + band / 2;
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.beginPath();
    g.moveTo(e - sk, -D / 2);
    g.lineTo(e - sk + 18 * k, -D / 2);
    g.lineTo(e + sk + 18 * k, D / 2);
    g.lineTo(e + sk, D / 2);
    g.fill();
  }, { covers: true });
};

/* ---- pitch / turf sweep ---- */
S.pitch = (c, A, B, p, W, H, s) => {
  const k = kx(W);
  sweep(c, A, B, p, W, H, s.ang || 0, 0.9, (g, f, band, D) => {
    const u0 = f - band / 2;
    const sw = 90 * k;
    for (let u = u0, i = 0; u < u0 + band; u += sw, i++) {
      g.fillStyle = i % 2 ? '#2f8f3a' : '#3aa548';
      g.fillRect(u, -D / 2, sw + 1, D);
    }
    g.strokeStyle = 'rgba(255,255,255,0.9)';
    g.lineWidth = 8 * k;
    g.strokeRect(u0 + band * 0.12, -H * 0.42, band * 0.76, H * 0.84);
    g.beginPath();
    g.moveTo(f, -H * 0.42);
    g.lineTo(f, H * 0.42);
    g.stroke();
    g.beginPath();
    g.arc(f, 0, H * 0.16, 0, TAU);
    g.stroke();
    const sh = g.createLinearGradient(u0 + band - 40 * k, 0, u0 + band, 0);
    sh.addColorStop(0, 'rgba(0,0,0,0)');
    sh.addColorStop(1, 'rgba(0,0,0,0.45)');
    g.fillStyle = sh;
    g.fillRect(u0 + band - 40 * k, -D / 2, 40 * k, D);
  }, { covers: true });
};

/* ---- hexagon tile wipe ---- */
S.hexwipe = (c, A, B, p, W, H, s) => {
  const k = kx(W);
  const pal = s.pal || ['#e3172b', '#1546c8'];
  const r = (s.size || 70) * k;
  const hw = Math.sqrt(3) * r;
  const e = eio(p);
  const cells = [];
  for (let row = -1; row * r * 1.5 < H + r * 2; row++)
    for (let col = -1; col * hw < W + hw; col++) {
      const x = col * hw + (row % 2 ? hw / 2 : 0);
      const y = row * r * 1.5;
      const o = (x / W) * 0.8 + hash(col, row) * 0.2;
      cells.push([x, y, (e * 1.5 - o) / 0.5, hash(col + 3, row)]);
    }
  const hex = (g, x, y, rr) => {
    for (let i = 0; i < 6; i++) {
      const a = Math.PI / 6 + (i * TAU) / 6;
      g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    g.closePath();
  };
  c.fillStyle = '#000';
  c.fillRect(0, 0, W, H);
  img(c, A, W, H);
  c.save();
  c.beginPath();
  for (const [x, y, t] of cells) if (t > 0.5) hex(c, x, y, r * 1.02);
  c.clip();
  img(c, B, W, H);
  c.restore();
  for (const [x, y, t, h] of cells) {
    if (t <= 0 || t >= 1) continue;
    c.fillStyle = pal[Math.floor(h * pal.length) % pal.length];
    c.beginPath();
    hex(c, x, y, r * Math.sin(Math.PI * t) * 0.95);
    c.fill();
  }
};

/* ---- comic panels ---- */
S.panels = (c, A, B, p, W, H, s) => {
  const k = kx(W);
  const n = s.n || 4;
  const sl = W * 0.08;
  c.fillStyle = '#000';
  c.fillRect(0, 0, W, H);
  img(c, A, W, H);
  const xs = [];
  for (let i = 0; i <= n; i++) xs.push(i === 0 ? -sl * 2 : i === n ? W + sl * 2 : (i / n) * W);
  for (let i = 0; i < n; i++) {
    const t = eio(clamp((p - i * 0.09) / 0.62, 0, 1));
    if (t <= 0) continue;
    c.save();
    pathPoly(c, [
      [xs[i] + sl, 0],
      [xs[i + 1] + sl, 0],
      [xs[i + 1] - sl, H],
      [xs[i] - sl, H],
    ]);
    c.clip();
    c.translate(0, (1 - t) * H * (i % 2 ? 1 : -1));
    img(c, B, W, H);
    c.restore();
  }
  c.save();
  c.globalAlpha = bell(p);
  for (let i = 1; i < n; i++)
    for (const [w, col] of [
      [16, '#111111'],
      [6, '#ffffff'],
    ]) {
      c.strokeStyle = col;
      c.lineWidth = w * k;
      c.beginPath();
      c.moveTo(xs[i] + sl, 0);
      c.lineTo(xs[i] - sl, H);
      c.stroke();
    }
  c.restore();
};

/* ---- two-colour clash ---- */
S.clash = (c, A, B, p, W, H, s) => {
  const k = kx(W);
  const pal = s.pal || ['#e8162b', '#1a4fff'];
  base(c, A, B, p, W, H, 'cut');
  const inn = p < 0.5 ? eio(p * 2) : 1 - eio((p - 0.5) * 2);
  const off = (1 - inn) * W * 0.75;
  const seam = [];
  for (let i = 0; i <= 12; i++) seam.push([W * 0.55 - (i / 12) * W * 0.1 + (i % 2 ? 22 : -22) * k, (i / 12) * H]);
  for (const side of [0, 1]) {
    c.save();
    c.translate(side ? off : -off, 0);
    c.beginPath();
    c.moveTo(side ? 2 * W : -W, 0);
    seam.forEach(([x, y]) => c.lineTo(x, y));
    c.lineTo(side ? 2 * W : -W, H);
    c.closePath();
    const gx = side ? W * 0.8 : W * 0.2;
    const lg = c.createRadialGradient(gx, H / 2, 0, gx, H / 2, W * 0.6);
    lg.addColorStop(0, mix(pal[side], '#ffffff', 0.25));
    lg.addColorStop(1, pal[side]);
    c.fillStyle = lg;
    c.fill();
    c.restore();
  }
  if (inn > 0.85) {
    c.save();
    c.globalCompositeOperation = 'lighter';
    strokeBolt(c, seam, '#ffffff', k, (inn - 0.85) / 0.15);
    c.restore();
  }
};

/* ---- impact rays ---- */
S.rays = (c, A, B, p, W, H, s) => {
  const pal = s.pal || ['#e8162b', '#ffffff', '#1a4fff'];
  coverOpen(c, A, B, p, W, H, (g, q) => {
    const R = Math.hypot(W, H) * 0.75 * eio(clamp(q / 0.48, 0, 1));
    if (R < 1) return;
    g.save();
    g.translate(W / 2, H / 2);
    g.rotate(q * 1.4);
    const n = 28;
    for (let i = 0; i < n; i++) {
      g.fillStyle = pal[i % pal.length];
      g.beginPath();
      g.moveTo(0, 0);
      g.arc(0, 0, R, (i / n) * TAU, ((i + 1) / n) * TAU + 0.005);
      g.closePath();
      g.fill();
    }
    const cg = g.createRadialGradient(0, 0, 0, 0, 0, R * 0.35);
    cg.addColorStop(0, 'rgba(255,255,255,1)');
    cg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = cg;
    g.beginPath();
    g.arc(0, 0, R * 0.35, 0, TAU);
    g.fill();
    g.restore();
  });
};

/* ---- camera viewfinder REC ---- */
S.rec = (c, A, B, p, W, H) => {
  const k = kx(W);
  base(c, A, B, p, W, H, 'cut');
  const a = smooth(0, 0.12, p) * (1 - smooth(0.88, 1, p));
  c.save();
  c.globalAlpha = a;
  const vg = c.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, W * 0.7);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,0.55)');
  c.fillStyle = vg;
  c.fillRect(0, 0, W, H);
  c.strokeStyle = '#ffffff';
  c.lineWidth = 5 * k;
  const m = 60 * k;
  const L = 90 * k;
  for (const [x, y, sx, sy] of [
    [m, m, 1, 1],
    [W - m, m, -1, 1],
    [W - m, H - m, -1, -1],
    [m, H - m, 1, -1],
  ]) {
    c.beginPath();
    c.moveTo(x, y + sy * L);
    c.lineTo(x, y);
    c.lineTo(x + sx * L, y);
    c.stroke();
  }
  c.lineWidth = 2 * k;
  c.strokeStyle = 'rgba(255,255,255,0.35)';
  c.beginPath();
  for (const f of [1 / 3, 2 / 3]) {
    c.moveTo(W * f, m);
    c.lineTo(W * f, H - m);
    c.moveTo(m, H * f);
    c.lineTo(W - m, H * f);
  }
  c.stroke();
  if (Math.floor(p * 8) % 2 === 0) {
    c.fillStyle = '#ff2a2a';
    c.beginPath();
    c.arc(m + 46 * k, m + 56 * k, 14 * k, 0, TAU);
    c.fill();
  }
  c.fillStyle = '#ffffff';
  c.font = `700 ${40 * k}px Inter, sans-serif`;
  c.textBaseline = 'middle';
  c.fillText('REC', m + 72 * k, m + 58 * k);
  const fr = Math.floor(p * 48);
  c.font = `500 ${34 * k}px "JetBrains Mono", monospace`;
  c.textAlign = 'right';
  c.fillText(`00:00:${String(Math.floor(fr / 24)).padStart(2, '0')}:${String(fr % 24).padStart(2, '0')}`, W - m - 20 * k, m + 58 * k);
  c.lineWidth = 3 * k;
  c.strokeRect(W - m - 110 * k, H - m - 70 * k, 80 * k, 36 * k);
  c.fillRect(W - m - 104 * k, H - m - 64 * k, 50 * k, 24 * k);
  c.restore();
  c.fillStyle = `rgba(255,255,255,${(0.95 * bell(p, 0.44, 0.58) ** 2).toFixed(3)})`;
  c.fillRect(0, 0, W, H);
};

/* ---- shutter iris ---- */
S.shutter = (c, A, B, p, W, H) => {
  base(c, A, B, p, W, H, 'cut');
  const r = Math.hypot(W, H) * 0.62 * (1 - bell(p, 0.05, 0.95));
  c.save();
  c.fillStyle = '#060608';
  c.beginPath();
  c.rect(0, 0, W, H);
  for (let i = 5; i >= 0; i--) {
    const a = p * 1.2 + (i * TAU) / 6;
    c[i === 5 ? 'moveTo' : 'lineTo'](W / 2 + Math.cos(a) * r, H / 2 + Math.sin(a) * r);
  }
  c.closePath();
  c.fill('evenodd');
  c.restore();
  c.fillStyle = `rgba(255,255,255,${(0.7 * bell(p, 0.5, 0.62)).toFixed(3)})`;
  c.fillRect(0, 0, W, H);
};

/* ---- photo freeze / spread / stack ---- */
S.photo = (c, A, B, p, W, H, s) => {
  const k = kx(W);
  c.fillStyle = s.bg || '#000';
  c.fillRect(0, 0, W, H);
  const card = (X, cx, cy, sc, rot, a) => {
    if (a <= 0) return;
    c.save();
    c.globalAlpha = a;
    c.translate(cx, cy);
    c.rotate(rot);
    c.scale(sc, sc);
    c.shadowColor = 'rgba(0,0,0,0.5)';
    c.shadowBlur = 40 * k;
    c.fillStyle = '#fbfbf8';
    const b = 28 * k;
    c.fillRect(-W / 2 - b, -H / 2 - b, W + 2 * b, H + 2 * b + 40 * k);
    c.shadowColor = 'transparent';
    if (X) c.drawImage(X, -W / 2, -H / 2, W, H);
    else {
      c.fillStyle = '#000';
      c.fillRect(-W / 2, -H / 2, W, H);
    }
    c.restore();
  };
  if (s.mode === 'spread') {
    img(c, B, W, H, smooth(0.7, 1, p));
    img(c, A, W, H, 1 - smooth(0.05, 0.4, p));
    const e = 1 - smooth(0.7, 1, p);
    for (let i = 0; i < 3; i++) {
      const t = eio(clamp((p - 0.1 - i * 0.13) / 0.35, 0, 1));
      card(B, W / 2 + (i - 1) * W * 0.26 * e, lerp(-H, H / 2, t), lerp(1, 0.42, e), (i - 1) * 0.12 * e, t * (1 - smooth(0.92, 1, p)));
    }
  } else if (s.mode === 'rise') {
    // slideshow: the next photo rises from below as a framed print, then fills the frame
    img(c, A, W, H, 1);
    c.fillStyle = `rgba(0,0,0,${(0.45 * smooth(0, 0.5, p)).toFixed(3)})`;
    c.fillRect(0, 0, W, H);
    const t = eio(clamp(p / 0.6, 0, 1));
    const f = smooth(0.6, 1, p);
    card(B, W / 2, lerp(H * 1.6, H / 2, t), lerp(0.72, 1, f), lerp(0.05, 0, t), 1);
  } else {
    img(c, B, W, H, 0.35 + 0.65 * smooth(0.45, 1, p));
    const shrink = eio(clamp(p / 0.35, 0, 1));
    const off = eio(clamp((p - 0.5) / 0.5, 0, 1));
    card(A, W / 2 + off * W * 0.9, H / 2 - off * H * 0.4, lerp(1, 0.72, shrink), lerp(0, -0.07, shrink) + off * 0.5, 1);
  }
  c.fillStyle = `rgba(255,255,255,${(0.9 * bell(p, 0, 0.16)).toFixed(3)})`;
  c.fillRect(0, 0, W, H);
};

/* ---- film-leader countdown ---- */
S.countdown = (c, A, B, p, W, H) => {
  const k = kx(W);
  base(c, A, B, p, W, H, 'cut');
  const a = smooth(0.05, 0.16, p) * (1 - smooth(0.84, 0.95, p));
  if (a <= 0) return;
  const q = clamp((p - 0.12) / 0.72, 0, 0.999);
  const num = 3 - Math.floor(q * 3);
  const sweepA = fract(q * 3) * TAU;
  c.save();
  c.globalAlpha = a;
  const bg = c.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W * 0.6);
  bg.addColorStop(0, '#d8d0bf');
  bg.addColorStop(1, '#6e6656');
  c.fillStyle = bg;
  c.fillRect(0, 0, W, H);
  c.fillStyle = 'rgba(40,34,26,0.35)';
  c.beginPath();
  c.moveTo(W / 2, H / 2);
  c.arc(W / 2, H / 2, W, -Math.PI / 2, -Math.PI / 2 + sweepA);
  c.closePath();
  c.fill();
  c.strokeStyle = '#1e1a14';
  c.lineWidth = 6 * k;
  for (const r of [0.3, 0.38]) {
    c.beginPath();
    c.arc(W / 2, H / 2, H * r, 0, TAU);
    c.stroke();
  }
  c.beginPath();
  c.moveTo(0, H / 2);
  c.lineTo(W, H / 2);
  c.moveTo(W / 2, 0);
  c.lineTo(W / 2, H);
  c.stroke();
  c.fillStyle = '#16120d';
  c.font = `700 ${H * 0.5}px Georgia, serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(String(num), W / 2, H / 2 + H * 0.02);
  c.fillStyle = 'rgba(20,16,10,0.6)';
  const fr = Math.floor(p * 40);
  for (let i = 0; i < 30; i++) c.fillRect(hash(i, fr) * W, hash(i + 3, fr) * H, 3 * k, (2 + hash(i, 5) * 30) * k);
  c.restore();
};

/* ---- colour drift (RGB split) ---- */
S.drift = (c, A, B, p, W, H, s) => {
  const k = kx(W);
  base(c, A, B, p, W, H, 'cross');
  const I = bell(p);
  if (I < 0.02) return;
  const src = scratch(`art:dr:${W}`, W, H);
  src.getContext('2d').drawImage(c.canvas, 0, 0, W, H);
  const T = scratch(`art:drt:${W}`, W, H);
  const g = T.getContext('2d');
  c.fillStyle = '#000';
  c.fillRect(0, 0, W, H);
  c.save();
  c.globalCompositeOperation = 'lighter';
  const dx = (s.amount || 60) * k * I;
  for (const [col, ox, oy] of [
    ['#ff0000', -dx, 0],
    ['#00ff00', 0, dx * 0.3],
    ['#0000ff', dx, 0],
  ]) {
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, W, H);
    g.drawImage(src, 0, 0);
    g.globalCompositeOperation = 'multiply';
    g.fillStyle = col;
    g.fillRect(0, 0, W, H);
    c.drawImage(T, ox, oy);
  }
  c.restore();
};

/* ---- pattern sheet (gift wrap) ---- */
function patternTile(kind) {
  return sprite(`pat:${kind}`, 160, (g, n) => {
    if (kind === 'plaid') {
      g.fillStyle = '#b3101f';
      g.fillRect(0, 0, n, n);
      g.fillStyle = 'rgba(10,70,30,0.75)';
      g.fillRect(n * 0.3, 0, n * 0.25, n);
      g.fillRect(0, n * 0.3, n, n * 0.25);
      g.fillStyle = 'rgba(255,255,255,0.7)';
      g.fillRect(n * 0.7, 0, n * 0.04, n);
      g.fillRect(0, n * 0.7, n, n * 0.04);
    } else if (kind === 'candy') {
      g.fillStyle = '#ffffff';
      g.fillRect(0, 0, n, n);
      g.fillStyle = '#e0142e';
      for (let i = -2; i < 2; i++) {
        g.beginPath();
        g.moveTo(i * n, 0);
        g.lineTo(i * n + n * 0.25, 0);
        g.lineTo(i * n + n * 1.25, n);
        g.lineTo(i * n + n, n);
        g.fill();
        g.beginPath();
        g.moveTo(i * n + n * 0.5, 0);
        g.lineTo(i * n + n * 0.75, 0);
        g.lineTo(i * n + n * 1.75, n);
        g.lineTo(i * n + n * 1.5, n);
        g.fill();
      }
    } else if (kind === 'flakes') {
      g.fillStyle = '#123a7a';
      g.fillRect(0, 0, n, n);
      g.drawImage(SP.flake(), n * 0.1, n * 0.1, n * 0.36, n * 0.36);
      g.drawImage(SP.flake(), n * 0.58, n * 0.56, n * 0.3, n * 0.3);
    } else if (kind === 'gold') {
      g.fillStyle = '#16120a';
      g.fillRect(0, 0, n, n);
      g.drawImage(SP.star5('#ffcf4a'), n * 0.12, n * 0.12, n * 0.3, n * 0.3);
      g.drawImage(SP.star5('#ffcf4a'), n * 0.6, n * 0.58, n * 0.24, n * 0.24);
    } else {
      g.fillStyle = '#0f6b39';
      g.fillRect(0, 0, n, n);
      for (let y = 0; y < 4; y++)
        for (let x = 0; x < 4; x++) {
          g.fillStyle = (x + y) % 2 ? '#ffffff' : '#e0142e';
          g.beginPath();
          g.arc((x + 0.5) * n * 0.25, (y + 0.5) * n * 0.25, n * 0.05, 0, TAU);
          g.fill();
        }
    }
  });
}
S.wrap = (c, A, B, p, W, H, s) => {
  const k = kx(W);
  sweep(c, A, B, p, W, H, s.ang || 0, 1.15, (g, f, band, D) => {
    const sc = 2.1 * k;
    g.save();
    g.beginPath();
    g.rect(f - band / 2, -D, band, 2 * D);
    g.clip();
    g.translate(f, 0);
    g.scale(sc, sc);
    g.fillStyle = g.createPattern(patternTile(s.pat || 'plaid'), 'repeat');
    g.fillRect(-band / 2 / sc - 200, -D / sc, band / sc + 400, (2 * D) / sc);
    g.restore();
    if (s.ribbon) {
      g.fillStyle = s.ribbon;
      g.fillRect(f - 40 * k, -D / 2, 80 * k, D);
      g.fillStyle = 'rgba(255,255,255,0.35)';
      g.fillRect(f - 40 * k, -D / 2, 14 * k, D);
    }
    const sh = g.createLinearGradient(f + band / 2 - 50 * k, 0, f + band / 2, 0);
    sh.addColorStop(0, 'rgba(0,0,0,0)');
    sh.addColorStop(1, 'rgba(0,0,0,0.5)');
    g.fillStyle = sh;
    g.fillRect(f + band / 2 - 50 * k, -D / 2, 50 * k, D);
  }, { covers: true });
};

/* ---- shockwave ring / portal ---- */
S.ring = (c, A, B, p, W, H, s) => {
  const k = kx(W);
  const col = s.color || '#8fd8ff';
  const r = Math.max(0.1, eio(p) * Math.hypot(W, H) * 0.58);
  c.fillStyle = '#000';
  c.fillRect(0, 0, W, H);
  img(c, A, W, H);
  c.save();
  c.beginPath();
  c.arc(W / 2, H / 2, r, 0, TAU);
  c.clip();
  img(c, B, W, H);
  c.restore();
  const I = bell(p);
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (const [w, a] of [
    [60, 0.25],
    [22, 0.6],
    [6, 1],
  ]) {
    c.strokeStyle = rgba(w === 6 ? '#ffffff' : col, a * I);
    c.lineWidth = w * k;
    c.beginPath();
    c.arc(W / 2, H / 2, r, 0, TAU);
    c.stroke();
  }
  if (s.portal)
    for (let i = 0; i < 90; i++) {
      const a = hash(i, 1) * TAU + p * 6 * (hash(i, 2) > 0.5 ? 1 : -1);
      const rr = r + (hash(i, 3) - 0.5) * 60 * k;
      put(c, SP.glow(col), W / 2 + Math.cos(a) * rr, H / 2 + Math.sin(a) * rr, (10 + hash(i, 4) * 30) * k, 0, I);
    }
  c.restore();
};

/* ---- bokeh drift ---- */
S.bokeh = (c, A, B, p, W, H, s) => {
  const k = kx(W);
  const cols = s.colors || ['#ffb347', '#ffd98a', '#ff7a59'];
  const I = bell(p);
  base(c, A, B, p, W, H, 'cross');
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 40; i++) {
    const x = (hash(i, 1) * 1.2 - 0.1) * W + (p - 0.5) * 200 * k * (hash(i, 2) - 0.3);
    put(c, SP.bokeh(cols[i % cols.length]), x, hash(i, 3) * H, (60 + hash(i, 4) * 200) * k * (0.6 + I * 0.6), 0, I * 0.9);
  }
  c.restore();
};

/* ---- big countdown digits ---- */
S.digits = (c, A, B, p, W, H, s) => {
  const col = s.color || '#ffcf4a';
  base(c, A, B, p, W, H, 'cut');
  const q = clamp((p - 0.06) / 0.88, 0, 0.999);
  const num = (s.from || 3) - Math.floor(q * 3);
  const local = fract(q * 3);
  const a = Math.sin(Math.PI * local) * (p > 0.04 && p < 0.96 ? 1 : 0);
  if (a <= 0.01) return;
  c.save();
  c.fillStyle = `rgba(6,4,2,${(0.55 * a).toFixed(3)})`;
  c.fillRect(0, 0, W, H);
  c.globalAlpha = a;
  c.translate(W / 2, H / 2);
  const sc = 0.8 + local * 0.5;
  c.scale(sc, sc);
  c.font = `800 ${H * 0.62}px Sora, Inter, sans-serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.shadowColor = rgba(col, 0.9);
  c.shadowBlur = H * 0.08;
  const lg = c.createLinearGradient(0, -H * 0.3, 0, H * 0.3);
  lg.addColorStop(0, '#fff6d6');
  lg.addColorStop(0.5, col);
  lg.addColorStop(1, mix(col, '#7a4a00', 0.4));
  c.fillStyle = lg;
  c.fillText(String(num), 0, H * 0.03);
  c.restore();
};

/* ---- slideshow / credits moves ---- */
// The incoming shot slides in (from bottom by default) while the outgoing one is pushed away,
// with optional scale, parallax and rounded "card" styling.
S.slide = (c, A, B, p, W, H, s) => {
  const k = kx(W);
  const dir = s.dir || 'up'; // direction of motion
  const v = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[dir] || [0, -1];
  const e = eio(p);
  const card = s.card ? 0.86 : 1;
  c.fillStyle = s.bg || '#000';
  c.fillRect(0, 0, W, H);
  const draw = (X, ox, oy, sc, a, rad) => {
    c.save();
    c.globalAlpha = a;
    c.translate(W / 2 + ox, H / 2 + oy);
    c.scale(sc, sc);
    if (rad) {
      c.beginPath();
      c.roundRect(-W / 2, -H / 2, W, H, rad);
      c.shadowColor = 'rgba(0,0,0,0.55)';
      c.shadowBlur = 50 * k;
      c.fillStyle = '#000';
      c.fill();
      c.shadowColor = 'transparent';
      c.clip();
    }
    if (X) c.drawImage(X, -W / 2, -H / 2, W, H);
    else {
      c.fillStyle = '#000';
      c.fillRect(-W / 2, -H / 2, W, H);
    }
    c.restore();
  };
  const push = s.push ?? 1;
  const shrink = s.card ? lerp(1, card, bell(p)) : 1;
  const rad = s.card ? 36 * k * bell(p) : 0;
  draw(A, v[0] * W * e * push, v[1] * H * e * push, shrink * (s.zoomOut ? 1 - 0.15 * e : 1), s.fadeOut ? 1 - e : 1, rad);
  draw(B, -v[0] * W * (1 - e), -v[1] * H * (1 - e), shrink, 1, rad);
  if (s.blur) {
    // motion streak along the move
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.fillStyle = `rgba(255,255,255,${(0.08 * bell(p)).toFixed(3)})`;
    c.fillRect(0, 0, W, H);
    c.restore();
  }
};
// Credits roll: the outgoing shot scrolls up as one panel of a vertical film strip.
S.filmroll = (c, A, B, p, W, H, s) => {
  const k = kx(W);
  const e = eio(p);
  c.fillStyle = s.bg || '#0b0b0d';
  c.fillRect(0, 0, W, H);
  const gap = 40 * k;
  const sc = lerp(1, 0.78, bell(p));
  c.save();
  c.translate(W / 2, H / 2);
  c.scale(sc, sc);
  const off = -e * (H + gap);
  for (const [X, y] of [
    [A, off],
    [B, off + H + gap],
  ]) {
    if (X) c.drawImage(X, -W / 2, y - H / 2, W, H);
  }
  // sprocket holes
  c.fillStyle = 'rgba(255,255,255,0.85)';
  const hh = 34 * k;
  for (let y = -H * 1.5 + (fract(e * 6) * hh * 2); y < H * 1.5; y += hh * 2) {
    c.fillRect(-W / 2 - 70 * k, y, 30 * k, hh * 0.9);
    c.fillRect(W / 2 + 40 * k, y, 30 * k, hh * 0.9);
  }
  c.restore();
};
// Opening / closing: letterbox bars close to a line of light, then open on the new shot.
S.letterbox = (c, A, B, p, W, H, s) => {
  const k = kx(W);
  base(c, A, B, p, W, H, 'cut');
  const close = bell(p, 0, 1);
  const bar = (H / 2) * close;
  c.fillStyle = '#000';
  c.fillRect(0, 0, W, bar);
  c.fillRect(0, H - bar, W, bar);
  const col = s.color || '#ffd9a0';
  const I = bell(p, 0.35, 0.65);
  if (I > 0) {
    c.save();
    c.globalCompositeOperation = 'lighter';
    const lg = c.createLinearGradient(0, 0, W, 0);
    lg.addColorStop(0, rgba(col, 0));
    lg.addColorStop(0.5, rgba(col, I));
    lg.addColorStop(1, rgba(col, 0));
    c.fillStyle = lg;
    c.fillRect(0, H / 2 - 3 * k, W, 6 * k);
    put(c, SP.glow(col), W / 2, H / 2, W * 0.5 * I, 0, I * 0.8);
    c.restore();
  }
};
// Light-leak burn between shots (warm film flare).
S.leak = (c, A, B, p, W, H, s) => {
  const cols = s.colors || ['#ff9a3c', '#ff4d6d', '#ffd36b'];
  base(c, A, B, p, W, H, 'cross');
  const I = bell(p);
  c.save();
  c.globalCompositeOperation = 'screen';
  cols.forEach((col, i) => {
    const x = lerp(-0.3, 1.3, clamp(p * 1.2 - i * 0.1, 0, 1)) * W;
    const y = (0.3 + hash(i, 4) * 0.4) * H;
    const rg = c.createRadialGradient(x, y, 0, x, y, W * 0.6);
    rg.addColorStop(0, rgba(col, 0.62 * I));
    rg.addColorStop(1, rgba(col, 0));
    c.fillStyle = rg;
    c.fillRect(0, 0, W, H);
  });
  c.restore();
};

/* ---- field reveals ---- */
S.ink = (c, A, B, p, W, H, s) => fieldReveal(c, A, B, p, W, H, 'blots', { n: s.n || 5, seed: s.seed || 0, soft: 0.012 }, { color: s.color || '#0c0c0c', w: s.rim ?? 0.05, mode: s.glow ? 'lighter' : 'source-over', blur: s.glow ? 10 : 0 });
S.paint = (c, A, B, p, W, H, s) => fieldReveal(c, A, B, p, W, H, s.field || 'strokes', { n: s.n || 4, ang: s.ang || 0, soft: 0.01 }, { color: s.color || '#111111', w: s.rim ?? 0.1, mode: s.glow ? 'lighter' : 'source-over', blur: s.glow ? 8 : 0 });
S.frost = (c, A, B, p, W, H) => {
  fieldReveal(c, A, B, p, W, H, 'frost', { soft: 0.02 }, { color: '#e4f6ff', w: 0.14, mode: 'lighter', blur: 6, a: 0.9 });
  c.fillStyle = `rgba(200,230,255,${(0.22 * bell(p)).toFixed(3)})`;
  c.fillRect(0, 0, W, H);
};
S.spray = (c, A, B, p, W, H, s) => fieldReveal(c, A, B, p, W, H, 'spray', { soft: 0.01 }, { color: s.color || '#ff2fd0', w: 0.08, mode: s.glow ? 'lighter' : 'source-over', blur: s.glow ? 6 : 0 });
S.drips = (c, A, B, p, W, H, s) => fieldReveal(c, A, B, p, W, H, 'drips', { soft: 0.01 }, { color: s.color || '#ffde17', w: 0.12 });
S.burn = (c, A, B, p, W, H, s) => {
  fieldReveal(c, A, B, p, W, H, 'blots', { n: s.n || 4, seed: 3, soft: 0.01 }, { color: s.color || '#ffae42', w: 0.06, mode: 'lighter', blur: 10 });
  c.save();
  c.globalCompositeOperation = 'screen';
  c.fillStyle = rgba(s.color || '#ffae42', 0.18 * bell(p));
  c.fillRect(0, 0, W, H);
  c.restore();
};
S.powderfield = (c, A, B, p, W, H, s) => fieldReveal(c, A, B, p, W, H, 'powder', { soft: 0.03, cx: s.cx, cy: s.cy }, { color: s.color || '#ff2d8a', w: 0.3, a: 0.92 });

/* ------------------------------------------------------------------ */
/* Register                                                            */
/* ------------------------------------------------------------------ */
for (const spec of FLARE_TRANSITIONS) {
  if (spec.kind !== 'art') continue;
  const fn = S[spec.style];
  if (!fn) continue;
  FX_TRANSITIONS[spec.id] = (c, A, B, p, W, H, t = 0) => {
    c.save();
    try {
      fn(c, A, B, clamp(p, 0, 1), W, H, spec, t);
    } finally {
      c.restore();
    }
  };
}
export const ART_STYLES = Object.keys(S);
