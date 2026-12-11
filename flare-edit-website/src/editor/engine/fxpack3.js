/*
 * FLARE EDIT FX pack 3 — photo templates (Filmora-style mechanics, original artwork).
 * Every template rebuilds the frame from the clip's own picture: compose(l, F, W, H, t).
 * Pure Canvas 2D, shared by the live preview, the library thumbnails and the exporter.
 * Registers into fxpack.js' FX_COMPOSERS when imported.
 */
import { FX_COMPOSERS, drawPlane, drawCover, scratch, rng, blurred, clamp, ease, easeOut, smooth } from './fxpack.js';
import { slides, ring, bgBlur, bgSolid, fcard, U, black, flash, lerp, TAU } from './fxpack2.js';
import { glowDot, sparkle } from './overlays.js';

/* ------------------------------------------------------------------ */
/* helpers                                                              */
/* ------------------------------------------------------------------ */
const cyc = (t, len) => ((t % len) + len) % len;
const fract = (v) => v - Math.floor(v);
const k01 = (t, a, d) => clamp((t - a) / d, 0, 1);
const pc = (F, key, w, h, i = 0, r = 0.04) => fcard(F, `p3:${key}`, w, h, i, r);

/** Draw a canvas centred at (cx, cy), optionally rotated, faded and shadowed. */
function put(l, img, cx, cy, w, h, rot = 0, a = 1, sh = 0) {
  if (a <= 0.003 || w < 1 || h < 1) return;
  l.save();
  l.globalAlpha *= clamp(a, 0, 1);
  l.translate(cx, cy);
  if (rot) l.rotate(rot);
  if (sh) {
    l.shadowColor = 'rgba(0,0,0,0.45)';
    l.shadowBlur = sh;
    l.shadowOffsetY = sh * 0.3;
  }
  l.drawImage(img, -w / 2, -h / 2, w, h);
  l.restore();
}
/** The clip cover-cropped into a rounded rect centred at (cx, cy). */
function clipImg(l, F, cx, cy, w, h, r = 0, rot = 0, a = 1, opts) {
  if (a <= 0.003 || w < 1 || h < 1) return;
  l.save();
  l.globalAlpha *= clamp(a, 0, 1);
  l.translate(cx, cy);
  if (rot) l.rotate(rot);
  l.beginPath();
  l.roundRect(-w / 2, -h / 2, w, h, r);
  l.clip();
  drawCover(l, F, -w / 2, -h / 2, w, h, opts);
  l.restore();
}
/** A rectangle of the clip copied into its own canvas (for planes / tiles). */
function slice(F, key, sx, sy, sw, sh) {
  const c = scratch(`p3s:${key}`, sw, sh);
  c.getContext('2d').drawImage(F, sx, sy, sw, sh, 0, 0, c.width, c.height);
  return c;
}
/** Instant-photo card: white border, deeper at the bottom. */
function polaroid(F, key, w, i = 0) {
  const h = w * 1.18;
  const c = scratch(`p3p:${key}:${i}`, w, h);
  const g = c.getContext('2d');
  g.fillStyle = '#fbfaf7';
  g.fillRect(0, 0, c.width, c.height);
  const m = w * 0.06;
  drawCover(g, F, m, m, w - m * 2, w - m * 2, { zoom: 1 + (i % 3) * 0.14, fx: 0.35 + ((i * 37) % 30) / 100, fy: 0.45 });
  g.strokeStyle = 'rgba(0,0,0,0.08)';
  g.strokeRect(0.5, 0.5, c.width - 1, c.height - 1);
  return c;
}
/** Framed tile: picture with a solid border. */
function bordered(F, key, w, h, i, col = '#fff', bw = 0.04, r = 0) {
  const c = scratch(`p3b:${key}:${i}`, w, h);
  const g = c.getContext('2d');
  g.fillStyle = col;
  g.beginPath();
  g.roundRect(0, 0, c.width, c.height, r);
  g.fill();
  const m = Math.min(w, h) * bw;
  g.save();
  g.beginPath();
  g.roundRect(m, m, w - m * 2, h - m * 2, Math.max(0, r - m));
  g.clip();
  drawCover(g, F, m, m, w - m * 2, h - m * 2, { zoom: 1 + (i % 3) * 0.12, fx: 0.35 + ((i * 37) % 30) / 100, fy: 0.45 });
  g.restore();
  return c;
}
function letterbox(l, W, H, k = 1, frac = 0.1) {
  l.fillStyle = '#000';
  l.fillRect(0, 0, W, H * frac * k);
  l.fillRect(0, H - H * frac * k, W, H * frac * k);
}
function vignette(l, W, H, a = 0.5, col = '0,0,0') {
  const g = l.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.hypot(W, H) * 0.6);
  g.addColorStop(0, `rgba(${col},0)`);
  g.addColorStop(1, `rgba(${col},${a})`);
  l.fillStyle = g;
  l.fillRect(0, 0, W, H);
}
function halftone(l, W, H, col, a = 0.25) {
  const u = U(W, H);
  const s = 22 * u;
  l.save();
  l.fillStyle = col;
  l.globalAlpha = a;
  for (let y = 0; y < H + s; y += s)
    for (let x = (y / s) % 2 ? s / 2 : 0; x < W + s; x += s) {
      const r = s * 0.18 * (0.5 + (x / W) * 0.9);
      l.beginPath();
      l.arc(x, y, r, 0, TAU);
      l.fill();
    }
  l.restore();
}
/** Clockwise spiral order of an R×C grid → rank per cell index. */
function spiralRank(R, C) {
  const rank = new Array(R * C);
  let top = 0, bottom = R - 1, left = 0, right = C - 1, n = 0;
  while (top <= bottom && left <= right) {
    for (let q = left; q <= right; q++) rank[top * C + q] = n++;
    top++;
    for (let r = top; r <= bottom; r++) rank[r * C + right] = n++;
    right--;
    if (top <= bottom) {
      for (let q = right; q >= left; q--) rank[bottom * C + q] = n++;
      bottom--;
    }
    if (left <= right) {
      for (let r = bottom; r >= top; r--) rank[r * C + left] = n++;
      left++;
    }
  }
  return rank;
}

/* ------------------------------------------------------------------ */
/* Grids                                                                */
/* ------------------------------------------------------------------ */
/** Centered Zoom: a grid of photos; the centre one zooms to fill the frame, pushing the others out. */
function centeredZoom(l, F, W, H, t) {
  bgSolid(l, W, H, '#1a1d2a', '#0b0d14');
  const u = U(W, H);
  const k = ease(smooth(0.9, 2.1, t));
  const g = W * 0.014;
  const tw = (W - g * 4) / 3;
  const th = (H - g * 4) / 3;
  for (let r = 0; r < 3; r++)
    for (let q = 0; q < 3; q++) {
      const i = r * 3 + q;
      if (i === 4) continue;
      const x = g + q * (tw + g) + tw / 2;
      const y = g + r * (th + g) + th / 2;
      const a = easeOut(k01(t, i * 0.06, 0.5));
      const push = 1 + k * 0.7;
      put(l, pc(F, 'cz', tw, th, i), W / 2 + (x - W / 2) * push, H / 2 + (y - H / 2) * push, tw * (0.82 + 0.18 * a), th * (0.82 + 0.18 * a), 0, a * (1 - k * 0.5), 18 * u);
    }
  const a = easeOut(k01(t, 0.24, 0.5));
  clipImg(l, F, W / 2, H / 2, lerp(tw * (0.82 + 0.18 * a), W, k), lerp(th * (0.82 + 0.18 * a), H, k), lerp(th * 0.04, 0, k), 0, a);
}

