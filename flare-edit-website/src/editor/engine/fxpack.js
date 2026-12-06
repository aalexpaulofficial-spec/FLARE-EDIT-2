/*
 * FLARE EDIT FX pack — real renderers for the library's "template" effects and
 * transitions (Emotion Pick, Gallery View, 4-Film Slide 2, Cover Flip, 3D
 * slides / carousels, light, ink, smoke, burn and glow transitions).
 *
 * Everything here is pure Canvas 2D drawing of real frames, shared by the live
 * preview, the library thumbnails / preview modal and the offline exporter, so
 * what you see in the library is exactly what renders into the video.
 */

import { OVERLAYS } from './overlays.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const ease = (p) => (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2);
const easeOut = (p) => 1 - (1 - p) ** 3;
const smooth = (a, b, v) => {
  const x = clamp((v - a) / (b - a), 0, 1);
  return x * x * (3 - 2 * x);
};

/* ---------------- scratch canvases ---------------- */
const pool = new Map();
function scratch(key, w, h) {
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
  return c;
}

/** Deterministic pseudo-random numbers (same frame → same pixels, needed for export). */
function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 100000) / 100000;
  };
}

/** Source size of any drawable. */
const dims = (img) => [img.videoWidth || img.naturalWidth || img.width, img.videoHeight || img.naturalHeight || img.height];

