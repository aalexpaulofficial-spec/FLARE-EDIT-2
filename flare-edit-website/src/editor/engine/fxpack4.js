/*
 * FLARE EDIT FX pack 4: romantic / anime / light transitions, plus frames and overlays.
 * They follow Filmora's mechanics, but all the artwork is original and drawn in code.
 *   Transitions: (c, A, B, p, W, H, t). Registered into FX_TRANSITIONS.
 *   Frames & overlays: compose(l, F, W, H, t). Registered into FX_COMPOSERS.
 */
import { FX_TRANSITIONS, FX_COMPOSERS, drawPlane, drawCover, scratch, rng, blurred, bolt, clamp, ease, easeOut, smooth, full, scaled } from './fxpack.js';
import { flash, pset, cross, lerp, TAU } from './fxpack2.js';
import { glowDot, sparkle } from './overlays.js';

const k01 = (t, a, d) => clamp((t - a) / d, 0, 1);
const fract = (v) => v - Math.floor(v);
const bell = (p, c = 0.5, w = 0.5) => Math.max(0, 1 - Math.abs(p - c) / w);
const UU = (W, H) => Math.max(0.32, Math.min(W, H) / 1080);

/* ------------------------------------------------------------------ */
/* drawing helpers                                                      */
/* ------------------------------------------------------------------ */
function heartPath(c, x, y, s) {
  c.moveTo(x, y + s * 0.38);
  c.bezierCurveTo(x - s * 0.62, y - s * 0.02, x - s * 0.34, y - s * 0.6, x, y - s * 0.26);
  c.bezierCurveTo(x + s * 0.34, y - s * 0.6, x + s * 0.62, y - s * 0.02, x, y + s * 0.38);
}
function heart(c, x, y, s, fill, a = 1, rot = 0, glow = 0) {
  if (a <= 0.01 || s <= 0.5) return;
  c.save();
  c.globalAlpha *= clamp(a, 0, 1);
  c.translate(x, y);
  c.rotate(rot);
  if (glow) {
    c.shadowColor = fill;
    c.shadowBlur = glow;
  }
  c.beginPath();
  heartPath(c, 0, 0, s);
  c.fillStyle = fill;
  c.fill();
  c.restore();
}
function starPath(c, x, y, r0, r1, n, rot = 0) {
  c.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = rot + (i / (n * 2)) * TAU;
    const r = i % 2 ? r0 : r1;
    c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  c.closePath();
}
function scriptText(c, txt, x, y, size, fill, a = 1, opts = {}) {
  if (a <= 0.01) return;
  c.save();
  c.globalAlpha *= clamp(a, 0, 1);
  c.font = `${opts.weight || 'italic 600'} ${size}px ${opts.font || "'Instrument Serif', Georgia, serif"}`;
  c.textAlign = opts.align || 'center';
  c.textBaseline = 'middle';
  if (opts.glow) {
    c.shadowColor = opts.glow;
    c.shadowBlur = size * 0.4;
  }
  if (opts.stroke) {
    c.lineWidth = size * 0.08;
    c.strokeStyle = opts.stroke;
    c.strokeText(txt, x, y);
  }
  c.fillStyle = fill;
  c.fillText(txt, x, y);
  c.restore();
}
function vig(c, W, H, a, col = '0,0,0', inner = 0.35) {
  const g = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * inner, W / 2, H / 2, Math.hypot(W, H) * 0.6);
  g.addColorStop(0, `rgba(${col},0)`);
  g.addColorStop(1, `rgba(${col},${a})`);
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
}
function grainOver(c, W, H, t, a) {
  const n = scratch('p4:grain', 160, 90);
  const g = n.getContext('2d');
  const d = g.createImageData(160, 90);
  const r = rng(Math.floor(t * 24) + 1);
  for (let i = 0; i < d.data.length; i += 4) {
    const v = r() * 255;
    d.data[i] = d.data[i + 1] = d.data[i + 2] = v;
    d.data[i + 3] = 255;
  }
  g.putImageData(d, 0, 0);
  c.save();
  c.globalAlpha = a;
  c.globalCompositeOperation = 'overlay';
  c.imageSmoothingEnabled = false;
  c.drawImage(n, 0, 0, W, H);
  c.restore();
}
/** Soft blob of light (light leaks). */
function leak(c, x, y, r, rgb, a) {
  if (a <= 0.005) return;
  c.save();
  c.globalCompositeOperation = 'screen';
  glowDot(c, x, y, r, rgb, a);
  c.restore();
}
function flower(c, x, y, s, col, a = 1, rot = 0) {
  if (a <= 0.01) return;
  c.save();
  c.globalAlpha *= a;
  c.translate(x, y);
  c.rotate(rot);
  c.fillStyle = col;
  for (let i = 0; i < 5; i++) {
    c.rotate(TAU / 5);
    c.beginPath();
    c.ellipse(0, -s * 0.5, s * 0.32, s * 0.5, 0, 0, TAU);
    c.fill();
  }
  c.fillStyle = '#ffe27a';
  c.beginPath();
  c.arc(0, 0, s * 0.22, 0, TAU);
  c.fill();
  c.restore();
}
function petal(c, x, y, s, col, a, rot) {
  if (a <= 0.01) return;
  c.save();
  c.globalAlpha *= a;
  c.translate(x, y);
  c.rotate(rot);
  c.scale(1, 0.45 + 0.55 * Math.abs(Math.sin(rot * 2)));
  c.fillStyle = col;
  c.beginPath();
  c.moveTo(0, -s);
  c.quadraticCurveTo(s * 0.9, -s * 0.2, 0, s);
  c.quadraticCurveTo(-s * 0.9, -s * 0.2, 0, -s);
  c.fill();
  c.restore();
}

/* ================================================================== */
/* TRANSITIONS                                                          */
/* ================================================================== */

/** Heart Burst Reveal: the next shot opens inside a growing, glowing heart. */
function heartBurst(c, A, B, p, W, H) {
  full(c, A, W, H);
  const s = ease(p) * Math.hypot(W, H) * 2.6;
  if (s < 1) return;
  c.save();
  c.beginPath();
  heartPath(c, W / 2, H / 2 + s * 0.05, s);
  c.clip();
  full(c, B, W, H);
  c.restore();
  c.save();
  c.beginPath();
  heartPath(c, W / 2, H / 2 + s * 0.05, s);
  c.lineWidth = 14 * UU(W, H);
  c.strokeStyle = `rgba(255,120,170,${1 - p})`;
  c.shadowColor = '#ff6fa8';
  c.shadowBlur = 30 * UU(W, H);
  c.stroke();
  c.restore();
}

/** Heart Wipe Rain: hearts bloom all over the frame; each one shows the next shot inside. */
function heartRain(c, A, B, p, W, H, t) {
  full(c, A, W, H);
  const u = UU(W, H);
  const P = pset('p4:hr', 46, (r) => [r(), r(), r(), r()]);
  c.save();
  c.beginPath();
  for (const [x, y, d, s] of P) {
    const k = ease(k01(p, d * 0.5, 0.5));
    if (k <= 0) continue;
    heartPath(c, x * W, y * H, k * (0.35 + s * 0.4) * Math.max(W, H));
  }
  c.clip();
  full(c, B, W, H);
  c.restore();
  for (const [x, y, d, s] of P) {
    const k = k01(p, d * 0.5, 0.5);
    if (k <= 0 || k >= 1) continue;
    heart(c, x * W, y * H - k * 40 * u, (20 + s * 30) * u, '#ff7fb0', Math.sin(k * Math.PI) * 0.9, Math.sin(t * 3 + d * 9) * 0.3, 12 * u);
  }
}

/** Valentine Hearts 01: a swirl of hearts sweeps across, with a pink flash at the cut. */
function valentine1(c, A, B, p, W, H, t) {
  cross(c, A, B, p, W, H, 0.42, 0.58);
  flash(c, W, H, bell(p, 0.5, 0.16) * 0.7, '255,190,215');
  const u = UU(W, H);
  const P = pset('p4:v1', 70, (r) => [r(), r(), r(), r()]);
  const head = lerp(-0.3, 1.3, p);
  for (const [a, d, s, ph] of P) {
    const lag = a * 0.5;
    const px = head - lag;
    if (px < -0.15 || px > 1.15) continue;
    const y = 0.5 + Math.sin(px * 6 + ph * TAU) * 0.18 + (d - 0.5) * 0.5 * (0.3 + lag);
    heart(c, px * W, y * H, (16 + s * 40) * u * (1 - a * 0.4), s > 0.5 ? '#ff4f8b' : '#ffc2d9', 1 - a, Math.sin(t * 4 + ph * 9) * 0.4, 14 * u);
  }
  glowDot(c, head * W, H / 2, 160 * u, '255,140,190', 0.5);
}

/** Valentine Hearts 02: hearts float up and fill the screen, then drift off to show the next shot. */
function valentine2(c, A, B, p, W, H, t) {
  full(c, p < 0.5 ? A : B, W, H);
  const u = UU(W, H);
  const P = pset('p4:v2', 90, (r) => [r(), r(), r(), r()]);
  const cover = bell(p, 0.5, 0.5);
  for (const [x, d, s, ph] of P) {
    const y = 1.25 - (p * 1.7 + d * 0.5);
    if (y < -0.3 || y > 1.3) continue;
    const size = (60 + s * 170) * u * (0.4 + cover * 0.9);
    heart(c, x * W + Math.sin(t * 2 + ph * 9) * 20 * u, y * H, size, ['#ff3d7f', '#ff8fb5', '#ffd1e1', '#e0245e'][Math.floor(ph * 4)], 0.95, Math.sin(ph * 9) * 0.3);
  }
}

/** Romantic Transition 01: a dreamy pink blur dissolve with soft bokeh. */
function romantic1(c, A, B, p, W, H, t) {
  const b = bell(p, 0.5, 0.5);
  c.save();
  c.filter = `blur(${(b * 14 * UU(W, H)).toFixed(1)}px) brightness(${1 + b * 0.25})`;
  cross(c, A, B, p, W, H, 0.3, 0.7);
  c.restore();
  flash(c, W, H, b * 0.35, '255,170,205');
  const u = UU(W, H);
  const P = pset('p4:r1', 26, (r) => [r(), r(), r(), r()]);
  for (const [x, y, s, ph] of P) glowDot(c, x * W + Math.sin(t + ph * 9) * 30 * u, y * H - p * 60 * u, (30 + s * 60) * u, '255,200,225', b * 0.55);
}