/** Around Display: a big centre photo with smaller ones orbiting around it. */
function aroundDisplay(l, F, W, H, t) {
  bgBlur(l, F, W, H, 0.5);
  const u = U(W, H);
  const n = 8;
  const cw = W * 0.15;
  const ch = cw * 0.66;
  const items = Array.from({ length: n }, (_, i) => {
    const a = t * 0.45 + (i / n) * TAU;
    return { i, a, z: Math.sin(a) };
  }).sort((p, q) => p.z - q.z);
  const intro = easeOut(k01(t, 0, 0.8));
  const drawOne = (it) => {
    const s = 0.75 + 0.35 * (it.z + 1) / 2;
    put(l, pc(F, 'ard', cw, ch, it.i), W / 2 + Math.cos(it.a) * W * 0.4 * intro, H / 2 + it.z * H * 0.34 * intro, cw * s, ch * s, 0, 0.55 + 0.45 * (it.z + 1) / 2, 14 * u);
  };
  items.filter((it) => it.z < 0).forEach(drawOne);
  l.save();
  l.shadowColor = 'rgba(0,0,0,0.5)';
  l.shadowBlur = 40 * u;
  clipImg(l, F, W / 2, H / 2, W * 0.5 * (0.7 + 0.3 * intro), H * 0.5 * (0.7 + 0.3 * intro), 14 * u);
  l.restore();
  items.filter((it) => it.z >= 0).forEach(drawOne);
}

/** Bands of the picture (rows / columns, optionally slanted) slide in from alternating sides and lock into the full shot. */
function bands(o) {
  return (l, F, W, H, t) => {
    black(l, W, H, o.bg || '#0a0b10');
    const n = o.n;
    const all = ease(k01(t, (n - 1) * o.stag, o.dur));
    const gap = (o.gap ?? 0.012) * W * (1 - all);
    const s = (o.skew || 0) * W;
    for (let i = 0; i < n; i++) {
      const k = ease(k01(t, i * o.stag, o.dur));
      const dir = i % 2 ? 1 : -1;
      l.save();
      if (o.vert) {
        const x0 = (i * W) / n;
        const x1 = ((i + 1) * W) / n;
        const dy = dir * (1 - k) * H * 1.1;
        l.translate(0, dy);
        l.beginPath();
        l.moveTo(x0 + gap / 2 + (i ? s / 2 : -W), 0);
        l.lineTo(x1 - gap / 2 + (i < n - 1 ? s / 2 : W), 0);
        l.lineTo(x1 - gap / 2 - (i < n - 1 ? s / 2 : -W), H);
        l.lineTo(x0 + gap / 2 - (i ? s / 2 : W), H);
        l.closePath();
      } else {
        const y0 = (i * H) / n;
        const y1 = ((i + 1) * H) / n;
        l.translate(dir * (1 - k) * W * 1.1, 0);
        l.beginPath();
        l.rect(0, y0 + gap / 2, W, y1 - y0 - gap);
      }
      l.clip();
      l.drawImage(F, 0, 0, W, H);
      l.restore();
    }
    if (o.push) {
      // a slow push-in once the picture has locked
      const z = smooth(0, 1, k01(t, (n - 1) * o.stag + o.dur, 4)) * 0.06;
      if (z > 0) {
        const c = scratch('p3:bandpush', W, H);
        c.getContext('2d').drawImage(l.canvas, 0, 0);
        l.drawImage(c, (-W * z) / 2, (-H * z) / 2, W * (1 + z), H * (1 + z));
      }
    }
  };
}

/** Block Mask Slide: blocks of the picture slide in (and out again) from alternating directions. */
function blockMask(l, F, W, H, t) {
  bgBlur(l, F, W, H, 0.6);
  const R = 3;
  const C = 4;
  const c = cyc(t, 5);
  for (let r = 0; r < R; r++)
    for (let q = 0; q < C; q++) {
      const d = r + q;
      const kin = ease(k01(c, d * 0.08, 0.6));
      const kout = ease(k01(c, 3.8 + d * 0.06, 0.6));
      const k = kin - kout;
      if (k <= 0) continue;
      const from = [[-1, 0], [0, -1], [1, 0], [0, 1]][(r * C + q) % 4];
      const bw = W / C;
      const bh = H / R;
      l.save();
      l.globalAlpha = clamp(k * 1.5, 0, 1);
      l.drawImage(F, q * bw, r * bh, bw, bh, q * bw + from[0] * (1 - k) * bw * 1.6, r * bh + from[1] * (1 - k) * bh * 1.6, bw + 0.5, bh + 0.5);
      l.restore();
    }
}

/** Fullscreen Strip Sweep: slanted strips of the shot sweep in along their length, alternating, then lock. */
function stripSweep(l, F, W, H, t) {
  black(l, W, H, '#07080c');
  const ang = -0.38;
  const D = Math.hypot(W, H);
  const n = 7;
  const bw = D / n;
  for (let i = 0; i < n; i++) {
    const k = ease(k01(t, i * 0.09, 0.7));
    const dir = i % 2 ? 1 : -1;
    l.save();
    l.translate(W / 2, H / 2);
    l.rotate(ang);
    l.translate(0, dir * (1 - k) * D * 1.1);
    l.beginPath();
    l.rect(-D / 2 + i * bw - 0.5, -D, bw + 1, D * 2);
    l.clip();
    l.rotate(-ang);
    l.drawImage(F, -W / 2, -H / 2, W, H);
    l.restore();
  }
  const glint = k01(t, 0.9, 0.6);
  if (glint > 0 && glint < 1) {
    l.save();
    l.globalCompositeOperation = 'lighter';
    const x = lerp(-W * 0.3, W * 1.3, glint);
    const g = l.createLinearGradient(x - W * 0.1, 0, x + W * 0.1, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.35)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    l.fillStyle = g;
    l.fillRect(0, 0, W, H);
    l.restore();
  }
}

/** Grid Clockwise: tiles pop in following a clockwise spiral, then a highlight travels around. */
function gridClockwise(l, F, W, H, t) {
  bgSolid(l, W, H, '#f6f1ea', '#e6dccf');
  const u = U(W, H);
  const R = 3;
  const C = 4;
  const rank = spiralRank(R, C);
  const g = W * 0.018;
  const tw = (W - g * (C + 1)) / C;
  const th = (H - g * (R + 1)) / R;
  const hl = Math.floor(Math.max(0, t - 1.8) / 0.35) % (R * C);
  for (let r = 0; r < R; r++)
    for (let q = 0; q < C; q++) {
      const i = r * C + q;
      const k = easeOut(k01(t, rank[i] * 0.11, 0.45));
      if (k <= 0) continue;
      const on = t > 1.8 && rank[i] === hl;
      const s = (0.4 + 0.6 * k + Math.sin(k * Math.PI) * 0.12) * (on ? 1.07 : 1);
      put(l, bordered(F, 'gcw', tw, th, i, '#fff', 0.05, 8 * u), g + q * (tw + g) + tw / 2, g + r * (th + g) + th / 2, tw * s, th * s, (1 - k) * -0.6, k, (on ? 26 : 12) * u);
    }
}

/** Rows (or columns) of photo tiles flowing continuously in alternating directions. */
function flowGrid(o) {
  return (l, F, W, H, t) => {
    o.light ? bgSolid(l, W, H, ...(o.colors || ['#eef1f6', '#d7dce6'])) : bgBlur(l, F, W, H, 0.6);
    const u = U(W, H);
    l.save();
    l.translate(W / 2, H / 2);
    l.rotate(o.rot || 0);
    l.scale(o.scale || 1, o.scale || 1);
    l.translate(-W / 2, -H / 2);
    const lines = o.lines;
    const vert = !!o.vert;
    const span = vert ? W : H;
    const len = vert ? H : W;
    const g = span * 0.025;
    const lw = (span - g * (lines + 1)) / lines;
    const cl = lw * (vert ? 0.75 : 1 / 0.62) * (o.aspect || 1);
    const step = cl + g;
    const intro = easeOut(k01(t, 0, 0.9));
    for (let j = 0; j < lines; j++) {
      const dir = j % 2 ? 1 : -1;
      const shift = cyc(t * (o.speed ?? 0.35) * step * dir + j * step * 0.37, step);
      const n = Math.ceil(len / step) + 3;
      for (let i = -2; i < n; i++) {
        const along = i * step + shift + cl / 2 - step;
        const across = g + j * (lw + g) + lw / 2;
        const off = (1 - intro) * dir * len * 0.6;
        const img = pc(F, `fg${o.v}`, vert ? lw : cl, vert ? cl : lw, ((i % 7) + 7 + j * 3) % 9, 0.05);
        put(l, img, vert ? across : along + off, vert ? along + off : across, vert ? lw : cl, vert ? cl : lw, 0, intro, 10 * u);
      }
    }
    l.restore();
    if (o.letterbox) letterbox(l, W, H, easeOut(k01(t, 0, 0.6)), 0.11);
  };
}