/** drawImage with "cover" cropping into a rect, optional zoom / focus. */
export function drawCover(ctx, img, x, y, w, h, { zoom = 1, fx = 0.5, fy = 0.5 } = {}) {
  const [iw, ih] = dims(img);
  if (!iw || !ih) return;
  const ra = w / h;
  let sw = iw;
  let sh = iw / ra;
  if (sh > ih) {
    sh = ih;
    sw = ih * ra;
  }
  sw /= zoom;
  sh /= zoom;
  const sx = clamp(fx * iw - sw / 2, 0, iw - sw);
  const sy = clamp(fy * ih - sh / 2, 0, ih - sh);
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

/** A rounded-corner, cover-cropped copy of `img` (cached per key). */
function card(key, img, w, h, r, opts) {
  const c = scratch(key, w, h);
  const g = c.getContext('2d');
  g.save();
  g.beginPath();
  g.roundRect(0, 0, c.width, c.height, r);
  g.clip();
  drawCover(g, img, 0, 0, c.width, c.height, opts);
  g.restore();
  return c;
}

/**
 * Draw `img` as a flat card rotated about its vertical axis (real perspective:
 * the card is cut into thin vertical strips, each scaled by its depth).
 * cx/cy: screen centre · w/h: card size facing the camera · rotY: radians.
 */
export function drawPlane(ctx, img, { cx, cy, w, h, rotY = 0, alpha = 1, persp = 2.4, strips = 48, reflect = 0 }) {
  if (alpha <= 0.002 || w < 1 || h < 1) return;
  const [iw, ih] = dims(img);
  if (!iw) return;
  const d = w * persp;
  const cos = Math.cos(rotY);
  const sin = Math.sin(rotY);
  ctx.save();
  ctx.globalAlpha *= alpha;
  if (Math.abs(rotY) < 0.002) {
    ctx.drawImage(img, cx - w / 2, cy - h / 2, w, h);
    if (reflect > 0) drawReflection(ctx, img, cx - w / 2, cy + h / 2, w, h, reflect);
    ctx.restore();
    return;
  }
  const n = strips;
  const proj = (u) => {
    // u in [-0.5, 0.5] across the card
    const X = u * w * cos;
    const Z = u * w * sin;
    const s = d / Math.max(d * 0.15, d + Z);
    return { x: cx + X * s, s };
  };
  const flip = cos < 0;
  for (let i = 0; i < n; i++) {
    const u0 = -0.5 + i / n;
    const u1 = -0.5 + (i + 1) / n;
    const a = proj(u0);
    const b = proj(u1);
    const left = Math.min(a.x, b.x);
    const sw = Math.abs(b.x - a.x) + 0.6;
    const s = (a.s + b.s) / 2;
    const hh = h * s;
    const srcX = (flip ? 1 - (i + 1) / n : i / n) * iw;
    ctx.drawImage(img, srcX, 0, iw / n, ih, left, cy - hh / 2, sw, hh);
    if (reflect > 0) {
      ctx.save();
      ctx.globalAlpha *= reflect;
      ctx.translate(0, cy + hh / 2);
      ctx.scale(1, -1);
      ctx.drawImage(img, srcX, ih * 0.55, iw / n, ih * 0.45, left, -hh * 0.45, sw, hh * 0.45);
      ctx.restore();
    }
  }
  ctx.restore();
}

function drawReflection(ctx, img, x, y, w, h, a) {
  const [iw, ih] = dims(img);
  ctx.save();
  ctx.globalAlpha *= a;
  ctx.translate(0, y);
  ctx.scale(1, -1);
  ctx.drawImage(img, 0, ih * 0.55, iw, ih * 0.45, x, -h * 0.45, w, h * 0.45);
  ctx.restore();
}

/** Fades reflections / floors into the background colour. */
function floorFade(ctx, W, H, y, color) {
  const g = ctx.createLinearGradient(0, y, 0, H);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(0.55, color);
  g.addColorStop(1, color);
  ctx.fillStyle = g;
  ctx.fillRect(0, y, W, H - y);
}

/** Cheap pyramid blur into a scratch canvas, drawn back at full size. */
function blurred(src, W, H, level, key) {
  let prev = src;
  let pw = W;
  let ph = H;
  for (let d = 2; d <= level; d *= 2) {
    const c = scratch(`${key}:b${d}`, W / d, H / d);
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    g.drawImage(prev, 0, 0, pw, ph, 0, 0, c.width, c.height);
    prev = c;
    pw = c.width;
    ph = c.height;
  }
  return prev;
}

/* ================================================================== */
/* EFFECTS — compose a whole new picture from the clip's frame `F`      */
/* ================================================================== */

/** Emotion Pick: the shot plus a row of round "reaction" picks that pop in, with a moving selection ring. */
function emotionPick(l, F, W, H, t) {
  l.drawImage(F, 0, 0, W, H);
  const g = l.createLinearGradient(0, H * 0.55, 0, H);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(10,6,24,0.55)');
  l.fillStyle = g;
  l.fillRect(0, H * 0.55, W, H * 0.45);
  const D = H * 0.19;
  const gap = D * 0.28;
  const picks = [
    { fx: 0.42, fy: 0.42, zoom: 1.7 },
    { fx: 0.5, fy: 0.36, zoom: 2.4 },
    { fx: 0.56, fy: 0.5, zoom: 1.4 },
  ];
  const n = picks.length + 1;
  const total = n * D + (n - 1) * gap;
  const x0 = W / 2 - total / 2 + D / 2;
  const y = H - D * 0.5 - H * 0.07;
  const sel = Math.floor(Math.max(0, t - 0.9) / 1.1) % picks.length;
  const selP = smooth(0, 0.25, (Math.max(0, t - 0.9) % 1.1) / 1.1 * 4);
  for (let i = 0; i < n; i++) {
    const appear = clamp((t - 0.12 * i) / 0.45, 0, 1);
    if (appear <= 0) continue;
    // spring pop
    const sp = appear < 1 ? 1 + 1.6 * (appear - 1) ** 3 + 0.9 * (appear - 1) ** 2 : 1;
    const isSel = i === sel && t > 0.9;
    const s = sp * (isSel ? 1 + 0.14 * selP : 1);
    const x = x0 + i * (D + gap);
    const r = (D / 2) * s;
    l.save();
    l.globalAlpha = Math.min(1, appear * 1.6);
    l.shadowColor = 'rgba(0,0,0,0.45)';
    l.shadowBlur = D * 0.25;
    l.beginPath();
    l.arc(x, y, r, 0, Math.PI * 2);
    if (i < picks.length) {
      l.fillStyle = '#222';
      l.fill();
      l.shadowBlur = 0;
      l.save();
      l.clip();
      drawCover(l, F, x - r, y - r, r * 2, r * 2, picks[i]);
      l.restore();
      l.lineWidth = Math.max(2, D * 0.045);
      l.strokeStyle = isSel ? '#ffffff' : 'rgba(255,255,255,0.55)';
      l.stroke();
      if (isSel) {
        l.beginPath();
        l.arc(x, y, r + D * 0.09, 0, Math.PI * 2);
        l.lineWidth = Math.max(2, D * 0.035);
        l.strokeStyle = `rgba(255,120,200,${0.9 * selP})`;
        l.stroke();
      }
    } else {
      l.fillStyle = 'rgba(255,255,255,0.22)';
      l.fill();
      l.shadowBlur = 0;
      l.lineWidth = Math.max(2, D * 0.05);
      l.strokeStyle = 'rgba(255,255,255,0.9)';
      l.beginPath();
      l.moveTo(x - r * 0.38, y);
      l.lineTo(x + r * 0.38, y);
      l.moveTo(x, y - r * 0.38);
      l.lineTo(x, y + r * 0.38);
      l.stroke();
    }
    l.restore();
  }
}

/** Gallery View: the shot becomes a floating collage of tilted photo cards over a soft backdrop. */
function galleryView(l, F, W, H, t) {
  const bg = blurred(F, W, H, 16, 'gal');
  l.drawImage(bg, 0, 0, bg.width, bg.height, 0, 0, W, H);
  l.fillStyle = 'rgba(20,60,110,0.35)';
  l.fillRect(0, 0, W, H);
  const cards = [
    { x: 0.2, y: 0.27, w: 0.27, rot: -8, fx: 0.3, fy: 0.35, z: 1.5, d: 0.25 },
    { x: 0.8, y: 0.25, w: 0.26, rot: 7, fx: 0.7, fy: 0.3, z: 1.6, d: 0.35 },
    { x: 0.17, y: 0.76, w: 0.25, rot: 6, fx: 0.35, fy: 0.65, z: 1.7, d: 0.45 },
    { x: 0.83, y: 0.77, w: 0.25, rot: -6, fx: 0.65, fy: 0.6, z: 1.5, d: 0.55 },
    { x: 0.5, y: 0.5, w: 0.5, rot: -2, fx: 0.5, fy: 0.45, z: 1, d: 0.05 },
  ];
  for (const [i, c] of cards.entries()) {
    const a = easeOut(clamp((t - c.d) / 0.6, 0, 1));
    if (a <= 0) continue;
    const cw = W * c.w;
    const ch = cw * (H / W);
    const drift = Math.sin(t * 0.9 + i * 1.7) * H * 0.008;
    l.save();
    l.globalAlpha = a;
    l.translate(W * c.x, H * c.y + drift + (1 - a) * H * 0.08);
    l.rotate(((c.rot + Math.sin(t * 0.6 + i) * 1.2) * Math.PI) / 180);
    const s = 0.82 + 0.18 * a;
    l.scale(s, s);
    l.shadowColor = 'rgba(0,0,0,0.45)';
    l.shadowBlur = H * 0.04;
    l.shadowOffsetY = H * 0.012;
    const img = card(`gal:${i}`, F, cw, ch, Math.min(cw, ch) * 0.05, { zoom: c.z, fx: c.fx, fy: c.fy });
    l.drawImage(img, -cw / 2, -ch / 2, cw, ch);
    l.restore();
  }
}

/** 4-Film Slide 2: four tilted columns of rounded frames scrolling in opposite directions. */
function filmSlide(l, F, W, H, t) {
  l.fillStyle = '#0c2a33';
  l.fillRect(0, 0, W, H);
  const bg = blurred(F, W, H, 16, 'film');
  l.globalAlpha = 0.45;
  l.drawImage(bg, 0, 0, bg.width, bg.height, 0, 0, W, H);
  l.globalAlpha = 1;
  l.save();
  l.translate(W / 2, H / 2);
  l.rotate((-12 * Math.PI) / 180);
  l.scale(1.18, 1.18);
  const cols = 4;
  const tw = W * 0.24;
  const th = tw * 0.62;
  const gx = tw * 0.08;
  const gy = th * 0.12;
  const pitch = th + gy;
  const total = cols * tw + (cols - 1) * gx;
  for (let c = 0; c < cols; c++) {
    const x = -total / 2 + c * (tw + gx);
    const dir = c % 2 ? 1 : -1;
    const off = (((t * H * 0.12 * dir) % pitch) + pitch) % pitch;
    for (let r = -4; r <= 4; r++) {
      const y = r * pitch + off - th / 2;
      const k = (c * 7 + r + 40) % 5;
      const img = card(`film:${c}:${k}`, F, tw, th, th * 0.1, { zoom: 1 + k * 0.18, fx: 0.3 + k * 0.1, fy: 0.4 + (k % 2) * 0.1 });
      l.shadowColor = 'rgba(0,0,0,0.4)';
      l.shadowBlur = th * 0.15;
      l.drawImage(img, x, y, tw, th);
    }
  }
  l.restore();
  const v = l.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.95);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(0,0,0,0.45)');
  l.fillStyle = v;
  l.fillRect(0, 0, W, H);
}