/** Romantic Transition 02: a heart iris closes on the shot and opens on the next one. */
function romantic2(c, A, B, p, W, H) {
  c.fillStyle = '#1a0610';
  c.fillRect(0, 0, W, H);
  const first = p < 0.5;
  const k = first ? 1 - ease(p * 2) : ease((p - 0.5) * 2);
  const s = k * Math.hypot(W, H) * 2.2;
  if (s > 1) {
    c.save();
    c.beginPath();
    heartPath(c, W / 2, H / 2 + s * 0.05, s);
    c.clip();
    full(c, first ? A : B, W, H);
    c.restore();
  }
  heart(c, W / 2, H / 2, 90 * UU(W, H) * bell(p, 0.5, 0.18), '#ff4f8b', 1, 0, 30);
}

/** Love Letter Fold: the shot folds shut like a card, a heart pops, the next shot unfolds. */
function letterFold(c, A, B, p, W, H) {
  const g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#ffd6e4');
  g.addColorStop(1, '#ff9fc0');
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  const first = p < 0.5;
  const k = first ? ease(p * 2) : 1 - ease((p - 0.5) * 2);
  const ang = k * (Math.PI / 2) * 0.98;
  if (first ? A : B) drawPlane(c, first ? A : B, { cx: W / 2, cy: H / 2, w: W * (1 - k * 0.25), h: H * (1 - k * 0.25), rotY: first ? ang : -ang, strips: 40, persp: 2 });
  const b = bell(p, 0.5, 0.2);
  heart(c, W / 2, H / 2, 160 * UU(W, H) * (0.5 + b * 0.6), '#e0245e', b, 0, 30);
}

/** Pink Petal Sweep: a gust of petals crosses the frame and carries in the next shot. */
function petalSweep(c, A, B, p, W, H, t) {
  cross(c, A, B, p, W, H, 0.35, 0.65);
  const u = UU(W, H);
  const P = pset('p4:ps', 120, (r) => [r(), r(), r(), r()]);
  for (const [a, y, s, ph] of P) {
    const x = lerp(1.3, -0.3, clamp(p * 1.4 - a * 0.4, 0, 1)) + (1 - a) * 0.05;
    if (x <= -0.29 || x >= 1.29) continue;
    const yy = y + Math.sin(p * 8 + ph * 9) * 0.06 + (x - 0.5) * 0.25;
    petal(c, x * W, yy * H, (10 + s * 18) * u, s > 0.6 ? '#ff8fb5' : '#ffd1e1', 0.95, t * 3 + ph * 9);
  }
}

/** Cupid Arrow: an arrow streaks across; the next shot follows its trail; a heart pops at the end. */
function cupid(c, A, B, p, W, H) {
  const u = UU(W, H);
  const x = lerp(-0.1, 1.15, ease(p)) * W;
  full(c, A, W, H);
  c.save();
  c.beginPath();
  c.rect(0, 0, x - 40 * u, H);
  c.clip();
  full(c, B, W, H);
  c.restore();
  const g = c.createLinearGradient(x - W * 0.5, 0, x, 0);
  g.addColorStop(0, 'rgba(255,150,195,0)');
  g.addColorStop(1, 'rgba(255,150,195,0.9)');
  c.fillStyle = g;
  c.fillRect(x - W * 0.5, H / 2 - 3 * u, W * 0.5, 6 * u);
  c.save();
  c.translate(x, H / 2);
  c.fillStyle = '#ffd36b';
  c.fillRect(-120 * u, -4 * u, 120 * u, 8 * u);
  c.beginPath();
  c.moveTo(30 * u, 0);
  c.lineTo(-6 * u, -18 * u);
  c.lineTo(-6 * u, 18 * u);
  c.closePath();
  c.fill();
  c.fillStyle = '#ff6fa8';
  for (const sy of [-1, 1]) {
    c.beginPath();
    c.moveTo(-120 * u, 0);
    c.lineTo(-150 * u, sy * 20 * u);
    c.lineTo(-100 * u, sy * 4 * u);
    c.fill();
  }
  c.restore();
  const pop = k01(p, 0.75, 0.25);
  heart(c, W / 2, H / 2, 220 * u * easeOut(pop), '#ff4f8b', Math.sin(pop * Math.PI), 0, 40 * u);
}

/** Anime Speed Burst: radial speed lines rush in, white flash, the next shot zooms out of it. */
function speedBurst(c, A, B, p, W, H, t) {
  const first = p < 0.5;
  scaled(c, first ? A : B, W, H, first ? 1 + ease(p * 2) * 0.25 : 1.25 - ease((p - 0.5) * 2) * 0.25);
  const b = bell(p, 0.5, 0.5);
  const u = UU(W, H);
  const r = rng(Math.floor(t * 20) + 3);
  const R = Math.hypot(W, H) / 2;
  c.save();
  c.fillStyle = `rgba(255,255,255,${0.9 * b})`;
  for (let i = 0; i < 90; i++) {
    const a = r() * TAU;
    const r0 = R * (0.25 + r() * 0.35) * (1.2 - b * 0.7);
    const w = (0.004 + r() * 0.01) * TAU;
    c.beginPath();
    c.moveTo(W / 2 + Math.cos(a) * r0, H / 2 + Math.sin(a) * r0);
    c.lineTo(W / 2 + Math.cos(a - w) * R * 1.2, H / 2 + Math.sin(a - w) * R * 1.2);
    c.lineTo(W / 2 + Math.cos(a + w) * R * 1.2, H / 2 + Math.sin(a + w) * R * 1.2);
    c.fill();
  }
  c.restore();
  flash(c, W, H, bell(p, 0.5, 0.1));
  void u;
}

/** Comic Impact Pow: a comic burst bangs onto the screen and shrinks away on the next shot. */
function comicPow(c, A, B, p, W, H) {
  full(c, p < 0.5 ? A : B, W, H);
  const u = UU(W, H);
  const b = p < 0.5 ? easeOut(p * 2) : 1 - ease((p - 0.5) * 2);
  if (b <= 0.01) return;
  const R = Math.hypot(W, H) * 0.62 * b;
  c.save();
  starPath(c, W / 2, H / 2, R * 0.72, R, 14, p * 2);
  c.fillStyle = '#ffde3b';
  c.fill();
  c.lineWidth = 10 * u;
  c.strokeStyle = '#111';
  c.stroke();
  c.clip();
  c.fillStyle = 'rgba(255,90,40,0.35)';
  const s = 26 * u;
  for (let y = 0; y < H; y += s) for (let x = (y / s) % 2 ? s / 2 : 0; x < W; x += s) {
    c.beginPath();
    c.arc(x, y, s * 0.2, 0, TAU);
    c.fill();
  }
  c.restore();
  scriptText(c, 'POW!', W / 2, H / 2, 210 * u * b, '#e8262d', 1, { weight: '900', font: "Impact, 'Arial Black', sans-serif", stroke: '#111' });
}