/** Sparse Tile Hop: a few tiles of a loose lattice hop in and out at a time. */
function sparseHop(l, F, W, H, t) {
  bgSolid(l, W, H, '#ffe9f1', '#e6ecff');
  const u = U(W, H);
  const R = 3;
  const C = 5;
  const tw = W / C;
  const th = H / R;
  const r0 = rng(77);
  for (let r = 0; r < R; r++)
    for (let q = 0; q < C; q++) {
      const i = r * C + q;
      const ph = fract(t * 0.42 + r0());
      const on = ph < 0.55 ? Math.sin((ph / 0.55) * Math.PI) : 0;
      if (on <= 0.01) continue;
      const hop = Math.sin(clamp(ph / 0.18, 0, 1) * Math.PI) * th * 0.1;
      const s = 0.55 + 0.35 * easeOut(clamp(on * 1.6, 0, 1));
      put(l, bordered(F, 'hop', tw * 0.8, th * 0.8, i, '#fff', 0.05, 10 * u), q * tw + tw / 2, r * th + th / 2 - hop, tw * 0.8 * s, th * 0.8 * s, (r0() - 0.5) * 0.2, clamp(on * 2, 0, 1), 16 * u);
    }
}

/** Matrix Flip: the picture as a grid of tiles that flip over in a diagonal wave, showing alternate crops. */
function matrixFlip(l, F, W, H, t) {
  black(l, W, H, '#06070b');
  const R = 3;
  const C = 4;
  const tw = W / C;
  const th = H / R;
  const n = Math.floor(t / 2.6);
  const c = cyc(t, 2.6);
  for (let r = 0; r < R; r++)
    for (let q = 0; q < C; q++) {
      const i = r * C + q;
      const ang = ease(k01(c, 1.2 + (r + q) * 0.08, 0.55)) * Math.PI;
      const showB = ang > Math.PI / 2;
      const face = (n + (showB ? 1 : 0)) % 2;
      const img = face === 0 ? slice(F, `mf${i}`, q * tw, r * th, tw, th) : pc(F, 'mfb', tw, th, i, 0);
      drawPlane(l, img, { cx: q * tw + tw / 2, cy: r * th + th / 2, w: tw - 2, h: th - 2, rotY: showB ? ang - Math.PI : ang, strips: 18 });
    }
}

/* ------------------------------------------------------------------ */
/* Panels & frames                                                      */
/* ------------------------------------------------------------------ */
/** Comic Five Panels: comic-book page of five slanted panels that pop in. */
function comicFive(l, F, W, H, t) {
  bgSolid(l, W, H, '#fff7d6', '#ffe08a');
  halftone(l, W, H, '#ff6a3d', 0.18);
  const u = U(W, H);
  const m = 18 * u;
  const P = [
    [[0, 0], [0.58, 0], [0.52, 0.5], [0, 0.5]],
    [[0.58, 0], [1, 0], [1, 0.5], [0.52, 0.5]],
    [[0, 0.5], [0.36, 0.5], [0.3, 1], [0, 1]],
    [[0.36, 0.5], [0.7, 0.5], [0.66, 1], [0.3, 1]],
    [[0.7, 0.5], [1, 0.5], [1, 1], [0.66, 1]],
  ];
  P.forEach((pts, i) => {
    const k = easeOut(k01(t, i * 0.16, 0.45));
    if (k <= 0) return;
    const cx = (pts.reduce((s, p) => s + p[0], 0) / 4) * W;
    const cy = (pts.reduce((s, p) => s + p[1], 0) / 4) * H;
    const s = (0.5 + 0.5 * k + Math.sin(k * Math.PI) * 0.06) * (1 - 2 * m / W);
    l.save();
    l.translate(W / 2 + (cx - W / 2) * (1 - 2 * m / W), H / 2 + (cy - H / 2) * (1 - 2 * m / H));
    l.scale(s, s);
    l.translate(-cx, -cy);
    l.beginPath();
    pts.forEach(([x, y], j) => (j ? l.lineTo(x * W, y * H) : l.moveTo(x * W, y * H)));
    l.closePath();
    l.save();
    l.clip();
    const bx = Math.min(...pts.map((p) => p[0])) * W;
    const by = Math.min(...pts.map((p) => p[1])) * H;
    const bw = Math.max(...pts.map((p) => p[0])) * W - bx;
    const bh = Math.max(...pts.map((p) => p[1])) * H - by;
    drawCover(l, F, bx, by, bw, bh, { zoom: 1.05 + (i % 3) * 0.18, fx: 0.3 + i * 0.1, fy: 0.45 });
    l.restore();
    l.lineWidth = 12 * u / s;
    l.strokeStyle = '#111';
    l.lineJoin = 'miter';
    l.stroke();
    l.restore();
  });
  // action burst on the last panel
  const b = easeOut(k01(t, 0.9, 0.35));
  if (b > 0) {
    l.save();
    l.translate(W * 0.84, H * 0.16);
    l.rotate(-0.15);
    l.scale(b, b);
    l.beginPath();
    for (let i = 0; i < 24; i++) {
      const r = (i % 2 ? 60 : 110) * u;
      const a = (i / 24) * TAU;
      l.lineTo(Math.cos(a) * r * 1.4, Math.sin(a) * r);
    }
    l.closePath();
    l.fillStyle = '#ffde3b';
    l.fill();
    l.lineWidth = 6 * u;
    l.strokeStyle = '#111';
    l.stroke();
    l.fillStyle = '#e8262d';
    l.font = `900 ${54 * u}px Impact, 'Arial Black', sans-serif`;
    l.textAlign = 'center';
    l.textBaseline = 'middle';
    l.fillText('WOW!', 0, 2 * u);
    l.restore();
  }
}

/** Three Panel Slide In: three tall panels of the shot slide in from alternate edges, then breathe. */
function threePanelIn(l, F, W, H, t) {
  bgSolid(l, W, H, '#14161f', '#090a10');
  const u = U(W, H);
  const g = W * 0.02;
  const pw = (W - g * 4) / 3;
  const ph = H * 0.84;
  for (let i = 0; i < 3; i++) {
    const k = ease(k01(t, i * 0.18, 0.75));
    const dir = i % 2 ? -1 : 1;
    const x = g + i * (pw + g) + pw / 2;
    const y = H / 2 + dir * (1 - k) * H * 1.1 + Math.sin(t * 1.2 + i) * H * 0.012 * k;
    put(l, pc(F, 'tpi', pw, ph, i * 2 + 1, 0.03), x, y, pw, ph, 0, 1, 20 * u);
  }
}

/** Quad Frame Slide: a 2×2 of white-framed photos sliding in from the four corners. */
function quadFrame(l, F, W, H, t) {
  bgSolid(l, W, H, '#ffffff', '#eceff4');
  const u = U(W, H);
  const g = W * 0.02;
  const tw = (W - g * 3) / 2;
  const th = (H - g * 3) / 2;
  [[0, 0], [1, 0], [0, 1], [1, 1]].forEach(([q, r], i) => {
    const k = ease(k01(t, i * 0.15, 0.7));
    const x = g + q * (tw + g) + tw / 2;
    const y = g + r * (th + g) + th / 2;
    const dx = (q ? 1 : -1) * (1 - k) * W * 0.7;
    const dy = (r ? 1 : -1) * (1 - k) * H * 0.7;
    put(l, pc(F, 'qfs', tw, th, i, 0.03), x + dx, y + dy, tw, th, 0, 1, 10 * u);
  });
}