/** Cover Flip: cover-flow carousel — a centre card facing you, side cards angled away, with reflections. */
function coverFlip(l, F, W, H, t) {
  const bg = blurred(F, W, H, 32, 'cf');
  l.drawImage(bg, 0, 0, bg.width, bg.height, 0, 0, W, H);
  l.fillStyle = 'rgba(8,8,16,0.55)';
  l.fillRect(0, 0, W, H);
  const cw = W * 0.42;
  const ch = cw * (H / W);
  const cy = H * 0.45;
  // Cards slide one slot to the left every 1.6 s.
  const cyc = 1.6;
  const shift = ease(clamp((t % cyc) / 0.7, 0, 1)) + Math.floor(t / cyc);
  const order = [];
  for (let k = -3; k <= 3; k++) {
    const pos = k - (shift % 1); // continuous slot position
    const id = (((k + Math.floor(shift)) % 5) + 5) % 5;
    order.push({ pos, id });
  }
  order.sort((a, b) => Math.abs(b.pos) - Math.abs(a.pos));
  for (const o of order) {
    const ap = Math.abs(o.pos);
    if (ap > 3.2) continue;
    const side = Math.sign(o.pos);
    const near = clamp(ap, 0, 1);
    const x = W / 2 + side * (near * cw * 0.62 + Math.max(0, ap - 1) * cw * 0.26);
    const rot = -side * near * 1.05;
    const img = card(`cf:${o.id}`, F, cw, ch, ch * 0.04, { zoom: 1 + o.id * 0.12, fx: 0.35 + o.id * 0.08, fy: 0.45 });
    drawPlane(l, img, { cx: x, cy, w: cw * (1 - 0.06 * near), h: ch * (1 - 0.06 * near), rotY: rot, alpha: 1 - Math.max(0, ap - 2.2), reflect: 0.28, strips: 40, persp: 1.3 });
  }
  floorFade(l, W, H, cy + ch * 0.5, 'rgba(8,8,16,0.92)');
}

export const FX_COMPOSERS = { emotion: emotionPick, gallery: galleryView, film4: filmSlide, coverflip: coverFlip, ...OVERLAYS };