/** Manga Slash: a white slash cuts the shot; the halves slide apart onto the next one. */
function mangaSlash(c, A, B, p, W, H) {
  const u = UU(W, H);
  full(c, B, W, H);
  const k = ease(k01(p, 0.3, 0.7));
  const halves = [
    [[0, 0], [W * 0.7, 0], [W * 0.3, H], [0, H]],
    [[W * 0.7, 0], [W, 0], [W, H], [W * 0.3, H]],
  ];
  halves.forEach((pts, i) => {
    const d = i ? 1 : -1;
    c.save();
    c.translate(d * k * W * 0.7, d * k * H * 0.35);
    c.beginPath();
    pts.forEach(([x, y], j) => (j ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.closePath();
    c.clip();
    full(c, A, W, H);
    c.restore();
  });
  const draw = k01(p, 0, 0.3);
  if (draw > 0 && k < 0.6) {
    c.save();
    c.strokeStyle = '#fff';
    c.lineWidth = (18 - k * 20) * u;
    c.shadowColor = '#bfe6ff';
    c.shadowBlur = 30 * u;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(W * 0.72, -10);
    c.lineTo(lerp(W * 0.72, W * 0.28, draw), lerp(-10, H + 10, draw));
    c.stroke();
    c.restore();
  }
}

/** Energy Burst 01 / 02: a shockwave ring of energy (or lightning arcs) carries in the next shot. */
function energyBurst(o) {
  return (c, A, B, p, W, H, t) => {
    const u = UU(W, H);
    if (!o.bolts) {
      const R = ease(p) * Math.hypot(W, H) * 0.65;
      full(c, A, W, H);
      c.save();
      c.beginPath();
      c.arc(W / 2, H / 2, R, 0, TAU);
      c.clip();
      full(c, B, W, H);
      c.restore();
      c.save();
      c.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 3; i++) {
        c.beginPath();
        c.arc(W / 2, H / 2, Math.max(1, R - i * 18 * u), 0, TAU);
        c.lineWidth = (26 - i * 7) * u;
        c.strokeStyle = `rgba(${o.rgb},${(1 - p) * (0.9 - i * 0.25)})`;
        c.shadowColor = `rgb(${o.rgb})`;
        c.shadowBlur = 40 * u;
        c.stroke();
      }
      c.restore();
      glowDot(c, W / 2, H / 2, 260 * u, o.rgb, bell(p, 0.15, 0.2));
      return;
    }
    const shake = bell(p, 0.5, 0.3) * 14 * u;
    const r = rng(Math.floor(t * 16) + 11);
    c.save();
    c.translate((r() - 0.5) * shake, (r() - 0.5) * shake);
    full(c, p < 0.5 ? A : B, W, H);
    c.restore();
    flash(c, W, H, bell(p, 0.5, 0.35) * 0.35, '20,10,60');
    const b = bell(p, 0.5, 0.35);
    if (b > 0) {
      c.save();
      c.globalCompositeOperation = 'lighter';
      c.strokeStyle = `rgba(${o.rgb},${b})`;
      c.shadowColor = `rgb(${o.rgb})`;
      c.shadowBlur = 24 * u;
      c.lineWidth = 6 * u;
      for (let i = 0; i < 4; i++) bolt(c, W * (0.15 + r() * 0.7), -10, W * (0.15 + r() * 0.7), H + 10, r, 90 * u);
      c.restore();
    }
    flash(c, W, H, bell(p, 0.5, 0.08));
  };
}

/** Anime Focus Lines: concentric focus lines close in on the centre, then a flash cuts to the next shot. */
function focusLines(c, A, B, p, W, H, t) {
  full(c, p < 0.5 ? A : B, W, H);
  const u = UU(W, H);
  const b = bell(p, 0.5, 0.5);
  const R = Math.hypot(W, H) / 2;
  const r = rng(Math.floor(t * 12) + 5);
  c.save();
  c.fillStyle = `rgba(10,10,14,${0.95 * b})`;
  for (let i = 0; i < 120; i++) {
    const a = r() * TAU;
    const inner = R * (1 - b * (0.55 + r() * 0.35));
    const w = (0.003 + r() * 0.008) * TAU;
    c.beginPath();
    c.moveTo(W / 2 + Math.cos(a) * inner, H / 2 + Math.sin(a) * inner);
    c.lineTo(W / 2 + Math.cos(a - w) * R * 1.3, H / 2 + Math.sin(a - w) * R * 1.3);
    c.lineTo(W / 2 + Math.cos(a + w) * R * 1.3, H / 2 + Math.sin(a + w) * R * 1.3);
    c.fill();
  }
  c.restore();
  flash(c, W, H, bell(p, 0.5, 0.08));
  void u;
}

/** Comic Panel Split: the frame breaks into slanted comic panels that flip to the next shot one by one. */
function panelSplit(c, A, B, p, W, H) {
  const u = UU(W, H);
  c.fillStyle = '#fff';
  c.fillRect(0, 0, W, H);
  const P = [
    [[0, 0], [0.42, 0], [0.34, 1], [0, 1]],
    [[0.42, 0], [0.74, 0], [0.66, 1], [0.34, 1]],
    [[0.74, 0], [1, 0], [1, 1], [0.66, 1]],
  ];
  const gap = bell(p, 0.5, 0.5);
  P.forEach((pts, i) => {
    const k = ease(k01(p, 0.2 + i * 0.15, 0.3));
    const src = k < 0.5 ? A : B;
    const off = (k < 0.5 ? k : 1 - k) * 2 * H * 0.6 * (i % 2 ? 1 : -1);
    const s = 1 - gap * 0.06;
    c.save();
    c.translate(W / 2, H / 2);
    c.scale(s, s);
    c.translate(-W / 2, -H / 2);
    c.beginPath();
    pts.forEach(([x, y], j) => (j ? c.lineTo(x * W, y * H) : c.moveTo(x * W, y * H)));
    c.closePath();
    c.save();
    c.clip();
    c.translate(0, off);
    full(c, src, W, H);
    c.restore();
    c.lineWidth = 10 * u * gap;
    c.strokeStyle = '#111';
    if (gap > 0.02) c.stroke();
    c.restore();
  });
}

/** Super Charge: an aura glows around the shot, builds to a white-out, and the next shot appears with an afterglow. */
function superCharge(c, A, B, p, W, H, t) {
  const first = p < 0.5;
  const b = bell(p, 0.5, 0.5);
  c.save();
  c.filter = `brightness(${1 + b * 0.8}) saturate(${1 + b})`;
  full(c, first ? A : B, W, H);
  c.restore();
  const u = UU(W, H);
  c.save();
  c.globalCompositeOperation = 'lighter';
  const pulse = 0.6 + 0.4 * Math.sin(t * 30);
  vig(c, W, H, b * 0.9 * pulse, '120,170,255', 0.2);
  c.restore();
  const P = pset('p4:sc', 50, (r) => [r(), r(), r()]);
  for (const [x, s, ph] of P) {
    const y = 1 - fract(p * 2 + ph);
    glowDot(c, x * W, y * H, (6 + s * 14) * u, '170,210,255', b);
  }
  flash(c, W, H, bell(p, 0.5, 0.1));
}

/** Light leaks: warm (or pink / blue) light blooms drift across and the shots dissolve under them. */
function lightLeak(o) {
  return (c, A, B, p, W, H) => {
    cross(c, A, B, p, W, H, 0.35, 0.65);
    const b = bell(p, 0.5, 0.5);
    const R = Math.max(W, H);
    o.blobs.forEach(([x0, y0, x1, y1, r, rgb], i) => {
      leak(c, lerp(x0, x1, p) * W, lerp(y0, y1, p) * H, R * r * (0.6 + b * 0.6), rgb, b * (0.95 - i * 0.12));
    });
    flash(c, W, H, b * 0.25, o.blobs[0][5]);
  };
}

/** Cinematic Flash 01: the picture blooms to white and settles on the next shot. */
function cineFlash(c, A, B, p, W, H) {
  const b = bell(p, 0.5, 0.5);
  c.save();
  c.filter = `brightness(${1 + b * 1.4}) contrast(${1 - b * 0.3})`;
  full(c, p < 0.5 ? A : B, W, H);
  c.restore();
  flash(c, W, H, bell(p, 0.5, 0.2) ** 1.5);
}

/** Flashbulb Pop: several camera flashes pop around the frame; the cut happens on the brightest one. */
function flashbulb(c, A, B, p, W, H) {
  full(c, p < 0.5 ? A : B, W, H);
  const u = UU(W, H);
  [[0.25, 0.3, 0.2], [0.75, 0.4, 0.38], [0.45, 0.65, 0.5], [0.7, 0.7, 0.66]].forEach(([x, y, at]) => {
    const k = bell(p, at, 0.08);
    if (k <= 0) return;
    glowDot(c, x * W, y * H, 300 * u * k, '255,255,255', k);
    c.save();
    c.globalAlpha = k;
    c.fillStyle = '#fff';
    starPath(c, x * W, y * H, 6 * u, 120 * u * k, 4, 0.3);
    c.fill();
    c.restore();
  });
  flash(c, W, H, bell(p, 0.5, 0.06) * 0.9);
}

/** Lens Flare Wipe: a bright anamorphic flare travels across, revealing the next shot behind it. */
function flareWipe(c, A, B, p, W, H) {
  const u = UU(W, H);
  const x = lerp(-0.1, 1.1, ease(p)) * W;
  full(c, A, W, H);
  c.save();
  const g = c.createLinearGradient(x - W * 0.08, 0, x + W * 0.08, 0);
  c.beginPath();
  c.rect(0, 0, x, H);
  c.clip();
  full(c, B, W, H);
  c.restore();
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.5, 'rgba(255,250,235,0.85)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g;
  c.fillRect(x - W * 0.08, 0, W * 0.16, H);
  c.save();
  c.globalCompositeOperation = 'lighter';
  const s = c.createLinearGradient(0, 0, W, 0);
  s.addColorStop(0, 'rgba(90,160,255,0)');
  s.addColorStop(clamp(x / W, 0.01, 0.99), 'rgba(140,200,255,0.8)');
  s.addColorStop(1, 'rgba(90,160,255,0)');
  c.fillStyle = s;
  c.fillRect(0, H * 0.48, W, 6 * u);
  glowDot(c, x, H * 0.5, 180 * u, '255,240,200', 0.9);
  [0.3, 0.55, 0.8].forEach((k, i) => glowDot(c, W - x * k, H * (0.5 + (k - 0.5) * 0.4), (30 + i * 20) * u, i === 1 ? '120,255,200' : '255,160,90', 0.35));
  c.restore();
}

/** Film Burn Light 02: orange burns flare from the edges of the film and cut to the next shot. */
function filmBurn2(c, A, B, p, W, H, t) {
  full(c, p < 0.5 ? A : B, W, H);
  const b = bell(p, 0.5, 0.5);
  const R = Math.max(W, H);
  const r = rng(Math.floor(t * 8) + 2);
  for (let i = 0; i < 5; i++) leak(c, (r() > 0.5 ? 1 : 0) * W + (r() - 0.5) * W * 0.3, r() * H, R * (0.3 + r() * 0.4) * b, i % 2 ? '255,120,30' : '255,200,80', b);
  flash(c, W, H, bell(p, 0.5, 0.12) * 0.85, '255,220,160');
}

/** Golden Light Sweep: a golden beam sweeps diagonally, the next shot behind it. */
function goldSweep(c, A, B, p, W, H) {
  const D = Math.hypot(W, H);
  const pos = lerp(-0.3, 1.3, ease(p)) * D;
  full(c, A, W, H);
  c.save();
  c.translate(0, 0);
  c.rotate(-0.5);
  c.beginPath();
  c.rect(-D, -D, pos + D * 0.3, D * 3);
  c.rotate(0.5);
  c.clip();
  full(c, B, W, H);
  c.restore();
  c.save();
  c.globalCompositeOperation = 'screen';
  c.rotate(-0.5);
  const g = c.createLinearGradient(pos - D * 0.18 - D * 0.3, 0, pos + D * 0.18 - D * 0.3, 0);
  g.addColorStop(0, 'rgba(255,190,80,0)');
  g.addColorStop(0.5, 'rgba(255,214,120,0.9)');
  g.addColorStop(1, 'rgba(255,190,80,0)');
  c.fillStyle = g;
  c.fillRect(-D, -D, D * 3, D * 3);
  c.restore();
}

/** Cinematic Bars Flash: letterbox bars close to black, a light line flashes, then they open on the next shot. */
function barsFlash(c, A, B, p, W, H) {
  full(c, p < 0.5 ? A : B, W, H);
  const k = p < 0.5 ? ease(p * 2) : 1 - ease((p - 0.5) * 2);
  const h = (H / 2) * k;
  c.fillStyle = '#000';
  c.fillRect(0, 0, W, h);
  c.fillRect(0, H - h, W, h);
  const b = bell(p, 0.5, 0.12);
  if (b > 0) {
    c.save();
    c.globalCompositeOperation = 'lighter';
    const g = c.createLinearGradient(0, H / 2 - 30, 0, H / 2 + 30);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.5, `rgba(255,255,255,${b})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, H / 2 - 30, W, 60);
    c.restore();
  }
}

export const TRANSITIONS4 = {
  'heart-burst-reveal': heartBurst,
  'heart-wipe-rain': heartRain,
  'valentine-hearts-01': valentine1,
  'valentine-hearts-02': valentine2,
  'romantic-transition-01': romantic1,
  'romantic-transition-02': romantic2,
  'love-letter-fold': letterFold,
  'pink-petal-sweep': petalSweep,
  'cupid-arrow': cupid,
  'anime-speed-burst': speedBurst,
  'comic-impact-pow': comicPow,
  'manga-slash': mangaSlash,
  'energy-burst-01': energyBurst({ rgb: '120,200,255' }),
  'energy-burst-02': energyBurst({ rgb: '190,140,255', bolts: true }),
  'anime-focus-lines': focusLines,
  'comic-panel-split': panelSplit,
  'super-charge': superCharge,
  'light-leak-01': lightLeak({ blobs: [[-0.1, 0.2, 0.9, 0.4, 0.6, '255,150,60'], [1.1, 0.8, 0.3, 0.6, 0.5, '255,210,120']] }),
  'light-leak-02': lightLeak({ blobs: [[0.2, -0.1, 0.7, 0.9, 0.6, '255,120,170'], [0.9, 1.1, 0.2, 0.3, 0.45, '255,190,140']] }),
  'light-leak-03': lightLeak({ blobs: [[1.1, 0.3, 0.1, 0.6, 0.6, '110,170,255'], [-0.1, 0.9, 0.8, 0.2, 0.45, '190,140,255']] }),
  'cinematic-flash-01': cineFlash,
  'flashbulb-pop': flashbulb,
  'lens-flare-wipe': flareWipe,
  'film-burn-light-02': filmBurn2,
  'golden-light-sweep': goldSweep,
  'cinematic-bars-flash': barsFlash,
};
Object.assign(FX_TRANSITIONS, TRANSITIONS4);

/* ================================================================== */
/* FRAMES & OVERLAYS — compose(l, F, W, H, t)                           */
/* ================================================================== */
const base = (l, F, W, H) => l.drawImage(F, 0, 0, W, H);
const U = (W, H) => Math.min(W, H) / 1080;
function floatHearts(l, W, H, t, key, n, cols, a = 0.85, size = 1) {
  const u = U(W, H);
  const P = pset(`p4f:${key}`, n, (r) => [r(), r(), r(), r()]);
  for (const [x, sp, s, ph] of P) {
    const y = 1.1 - fract(t * (0.08 + sp * 0.1) + ph) * 1.3;
    heart(l, x * W + Math.sin(t * 1.5 + ph * 9) * 24 * u, y * H, (18 + s * 34) * u * size, cols[Math.floor(ph * cols.length)], a * smooth(-0.2, 0.1, y), Math.sin(t + ph * 9) * 0.3, 10 * u);
  }
}
function fallPetals(l, W, H, t, key, n, cols) {
  const u = U(W, H);
  const P = pset(`p4p:${key}`, n, (r) => [r(), r(), r(), r()]);
  for (const [x, sp, s, ph] of P) {
    const y = fract(t * (0.06 + sp * 0.08) + ph) * 1.2 - 0.1;
    petal(l, (x + Math.sin(t * 0.8 + ph * 9) * 0.03) * W, y * H, (8 + s * 12) * u, cols[Math.floor(ph * cols.length)], 0.9, t * 1.5 + ph * 9);
  }
}
function snow(l, W, H, t, n = 90) {
  const u = U(W, H);
  const P = pset('p4:snow', n, (r) => [r(), r(), r(), r()]);
  for (const [x, sp, s, ph] of P) {
    const y = fract(t * (0.05 + sp * 0.07) + ph) * 1.1 - 0.05;
    glowDot(l, (x + Math.sin(t + ph * 9) * 0.02) * W, y * H, (3 + s * 7) * u, '255,255,255', 0.9);
  }
}
function twinkles(l, W, H, t, key, n, rgb, zone = null) {
  const u = U(W, H);
  const P = pset(`p4t:${key}`, n, (r) => [r(), r(), r(), r()]);
  for (const [x, y, s, ph] of P) {
    if (zone && !zone(x, y)) continue;
    const tw = (Math.sin(t * (2 + s * 3) + ph * 20) + 1) / 2;
    sparkle(l, x * W, y * H, (8 + s * 14) * u, tw, rgb);
  }
}
const edgeZone = (m) => (x, y) => x < m || x > 1 - m || y < m || y > 1 - m;
function cornerOrnament(l, x, y, s, sx, sy, col, lw) {
  l.save();
  l.translate(x, y);
  l.scale(sx, sy);
  l.strokeStyle = col;
  l.lineWidth = lw;
  l.lineCap = 'round';
  l.beginPath();
  l.moveTo(0, s);
  l.lineTo(0, 0);
  l.lineTo(s, 0);
  l.moveTo(s * 0.18, s * 0.75);
  l.bezierCurveTo(s * 0.18, s * 0.3, s * 0.3, s * 0.18, s * 0.75, s * 0.18);
  l.moveTo(s * 0.32, s * 0.32);
  l.arc(s * 0.32, s * 0.32, s * 0.08, 0, TAU);
  l.stroke();
  l.restore();
}
function insetBorder(l, W, H, m, col, lw, r = 0) {
  l.save();
  l.strokeStyle = col;
  l.lineWidth = lw;
  l.beginPath();
  l.roundRect(m, m, W - m * 2, H - m * 2, r);
  l.stroke();
  l.restore();
}
function picIn(l, F, x, y, w, h, r = 0, opts) {
  l.save();
  l.beginPath();
  l.roundRect(x, y, w, h, r);
  l.clip();
  drawCover(l, F, x, y, w, h, opts);
  l.restore();
}
function grad(l, W, H, a, b, vertical = true) {
  const g = vertical ? l.createLinearGradient(0, 0, 0, H) : l.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, a);
  g.addColorStop(1, b);
  l.fillStyle = g;
  l.fillRect(0, 0, W, H);
}

/** Romantic Frame 01–06. */
function romantic(v) {
  return (l, F, W, H, t) => {
    const u = U(W, H);
    if (v === 2) {
      // the shot inside a big heart on a soft pink, blurred background
      l.drawImage(blurred(F, W, H, 16, 'e:bg'), 0, 0, W, H);
      flash(l, W, H, 0.45, '255,170,200');
      const s = H * 1.05 * (1 + Math.sin(t * 2) * 0.015);
      l.save();
      l.shadowColor = 'rgba(255,80,140,0.6)';
      l.shadowBlur = 40 * u;
      l.beginPath();
      heartPath(l, W / 2, H * 0.52, s);
      l.fillStyle = '#fff';
      l.fill();
      l.restore();
      l.save();
      l.beginPath();
      heartPath(l, W / 2, H * 0.52, s * 0.94);
      l.clip();
      base(l, F, W, H);
      l.restore();
      floatHearts(l, W, H, t, 'r2', 14, ['#ff4f8b', '#ffffff'], 0.8, 0.8);
      return;
    }
    base(l, F, W, H);
    if (v === 1) {
      vig(l, W, H, 0.55, '255,110,160', 0.3);
      floatHearts(l, W, H, t, 'r1', 22, ['#ff4f8b', '#ff9cc0', '#ffffff']);
      for (const [x, y] of [[0.08, 0.12], [0.92, 0.88]]) for (let i = 0; i < 4; i++) heart(l, x * W + (i - 1.5) * 34 * u * (x < 0.5 ? 1 : -1), y * H + (i % 2) * 30 * u, (40 - i * 6) * u, i % 2 ? '#ffffff' : '#ff4f8b', 0.95, (i - 1.5) * 0.2, 12 * u);
    } else if (v === 3) {
      // lace border
      const r = 22 * u;
      l.fillStyle = 'rgba(255,255,255,0.92)';
      for (let x = 0; x < W + r; x += r * 1.6) {
        for (const y of [0, H]) {
          l.beginPath();
          l.arc(x, y, r, 0, TAU);
          l.fill();
        }
      }
      for (let y = 0; y < H + r; y += r * 1.6) {
        for (const x of [0, W]) {
          l.beginPath();
          l.arc(x, y, r, 0, TAU);
          l.fill();
        }
      }
      insetBorder(l, W, H, r * 1.6, 'rgba(255,255,255,0.9)', 3 * u);
      twinkles(l, W, H, t, 'r3', 30, '255,220,235', edgeZone(0.12));
    } else if (v === 4) {
      vig(l, W, H, 0.35, '60,20,30');
      insetBorder(l, W, H, 26 * u, '#e7b08f', 6 * u, 8 * u);
      insetBorder(l, W, H, 40 * u, 'rgba(231,176,143,0.7)', 2 * u, 6 * u);
      fallPetals(l, W, H, t, 'r4', 30, ['#e0245e', '#ff6f91', '#b3123f']);
    } else if (v === 5) {
      vig(l, W, H, 0.4, '255,120,170');
      const P = pset('p4:r5', 26, (r) => [r(), r(), r(), r()]);
      for (const [x, y, s, ph] of P) {
        if (!edgeZone(0.22)(x, y)) continue;
        const tw = 0.5 + 0.5 * Math.sin(t * 1.5 + ph * 9);
        heart(l, x * W, y * H, (40 + s * 60) * u, 'rgba(255,190,215,0.9)', 0.3 + tw * 0.4, 0, 40 * u);
      }
    } else if (v === 6) {
      for (const y of [0, H - 70 * u]) {
        l.fillStyle = 'rgba(20,6,12,0.85)';
        l.fillRect(0, y, W, 70 * u);
        for (let x = -fract(t * 0.2) * 80 * u; x < W + 80 * u; x += 80 * u) heart(l, x, y + 35 * u, 30 * u, '#ff4f8b', 0.95);
      }
      scriptText(l, 'With Love', W / 2, H * 0.82, 90 * u, '#fff', easeOut(k01(t, 0.3, 0.8)), { glow: '#ff4f8b' });
    }
  };
}

/** Polaroid Frame 01–03. */
function polaroidFrame(v) {
  return (l, F, W, H, t) => {
    const u = U(W, H);
    if (v === 1) grad(l, W, H, '#c9a57a', '#9c7a52');
    else if (v === 2) grad(l, W, H, '#ffe7ef', '#dde9ff');
    else grad(l, W, H, '#1f2230', '#0c0d14');
    const w = H * 0.62;
    const h = w * 1.2;
    const k = easeOut(k01(t, 0, 0.7));
    const swing = v === 2 ? Math.sin(t * 1.6) * 0.08 : 0;
    const drawCard = (dx, dy, rot, i) => {
      l.save();
      l.translate(W / 2 + dx, (v === 2 ? H * 0.12 : H / 2) + dy);
      l.rotate(rot);
      if (v === 2) l.translate(0, h / 2 + 30 * u);
      l.shadowColor = 'rgba(0,0,0,0.4)';
      l.shadowBlur = 30 * u;
      l.shadowOffsetY = 10 * u;
      l.fillStyle = '#fbfaf7';
      l.fillRect(-w / 2, -h / 2, w, h);
      l.shadowColor = 'transparent';
      const m = w * 0.06;
      picIn(l, F, -w / 2 + m, -h / 2 + m, w - m * 2, w - m * 2, 0, { zoom: 1 + i * 0.15 });
      if (i === 0) scriptText(l, v === 3 ? 'Best Day Ever' : 'Memories', 0, h / 2 - (h - w) / 2 + m * 0.2, 46 * u, '#333', 1, { font: "'Segoe Script', 'Brush Script MT', cursive", weight: '400' });
      l.restore();
    };
    if (v === 3) {
      drawCard(-W * 0.05, H * 0.02, -0.12, 2);
      drawCard(W * 0.05, -H * 0.01, 0.1, 1);
    }
    l.save();
    l.globalAlpha = k;
    drawCard(0, (1 - k) * H * 0.2, v === 1 ? -0.05 : v === 3 ? -0.02 : swing, 0);
    l.restore();
    if (v === 1) {
      // tape
      l.save();
      l.translate(W / 2, H / 2 - h / 2);
      l.rotate(-0.08);
      l.fillStyle = 'rgba(255,250,220,0.7)';
      l.fillRect(-60 * u, -18 * u, 120 * u, 36 * u);
      l.restore();
    }
    if (v === 2) {
      l.strokeStyle = '#7a5a3a';
      l.lineWidth = 3 * u;
      l.beginPath();
      l.moveTo(0, H * 0.1);
      l.quadraticCurveTo(W / 2, H * 0.16, W, H * 0.1);
      l.stroke();
      l.fillStyle = '#c58b4e';
      l.fillRect(W / 2 - 10 * u, H * 0.1, 20 * u, 46 * u);
    }
  };
}

/** Social Media Overlay 01 (post with likes) / 02 (live stream). */
function socialOverlay(v) {
  return (l, F, W, H, t) => {
    base(l, F, W, H);
    const u = U(W, H);
    l.save();
    l.font = `600 ${28 * u}px Inter, Arial, sans-serif`;
    l.textBaseline = 'middle';
    if (v === 1) {
      // story progress bars
      for (let i = 0; i < 3; i++) {
        const x = 30 * u + i * ((W - 60 * u) / 3);
        const w = (W - 60 * u) / 3 - 10 * u;
        l.fillStyle = 'rgba(255,255,255,0.4)';
        l.fillRect(x, 24 * u, w, 6 * u);
        l.fillStyle = '#fff';
        l.fillRect(x, 24 * u, w * (i === 0 ? 1 : i === 1 ? fract(t / 5) : 0), 6 * u);
      }
      l.fillStyle = '#fff';
      l.beginPath();
      l.arc(70 * u, 80 * u, 30 * u, 0, TAU);
      l.fill();
      l.fillText('your.channel', 115 * u, 80 * u);
      // action column
      const icons = [['♥', '12.4K'], ['💬', '842'], ['➤', 'Share']];
      icons.forEach(([ic, lab], i) => {
        const y = H * 0.48 + i * 110 * u;
        l.textAlign = 'center';
        l.font = `700 ${56 * u}px Inter, Arial, sans-serif`;
        l.fillStyle = i === 0 ? '#ff3d6e' : '#fff';
        l.shadowColor = 'rgba(0,0,0,0.5)';
        l.shadowBlur = 8 * u;
        l.fillText(ic, W - 70 * u, y);
        l.font = `600 ${24 * u}px Inter, Arial, sans-serif`;
        l.fillStyle = '#fff';
        l.fillText(lab, W - 70 * u, y + 45 * u);
      });
      l.restore();
      // rising hearts by the like button
      const P = pset('p4:sm1', 16, (r) => [r(), r(), r()]);
      for (const [d, s, ph] of P) {
        const k = fract(t * 0.5 + ph);
        heart(l, W - 70 * u + Math.sin(k * 8 + ph * 9) * 30 * u, H * 0.48 - k * H * 0.4, (20 + s * 20) * u, s > 0.5 ? '#ff3d6e' : '#ff9cc0', 1 - k);
        void d;
      }
      return;
    }
    // live
    l.fillStyle = '#ff2d55';
    l.beginPath();
    l.roundRect(30 * u, 30 * u, 100 * u, 44 * u, 8 * u);
    l.fill();
    l.fillStyle = '#fff';
    l.textAlign = 'center';
    l.fillText('LIVE', 80 * u, 53 * u);
    l.fillStyle = 'rgba(0,0,0,0.5)';
    l.beginPath();
    l.roundRect(140 * u, 30 * u, 130 * u, 44 * u, 8 * u);
    l.fill();
    l.fillStyle = '#fff';
    l.fillText(`👁 ${(2.1 + Math.floor(t * 3) * 0.1).toFixed(1)}K`, 205 * u, 53 * u);
    const msgs = ['wow 😍', 'so cool!', 'hello from Chennai 👋', 'amazing shot', '🔥🔥🔥', 'love this', 'where is this?'];
    const step = 1.1;
    const n = Math.floor(t / step);
    l.textAlign = 'left';
    for (let i = 0; i < 4; i++) {
      const idx = n - i;
      if (idx < 0) continue;
      const k = i === 0 ? easeOut(k01(t - n * step, 0, 0.3)) : 1;
      const y = H - 90 * u - i * 62 * u - (1 - k) * -30 * u;
      const txt = msgs[idx % msgs.length];
      l.font = `600 ${26 * u}px Inter, Arial, sans-serif`;
      const tw = l.measureText(txt).width;
      l.globalAlpha = k * (1 - i * 0.2);
      l.fillStyle = 'rgba(0,0,0,0.45)';
      l.beginPath();
      l.roundRect(30 * u, y - 24 * u, tw + 40 * u, 48 * u, 24 * u);
      l.fill();
      l.fillStyle = '#fff';
      l.fillText(txt, 50 * u, y);
    }
    l.restore();
    floatHearts(l, W, H, t, 'sm2', 8, ['#ff3d6e', '#ffd23f', '#3ddcff'], 0.9, 0.8);
  };
}

/** Retro Vlog Overlay: camcorder viewfinder — REC, timecode, battery, date stamp. */
function retroVlog(l, F, W, H, t) {
  l.save();
  l.filter = 'saturate(0.85) contrast(1.05)';
  base(l, F, W, H);
  l.restore();
  const u = U(W, H);
  grainOver(l, W, H, t, 0.12);
  const m = 50 * u;
  const s = 70 * u;
  l.save();
  l.strokeStyle = '#fff';
  l.lineWidth = 4 * u;
  for (const [x, y, sx, sy] of [[m, m, 1, 1], [W - m, m, -1, 1], [W - m, H - m, -1, -1], [m, H - m, 1, -1]]) {
    l.beginPath();
    l.moveTo(x, y + sy * s);
    l.lineTo(x, y);
    l.lineTo(x + sx * s, y);
    l.stroke();
  }
  l.beginPath();
  l.moveTo(W / 2 - 20 * u, H / 2);
  l.lineTo(W / 2 + 20 * u, H / 2);
  l.moveTo(W / 2, H / 2 - 20 * u);
  l.lineTo(W / 2, H / 2 + 20 * u);
  l.stroke();
  l.font = `600 ${34 * u}px 'JetBrains Mono', Consolas, monospace`;
  l.textBaseline = 'middle';
  l.fillStyle = '#fff';
  l.shadowColor = 'rgba(0,0,0,0.6)';
  l.shadowBlur = 6 * u;
  if (Math.floor(t * 1.5) % 2 === 0) {
    l.fillStyle = '#ff2d2d';
    l.beginPath();
    l.arc(m + 40 * u, m + 50 * u, 12 * u, 0, TAU);
    l.fill();
  }
  l.fillStyle = '#fff';
  l.fillText('REC', m + 62 * u, m + 50 * u);
  const sec = Math.floor(t);
  l.textAlign = 'right';
  l.fillText(`00:${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}:${String(Math.floor(fract(t) * 24)).padStart(2, '0')}`, W - m - 20 * u, m + 50 * u);
  l.strokeRect(W - m - 90 * u, H - m - 70 * u, 60 * u, 28 * u);
  l.fillRect(W - m - 86 * u, H - m - 66 * u, 40 * u, 20 * u);
  l.fillRect(W - m - 30 * u, H - m - 62 * u, 6 * u, 12 * u);
  l.textAlign = 'left';
  l.fillStyle = '#ffb347';
  l.fillText('JUL 14 2026', m + 20 * u, H - m - 56 * u);
  l.restore();
}

/** Retro Record Overlay: VHS playback — PLAY, tracking band, colour bleed. */
function retroRecord(l, F, W, H, t) {
  const u = U(W, H);
  base(l, F, W, H);
  l.save();
  l.globalAlpha = 0.35;
  l.globalCompositeOperation = 'screen';
  l.filter = 'hue-rotate(-40deg) saturate(2)';
  l.drawImage(F, 6 * u, 0, W, H);
  l.restore();
  const band = fract(t * 0.18) * H * 1.3 - H * 0.15;
  const r = rng(Math.floor(t * 30) + 1);
  for (let y = band; y < band + 60 * u; y += 4 * u) {
    const off = (r() - 0.5) * 40 * u;
    l.drawImage(F, 0, y, W, 4 * u, off, y, W, 4 * u);
  }
  l.fillStyle = 'rgba(255,255,255,0.12)';
  l.fillRect(0, band, W, 4 * u);
  l.save();
  l.globalAlpha = 0.12;
  l.fillStyle = '#000';
  for (let y = 0; y < H; y += 4 * u) l.fillRect(0, y, W, 2 * u);
  l.restore();
  grainOver(l, W, H, t, 0.15);
  l.save();
  l.font = `700 ${46 * u}px 'VCR OSD Mono', 'JetBrains Mono', Consolas, monospace`;
  l.fillStyle = '#fff';
  l.shadowColor = '#3ddcff';
  l.shadowBlur = 4 * u;
  l.textBaseline = 'top';
  l.fillText('PLAY ▶', 60 * u, 50 * u);
  l.textAlign = 'right';
  l.fillText('SP', W - 60 * u, 50 * u);
  l.textBaseline = 'bottom';
  l.textAlign = 'left';
  l.fillText('AM 9:41', 60 * u, H - 50 * u);
  l.textAlign = 'right';
  l.fillText('SEP. 12 1996', W - 60 * u, H - 50 * u);
  l.restore();
}

/** Wedding Frame 01 (gold ornaments + petals) / 02 (floral arch + script). */
function wedding(v) {
  return (l, F, W, H, t) => {
    const u = U(W, H);
    base(l, F, W, H);
    vig(l, W, H, 0.35, '255,245,230');
    if (v === 1) {
      insetBorder(l, W, H, 30 * u, '#d8b46a', 3 * u);
      const s = 140 * u;
      cornerOrnament(l, 44 * u, 44 * u, s, 1, 1, '#d8b46a', 4 * u);
      cornerOrnament(l, W - 44 * u, 44 * u, s, -1, 1, '#d8b46a', 4 * u);
      cornerOrnament(l, W - 44 * u, H - 44 * u, s, -1, -1, '#d8b46a', 4 * u);
      cornerOrnament(l, 44 * u, H - 44 * u, s, 1, -1, '#d8b46a', 4 * u);
      fallPetals(l, W, H, t, 'w1', 24, ['#ffffff', '#ffe1ea', '#f8c8d4']);
      twinkles(l, W, H, t, 'w1', 14, '255,230,170', edgeZone(0.15));
      return;
    }
    const cols = ['#ffffff', '#ffd1dc', '#f7b6c8', '#fff1c9'];
    for (let i = 0; i <= 26; i++) {
      const a = Math.PI + (i / 26) * Math.PI;
      const x = W / 2 + Math.cos(a) * W * 0.47;
      const y = H * 0.62 + Math.sin(a) * H * 0.62;
      flower(l, x, y, (34 + (i % 3) * 10) * u, cols[i % 4], 1, i + t * 0.2);
      l.fillStyle = '#7fa66a';
      l.beginPath();
      l.ellipse(x + 26 * u, y + 10 * u, 18 * u, 8 * u, i, 0, TAU);
      l.fill();
    }
    scriptText(l, 'Happily Ever After', W / 2, H * 0.86, 84 * u, '#fff', easeOut(k01(t, 0.4, 1)), { glow: 'rgba(0,0,0,0.5)' });
  };
}

/** Christmas Frame 01 (string lights + snow) / 02 (pine garland + baubles). */
function christmas(v) {
  return (l, F, W, H, t) => {
    const u = U(W, H);
    base(l, F, W, H);
    if (v === 1) {
      vig(l, W, H, 0.4, '10,20,40');
      const cols = ['255,80,80', '255,210,80', '90,220,120', '90,170,255'];
      for (let row = 0; row < 2; row++) {
        const y0 = row ? H - 40 * u : 40 * u;
        l.strokeStyle = '#1d3a1d';
        l.lineWidth = 3 * u;
        l.beginPath();
        for (let x = 0; x <= W; x += 10) l.lineTo(x, y0 + (row ? -1 : 1) * Math.abs(Math.sin((x / W) * Math.PI * 4)) * 30 * u);
        l.stroke();
        for (let i = 0; i < 16; i++) {
          const x = ((i + 0.5) / 16) * W;
          const y = y0 + (row ? -1 : 1) * Math.abs(Math.sin((x / W) * Math.PI * 4)) * 30 * u + (row ? -1 : 1) * 14 * u;
          const on = 0.5 + 0.5 * Math.sin(t * 4 + i * 1.3 + row);
          const c = cols[(i + row) % 4];
          glowDot(l, x, y, 34 * u, c, 0.5 * on + 0.2);
          l.fillStyle = `rgb(${c})`;
          l.beginPath();
          l.ellipse(x, y, 8 * u, 12 * u, 0, 0, TAU);
          l.fill();
        }
      }
      snow(l, W, H, t, 80);
      return;
    }
    const needles = (x, y, s, rot) => {
      l.save();
      l.translate(x, y);
      l.rotate(rot);
      l.strokeStyle = '#1f5a2a';
      l.lineWidth = 4 * u;
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * TAU;
        l.beginPath();
        l.moveTo(0, 0);
        l.lineTo(Math.cos(a) * s, Math.sin(a) * s);
        l.stroke();
      }
      l.restore();
    };
    for (const [cx, cy] of [[0, 0], [W, 0], [0, H], [W, H]])
      for (let i = 0; i < 9; i++) needles(cx + (cx ? -1 : 1) * (i % 3) * 60 * u, cy + (cy ? -1 : 1) * Math.floor(i / 3) * 60 * u, 60 * u, i);
    for (const [x, y, c] of [[110, 120, '#d61f3a'], [W / u - 120, 130, '#ffd23f'], [130, H / u - 120, '#ffd23f'], [W / u - 110, H / u - 120, '#d61f3a']]) {
      const sw = Math.sin(t * 2 + x) * 0.1;
      l.save();
      l.translate(x * u, y * u);
      l.rotate(sw);
      const g = l.createRadialGradient(-10 * u, -10 * u, 2 * u, 0, 0, 34 * u);
      g.addColorStop(0, '#fff');
      g.addColorStop(0.2, c);
      g.addColorStop(1, '#3a0a10');
      l.fillStyle = g;
      l.beginPath();
      l.arc(0, 0, 34 * u, 0, TAU);
      l.fill();
      l.restore();
    }
    vig(l, W, H, 0.5, '230,240,255', 0.45);
    snow(l, W, H, t, 50);
  };
}

/** Colorful Frame 01: a thick rainbow border with running colour. */
function colorful(l, F, W, H, t) {
  const u = U(W, H);
  base(l, F, W, H);
  const m = 34 * u;
  const cols = ['#ff3b30', '#ff9500', '#ffcc00', '#34c759', '#00c7ff', '#5856d6', '#ff2d92'];
  l.save();
  l.lineWidth = m;
  l.setLineDash([60 * u, 0]);
  const per = 2 * (W + H);
  const seg = 70 * u;
  const off = (t * 160 * u) % (seg * cols.length);
  cols.forEach((c, i) => {
    l.strokeStyle = c;
    l.setLineDash([seg, seg * (cols.length - 1)]);
    l.lineDashOffset = -off - i * seg;
    l.strokeRect(m / 2, m / 2, W - m, H - m);
  });
  l.restore();
  twinkles(l, W, H, t, 'col', 18, '255,255,255', edgeZone(0.06));
  void per;
}

/** Elegant Frame 01: thin double gold rule, diamond corners, a shimmer sweep. */
function elegant(l, F, W, H, t) {
  const u = U(W, H);
  base(l, F, W, H);
  vig(l, W, H, 0.45);
  insetBorder(l, W, H, 36 * u, '#e6c98a', 2.5 * u);
  insetBorder(l, W, H, 48 * u, 'rgba(230,201,138,0.6)', 1.2 * u);
  for (const [x, y] of [[36, 36], [W / u - 36, 36], [36, H / u - 36], [W / u - 36, H / u - 36]]) {
    l.save();
    l.translate(x * u, y * u);
    l.rotate(Math.PI / 4);
    l.fillStyle = '#e6c98a';
    l.fillRect(-9 * u, -9 * u, 18 * u, 18 * u);
    l.restore();
  }
  const k = fract(t * 0.25);
  l.save();
  l.globalCompositeOperation = 'screen';
  const x = lerp(-0.3, 1.3, k) * W;
  const g = l.createLinearGradient(x - W * 0.15, 0, x + W * 0.15, H * 0.3);
  g.addColorStop(0, 'rgba(255,230,180,0)');
  g.addColorStop(0.5, 'rgba(255,230,180,0.25)');
  g.addColorStop(1, 'rgba(255,230,180,0)');
  l.fillStyle = g;
  l.fillRect(0, 0, W, H);
  l.restore();
}

/** Luxury Frame 01: black frame with gold art-deco fans and drifting gold dust. */
function luxury(l, F, W, H, t) {
  const u = U(W, H);
  l.fillStyle = '#0b0a08';
  l.fillRect(0, 0, W, H);
  const m = 60 * u;
  picIn(l, F, m, m, W - m * 2, H - m * 2);
  insetBorder(l, W, H, m - 8 * u, '#d4af37', 4 * u);
  insetBorder(l, W, H, m - 20 * u, 'rgba(212,175,55,0.6)', 1.5 * u);
  for (const [x, y, a0] of [[m, m, 0], [W - m, m, Math.PI / 2], [W - m, H - m, Math.PI], [m, H - m, -Math.PI / 2]]) {
    l.save();
    l.translate(x, y);
    l.rotate(a0);
    l.strokeStyle = '#d4af37';
    l.lineWidth = 2.5 * u;
    for (let i = 1; i <= 4; i++) {
      l.beginPath();
      l.arc(0, 0, i * 22 * u, 0, Math.PI / 2);
      l.stroke();
    }
    for (let i = 0; i <= 6; i++) {
      const a = (i / 6) * (Math.PI / 2);
      l.beginPath();
      l.moveTo(0, 0);
      l.lineTo(Math.cos(a) * 88 * u, Math.sin(a) * 88 * u);
      l.stroke();
    }
    l.restore();
  }
  const P = pset('p4:lux', 50, (r) => [r(), r(), r(), r()]);
  for (const [x, sp, s, ph] of P) {
    const y = 1 - fract(t * (0.03 + sp * 0.05) + ph);
    glowDot(l, x * W, y * H, (3 + s * 6) * u, '255,215,120', 0.5 + 0.5 * Math.sin(t * 3 + ph * 9));
  }
}

/** Valentine Frame 01: the shot in a heart on a red patterned card with a script greeting. */
function valentineFrame(l, F, W, H, t) {
  const u = U(W, H);
  grad(l, W, H, '#d61f3a', '#8c0d22');
  for (let y = 0; y < H + 60 * u; y += 80 * u) for (let x = (y / (80 * u)) % 2 ? 40 * u : 0; x < W + 60 * u; x += 80 * u) heart(l, x, y, 22 * u, 'rgba(255,255,255,0.12)');
  const s = H * 0.95 * (1 + Math.sin(t * 2.4) * 0.012);
  l.save();
  l.shadowColor = 'rgba(0,0,0,0.4)';
  l.shadowBlur = 30 * u;
  l.beginPath();
  heartPath(l, W / 2, H * 0.48, s);
  l.fillStyle = '#fff';
  l.fill();
  l.restore();
  l.save();
  l.beginPath();
  heartPath(l, W / 2, H * 0.48, s * 0.93);
  l.clip();
  base(l, F, W, H);
  l.restore();
  scriptText(l, "Happy Valentine's Day", W / 2, H * 0.9, 64 * u, '#fff', easeOut(k01(t, 0.3, 0.8)), { glow: 'rgba(0,0,0,0.5)' });
}

/** Photo Memory Frame: warm sepia print with photo corners, dust and a handwritten note. */
function photoMemory(l, F, W, H, t) {
  const u = U(W, H);
  grad(l, W, H, '#efe3cc', '#d9c6a3');
  const m = 70 * u;
  l.save();
  l.filter = 'sepia(0.55) contrast(1.05) saturate(0.9)';
  picIn(l, F, m, m, W - m * 2, H - m * 2.6);
  l.restore();
  l.fillStyle = '#2a1d12';
  for (const [x, y, sx, sy] of [[m, m, 1, 1], [W - m, m, -1, 1], [W - m, H - m * 1.6, -1, -1], [m, H - m * 1.6, 1, -1]]) {
    l.beginPath();
    l.moveTo(x - sx * 6 * u, y - sy * 6 * u);
    l.lineTo(x + sx * 60 * u, y - sy * 6 * u);
    l.lineTo(x - sx * 6 * u, y + sy * 60 * u);
    l.closePath();
    l.fill();
  }
  scriptText(l, 'Sweet Memories', W / 2, H - m * 0.85, 60 * u, '#4a3220', 1, { font: "'Segoe Script', 'Brush Script MT', cursive", weight: '400' });
  vig(l, W, H, 0.35, '80,50,20');
  grainOver(l, W, H, t, 0.1);
}

/** Modern Frame 01: offset colour block, thin lines and a label. */
function modern(l, F, W, H, t) {
  const u = U(W, H);
  l.fillStyle = '#f4f4f2';
  l.fillRect(0, 0, W, H);
  const k = ease(k01(t, 0, 0.8));
  l.fillStyle = '#ff6a3d';
  l.fillRect(W * 0.12 + 30 * u, H * 0.1 + 30 * u, W * 0.62, H * 0.74);
  picIn(l, F, W * 0.12, H * 0.1, W * 0.62 * (0.4 + 0.6 * k), H * 0.74);
  l.strokeStyle = '#111';
  l.lineWidth = 2 * u;
  l.beginPath();
  l.moveTo(W * 0.8, H * 0.1);
  l.lineTo(W * 0.8, H * 0.9);
  l.stroke();
  l.save();
  l.translate(W * 0.86, H * 0.5);
  l.rotate(-Math.PI / 2);
  scriptText(l, 'MOMENTS', 0, 0, 64 * u, '#111', k, { weight: '800', font: 'Inter, Arial, sans-serif' });
  l.restore();
  scriptText(l, '— 2026 —', W * 0.89, H * 0.9, 26 * u, '#555', k, { weight: '600', font: 'Inter, Arial, sans-serif' });
}

/** Digital Frame 01: HUD brackets, a scan line and readouts. */
function digital(l, F, W, H, t) {
  const u = U(W, H);
  base(l, F, W, H);
  flash(l, W, H, 0.15, '0,30,50');
  l.save();
  l.strokeStyle = 'rgba(80,230,255,0.9)';
  l.shadowColor = '#3ddcff';
  l.shadowBlur = 10 * u;
  l.lineWidth = 3 * u;
  const m = 50 * u;
  const s = 90 * u;
  for (const [x, y, sx, sy] of [[m, m, 1, 1], [W - m, m, -1, 1], [W - m, H - m, -1, -1], [m, H - m, 1, -1]]) {
    l.beginPath();
    l.moveTo(x, y + sy * s);
    l.lineTo(x, y);
    l.lineTo(x + sx * s, y);
    l.stroke();
  }
  const y = (fract(t * 0.35) * 1.2 - 0.1) * H;
  l.fillStyle = 'rgba(80,230,255,0.25)';
  l.fillRect(0, y, W, 3 * u);
  l.globalAlpha = 0.12;
  for (let x = 0; x < W; x += 60 * u) l.fillRect(x, 0, 1, H);
  for (let yy = 0; yy < H; yy += 60 * u) l.fillRect(0, yy, W, 1);
  l.globalAlpha = 1;
  l.font = `500 ${24 * u}px 'JetBrains Mono', Consolas, monospace`;
  l.fillStyle = 'rgba(160,240,255,0.95)';
  l.fillText(`SYS.SCAN ${String(Math.floor(fract(t * 0.35) * 100)).padStart(2, '0')}%`, m + 20 * u, m + 40 * u);
  l.fillText(`FPS 30.00  ISO 400`, m + 20 * u, m + 72 * u);
  l.textAlign = 'right';
  l.fillText(`LAT 13.08  LON 80.27`, W - m - 20 * u, H - m - 30 * u);
  l.beginPath();
  l.arc(W / 2, H / 2, 70 * u, t, t + Math.PI * 1.4);
  l.stroke();
  l.restore();
}

/** Love You Overlay: hand-written "Love you" with a drawn heart and popping hearts. */
function loveYou(l, F, W, H, t) {
  const u = U(W, H);
  base(l, F, W, H);
  vig(l, W, H, 0.35, '120,0,40');
  const k = easeOut(k01(t, 0.2, 0.9));
  scriptText(l, 'Love you', W / 2, H * 0.72, 160 * u * (0.8 + 0.2 * k), '#fff', k, { glow: '#ff4f8b', font: "'Segoe Script', 'Brush Script MT', cursive", weight: '400' });
  heart(l, W / 2 + 280 * u, H * 0.6, 70 * u * (1 + Math.sin(t * 5) * 0.06), '#ff3d6e', k, 0.2, 20 * u);
  floatHearts(l, W, H, t, 'ly', 16, ['#ff4f8b', '#ffffff', '#ff9cc0']);
}

/** Pretty Frame 01: pastel flowers in the corners with glitter. */
function pretty(l, F, W, H, t) {
  const u = U(W, H);
  base(l, F, W, H);
  vig(l, W, H, 0.3, '255,230,245');
  const cols = ['#ffc6dd', '#c9e7ff', '#fff3b0', '#d9c8ff'];
  const spots = [[0, 0], [W, 0], [0, H], [W, H]];
  spots.forEach(([cx, cy], j) => {
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * (Math.PI / 2);
      const r = (i % 2 ? 90 : 150) * u;
      const x = cx + (cx ? -1 : 1) * Math.cos(a) * r;
      const y = cy + (cy ? -1 : 1) * Math.sin(a) * r;
      flower(l, x, y, (36 + (i % 3) * 8) * u, cols[(i + j) % 4], 1, t * 0.3 + i);
    }
  });
  twinkles(l, W, H, t, 'pr', 26, '255,255,255', edgeZone(0.2));
}

/** Old Slide Frame: the shot in a 35 mm slide mount, warm and dusty. */
function oldSlide(l, F, W, H, t) {
  const u = U(W, H);
  grad(l, W, H, '#2a2622', '#141210');
  const mw = H * 0.92 * 1.0;
  const mx = W / 2 - mw / 2;
  const my = H * 0.04;
  l.save();
  l.shadowColor = 'rgba(0,0,0,0.6)';
  l.shadowBlur = 30 * u;
  l.fillStyle = '#efe7d6';
  l.beginPath();
  l.roundRect(mx, my, mw, mw, 26 * u);
  l.fill();
  l.restore();
  const ww = mw * 0.78;
  const wh = ww * 0.66;
  l.save();
  l.filter = 'sepia(0.3) saturate(0.9) contrast(1.05)';
  picIn(l, F, W / 2 - ww / 2, my + mw / 2 - wh / 2, ww, wh, 16 * u);
  l.restore();
  l.font = `700 ${26 * u}px Inter, Arial, sans-serif`;
  l.fillStyle = '#7a6a52';
  l.textAlign = 'center';
  l.fillText('FLARE 35 · SLIDE 07', W / 2, my + mw - 40 * u);
  l.fillText('◀ THIS SIDE TO SCREEN', W / 2, my + 52 * u);
  grainOver(l, W, H, t, 0.1);
}

/** Trending Overlay: a TRENDING sticker with a flame, up arrows and sparkle. */
function trending(l, F, W, H, t) {
  const u = U(W, H);
  base(l, F, W, H);
  const k = easeOut(k01(t, 0.1, 0.5));
  l.save();
  l.translate(W - 240 * u, 110 * u);
  l.rotate(-0.08 + Math.sin(t * 3) * 0.02);
  l.scale(k, k);
  l.fillStyle = '#ff3d2e';
  l.beginPath();
  l.roundRect(-190 * u, -48 * u, 380 * u, 96 * u, 48 * u);
  l.fill();
  l.fillStyle = '#ffd23f';
  l.beginPath();
  l.moveTo(-140 * u, 30 * u);
  l.bezierCurveTo(-180 * u, 0, -150 * u, -30 * u, -130 * u, -40 * u);
  l.bezierCurveTo(-130 * u, -10 * u, -110 * u, -14 * u, -108 * u, -30 * u);
  l.bezierCurveTo(-90 * u, -10 * u, -90 * u, 20 * u, -110 * u, 32 * u);
  l.closePath();
  l.fill();
  scriptText(l, 'TRENDING', 30 * u, 2 * u, 54 * u, '#fff', 1, { weight: '900', font: 'Inter, Arial, sans-serif' });
  l.restore();
  for (let i = 0; i < 4; i++) {
    const y = H - fract(t * 0.6 + i / 4) * H * 0.5;
    scriptText(l, '▲', W - 80 * u - i * 40 * u, y, 40 * u, '#3ddc84', 1 - fract(t * 0.6 + i / 4), { weight: '900', font: 'Arial' });
  }
  twinkles(l, W, H, t, 'tr', 10, '255,240,180', (x, y) => x > 0.6 && y < 0.35);
}

/** Lovers Photo Frame: two heart-shaped crops of the shot side by side on blush pink. */
function lovers(l, F, W, H, t) {
  const u = U(W, H);
  grad(l, W, H, '#ffe0ea', '#ffc2d4');
  const s = H * 0.75;
  [[W * 0.3, 0.38, -0.1], [W * 0.7, 0.62, 0.1]].forEach(([x, fx, rot], i) => {
    const b = 1 + Math.sin(t * 2 + i * Math.PI) * 0.02;
    l.save();
    l.translate(x, H * 0.5);
    l.rotate(rot);
    l.scale(b, b);
    l.shadowColor = 'rgba(200,40,90,0.4)';
    l.shadowBlur = 30 * u;
    l.beginPath();
    heartPath(l, 0, 0, s);
    l.fillStyle = '#fff';
    l.fill();
    l.shadowColor = 'transparent';
    l.beginPath();
    heartPath(l, 0, 0, s * 0.92);
    l.clip();
    drawCover(l, F, -s / 2, -s / 2, s, s, { zoom: 1.2, fx, fy: 0.45 });
    l.restore();
  });
  heart(l, W / 2, H * 0.5, 60 * u * (1 + Math.sin(t * 5) * 0.1), '#e0245e', 1, 0, 20 * u);
}

/** Graduation Book: an open book — greeting on the left page, the photo on the right. */
function graduation(l, F, W, H, t) {
  const u = U(W, H);
  grad(l, W, H, '#1c2a4a', '#0c1426');
  const pw = W * 0.4;
  const ph = H * 0.74;
  const top = H * 0.13;
  l.save();
  l.shadowColor = 'rgba(0,0,0,0.5)';
  l.shadowBlur = 30 * u;
  l.fillStyle = '#fbf6ea';
  l.fillRect(W / 2 - pw, top, pw * 2, ph);
  l.restore();
  picIn(l, F, W / 2 + pw * 0.08, top + ph * 0.08, pw * 0.84, ph * 0.84, 6 * u);
  const k = easeOut(k01(t, 0.2, 0.8));
  // cap
  l.save();
  l.translate(W / 2 - pw / 2, top + ph * 0.3);
  l.globalAlpha = k;
  l.fillStyle = '#111';
  l.beginPath();
  l.moveTo(0, -50 * u);
  l.lineTo(110 * u, -10 * u);
  l.lineTo(0, 30 * u);
  l.lineTo(-110 * u, -10 * u);
  l.closePath();
  l.fill();
  l.fillRect(-60 * u, 0, 120 * u, 50 * u);
  l.strokeStyle = '#d4af37';
  l.lineWidth = 4 * u;
  l.beginPath();
  l.moveTo(0, -10 * u);
  l.lineTo(80 * u, 10 * u);
  l.lineTo(80 * u, 60 * u + Math.sin(t * 3) * 6 * u);
  l.stroke();
  l.restore();
  scriptText(l, 'Class of 2026', W / 2 - pw / 2, top + ph * 0.6, 64 * u, '#1c2a4a', k, { font: "'Instrument Serif', Georgia, serif" });
  scriptText(l, 'Congratulations, Graduate!', W / 2 - pw / 2, top + ph * 0.74, 30 * u, '#7a6a3a', k, { weight: '600', font: 'Inter, Arial, sans-serif' });
  const sp = l.createLinearGradient(W / 2 - 30 * u, 0, W / 2 + 30 * u, 0);
  sp.addColorStop(0, 'rgba(0,0,0,0)');
  sp.addColorStop(0.5, 'rgba(0,0,0,0.25)');
  sp.addColorStop(1, 'rgba(0,0,0,0)');
  l.fillStyle = sp;
  l.fillRect(W / 2 - 30 * u, top, 60 * u, ph);
  twinkles(l, W, H, t, 'gr', 16, '255,215,120', (x, y) => y < 0.12 || y > 0.88);
}

/** Cinematic Overlay 01: letterbox, warm grade, grain and an anamorphic flare drifting across. */
function cinematicOverlay(l, F, W, H, t) {
  const u = U(W, H);
  l.save();
  l.filter = 'contrast(1.12) saturate(1.1) sepia(0.12)';
  base(l, F, W, H);
  l.restore();
  vig(l, W, H, 0.45);
  const x = (0.2 + 0.6 * (0.5 + 0.5 * Math.sin(t * 0.4))) * W;
  l.save();
  l.globalCompositeOperation = 'screen';
  const g = l.createLinearGradient(0, 0, W, 0);
  g.addColorStop(0, 'rgba(80,150,255,0)');
  g.addColorStop(clamp(x / W, 0.01, 0.99), 'rgba(120,190,255,0.55)');
  g.addColorStop(1, 'rgba(80,150,255,0)');
  l.fillStyle = g;
  l.fillRect(0, H * 0.38, W, 4 * u);
  glowDot(l, x, H * 0.385, 120 * u, '200,225,255', 0.5);
  l.restore();
  grainOver(l, W, H, t, 0.1);
  const bar = H * 0.12 * easeOut(k01(t, 0, 0.6));
  l.fillStyle = '#000';
  l.fillRect(0, 0, W, bar);
  l.fillRect(0, H - bar, W, bar);
}

/** 3D Magic Overlay: glowing particles orbit through depth around the subject, leaving trails. */
function magic3d(l, F, W, H, t) {
  const u = U(W, H);
  base(l, F, W, H);
  const P = pset('p4:m3', 70, (r) => [r(), r(), r(), r()]);
  l.save();
  l.globalCompositeOperation = 'lighter';
  for (const [a0, y0, s, sp] of P) {
    for (let k = 0; k < 6; k++) {
      const a = a0 * TAU + (t - k * 0.04) * (0.8 + sp);
      const z = Math.cos(a);
      const x = W / 2 + Math.sin(a) * W * 0.36;
      const y = H * (0.2 + y0 * 0.6) + Math.sin(a * 2) * H * 0.04;
      const d = 0.5 + 0.5 * z;
      glowDot(l, x, y, (4 + s * 10) * u * (0.5 + d) * (1 - k * 0.12), s > 0.5 ? '190,140,255' : '120,220,255', (0.25 + 0.75 * d) * (1 - k / 6));
    }
  }
  l.restore();
}

/** Light Streak Traverse: a bright streak sweeps diagonally across the shot every couple of seconds. */
function streakTraverse(l, F, W, H, t) {
  const u = U(W, H);
  base(l, F, W, H);
  const k = fract(t / 2.4);
  const D = Math.hypot(W, H);
  const pos = lerp(-0.4, 1.4, ease(clamp(k / 0.6, 0, 1))) * D;
  l.save();
  l.globalCompositeOperation = 'screen';
  l.translate(0, H);
  l.rotate(-0.6);
  const g = l.createLinearGradient(pos - D * 0.12, 0, pos + D * 0.12, 0);
  g.addColorStop(0, 'rgba(255,180,90,0)');
  g.addColorStop(0.45, 'rgba(255,200,120,0.4)');
  g.addColorStop(0.5, 'rgba(255,255,240,0.9)');
  g.addColorStop(0.55, 'rgba(255,200,120,0.4)');
  g.addColorStop(1, 'rgba(255,180,90,0)');
  l.fillStyle = g;
  l.fillRect(-D, -D * 0.05 - 40 * u, D * 3, D * 0.1);
  l.restore();
}

export const OVERLAYS4 = {
  'romantic-frame-01': romantic(1),
  'romantic-frame-02': romantic(2),
  'romantic-frame-03': romantic(3),
  'romantic-frame-04': romantic(4),
  'romantic-frame-05': romantic(5),
  'romantic-frame-06': romantic(6),
  'polaroid-frame-01': polaroidFrame(1),
  'polaroid-frame-02': polaroidFrame(2),
  'polaroid-frame-03': polaroidFrame(3),
  'social-media-overlay-01': socialOverlay(1),
  'social-media-overlay-02': socialOverlay(2),
  'retro-vlog-overlay': retroVlog,
  'retro-record-overlay': retroRecord,
  'wedding-frame-01': wedding(1),
  'wedding-frame-02': wedding(2),
  'christmas-frame-01': christmas(1),
  'christmas-frame-02': christmas(2),
  'colorful-frame-01': colorful,
  'elegant-frame-01': elegant,
  'luxury-frame-01': luxury,
  'valentine-frame-01': valentineFrame,
  'photo-memory-frame': photoMemory,
  'modern-frame-01': modern,
  'digital-frame-01': digital,
  'love-you-overlay': loveYou,
  'pretty-frame-01': pretty,
  'old-slide-frame': oldSlide,
  'trending-overlay': trending,
  'lovers-photo-frame': lovers,
  'graduation-book': graduation,
  'cinematic-overlay-01': cinematicOverlay,
  '3d-magic-overlay': magic3d,
  'light-streak-traverse': streakTraverse,
};
Object.assign(FX_COMPOSERS, OVERLAYS4);