/** Diagonal Slide In: three photos glide in along the diagonal and settle in a staggered line. */
function diagonalIn(l, F, W, H, t) {
  bgSolid(l, W, H, '#e8f1ff', '#cfdcf5');
  const u = U(W, H);
  const cw = W * 0.36;
  const ch = cw * 0.68;
  for (let i = 0; i < 3; i++) {
    const k = ease(k01(t, i * 0.22, 0.8));
    const tx = W * (0.24 + i * 0.26);
    const ty = H * (0.28 + i * 0.22);
    const drift = Math.sin(t * 0.9 + i) * W * 0.008;
    put(l, bordered(F, 'dsi', cw, ch, i, '#fff', 0.035, 10 * u), lerp(tx - W, tx, k) + drift, lerp(ty - H, ty, k), cw, ch, lerp(-0.4, -0.06, k), k, 24 * u);
  }
}

/** Three Screen Slide Left: three angled screens slide continuously to the left. */
function threeScreenLeft(l, F, W, H, t) {
  black(l, W, H, '#05060a');
  const cw = W * 0.34;
  const ch = cw * 0.6;
  const step = cw * 1.12;
  const shift = cyc(t * step * 0.45, step);
  for (let i = -1; i < 5; i++) {
    const x = i * step - shift + cw * 0.6;
    const nx = (x - W / 2) / W;
    drawPlane(l, pc(F, 'tsl', cw, ch, (i + 9) % 6, 0.03), { cx: x, cy: H * 0.46, w: cw, h: ch, rotY: -0.42, alpha: clamp(1.5 - Math.abs(nx) * 1.6, 0, 1), reflect: 0.2, strips: 24 });
  }
  const g = l.createLinearGradient(0, H * 0.7, 0, H);
  g.addColorStop(0, 'rgba(5,6,10,0)');
  g.addColorStop(1, 'rgba(5,6,10,1)');
  l.fillStyle = g;
  l.fillRect(0, H * 0.7, W, H * 0.3);
}

/* ------------------------------------------------------------------ */
/* Moving cards                                                         */
/* ------------------------------------------------------------------ */
/** Filmstrip Waves: framed photos riding a sine wave across the screen. */
function filmWaves(l, F, W, H, t) {
  bgBlur(l, F, W, H, 0.55);
  const u = U(W, H);
  const cw = W * 0.22;
  const ch = cw * 0.66;
  const step = cw * 1.08;
  const shift = cyc(t * step * 0.5, step);
  for (let i = -1; i < Math.ceil(W / step) + 2; i++) {
    const x = i * step - shift;
    const ph = (x / W) * TAU + t * 1.6;
    const y = H / 2 + Math.sin(ph) * H * 0.16;
    const rot = Math.cos(ph) * 0.22;
    put(l, bordered(F, 'fw', cw, ch, (i + 20) % 7, '#121214', 0.06, 4 * u), x, y, cw, ch, rot, 1, 16 * u);
  }
}

/** Glass Orbit: frosted glass panes orbit the photo in 3D. */
function glassOrbit(l, F, W, H, t) {
  bgBlur(l, F, W, H, 0.5);
  const u = U(W, H);
  const n = 6;
  const cw = W * 0.2;
  const ch = cw * 1.25;
  const sheen = scratch('p3:sheen', 64, 80);
  {
    const g = sheen.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 64, 80);
    gr.addColorStop(0, 'rgba(255,255,255,0.55)');
    gr.addColorStop(0.45, 'rgba(255,255,255,0.12)');
    gr.addColorStop(1, 'rgba(255,255,255,0.3)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 80);
  }
  const items = Array.from({ length: n }, (_, i) => {
    const a = t * 0.55 + (i / n) * TAU;
    return { i, a, z: Math.cos(a) };
  }).sort((p, q) => p.z - q.z);
  const intro = easeOut(k01(t, 0, 0.9));
  const pane = (it) => {
    const d = 0.7 + 0.3 * (it.z + 1) / 2;
    const o = { cx: W / 2 + Math.sin(it.a) * W * 0.38 * intro, cy: H / 2 + Math.cos(it.a) * H * 0.05, w: cw * d, h: ch * d, rotY: -it.a * 0.6, strips: 20 };
    drawPlane(l, pc(F, 'go', cw, ch, it.i, 0.08), { ...o, alpha: 0.55 });
    drawPlane(l, sheen, { ...o, alpha: 0.9 });
  };
  items.filter((it) => it.z < 0).forEach(pane);
  l.save();
  l.shadowColor = 'rgba(0,0,0,0.5)';
  l.shadowBlur = 40 * u;
  clipImg(l, F, W / 2, H / 2, W * 0.44, H * 0.62, 18 * u);
  l.restore();
  items.filter((it) => it.z >= 0).forEach(pane);
}

/** Hex Tunnel Panels: rings of six panels fly out of a tunnel towards the camera. */
function hexTunnel(l, F, W, H, t) {
  black(l, W, H, '#04050a');
  const u = U(W, H);
  glowDot(l, W / 2, H / 2, W * 0.25, '120,140,255', 0.35);
  const items = [];
  for (let layer = 0; layer < 4; layer++) {
    const d = fract(t * 0.32 + layer / 4);
    for (let i = 0; i < 6; i++) items.push({ d, i, layer });
  }
  items.sort((a, b) => a.d - b.d);
  for (const it of items) {
    const s = 0.08 + it.d * it.d * 2.4;
    const a = (it.i / 6) * TAU + it.layer * 0.5 + t * 0.15;
    const rad = W * 0.3 * s;
    const cw = W * 0.24 * s;
    const ch = cw * 0.62;
    const alpha = smooth(0, 0.15, it.d) * (1 - smooth(0.82, 1, it.d));
    put(l, pc(F, 'hex', W * 0.24, W * 0.24 * 0.62, (it.i + it.layer * 2) % 8, 0.05), W / 2 + Math.cos(a) * rad, H / 2 + Math.sin(a) * rad * 0.82, cw, ch, a + Math.PI / 2, alpha, 0);
    void u;
  }
}

/** Downward Photo Drift: instant photos drift down at different depths. */
function downDrift(l, F, W, H, t) {
  bgSolid(l, W, H, '#fdf4e7', '#f1dcc2');
  const u = U(W, H);
  const r = rng(913);
  const cards = Array.from({ length: 10 }, (_, i) => ({ i, x: (i + 0.5) / 10 + (r() - 0.5) * 0.06, sp: 0.1 + r() * 0.1, off: r(), rot: (r() - 0.5) * 0.6, d: 0.55 + r() * 0.6 })).sort((a, b) => a.d - b.d);
  for (const c of cards) {
    const w = W * 0.16 * c.d;
    const y = (fract(t * c.sp + c.off) * 1.5 - 0.25) * H;
    put(l, polaroid(F, 'dd', W * 0.16, c.i % 6), c.x * W + Math.sin(t + c.i) * W * 0.01, y, w, w * 1.18, c.rot + Math.sin(t * 0.8 + c.i) * 0.08, 0.6 + c.d * 0.4, 16 * u * c.d);
  }
}

/** Parallax Slideshow: background, middle and front layers glide at different speeds. */
function parallaxShow(l, F, W, H, t) {
  const ox = Math.sin(t * 0.25) * W * 0.04;
  l.drawImage(blurred(F, W, H, 16, 'e:bg'), -W * 0.08 + ox, -H * 0.08, W * 1.16, H * 1.16);
  flash(l, W, H, 0.4, '6,8,14');
  const u = U(W, H);
  const mid = W * 0.2;
  const step = mid * 1.3;
  const shift = cyc(t * step * 0.3, step);
  for (let i = -1; i < Math.ceil(W / step) + 2; i++) put(l, pc(F, 'pxm', mid, mid * 0.66, (i + 10) % 6, 0.05), i * step - shift, H * 0.26, mid, mid * 0.66, 0, 0.75, 10 * u);
  const fw = W * 0.5;
  const fstep = fw * 1.2;
  const fshift = cyc(t * fstep * 0.25, fstep);
  for (let i = -1; i < 3; i++) put(l, bordered(F, 'pxf', fw, fw * 0.6, (i + 10) % 4, '#fff', 0.025, 12 * u), i * fstep - fshift + fw * 0.5, H * 0.64, fw, fw * 0.6, 0, 1, 34 * u);
}