/**
 * Replace the picture in `l` (already holding the clip's frame) with the composed effect.
 * amount < 1 blends the effect over the untouched frame.
 */
export function composeEffect(id, l, L, W, H, t, amount = 1) {
  const fn = FX_COMPOSERS[id];
  if (!fn) return;
  const F = scratch('fx:frame', W, H);
  F.getContext('2d').drawImage(L, 0, 0);
  const O = scratch('fx:out', W, H);
  const o = O.getContext('2d');
  o.save();
  fn(o, F, W, H, Math.max(0, t));
  o.restore();
  l.save();
  l.setTransform(1, 0, 0, 1, 0, 0);
  l.globalCompositeOperation = 'source-over';
  l.globalAlpha = 1;
  l.filter = 'none';
  if (amount < 0.999) {
    l.globalAlpha = clamp(amount, 0, 1);
    l.drawImage(O, 0, 0);
  } else {
    l.clearRect(0, 0, W, H);
    l.drawImage(O, 0, 0);
  }
  l.restore();
}

/* ================================================================== */
/* TRANSITIONS — A (outgoing) → B (incoming), p = 0…1                   */
/* A or B may be null (start / end of a track): treated as black.       */
/* ================================================================== */

const full = (ctx, img, W, H, a = 1) => {
  if (!img || a <= 0) return;
  ctx.save();
  ctx.globalAlpha *= a;
  ctx.drawImage(img, 0, 0, W, H);
  ctx.restore();
};
const scaled = (ctx, img, W, H, s, a = 1, dx = 0, dy = 0) => {
  if (!img || a <= 0) return;
  ctx.save();
  ctx.globalAlpha *= a;
  ctx.translate(W / 2 + dx, H / 2 + dy);
  ctx.scale(s, s);
  ctx.drawImage(img, -W / 2, -H / 2, W, H);
  ctx.restore();
};
const black = (ctx, W, H, c = '#000') => {
  ctx.fillStyle = c;
  ctx.fillRect(0, 0, W, H);
};

/** 3D Slide – Style 2: both shots turn like doors while sliding across. */
function slide3d(ctx, A, B, p, W, H) {
  black(ctx, W, H, '#05060a');
  const e = ease(p);
  const shrink = 1 - 0.22 * Math.sin(Math.PI * p);
  const w = W * shrink;
  const h = H * shrink;
  const step = w * 0.86; // cards stay side by side while they swing
  if (A) drawPlane(ctx, A, { cx: W / 2 - e * step * 1.25, cy: H / 2, w, h, rotY: e * 0.95, alpha: 1 - smooth(0.8, 1, p) });
  if (B) drawPlane(ctx, B, { cx: W / 2 + (1 - e) * step * 1.25, cy: H / 2, w, h, rotY: -(1 - e) * 0.95, alpha: smooth(0, 0.2, p) });
}