/** Slide And Move: each photo slides in, drifts while it holds, then slides away for the next. */
function slideMove(l, F, W, H, t) {
  bgBlur(l, F, W, H, 0.55);
  const u = U(W, H);
  const L = 2.6;
  const n = Math.floor(t / L);
  const cw = W * 0.66;
  const ch = H * 0.66;
  for (const idx of [n - 1, n]) {
    if (idx < 0) continue;
    const lt = t - idx * L;
    let x;
    if (lt < 0.6) x = lerp(W * 1.5, W * 0.5, ease(lt / 0.6));
    else if (lt < L) x = W * 0.5 - (lt - 0.6) * W * 0.03;
    else x = lerp(W * 0.5 - (L - 0.6) * W * 0.03, -W * 0.6, ease(clamp((lt - L) / 0.6, 0, 1)));
    if (lt > L + 0.6) continue;
    l.save();
    l.shadowColor = 'rgba(0,0,0,0.5)';
    l.shadowBlur = 30 * u;
    clipImg(l, F, x, H / 2, cw, ch, 14 * u, 0, 1, { zoom: 1.05 + (lt / L) * 0.1 + (idx % 3) * 0.1, fx: 0.35 + (idx % 4) * 0.1, fy: 0.45 });
    l.restore();
  }
}

/** Photo Cluster: instant photos land in a loose cluster and float. */
function photoCluster(l, F, W, H, t) {
  bgSolid(l, W, H, '#2b2340', '#151225');
  const u = U(W, H);
  const spots = [[0.2, 0.3, -0.18], [0.42, 0.24, 0.1], [0.66, 0.3, -0.06], [0.83, 0.36, 0.16], [0.28, 0.7, 0.12], [0.52, 0.66, -0.12], [0.76, 0.72, 0.08]];
  spots.forEach(([x, y, rot], i) => {
    const k = easeOut(k01(t, i * 0.13, 0.5));
    if (k <= 0) return;
    const w = W * 0.2;
    const s = 0.5 + 0.5 * k + Math.sin(k * Math.PI) * 0.1;
    put(l, polaroid(F, 'pcl', w, i), x * W + Math.sin(t * 0.7 + i) * W * 0.006, y * H + Math.cos(t * 0.9 + i) * H * 0.008, w * s, w * 1.18 * s, rot * (2 - k), k, 22 * u);
  });
}

/** Photo Stacking: photos drop one by one onto a growing stack. */
function photoStack(l, F, W, H, t) {
  bgSolid(l, W, H, '#e9e1d4', '#cfc2ad');
  const u = U(W, H);
  const r = rng(271);
  const every = 0.55;
  const n = Math.min(14, Math.floor(t / every) + 1);
  const rots = Array.from({ length: 14 }, () => (r() - 0.5) * 0.5);
  const offs = Array.from({ length: 14 }, () => [(r() - 0.5) * 0.08, (r() - 0.5) * 0.06]);
  const w = W * 0.42;
  const h = w * 0.72;
  for (let i = Math.max(0, n - 6); i < n; i++) {
    const k = easeOut(k01(t, i * every, 0.35));
    const s = lerp(1.6, 1, k);
    put(l, bordered(F, 'stk', w, h, i % 6, '#fff', 0.035, 4 * u), W / 2 + offs[i][0] * W, H / 2 + offs[i][1] * H, w * s, h * s, rots[i] * (1 + (1 - k) * 2), clamp(k * 2, 0, 1), 26 * u);
  }
}

/** Tilted Motion: the shot on a tilted card that sways in 3D. */
function tiltedMotion(l, F, W, H, t) {
  bgBlur(l, F, W, H, 0.55);
  const k = easeOut(k01(t, 0, 0.8));
  l.save();
  l.translate(W / 2, H / 2);
  l.rotate(-0.09 + Math.sin(t * 0.7) * 0.03);
  l.translate(-W / 2, -H / 2);
  drawPlane(l, pc(F, 'tm', W * 0.74, H * 0.74, 0, 0.03), { cx: W / 2, cy: H / 2 + Math.sin(t * 1.1) * H * 0.02, w: W * 0.74 * (0.85 + 0.15 * k), h: H * 0.74 * (0.85 + 0.15 * k), rotY: Math.sin(t * 0.9) * 0.45, alpha: k, strips: 40, persp: 2 });
  l.restore();
}

/** Spin Reveal / Spin Close: a card spins in from a dot and opens to fill the frame (or the reverse). */
function spin(o) {
  return (l, F, W, H, t) => {
    bgBlur(l, F, W, H, 0.65);
    const u = U(W, H);
    const c = o.close ? cyc(t, 4) : t;
    let s, rot, full;
    if (!o.close) {
      const k = ease(k01(c, 0, 1.1));
      s = lerp(0.05, 0.62, k);
      rot = lerp(-TAU, 0, k);
      full = ease(k01(c, 1.5, 0.8));
    } else {
      const k = ease(k01(c, 0.5, 1.5));
      s = lerp(0.62, 0.0, k);
      rot = lerp(0, TAU, k);
      full = 1 - ease(k01(c, 0, 0.5));
    }
    const w = lerp(W * s, W, full);
    const h = lerp(H * s, H, full);
    if (w < 2) return;
    l.save();
    l.shadowColor = 'rgba(0,0,0,0.55)';
    l.shadowBlur = 40 * u * (1 - full);
    clipImg(l, F, W / 2, H / 2, w, h, lerp(18 * u, 0, full), rot * (1 - full));
    l.restore();
  };
}

/** Oblique Close: two diagonal halves of the shot close in from opposite corners. */
function obliqueClose(l, F, W, H, t) {
  black(l, W, H, '#07080c');
  const k = ease(k01(t, 0, 1.1));
  const halves = [
    [[0, 0], [0.62, 0], [0.38, 1], [0, 1]],
    [[0.62, 0], [1, 0], [1, 1], [0.38, 1]],
  ];
  halves.forEach((pts, i) => {
    const d = i ? 1 : -1;
    l.save();
    l.translate(d * (1 - k) * W * 0.9, -d * (1 - k) * H * 0.9);
    l.beginPath();
    pts.forEach(([x, y], j) => (j ? l.lineTo(x * W, y * H) : l.moveTo(x * W, y * H)));
    l.closePath();
    l.clip();
    l.drawImage(F, 0, 0, W, H);
    l.restore();
  });
  const seam = (1 - k01(t, 1.1, 0.5)) * (k >= 1 ? 1 : 0);
  if (seam > 0) {
    l.save();
    l.strokeStyle = `rgba(255,255,255,${seam})`;
    l.lineWidth = 6 * U(W, H);
    l.shadowColor = '#fff';
    l.shadowBlur = 20;
    l.beginPath();
    l.moveTo(0.62 * W, 0);
    l.lineTo(0.38 * W, H);
    l.stroke();
    l.restore();
  }
}

/** Screen Flip 3D: a big screen flips over every couple of seconds to show the next photo. */
function screenFlip(l, F, W, H, t) {
  bgBlur(l, F, W, H, 0.65);
  const L = 2.4;
  const n = Math.floor(t / L);
  const ang = ease(k01(cyc(t, L), 1.5, 0.9)) * Math.PI;
  const back = ang > Math.PI / 2;
  const cw = W * 0.7;
  const ch = H * 0.7;
  drawPlane(l, pc(F, 'sf', cw, ch, (n + (back ? 1 : 0)) % 6, 0.03), { cx: W / 2, cy: H * 0.47, w: cw, h: ch, rotY: back ? ang - Math.PI : ang, reflect: 0.18, strips: 44, persp: 2 });
}

/** Triple Depth: three copies of the shot glide forward through depth. */
function tripleDepth(l, F, W, H, t) {
  black(l, W, H, '#06070c');
  const u = U(W, H);
  const items = [0, 1, 2].map((j) => ({ j, d: fract(t * 0.26 + j / 3) })).sort((a, b) => a.d - b.d);
  for (const it of items) {
    const s = 0.25 + it.d * 0.95;
    const a = smooth(0, 0.2, it.d) * (1 - smooth(0.85, 1, it.d));
    const lane = (it.j - 1) * W * 0.16 * (1 - it.d);
    drawPlane(l, pc(F, 'td', W * 0.7, H * 0.7, it.j, 0.03), { cx: W / 2 + lane, cy: H / 2, w: W * 0.7 * s, h: H * 0.7 * s, rotY: (it.j - 1) * 0.25 * (1 - it.d), alpha: a, strips: 24 });
  }
  vignette(l, W, H, 0.6);
  void u;
}

/** 3D Split View: the shot split into a folded triptych that sways. */
function splitView(l, F, W, H, t) {
  bgBlur(l, F, W, H, 0.6);
  const fold = 0.6 * ease(k01(t, 0, 1)) + Math.sin(t * 0.9) * 0.08;
  const pw = W * 0.29;
  const ph = H * 0.74;
  const sw = W / 3;
  for (const i of [0, 2, 1]) {
    const img = slice(F, `sv${i}`, i * sw, 0, sw, H);
    const rot = (1 - i) * -fold;
    const off = (i - 1) * (pw * 0.5 + pw * 0.5 * Math.cos(fold));
    drawPlane(l, img, { cx: W / 2 + off, cy: H / 2, w: pw, h: ph, rotY: rot, reflect: 0.15, strips: 30 });
  }
}

/** A wall of screens (or a single giant screen) in a dark auditorium. */
function giantScreen(o) {
  return (l, F, W, H, t) => {
    const g = l.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#0b0e1a');
    g.addColorStop(1, '#020205');
    l.fillStyle = g;
    l.fillRect(0, 0, W, H);
    const k = easeOut(k01(t, 0, 1));
    if (o.curved) {
      const n = 11;
      const sw = W / n;
      const R = W * 0.9;
      const span = 0.95;
      const off = Math.sin(t * 0.4) * 0.12;
      const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => Math.abs(b - (n - 1) / 2) - Math.abs(a - (n - 1) / 2));
      for (const i of order) {
        const th = (i / (n - 1) - 0.5) * span + off;
        const z = R * (1 - Math.cos(th));
        const s = (W * 1.2) / (W * 1.2 + z);
        drawPlane(l, slice(F, `gs2:${i}`, i * sw, 0, sw, H), { cx: W / 2 + R * Math.sin(th) * 0.62 * s, cy: H * 0.44, w: sw * 0.62 * s * 1.02, h: H * 0.62 * s, rotY: th, alpha: k, reflect: 0.2, strips: 4, persp: 3 });
      }
    } else {
      drawPlane(l, pc(F, 'gs1', W * 0.9, H * 0.9, 0, 0.01), { cx: W * 0.55, cy: H * 0.44, w: W * 0.9 * (0.9 + 0.1 * k), h: H * 0.62, rotY: -0.55 + Math.sin(t * 0.4) * 0.08, alpha: k, reflect: 0.25, strips: 48, persp: 1.6 });
    }
    // projector haze
    const hz = l.createRadialGradient(W / 2, H * 0.4, 0, W / 2, H * 0.4, W * 0.7);
    hz.addColorStop(0, 'rgba(140,170,255,0.12)');
    hz.addColorStop(1, 'rgba(0,0,0,0)');
    l.fillStyle = hz;
    l.fillRect(0, 0, W, H);
    const f = l.createLinearGradient(0, H * 0.72, 0, H);
    f.addColorStop(0, 'rgba(2,2,5,0)');
    f.addColorStop(1, 'rgba(2,2,5,1)');
    l.fillStyle = f;
    l.fillRect(0, H * 0.72, W, H * 0.28);
  };
}

/** Screen Gallery: a receding wall of screens scrolling past. */
function screenGallery(l, F, W, H, t) {
  black(l, W, H, '#05060b');
  const u = U(W, H);
  const wall = scratch('p3:wall', W * 1.6, H);
  const g = wall.getContext('2d');
  g.fillStyle = '#05060b';
  g.fillRect(0, 0, wall.width, wall.height);
  const R = 3;
  const cw = W * 0.3;
  const ch = (H - 4 * H * 0.03) / R;
  const gap = H * 0.03;
  const step = cw + gap;
  const shift = cyc(t * step * 0.5, step);
  for (let r = 0; r < R; r++)
    for (let i = -1; i < Math.ceil(wall.width / step) + 2; i++) {
      const x = i * step - shift + (r % 2 ? step / 2 : 0);
      g.save();
      g.shadowColor = 'rgba(120,160,255,0.35)';
      g.shadowBlur = 18 * u;
      g.drawImage(pc(F, 'sg', cw, ch, (i + r * 3 + 30) % 8, 0.04), x, gap + r * (ch + gap), cw, ch);
      g.restore();
    }
  const k = easeOut(k01(t, 0, 0.9));
  drawPlane(l, wall, { cx: W * 0.58, cy: H / 2, w: W * 1.5, h: H * 0.92, rotY: 0.85 - 0.1 * k, alpha: k, strips: 64, persp: 1.5 });
}

/** Flashing Photos: rapid cuts between photos with a flash on every cut. */
function flashing(l, F, W, H, t) {
  const L = 0.3;
  const n = Math.floor(t / L);
  const c = cyc(t, L);
  const s = 1.08 - 0.08 * easeOut(c / L);
  l.save();
  if (n % 4 === 3) l.filter = 'grayscale(1) contrast(1.2)';
  l.translate(W / 2, H / 2);
  l.scale(s, s);
  l.drawImage(pc(F, 'fl', W, H, n % 6, 0), -W / 2, -H / 2, W, H);
  l.restore();
  flash(l, W, H, 0.85 * (1 - clamp(c / 0.1, 0, 1)));
}

/** Slide And Magnify: a row of photos slides; the one passing the centre is magnified. */
function slideMagnify(l, F, W, H, t) {
  bgSolid(l, W, H, '#f2f0ff', '#d9d4f5');
  const u = U(W, H);
  const cw = W * 0.2;
  const ch = cw * 1.3;
  const step = cw * 1.1;
  const shift = cyc(t * step * 0.5, step);
  const items = [];
  for (let i = -1; i < Math.ceil(W / step) + 2; i++) {
    const x = i * step - shift + cw / 2;
    const nx = Math.abs(x - W / 2) / W;
    items.push({ i, x, s: 1 + 0.55 * Math.max(0, 1 - nx * 3.2) });
  }
  items.sort((a, b) => a.s - b.s);
  for (const it of items) put(l, bordered(F, 'smg', cw, ch, (it.i + 20) % 7, '#fff', 0.04, 10 * u), it.x, H / 2, cw * it.s, ch * it.s, 0, 1, 14 * u * it.s);
}

/** Graphics Focus: a sharp focus box with corner marks roams over the darkened shot. */
function graphicsFocus(l, F, W, H, t) {
  bgBlur(l, F, W, H, 0.5);
  const u = U(W, H);
  const pts = [[0.35, 0.4], [0.65, 0.45], [0.5, 0.6]];
  const L = 1.6;
  const n = Math.floor(t / L);
  const k = ease(k01(cyc(t, L), 0, 0.6));
  const a = pts[n % 3];
  const b = pts[(n + 1) % 3];
  const cx = lerp(a[0], b[0], k) * W;
  const cy = lerp(a[1], b[1], k) * H;
  const w = W * 0.42;
  const h = H * 0.46;
  const z = 1.18;
  l.save();
  l.beginPath();
  l.rect(cx - w / 2, cy - h / 2, w, h);
  l.clip();
  l.translate(cx, cy);
  l.scale(z, z);
  l.drawImage(F, -cx, -cy, W, H);
  l.restore();
  l.save();
  l.strokeStyle = '#fff';
  l.lineWidth = 5 * u;
  l.shadowColor = 'rgba(0,0,0,0.5)';
  l.shadowBlur = 8 * u;
  const m = Math.min(w, h) * 0.16;
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const x = cx + (sx * w) / 2;
    const y = cy + (sy * h) / 2;
    l.beginPath();
    l.moveTo(x, y - sy * m);
    l.lineTo(x, y);
    l.lineTo(x - sx * m, y);
    l.stroke();
  }
  l.beginPath();
  l.arc(cx, cy, 10 * u, 0, TAU);
  l.stroke();
  l.restore();
}