/** Loss Revelation 10: a burst of blue-white light rays opens from the centre and reveals the next shot. */
function revelation(ctx, A, B, p, W, H, t) {
  const cx = W / 2;
  const cy = H / 2;
  const peak = Math.sin(Math.PI * p);
  black(ctx, W, H);
  if (A) {
    ctx.save();
    ctx.filter = `brightness(${1 + peak * 0.45}) saturate(${1 + peak * 0.3})`;
    scaled(ctx, A, W, H, 1 + 0.08 * p);
    ctx.restore();
  }
  if (B) {
    // radial soft reveal
    const M = scratch('rev:m', W, H);
    const m = M.getContext('2d');
    full(m, B, W, H);
    m.globalCompositeOperation = 'destination-in';
    const r = Math.hypot(W, H) * 0.6 * ease(clamp(p * 1.15, 0, 1));
    const g = m.createRadialGradient(cx, cy, r * 0.55, cx, cy, Math.max(1, r));
    g.addColorStop(0, 'rgba(0,0,0,1)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    m.fillStyle = g;
    m.fillRect(0, 0, W, H);
    m.globalCompositeOperation = 'source-over';
    ctx.drawImage(M, 0, 0);
  }
  // light rays
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const R = Math.hypot(W, H);
  const rot = t * 0.4 + p * 1.2;
  const rays = 14;
  const rnd = rng(77);
  for (let i = 0; i < rays; i++) {
    const a0 = rot + (i / rays) * Math.PI * 2 + rnd() * 0.2;
    const wdt = 0.025 + rnd() * 0.05;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 0.7);
    g.addColorStop(0, `rgba(190,220,255,${0.4 * peak})`);
    g.addColorStop(1, 'rgba(60,120,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, R * 0.7, a0, a0 + wdt);
    ctx.closePath();
    ctx.fill();
  }
  const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, H * (0.15 + 0.45 * peak));
  core.addColorStop(0, `rgba(255,255,255,${0.85 * peak})`);
  core.addColorStop(0.35, `rgba(150,200,255,${0.35 * peak})`);
  core.addColorStop(1, 'rgba(40,80,255,0)');
  ctx.fillStyle = core;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

/** One jagged lightning bolt (with forks) from top to bottom. */
function bolt(ctx, x0, y0, x1, y1, rnd, spread, depth = 0) {
  const pts = [[x0, y0]];
  const n = 14;
  for (let i = 1; i < n; i++) {
    const k = i / n;
    pts.push([x0 + (x1 - x0) * k + (rnd() - 0.5) * spread, y0 + (y1 - y0) * k]);
  }
  pts.push([x1, y1]);
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
  if (depth < 2) {
    for (let f = 0; f < 2; f++) {
      const i = 3 + Math.floor(rnd() * (n - 6));
      const [fx, fy] = pts[i];
      ctx.save();
      ctx.lineWidth *= 0.55;
      bolt(ctx, fx, fy, fx + (rnd() - 0.5) * spread * 3, fy + (y1 - y0) * (0.2 + rnd() * 0.3), rnd, spread * 0.6, depth + 1);
      ctx.restore();
    }
  }
}

/** Lightning Storm SFX: the scene darkens, lightning strikes and a white flash cuts to the next shot. */
function lightning(ctx, A, B, p, W, H, t) {
  const src = p < 0.5 ? A : B;
  black(ctx, W, H);
  if (src) {
    ctx.save();
    const dark = 1 - 0.55 * Math.sin(Math.PI * p);
    ctx.filter = `brightness(${dark}) saturate(${0.7 + 0.3 * (1 - Math.sin(Math.PI * p))}) hue-rotate(${-10 * Math.sin(Math.PI * p)}deg)`;
    full(ctx, src, W, H);
    ctx.restore();
  }
  ctx.fillStyle = `rgba(20,40,110,${0.35 * Math.sin(Math.PI * p)})`;
  ctx.fillRect(0, 0, W, H);
  // strikes: flicker 12×/s, seeded so export matches preview
  const frame = Math.floor(t * 12);
  const strikes = [0.18, 0.38, 0.5, 0.62, 0.8].filter((s) => Math.abs(p - s) < 0.07);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const s of strikes) {
    const rnd = rng(1000 + Math.round(s * 100) * 31 + (frame % 3));
    const a = 1 - Math.abs(p - s) / 0.07;
    const x = W * (0.25 + rnd() * 0.5);
    ctx.strokeStyle = `rgba(190,215,255,${a})`;
    ctx.shadowColor = 'rgba(120,170,255,1)';
    ctx.shadowBlur = H * 0.05;
    ctx.lineWidth = Math.max(2, H * 0.008);
    bolt(ctx, x, -H * 0.05, x + (rnd() - 0.5) * W * 0.3, H * (0.7 + rnd() * 0.3), rnd, W * 0.06);
    ctx.shadowBlur = 0;
    ctx.strokeStyle = `rgba(255,255,255,${a})`;
    ctx.lineWidth = Math.max(1, H * 0.003);
    bolt(ctx, x, -H * 0.05, x + (rnd() - 0.5) * W * 0.3, H * (0.7 + rnd() * 0.3), rng(1000 + Math.round(s * 100) * 31 + (frame % 3)), W * 0.06);
    ctx.fillStyle = `rgba(160,190,255,${0.25 * a})`;
    ctx.fillRect(0, 0, W, H);
  }
  ctx.restore();
  const flash = Math.max(0, 1 - Math.abs(p - 0.5) / 0.08);
  if (flash > 0) {
    ctx.fillStyle = `rgba(235,242,255,${flash})`;
    ctx.fillRect(0, 0, W, H);
  }
}