/* ------------------------------------------------------------------ */
/* 3D slideshows & books                                                */
/* ------------------------------------------------------------------ */
/** Cover-flow carousel: the centre photo faces the camera, the rest stand angled at the sides; it steps along. */
function coverFlow(o) {
  return (l, F, W, H, t) => {
    o.light ? bgSolid(l, W, H, '#f3f4f6', '#d7dbe3') : black(l, W, H, '#05060a');
    const s = t * 0.55;
    const pos0 = Math.floor(s) + ease(fract(s) < 0.5 ? fract(s) * 2 : 1);
    const cw = W * 0.4;
    const ch = cw * 0.66;
    const items = [];
    for (let i = Math.floor(pos0) - 4; i <= Math.floor(pos0) + 5; i++) items.push({ i, d: i - pos0 });
    items.sort((a, b) => Math.abs(b.d) - Math.abs(a.d));
    for (const it of items) {
      const ad = Math.abs(it.d);
      const sg = Math.sign(it.d);
      const side = clamp(ad, 0, 1);
      const x = W / 2 + sg * (side * W * 0.27 + Math.max(0, ad - 1) * W * 0.1);
      drawPlane(l, pc(F, `cf${o.v}`, cw, ch, ((it.i % 6) + 6) % 6, 0.02), { cx: x, cy: H * 0.46, w: cw, h: ch, rotY: -sg * side * 1.0, alpha: clamp(3.2 - ad, 0, 1), reflect: o.light ? 0.1 : 0.25, strips: 30 });
    }
    if (!o.light) {
      const f = l.createLinearGradient(0, H * 0.72, 0, H);
      f.addColorStop(0, 'rgba(5,6,10,0)');
      f.addColorStop(1, 'rgba(5,6,10,1)');
      l.fillStyle = f;
      l.fillRect(0, H * 0.72, W, H * 0.28);
    }
  };
}

/** Parallax Photobook: an open album whose pages turn, with a gentle camera drift. */
function photobook(l, F, W, H, t) {
  const g = l.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, '#3b2a22');
  g.addColorStop(1, '#1b120e');
  l.fillStyle = g;
  l.fillRect(0, 0, W, H);
  const u = U(W, H);
  const L = 2.2;
  const n = Math.floor(t / L);
  const a = ease(k01(cyc(t, L), 1.1, 1)) * Math.PI;
  const pw = W * 0.4;
  const ph = H * 0.72;
  l.save();
  l.translate(Math.sin(t * 0.5) * W * 0.012, Math.cos(t * 0.4) * H * 0.01);
  const sx = W / 2;
  const top = H / 2 - ph / 2;
  const page = (i) => bordered(F, 'pb', pw, ph, i % 6, '#fbf7ef', 0.06);
  l.save();
  l.shadowColor = 'rgba(0,0,0,0.6)';
  l.shadowBlur = 40 * u;
  l.drawImage(page(n * 2), sx - pw, top, pw, ph);
  l.drawImage(page(n * 2 + 3), sx, top, pw, ph);
  l.restore();
  if (a > 0) {
    const c = Math.cos(a);
    const w = pw * Math.abs(c);
    const lift = Math.sin(a) * ph * 0.05;
    l.save();
    l.shadowColor = 'rgba(0,0,0,0.45)';
    l.shadowBlur = 24 * u;
    if (c > 0) l.drawImage(page(n * 2 + 1), sx, top - lift, w, ph + lift * 2);
    else l.drawImage(page(n * 2 + 2), sx - w, top - lift, w, ph + lift * 2);
    l.restore();
  }
  const sp = l.createLinearGradient(sx - pw * 0.08, 0, sx + pw * 0.08, 0);
  sp.addColorStop(0, 'rgba(0,0,0,0)');
  sp.addColorStop(0.5, 'rgba(0,0,0,0.35)');
  sp.addColorStop(1, 'rgba(0,0,0,0)');
  l.fillStyle = sp;
  l.fillRect(sx - pw * 0.08, top, pw * 0.16, ph);
  l.restore();
}

/** Vinyl Opening: a record slides out of its photo sleeve and spins, the photo on its label. */
function vinyl(l, F, W, H, t) {
  bgBlur(l, F, W, H, 0.6);
  const u = U(W, H);
  const S = H * 0.62;
  const k = ease(k01(t, 0.3, 1.2));
  const sleeveX = lerp(W / 2, W * 0.36, k);
  const discX = lerp(W / 2, W * 0.6, k);
  const R = S * 0.48;
  // disc
  l.save();
  l.translate(discX, H / 2);
  l.rotate(t * 2.2);
  l.fillStyle = '#0d0d0f';
  l.beginPath();
  l.arc(0, 0, R, 0, TAU);
  l.fill();
  l.strokeStyle = 'rgba(255,255,255,0.06)';
  l.lineWidth = 1.5 * u;
  for (let r = R * 0.42; r < R * 0.97; r += R * 0.035) {
    l.beginPath();
    l.arc(0, 0, r, 0, TAU);
    l.stroke();
  }
  const sh = l.createLinearGradient(-R, -R, R, R);
  sh.addColorStop(0.35, 'rgba(255,255,255,0)');
  sh.addColorStop(0.5, 'rgba(255,255,255,0.12)');
  sh.addColorStop(0.65, 'rgba(255,255,255,0)');
  l.fillStyle = sh;
  l.beginPath();
  l.arc(0, 0, R, 0, TAU);
  l.fill();
  l.beginPath();
  l.arc(0, 0, R * 0.36, 0, TAU);
  l.clip();
  drawCover(l, F, -R * 0.36, -R * 0.36, R * 0.72, R * 0.72, { zoom: 1.3 });
  l.restore();
  l.fillStyle = '#e8e8e8';
  l.beginPath();
  l.arc(discX, H / 2, R * 0.03, 0, TAU);
  l.fill();
  // sleeve
  l.save();
  l.shadowColor = 'rgba(0,0,0,0.55)';
  l.shadowBlur = 36 * u;
  clipImg(l, F, sleeveX, H / 2, S, S, 6 * u);
  l.restore();
}

/* ------------------------------------------------------------------ */
/* Stroke cut-outs (approximated with frames — no person segmentation)   */
/* ------------------------------------------------------------------ */
function jagged(l, x, y, w, h, seed, amp) {
  const r = rng(seed);
  const step = amp * 1.6;
  l.beginPath();
  l.moveTo(x, y);
  for (let p = 0; p < w; p += step) l.lineTo(x + p, y + (r() - 0.5) * amp);
  for (let p = 0; p < h; p += step) l.lineTo(x + w + (r() - 0.5) * amp, y + p);
  for (let p = w; p > 0; p -= step) l.lineTo(x + p, y + h + (r() - 0.5) * amp);
  for (let p = h; p > 0; p -= step) l.lineTo(x + (r() - 0.5) * amp, y + p);
  l.closePath();
}
/** Tear Paper Stroke: the shot on a torn paper scrap that tears open across a paper board. */
function tearStroke(l, F, W, H, t) {
  bgSolid(l, W, H, '#efe6d6', '#d8cab1');
  const u = U(W, H);
  const k = ease(k01(t, 0, 1));
  const w = W * 0.7;
  const h = H * 0.72;
  l.save();
  l.translate(W / 2, H / 2);
  l.rotate(-0.04 + Math.sin(t * 0.8) * 0.01);
  l.shadowColor = 'rgba(0,0,0,0.35)';
  l.shadowBlur = 24 * u;
  l.fillStyle = '#fffdf8';
  jagged(l, -w / 2 - 18 * u, -h / 2 - 18 * u, (w + 36 * u) * k, h + 36 * u, 5, 14 * u);
  l.fill();
  l.shadowColor = 'transparent';
  jagged(l, -w / 2, -h / 2, w * k, h, 9, 8 * u);
  l.clip();
  drawCover(l, F, -w / 2, -h / 2, w, h);
  l.restore();
}
/** Rainbow Stroke: the shot inside a glowing rainbow outline that cycles colour. */
function rainbowStroke(l, F, W, H, t) {
  bgBlur(l, F, W, H, 0.6);
  const u = U(W, H);
  const k = easeOut(k01(t, 0, 0.7));
  const w = W * 0.7 * (0.85 + 0.15 * k);
  const h = H * 0.7 * (0.85 + 0.15 * k);
  clipImg(l, F, W / 2, H / 2, w, h, 26 * u, 0, k);
  l.save();
  l.globalAlpha = k;
  const g = l.createConicGradient ? l.createConicGradient(t * 1.5, W / 2, H / 2) : l.createLinearGradient(0, 0, W, 0);
  ['#ff3b30', '#ff9500', '#ffcc00', '#34c759', '#00c7ff', '#5856d6', '#ff2d92', '#ff3b30'].forEach((c, i, a) => g.addColorStop(i / (a.length - 1), c));
  l.strokeStyle = g;
  l.lineWidth = 12 * u;
  l.shadowColor = 'rgba(255,255,255,0.6)';
  l.shadowBlur = 24 * u;
  l.beginPath();
  l.roundRect(W / 2 - w / 2, H / 2 - h / 2, w, h, 26 * u);
  l.stroke();
  l.restore();
}
/** Collage Stroke: sticker-style cut-outs with thick white strokes pop onto a pastel board. */
function collageStroke(l, F, W, H, t) {
  bgSolid(l, W, H, '#c9f0ff', '#ffd6ec');
  const u = U(W, H);
  const spots = [[0.3, 0.42, -0.12, 0.42], [0.66, 0.36, 0.1, 0.38], [0.52, 0.7, -0.04, 0.34]];
  spots.forEach(([x, y, rot, s], i) => {
    const k = easeOut(k01(t, i * 0.25, 0.45));
    if (k <= 0) return;
    const w = W * s;
    const h = w * 0.72;
    const p = 0.6 + 0.4 * k + Math.sin(k * Math.PI) * 0.1;
    put(l, bordered(F, 'cls', w, h, i, '#fff', 0.06, 28 * u), x * W + Math.sin(t + i) * W * 0.006, y * H, w * p, h * p, rot, k, 22 * u);
  });
  for (let i = 0; i < 7; i++) {
    const tw = (Math.sin(t * 3 + i * 1.7) + 1) / 2;
    sparkle(l, W * (0.1 + ((i * 0.137) % 0.8)), H * (0.12 + ((i * 0.291) % 0.76)), 18 * u, 0.4 + tw * 0.6, i % 2 ? '255,255,255' : '255,214,90');
  }
}
/** Streamer Stroke: the shot in a white-stroked card with colourful streamers swirling around. */
function streamerStroke(l, F, W, H, t) {
  bgSolid(l, W, H, '#5b3df5', '#ff5fa8');
  const u = U(W, H);
  const k = easeOut(k01(t, 0, 0.6));
  const w = W * 0.62;
  const h = H * 0.66;
  l.save();
  l.shadowColor = 'rgba(0,0,0,0.35)';
  l.shadowBlur = 30 * u;
  l.fillStyle = '#fff';
  l.beginPath();
  l.roundRect(W / 2 - w / 2 - 12 * u, H / 2 - h / 2 - 12 * u, w + 24 * u, h + 24 * u, 22 * u);
  l.fill();
  l.restore();
  clipImg(l, F, W / 2, H / 2, w, h, 14 * u, 0, k);
  const cols = ['#ffd23f', '#3ddcff', '#7dff6a', '#ff7a3d', '#ffffff'];
  cols.forEach((c, i) => {
    l.save();
    l.strokeStyle = c;
    l.lineWidth = 9 * u;
    l.lineCap = 'round';
    l.setLineDash([60 * u, 40 * u]);
    l.lineDashOffset = -t * 220 * u - i * 30 * u;
    l.globalAlpha = 0.9 * k;
    const a = (i / cols.length) * TAU + t * 0.4;
    l.beginPath();
    l.ellipse(W / 2, H / 2, W * (0.4 + i * 0.015), H * (0.42 + i * 0.012), a * 0.15, a, a + Math.PI * 1.2);
    l.stroke();
    l.restore();
  });
}

/* ------------------------------------------------------------------ */
/* registry                                                             */
/* ------------------------------------------------------------------ */
export const COMPOSERS3 = {
  'centered-zoom': centeredZoom,
  'around-display': aroundDisplay,
  'three-row-reveal': bands({ n: 3, stag: 0.22, dur: 0.8, push: true }),
  'column-slide': bands({ n: 4, vert: true, stag: 0.15, dur: 0.8, push: true }),
  'large-grid-carousel': flowGrid({ v: 'lgc', lines: 4, rot: -0.14, scale: 1.25, speed: 0.4, light: true }),
  'comic-five-panels': comicFive,
  'block-mask-slide': blockMask,
  'fullscreen-strip-sweep': stripSweep,
  'grid-clockwise': gridClockwise,
  'alternating-grid-flow': flowGrid({ v: 'agf', lines: 3, speed: 0.35 }),
  'filmstrip-waves': filmWaves,
  'glass-orbit': glassOrbit,
  'hex-tunnel-panels': hexTunnel,
  'sparse-tile-hop': sparseHop,
  'three-panel-slide-in': threePanelIn,
  'downward-photo-drift': downDrift,
  'floating-columns': flowGrid({ v: 'flc', lines: 4, vert: true, speed: 0.3, light: true, colors: ['#1d2233', '#0d0f18'] }),
  'cinematic-grid-slide': flowGrid({ v: 'cgs', lines: 3, rot: -0.2, scale: 1.3, speed: 0.3, letterbox: true }),
  '3d-slideshow-1': slides({ v: 's1', cw: 0.42, tilt: 0.6, speed: 0.45, reflect: 0.2 }),
  '3d-slideshow-2': ring({ n: 6, cw: 0.3, r: 0.36, speed: 0.35 }),
  '3d-slideshow-3': slides({ v: 's3', cw: 0.3, arc: 0.45, tilt: 0.3, speed: 0.5 }),
  '3d-slideshow-4': coverFlow({ v: 4 }),
  '3d-slideshow-5': slides({ v: 's5', cw: 0.5, tilt: 0.9, speed: 0.3, reflect: 0.25, light: true }),
  '3d-slideshow-7': ring({ n: 5, cw: 0.34, r: 0.3, face: true, speed: 0.5 }),
  '3d-slideshow-8': coverFlow({ v: 8, light: true }),
  'parallax-photobook': photobook,
  'parallax-slideshow': parallaxShow,
  'segmented-slide': bands({ n: 5, vert: true, stag: 0.1, dur: 0.7, gap: 0.02 }),
  'vinyl-opening': vinyl,
  'slide-and-move': slideMove,
  'quad-frame-slide': quadFrame,
  'photo-cluster': photoCluster,
  'oblique-close': obliqueClose,
  'screen-flip-3d': screenFlip,
  'tilted-motion': tiltedMotion,
  'spin-reveal': spin({}),
  'spin-close': spin({ close: true }),
  'section-in': bands({ n: 3, vert: true, skew: 0.12, stag: 0.2, dur: 0.75, gap: 0.015 }),
  'matrix-flip': matrixFlip,
  'photo-stacking': photoStack,
  '3d-split-view': splitView,
  'triple-depth': tripleDepth,
  '3d-giant-screen-1': giantScreen({}),
  '3d-giant-screen-2': giantScreen({ curved: true }),
  'screen-gallery': screenGallery,
  'diagonal-slide-in': diagonalIn,
  'flashing-photos': flashing,
  'slide-and-magnify': slideMagnify,
  'graphics-focus': graphicsFocus,
  'three-screen-slide-left': threeScreenLeft,
  'tear-paper-stroke': tearStroke,
  'rainbow-stroke': rainbowStroke,
  'collage-stroke': collageStroke,
  'streamer-stroke': streamerStroke,
};
Object.assign(FX_COMPOSERS, COMPOSERS3);