/** Tropical Transition 3: billowing grey smoke swallows the shot and clears on the next one. */
function tropical(ctx, A, B, p, W, H) {
  const src = p < 0.5 ? A : B;
  black(ctx, W, H);
  full(ctx, src, W, H);
  const cover = Math.sin(Math.PI * clamp(p, 0, 1));
  const S = scratch('trop', W / 4, H / 4);
  const s = S.getContext('2d');
  const sw = S.width;
  const sh = S.height;
  const rnd = rng(31337);
  for (let i = 0; i < 70; i++) {
    const bx = rnd() * sw;
    const by = rnd() * sh;
    const grow = (0.25 + rnd() * 0.5) * (0.4 + cover * 1.1);
    const r = Math.max(1, grow * sh * (0.45 + rnd() * 0.5));
    const drift = (p - 0.5) * sw * 0.25 * (rnd() - 0.5);
    const shade = 12 + Math.floor(rnd() * 55);
    const g = s.createRadialGradient(bx + drift, by, 0, bx + drift, by, r);
    g.addColorStop(0, `rgba(${shade},${shade},${shade + 4},${0.9 * cover})`);
    g.addColorStop(0.6, `rgba(${shade},${shade},${shade + 4},${0.55 * cover})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    s.fillStyle = g;
    s.beginPath();
    s.arc(bx + drift, by, r, 0, Math.PI * 2);
    s.fill();
  }
  ctx.save();
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(S, 0, 0, W, H);
  ctx.restore();
}

/** Fade Dissolve: soft cross-dissolve with a gentle push-in and ghosting. */
function fadeDissolve(ctx, A, B, p, W, H) {
  black(ctx, W, H);
  const e = ease(p);
  scaled(ctx, A, W, H, 1 + 0.06 * e, 1 - e);
  scaled(ctx, B, W, H, 1.06 - 0.06 * e, e);
  if (B) scaled(ctx, B, W, H, 1.06 - 0.06 * e, 0.35 * Math.sin(Math.PI * p), W * 0.04 * (1 - e), -H * 0.02 * (1 - e));
}

/** Seamless 01: a whip zoom — zoom blur into the first shot, out of the second. */
function seamless(ctx, A, B, p, W, H) {
  black(ctx, W, H);
  const first = p < 0.5;
  const src = first ? A : B;
  const k = first ? ease(p * 2) : 1 - ease((p - 0.5) * 2);
  const s = 1 + k * 1.4;
  const copies = 1 + Math.round(k * 7);
  for (let i = 0; i < copies; i++) scaled(ctx, src, W, H, s * (1 + i * 0.035 * k), i === 0 ? 1 : 0.22);
  const f = Math.max(0, 1 - Math.abs(p - 0.5) / 0.12);
  if (f > 0) {
    ctx.fillStyle = `rgba(255,255,255,${0.35 * f})`;
    ctx.fillRect(0, 0, W, H);
  }
}

/** Glow Ink Up: the next shot rises from the bottom behind a glowing, inky wave. */
function glowInk(ctx, A, B, p, W, H, t) {
  black(ctx, W, H);
  full(ctx, A, W, H);
  const e = ease(p);
  const base = H * (1.08 - e * 1.25);
  const path = new Path2D();
  path.moveTo(0, H);
  const N = 40;
  for (let i = 0; i <= N; i++) {
    const x = (i / N) * W;
    const y = base + Math.sin(i * 0.7 + t * 5) * H * 0.035 + Math.sin(i * 1.9 - t * 3) * H * 0.02 + Math.cos(i * 0.31) * H * 0.04;
    path.lineTo(x, y);
  }
  path.lineTo(W, H);
  path.closePath();
  if (B) {
    ctx.save();
    ctx.clip(path);
    full(ctx, B, W, H);
    ctx.restore();
  }
  // inky glowing edge
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.shadowColor = 'rgba(140,190,255,1)';
  ctx.shadowBlur = H * 0.06;
  ctx.strokeStyle = `rgba(230,240,255,${0.9 * Math.sin(Math.PI * p)})`;
  ctx.lineWidth = Math.max(2, H * 0.012);
  ctx.stroke(path);
  ctx.shadowBlur = H * 0.12;
  ctx.lineWidth = Math.max(4, H * 0.03);
  ctx.strokeStyle = `rgba(90,140,255,${0.45 * Math.sin(Math.PI * p)})`;
  ctx.stroke(path);
  ctx.restore();
}

/** Film Burn Light 01: warm light leaks burn across the frame while the shots dissolve. */
function filmBurn(ctx, A, B, p, W, H, t) {
  black(ctx, W, H);
  const e = smooth(0.3, 0.7, p);
  full(ctx, A, W, H, 1 - e);
  full(ctx, B, W, H, e);
  const k = Math.sin(Math.PI * p);
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const blobs = [
    { x: -0.1 + p * 1.2, y: 0.3, r: 0.9, c: [255, 110, 40] },
    { x: 1.1 - p * 1.0, y: 0.75, r: 0.8, c: [255, 60, 60] },
    { x: 0.5 + Math.sin(t * 2) * 0.1, y: 0.5, r: 0.6, c: [255, 210, 120] },
  ];
  for (const b of blobs) {
    const g = ctx.createRadialGradient(W * b.x, H * b.y, 0, W * b.x, H * b.y, H * b.r);
    g.addColorStop(0, `rgba(${b.c.join(',')},${0.95 * k})`);
    g.addColorStop(0.5, `rgba(${b.c.join(',')},${0.45 * k})`);
    g.addColorStop(1, `rgba(${b.c.join(',')},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }
  ctx.restore();
  ctx.fillStyle = `rgba(255,235,200,${0.5 * Math.max(0, k - 0.6) * 2.5})`;
  ctx.fillRect(0, 0, W, H);
}

/** Glow Switch: vertical light streaks smear the shot to white and resolve on the next one. */
function glowSwitch(ctx, A, B, p, W, H) {
  black(ctx, W, H);
  const src = p < 0.5 ? A : B;
  full(ctx, src, W, H);
  if (!src) return;
  const k = Math.sin(Math.PI * p);
  // vertical smear: squash to a few rows, stretch back
  const S = scratch('gsw', Math.max(8, W / 6), 6);
  const s = S.getContext('2d');
  s.drawImage(src, 0, 0, S.width, S.height);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.55 * k;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(S, 0, 0, W, H);
  ctx.globalAlpha = 0.3 * k;
  ctx.filter = 'brightness(1.5)';
  ctx.drawImage(S, 0, 0, W, H);
  ctx.restore();
  ctx.fillStyle = `rgba(255,255,255,${Math.max(0, k - 0.8) * 4})`;
  ctx.fillRect(0, 0, W, H);
}

/** 3D Carousel (Close / Right): the shots ride a turning carousel, pulled back to reveal the ring. */
function carousel(ctx, A, B, p, W, H, dir, spread) {
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#0d0e12');
  bg.addColorStop(1, '#030305');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  const pull = Math.sin(Math.PI * p);
  const s = 1 - 0.42 * pull;
  const w = W * s;
  const h = H * s;
  const e = ease(p);
  const ring = W * (0.55 + spread * 0.25) * s;
  const place = (img, ang) => {
    if (!img) return;
    const x = W / 2 + Math.sin(ang) * ring;
    const z = Math.cos(ang);
    drawPlane(ctx, img, { cx: x, cy: H / 2, w: w * (0.75 + 0.25 * z), h: h * (0.75 + 0.25 * z), rotY: -ang, alpha: clamp(z * 1.6, 0, 1), reflect: 0.18 * pull });
  };
  const span = 1.05 + spread * 0.35;
  const aA = -dir * e * span;
  const aB = dir * (1 - e) * span;
  // draw the further card first
  if (Math.cos(aA) < Math.cos(aB)) {
    place(A, aA);
    place(B, aB);
  } else {
    place(B, aB);
    place(A, aA);
  }
  floorFade(ctx, W, H, H / 2 + h / 2, 'rgba(3,3,5,0.95)');
}

export const FX_TRANSITIONS = {
  slide3d: (c, A, B, p, W, H) => slide3d(c, A, B, p, W, H),
  'slide3d-sfx': (c, A, B, p, W, H) => slide3d(c, A, B, p, W, H),
  revelation,
  lightning,
  tropical,
  fadedissolve: fadeDissolve,
  seamless,
  glowink: glowInk,
  filmburn: filmBurn,
  glowswitch: glowSwitch,
  'carousel-close': (c, A, B, p, W, H) => carousel(c, A, B, p, W, H, 1, 0),
  'carousel-right': (c, A, B, p, W, H) => carousel(c, A, B, p, W, H, -1, 1),
};

/** Draw transition `id` at progress p (0…1, linear) into ctx. */
export function renderTransition(ctx, id, A, B, p, W, H, t = 0) {
  const fn = FX_TRANSITIONS[id];
  if (!fn) return false;
  ctx.save();
  fn(ctx, A, B, clamp(p, 0, 1), W, H, t);
  ctx.restore();
  return true;
}

/* ================================================================== */
/* Sound effects for the "SFX" transitions (real audio clips)          */
/* ================================================================== */

/** Synthesize a sound effect as a 16-bit WAV File. kind: 'thunder' | 'whoosh'. */
export const SFX_FILE = {
  thunder: 'Thunder SFX.wav', whoosh: 'Whoosh SFX.wav', shutter: 'Camera Shutter SFX.wav', glitch: 'Glitch SFX.wav',
  boom: 'Impact Boom SFX.wav', impact: 'Glass Smash SFX.wav', pageflip: 'Page Flip SFX.wav', zap: 'Laser Zap SFX.wav', pop: 'Party Pop SFX.wav',
  chime: 'Magic Chime SFX.wav', swish: 'Swish SFX.wav', beep: 'Countdown Beep SFX.wav', crackle: 'Fire Crackle SFX.wav',
};
const SFX_SECS = { thunder: 3.2, shutter: 0.45, glitch: 0.9, boom: 1.8, impact: 1.3, pageflip: 0.6, zap: 0.7, pop: 0.8, chime: 1.8, swish: 0.7, beep: 2.6, crackle: 2.2 };
export function synthSfx(kind) {
  const sr = 44100;
  const secs = SFX_SECS[kind] || 1.2;
  const n = Math.floor(sr * secs);
  const out = new Float32Array(n);
  const rnd = rng(kind === 'thunder' ? 9001 : 4242);
  const TAU = 2 * Math.PI;
  if (kind === 'boom') {
    // deep sub drop + noise punch
    let lp = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const w = rnd() * 2 - 1;
      lp += 0.04 * (w - lp);
      const f = 38 + 110 * Math.exp(-t * 9);
      out[i] = Math.sin(TAU * f * t) * Math.exp(-t * 2.4) * 1.2 + lp * 3 * Math.exp(-t * 5) + w * Math.exp(-t * 40) * 0.5;
    }
  } else if (kind === 'impact') {
    // glass smash: bright noise burst + random high tinkles
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const w = rnd() * 2 - 1;
      let tink = 0;
      for (let k = 0; k < 7; k++) {
        const t0 = 0.04 + k * 0.11 + (k * 0.037) % 0.05;
        if (t > t0) tink += Math.sin(TAU * (2600 + k * 730) * (t - t0)) * Math.exp(-(t - t0) * 22) * 0.35;
      }
      out[i] = w * Math.exp(-t * 14) + tink + Math.sin(TAU * 70 * t) * Math.exp(-t * 18) * 0.6;
    }
  } else if (kind === 'pageflip') {
    let hp = 0;
    let prev = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const w = rnd() * 2 - 1;
      hp = 0.9 * (hp + w - prev);
      prev = w;
      const env = Math.sin(Math.PI * Math.min(1, t / 0.32)) ** 2 + (t > 0.36 ? Math.exp(-(t - 0.36) * 40) * 0.8 : 0);
      out[i] = hp * env * (0.6 + 0.4 * Math.sin(t * 140));
    }
  } else if (kind === 'zap') {
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      ph += (TAU * (2400 * Math.exp(-t * 7) + 180)) / sr;
      out[i] = (Math.sin(ph) + 0.35 * Math.sign(Math.sin(ph * 0.5))) * Math.exp(-t * 4.5);
    }
  } else if (kind === 'pop') {
    // party popper: pop + confetti rustle
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const w = rnd() * 2 - 1;
      out[i] = Math.sin(TAU * 220 * t * Math.exp(-t * 30)) * Math.exp(-t * 45) * 1.4 + w * Math.exp(-t * 60) * 0.8 + w * 0.12 * Math.exp(-t * 3) * (rnd() < 0.08 ? 3 : 1);
    }
  } else if (kind === 'chime') {
    const notes = [1318.5, 1568, 1975.5, 2637];
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      let v = 0;
      notes.forEach((f, k) => {
        const t0 = k * 0.09;
        if (t > t0) v += (Math.sin(TAU * f * (t - t0)) + 0.3 * Math.sin(TAU * f * 2.01 * (t - t0))) * Math.exp(-(t - t0) * 3.2) * 0.35;
      });
      out[i] = v;
    }
  } else if (kind === 'swish') {
    let lp = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const w = rnd() * 2 - 1;
      const env = Math.sin(Math.PI * clamp(t / secs, 0, 1)) ** 3;
      lp += (0.05 + 0.5 * env) * (w - lp);
      out[i] = (w - lp) * env;
    }
  } else if (kind === 'beep') {
    // three short beeps then a longer high one
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const k = Math.floor(t / 0.6);
      const lt = t - k * 0.6;
      const len = k < 3 ? 0.14 : 0.45;
      const f = k < 3 ? 880 : 1760;
      out[i] = lt < len ? Math.sin(TAU * f * lt) * Math.min(1, lt * 200, (len - lt) * 200) * 0.7 : 0;
    }
  } else if (kind === 'crackle') {
    let lp = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const w = rnd() * 2 - 1;
      lp += 0.02 * (w - lp);
      const pop = rnd() < 0.0016 ? 1 : 0;
      out[i] = lp * 2.2 + (pop ? w * 2 : 0) + (rnd() < 0.02 ? w * 0.25 : 0);
    }
  } else if (kind === 'shutter') {
    // camera shutter: two sharp mechanical clicks
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const w = rnd() * 2 - 1;
      const c1 = Math.exp(-t * 90) * w;
      const c2 = t > 0.12 ? Math.exp(-(t - 0.12) * 70) * w * 0.8 : 0;
      out[i] = c1 + c2 + Math.sin(t * 2 * Math.PI * 1800) * Math.exp(-t * 60) * 0.3;
    }
  } else if (kind === 'glitch') {
    // digital glitch: gated bit-crushed tones and noise bursts
    let hold = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const seg = Math.floor(t * 22);
      const on = (seg * 7919) % 5 !== 0;
      if (i % 40 === 0) hold = rnd() * 2 - 1;
      const tone = Math.sign(Math.sin(t * 2 * Math.PI * (200 + (seg % 6) * 180)));
      out[i] = on ? (seg % 2 ? hold : tone * 0.6) * Math.exp(-t * 1.5) : 0;
    }
  } else if (kind === 'thunder') {
    let brown = 0;
    let lp = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const w = rnd() * 2 - 1;
      brown = (brown + 0.02 * w) / 1.02;
      lp += 0.05 * (brown * 3.5 - lp);
      const crack = t < 0.18 ? w * Math.exp(-t * 26) * 0.9 : 0;
      const rumble = lp * Math.exp(-t * 1.15) * (0.75 + 0.25 * Math.sin(t * 9 + Math.sin(t * 3) * 2));
      const roll = t > 0.35 ? lp * 0.6 * Math.exp(-(t - 0.35) * 1.6) * Math.max(0, Math.sin(t * 2.2)) : 0;
      out[i] = crack + rumble * 2.2 + roll;
    }
  } else {
    let lp = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const w = rnd() * 2 - 1;
      const env = Math.sin(Math.PI * clamp(t / secs, 0, 1)) ** 2;
      const cutoff = 0.02 + 0.25 * env; // filter sweeps open in the middle
      lp += cutoff * (w - lp);
      out[i] = lp * env * 1.4;
    }
  }
  let peak = 0;
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(out[i]));
  const gain = peak > 0 ? 0.89 / peak : 1;
  const buf = new ArrayBuffer(44 + n * 2);
  const v = new DataView(buf);
  const ws = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  ws(0, 'RIFF');
  v.setUint32(4, 36 + n * 2, true);
  ws(8, 'WAVE');
  ws(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, sr, true);
  v.setUint32(28, sr * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  ws(36, 'data');
  v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, clamp(out[i] * gain, -1, 1) * 32767, true);
  return new File([buf], SFX_FILE[kind] || 'Whoosh SFX.wav', { type: 'audio/wav' });
}

/* Shared drawing helpers for engine/fxpack2.js (the extended Filmora-style library). */
export { scratch, rng, card, floorFade, blurred, bolt, clamp, ease, easeOut, smooth, dims, full, scaled };
