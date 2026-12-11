/*
 * FLARE EDIT FX pack 5: split / strobe transitions and warp / spin transitions.
 * They follow Filmora's mechanics, drawn in code with pure Canvas 2D (no third-party assets).
 * Signature: (c, A, B, p, W, H, t). Registered into FX_TRANSITIONS.
 */
import { FX_TRANSITIONS, drawPlane, scratch, rng, blurred, clamp, ease, easeOut, full, scaled } from './fxpack.js';
import { flash, lerp, TAU } from './fxpack2.js';
import { glowDot } from './overlays.js';

const k01 = (t, a, d) => clamp((t - a) / d, 0, 1);
const bell = (p, c = 0.5, w = 0.5) => Math.max(0, 1 - Math.abs(p - c) / w);
const UU = (W, H) => Math.max(0.32, Math.min(W, H) / 1080);
const mid = (A, B, p) => (p < 0.5 ? A : B);

/* ------------------------------------------------------------------ */
/* helpers                                                              */
/* ------------------------------------------------------------------ */
function poly(c, pts) {
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
}
/** Draw `img` clipped to a polygon, shifted by (dx, dy). */
function piece(c, img, W, H, pts, dx = 0, dy = 0, a = 1) {
  if (!img || a <= 0.003) return;
  c.save();
  c.translate(dx, dy);
  poly(c, pts);
  c.clip();
  full(c, img, W, H, a);
  c.restore();
}
function rectPiece(c, img, W, H, x, y, w, h, dx = 0, dy = 0, a = 1) {
  piece(c, img, W, H, [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], dx, dy, a);
}
/** Ghost trail: several faded copies along an offset / zoom / rotation path. */
function ghosts(c, img, W, H, n, step) {
  if (!img) return;
  for (let i = n - 1; i >= 0; i--) {
    const { dx = 0, dy = 0, s = 1, rot = 0 } = step(i);
    c.save();
    c.globalAlpha = i === 0 ? 1 : 0.5 / (i + 0.6);
    c.translate(W / 2 + dx, H / 2 + dy);
    c.rotate(rot);
    c.scale(s, s);
    c.drawImage(img, -W / 2, -H / 2, W, H);
    c.restore();
  }
}
/**
 * Radial warp: the picture is redrawn in nested discs from the outside in; each disc at radius r
 * uses its own zoom / rotation, f(rn) → [scale, rotation] with rn = r / R ∈ (0, 1].
 * Approximates bulge, pinch, twirl, ripple and lens effects without WebGL (export matches preview).
 */
function radialWarp(c, img, W, H, f, cx = W / 2, cy = H / 2, rings = 40) {
  if (!img) return;
  c.fillStyle = '#000';
  c.fillRect(0, 0, W, H);
  full(c, img, W, H);
  const R = Math.hypot(Math.max(cx, W - cx), Math.max(cy, H - cy));
  for (let i = rings; i >= 1; i--) {
    const rn = (i / rings) ** 1.25;
    const [s, rot] = f(rn);
    if (Math.abs(s - 1) < 0.002 && Math.abs(rot) < 0.002) continue;
    c.save();
    c.beginPath();
    c.arc(cx, cy, rn * R + 1, 0, TAU);
    c.clip();
    c.translate(cx, cy);
    c.rotate(rot);
    c.scale(s, s);
    c.translate(-cx, -cy);
    c.drawImage(img, 0, 0, W, H);
    c.restore();
  }
}
/** Strip warp: horizontal (or vertical) strips displaced by fn(pos 0..1) → offset in px. */
function stripWarp(c, img, W, H, fn, vertical = false, n = 60) {
  if (!img) return;
  c.fillStyle = '#000';
  c.fillRect(0, 0, W, H);
  const len = vertical ? W : H;
  const sz = len / n;
  for (let i = 0; i < n; i++) {
    const off = fn((i + 0.5) / n);
    if (vertical) c.drawImage(img, i * sz, 0, sz + 1, H, i * sz, off, sz + 1, H);
    else c.drawImage(img, 0, i * sz, W, sz + 1, off, i * sz, W, sz + 1);
  }
}
function tint(c, W, H, rgb, a, mode = 'source-over') {
  if (a <= 0.003) return;
  c.save();
  c.globalCompositeOperation = mode;
  c.fillStyle = `rgba(${rgb},${clamp(a, 0, 1)})`;
  c.fillRect(0, 0, W, H);
  c.restore();
}

/* ================================================================== */
/* SPLIT & STROBE                                                        */
/* ================================================================== */
/** Diagonal Out / In: the frame splits on a diagonal and the halves fly apart (out) or together (in). */
function diagonal(o) {
  return (c, A, B, p, W, H) => {
    const k = ease(p);
    const top = [[0, 0], [W, 0], [0, H]];
    const bot = [[W, 0], [W, H], [0, H]];
    const d = Math.hypot(W, H) * 0.8;
    if (o.out) {
      full(c, B, W, H);
      piece(c, A, W, H, top, -k * d * 0.6, -k * d * 0.6);
      piece(c, A, W, H, bot, k * d * 0.6, k * d * 0.6);
    } else {
      full(c, A, W, H);
      piece(c, B, W, H, top, -(1 - k) * d * 0.6, -(1 - k) * d * 0.6);
      piece(c, B, W, H, bot, (1 - k) * d * 0.6, (1 - k) * d * 0.6);
    }
    if (bell(p, 0.5, 0.4) > 0) {
      c.save();
      c.strokeStyle = `rgba(255,255,255,${bell(p, 0.5, 0.4) * 0.8})`;
      c.lineWidth = 4 * UU(W, H);
      c.beginPath();
      c.moveTo(W, 0);
      c.lineTo(0, H);
      c.stroke();
      c.restore();
    }
  };
}

/** Line Split 02: a bright line splits the frame; the halves slide sideways off the next shot. */
function lineSplit(c, A, B, p, W, H) {
  const u = UU(W, H);
  full(c, B, W, H);
  const draw = k01(p, 0, 0.3);
  const k = ease(k01(p, 0.3, 0.7));
  rectPiece(c, A, W, H, 0, 0, W, H / 2, -k * W, 0);
  rectPiece(c, A, W, H, 0, H / 2, W, H / 2, k * W, 0);
  if (k < 0.9) {
    c.save();
    c.fillStyle = '#fff';
    c.shadowColor = '#fff';
    c.shadowBlur = 16 * u;
    c.fillRect(W / 2 - (W / 2) * draw, H / 2 - 2 * u, W * draw, 4 * u);
    c.restore();
  }
}

/** Split Flash Cut 1–3: bars of the next shot flash in one after another (vertical, horizontal, tinted). */
function splitFlashCut(o) {
  return (c, A, B, p, W, H) => {
    full(c, A, W, H);
    const n = o.n || 3;
    for (let i = 0; i < n; i++) {
      const at = 0.15 + i * (0.6 / n);
      if (p < at) continue;
      const f = bell(p, at + 0.04, 0.08);
      if (o.horizontal) rectPiece(c, B, W, H, 0, (i * H) / n, W, H / n);
      else rectPiece(c, B, W, H, (i * W) / n, 0, W / n, H);
      c.save();
      c.fillStyle = `rgba(${o.rgb || '255,255,255'},${f})`;
      if (o.horizontal) c.fillRect(0, (i * H) / n, W, H / n);
      else c.fillRect((i * W) / n, 0, W / n, H);
      c.restore();
    }
    if (o.rgb) tint(c, W, H, o.rgb, bell(p, 0.5, 0.4) * 0.25, 'screen');
  };
}

/** Comic Glitch Flash 2: the shots strobe with colour-shifted halftone frames and flashes. */
function comicGlitch(c, A, B, p, W, H, t) {
  const u = UU(W, H);
  const step = Math.floor(p * 10);
  const src = p > 0.75 ? B : p < 0.25 ? A : step % 2 ? B : A;
  const off = bell(p, 0.5, 0.45) * 18 * u;
  full(c, src, W, H);
  if (off > 0.5) {
    c.save();
    c.globalCompositeOperation = 'screen';
    c.globalAlpha = 0.55;
    c.filter = 'hue-rotate(160deg) saturate(3)';
    c.drawImage(src, off, -off * 0.5, W, H);
    c.restore();
  }
  const b = bell(p, 0.5, 0.45);
  if (b > 0) {
    c.save();
    c.fillStyle = `rgba(255,230,40,${b * 0.35})`;
    const s = 18 * u;
    for (let y = 0; y < H; y += s) for (let x = (y / s) % 2 ? s / 2 : 0; x < W; x += s) {
      c.beginPath();
      c.arc(x, y, s * 0.22, 0, TAU);
      c.fill();
    }
    c.restore();
  }
  flash(c, W, H, step % 3 === 0 ? b * 0.6 : 0);
  void t;
}

/** Strobe Split 01 / 02 and Geometric Strobe 02: halves (or shards) strobe between the two shots. */
function strobe(o) {
  return (c, A, B, p, W, H) => {
    const shapes =
      o.kind === 'vertical'
        ? [[[0, 0], [W / 2, 0], [W / 2, H], [0, H]], [[W / 2, 0], [W, 0], [W, H], [W / 2, H]]]
        : o.kind === 'diagonal'
          ? [[[0, 0], [W * 0.62, 0], [W * 0.38, H], [0, H]], [[W * 0.62, 0], [W, 0], [W, H], [W * 0.38, H]]]
          : [
              [[0, 0], [W * 0.5, 0], [W * 0.25, H * 0.5]],
              [[W * 0.5, 0], [W, 0], [W * 0.75, H * 0.5]],
              [[0, 0], [W * 0.25, H * 0.5], [0, H]],
              [[W, 0], [W, H], [W * 0.75, H * 0.5]],
              [[W * 0.25, H * 0.5], [W * 0.5, 0], [W * 0.75, H * 0.5], [W * 0.5, H]],
              [[0, H], [W * 0.25, H * 0.5], [W * 0.5, H]],
              [[W * 0.5, H], [W * 0.75, H * 0.5], [W, H]],
            ];
    const beat = Math.floor(p * (o.beats || 8));
    shapes.forEach((pts, i) => {
      const flip = p > 0.85 || (p > 0.15 && (beat + i) % 2 === 0);
      const nudge = bell(p, 0.5, 0.35) * (i % 2 ? 1 : -1) * W * 0.02;
      c.fillStyle = '#000';
      poly(c, pts);
      c.fill();
      piece(c, flip ? B : A, W, H, pts, nudge, 0);
    });
    flash(c, W, H, bell(p, 0.5, 0.06) * 0.7);
  };
}

/** Subject Flash Cut: the shot burns out to a bright white silhouette and the next one cuts in. */
function subjectFlash(c, A, B, p, W, H) {
  const b = bell(p, 0.5, 0.5);
  c.save();
  c.filter = `brightness(${1 + b * 3}) contrast(${1 + b * 2}) grayscale(${b})`;
  full(c, mid(A, B, p), W, H);
  c.restore();
  flash(c, W, H, bell(p, 0.5, 0.1) * 0.6);
}

/** Cross Transition: an X splits the frame into four triangles that fly outwards. */
function crossSplit(c, A, B, p, W, H) {
  full(c, B, W, H);
  const k = ease(p);
  const cx = W / 2;
  const cy = H / 2;
  const tris = [
    [[[0, 0], [W, 0], [cx, cy]], [0, -1]],
    [[[W, 0], [W, H], [cx, cy]], [1, 0]],
    [[[W, H], [0, H], [cx, cy]], [0, 1]],
    [[[0, H], [0, 0], [cx, cy]], [-1, 0]],
  ];
  for (const [pts, [dx, dy]] of tris) piece(c, A, W, H, pts, dx * k * W * 0.7, dy * k * H * 0.8);
}

/** Multiple Open / Close: vertical panels open from their centres (or close) onto the next shot. */
function multiple(o) {
  return (c, A, B, p, W, H) => {
    const n = 5;
    const pw = W / n;
    full(c, o.close ? A : A, W, H);
    for (let i = 0; i < n; i++) {
      const k = ease(k01(p, i * 0.08, 0.68));
      const w = pw * k;
      const x = i * pw + (pw - w) / 2;
      if (o.close) {
        // panels of the next shot close in from both edges of each slot
        rectPiece(c, B, W, H, i * pw, 0, w / 2 + 0.5, H);
        rectPiece(c, B, W, H, (i + 1) * pw - w / 2 - 0.5, 0, w / 2 + 1, H);
      } else rectPiece(c, B, W, H, x, 0, w + 0.5, H);
    }
  };
}

/** Ghost Drop: the shot drops away leaving ghost echoes; the next shot settles in. */
function ghostDrop(c, A, B, p, W, H) {
  if (p < 0.5) {
    full(c, B, W, H, ease(p * 2) * 0.4);
    const k = ease(p * 2);
    c.fillStyle = 'rgba(0,0,0,0.5)';
    ghosts(c, A, W, H, 5, (i) => ({ dy: k * H * 0.9 - i * H * 0.06 * k, s: 1 - k * 0.15 }));
  } else {
    const k = 1 - ease((p - 0.5) * 2);
    full(c, B, W, H);
    ghosts(c, B, W, H, 4, (i) => ({ dy: -k * H * 0.25 + i * H * 0.04 * k }));
  }
}

/** Split Slide 1 / 2: halves of the frame slide in opposite directions, pulling in the next shot. */
function splitSlide(o) {
  return (c, A, B, p, W, H) => {
    const k = ease(p);
    if (o.vertical) {
      rectPiece(c, A, W, H, 0, 0, W / 2, H, 0, -k * H);
      rectPiece(c, A, W, H, W / 2, 0, W / 2, H, 0, k * H);
      rectPiece(c, B, W, H, 0, 0, W / 2, H, 0, (1 - k) * H);
      rectPiece(c, B, W, H, W / 2, 0, W / 2, H, 0, -(1 - k) * H);
    } else {
      rectPiece(c, A, W, H, 0, 0, W, H / 2, -k * W, 0);
      rectPiece(c, A, W, H, 0, H / 2, W, H / 2, k * W, 0);
      rectPiece(c, B, W, H, 0, 0, W, H / 2, (1 - k) * W, 0);
      rectPiece(c, B, W, H, 0, H / 2, W, H / 2, -(1 - k) * W, 0);
    }
  };
}

/** Nine Grid Flash: tiles of a 3×3 grid flash white one by one and switch to the next shot. */
function nineFlash(c, A, B, p, W, H) {
  const order = [4, 0, 8, 2, 6, 1, 7, 3, 5];
  const tw = W / 3;
  const th = H / 3;
  full(c, A, W, H);
  order.forEach((cell, i) => {
    const at = 0.08 + i * 0.09;
    if (p < at) return;
    const q = cell % 3;
    const r = Math.floor(cell / 3);
    rectPiece(c, B, W, H, q * tw, r * th, tw, th);
    const f = bell(p, at + 0.03, 0.07);
    if (f > 0) {
      c.fillStyle = `rgba(255,255,255,${f})`;
      c.fillRect(q * tw, r * th, tw, th);
    }
  });
  const u = UU(W, H);
  const g = bell(p, 0.5, 0.45);
  if (g > 0) {
    c.save();
    c.strokeStyle = `rgba(0,0,0,${g})`;
    c.lineWidth = 4 * u;
    for (let i = 1; i < 3; i++) {
      c.beginPath();
      c.moveTo(i * tw, 0);
      c.lineTo(i * tw, H);
      c.moveTo(0, i * th);
      c.lineTo(W, i * th);
      c.stroke();
    }
    c.restore();
  }
}

/** Triple Slide In / Vertical Split 1: vertical strips of the next shot slide in from alternating ends. */
function stripsIn(o) {
  return (c, A, B, p, W, H) => {
    full(c, A, W, H);
    const n = o.n;
    for (let i = 0; i < n; i++) {
      const k = ease(k01(p, i * o.stag, 1 - (n - 1) * o.stag));
      const dir = i % 2 ? 1 : -1;
      rectPiece(c, B, W, H, (i * W) / n, 0, W / n + 0.5, H, 0, dir * (1 - k) * H);
    }
  };
}

/** Horizontal Split: the shot smears sideways in offset bands, then the next one snaps into place. */
function horizontalSplit(c, A, B, p, W, H) {
  const img = mid(A, B, p);
  const b = bell(p, 0.5, 0.5);
  const n = 8;
  c.fillStyle = '#000';
  c.fillRect(0, 0, W, H);
  for (let i = 0; i < n; i++) {
    const dir = i % 2 ? 1 : -1;
    const off = dir * b * b * W * (0.3 + (i % 3) * 0.15);
    for (let g = 2; g >= 0; g--) rectPiece(c, img, W, H, 0, (i * H) / n, W, H / n + 0.5, off - dir * g * W * 0.04 * b, 0, g ? 0.35 : 1);
  }
}

/** Zoom Ghost: the shot zooms in with ghost echoes; the next zooms out of the echo. */
function zoomGhost(c, A, B, p, W, H) {
  const first = p < 0.5;
  const k = first ? ease(p * 2) : 1 - ease((p - 0.5) * 2);
  c.fillStyle = '#000';
  c.fillRect(0, 0, W, H);
  ghosts(c, first ? A : B, W, H, 5, (i) => ({ s: 1 + k * 0.6 - i * 0.08 * k }));
  flash(c, W, H, bell(p, 0.5, 0.08) * 0.5);
}

/** Slice Offset Echo: horizontal slices jolt sideways with echo trails and the cut happens mid-jolt. */
function sliceEcho(c, A, B, p, W, H, t) {
  const img = mid(A, B, p);
  const b = bell(p, 0.5, 0.45);
  const r = rng(Math.floor(p * 14) + 7);
  full(c, img, W, H);
  const n = 10;
  for (let i = 0; i < n; i++) {
    if (r() > 0.6) continue;
    const off = (r() - 0.5) * W * 0.35 * b;
    const y = (i * H) / n;
    for (let g = 3; g >= 0; g--) rectPiece(c, img, W, H, 0, y, W, H / n + 0.5, off * (1 - g * 0.25), 0, g ? 0.3 : 1);
  }
  void t;
}

/** Grid Transition 02: tiles of the shot shrink away row by row, revealing the next shot. */
function grid02(c, A, B, p, W, H) {
  full(c, B, W, H);
  const R = 3;
  const C = 4;
  const tw = W / C;
  const th = H / R;
  for (let r = 0; r < R; r++)
    for (let q = 0; q < C; q++) {
      const k = ease(k01(p, (r * C + q) * 0.045, 0.45));
      const s = 1 - k;
      if (s <= 0.01) continue;
      c.save();
      c.translate(q * tw + tw / 2, r * th + th / 2);
      c.rotate(k * 0.6);
      c.scale(s, s);
      c.beginPath();
      c.rect(-tw / 2, -th / 2, tw, th);
      c.clip();
      c.drawImage(A, -(q * tw + tw / 2), -(r * th + th / 2), W, H);
      c.restore();
    }
}

/** Split Transition 02: a band of the next shot opens from the centre and pushes the old halves out. */
function split02(c, A, B, p, W, H) {
  const k = ease(p);
  const w = W * k;
  full(c, B, W, H);
  rectPiece(c, A, W, H, 0, 0, W / 2, H, -w / 2, 0);
  rectPiece(c, A, W, H, W / 2, 0, W / 2, H, w / 2, 0);
}

/** Filter Push Left: the next shot pushes in from the right through a colour filter. */
function filterPush(c, A, B, p, W, H) {
  const k = ease(p);
  const b = bell(p, 0.5, 0.5);
  c.save();
  c.filter = `hue-rotate(${b * 200}deg) saturate(${1 + b * 1.5}) brightness(${1 - b * 0.3})`;
  if (A) c.drawImage(A, -k * W, 0, W, H);
  if (B) c.drawImage(B, (1 - k) * W, 0, W, H);
  c.restore();
  c.fillStyle = `rgba(20,20,120,${b * 0.5})`;
  c.fillRect((1 - k) * W - W * 0.05, 0, W * 0.1, H);
}

/** Fast Split 01: four bands of the next shot whip in from alternating sides. */
function fastSplit(c, A, B, p, W, H) {
  full(c, A, W, H);
  const n = 4;
  for (let i = 0; i < n; i++) {
    const k = easeOut(k01(p, i * 0.1, 0.55));
    const dir = i % 2 ? 1 : -1;
    for (let g = 2; g >= 0; g--) rectPiece(c, B, W, H, 0, (i * H) / n, W, H / n + 0.5, dir * (1 - k) * W + dir * g * W * 0.05 * (1 - k), 0, g ? 0.3 : 1);
  }
}

/* ================================================================== */
/* WARP & SPIN                                                          */
/* ================================================================== */
/** Orb 1–4 / Orb Twist 1–4 / Warp Through / Droplet / Lens: spherical bulges and pinches with optional twist. */
function orb(o) {
  return (c, A, B, p, W, H, t) => {
    const b = bell(p, 0.5, 0.5);
    const img = mid(A, B, p);
    const cx = W * (o.cx ?? 0.5) + (o.travel ? (p - 0.5) * W * 0.4 : 0);
    const cy = H * (o.cy ?? 0.5);
    radialWarp(
      c,
      img,
      W,
      H,
      (rn) => {
        const fall = Math.max(0, 1 - rn / (o.radius ?? 0.8));
        const s = o.pinch ? 1 - b * 0.7 * fall * fall : 1 + b * (o.power ?? 2.2) * fall * fall;
        const rot = (o.twist || 0) * b * fall * fall * TAU;
        return [Math.max(0.05, s), rot];
      },
      cx,
      cy,
    );
    if (o.glow) glowDot(c, cx, cy, Math.max(W, H) * 0.35 * b, o.glow, b * 0.6);
    flash(c, W, H, bell(p, 0.5, 0.07) * (o.flash ?? 0.4));
    void t;
  };
}

/** Whirl 1 / Swirl / Swirl 1 / Action Rotation 2 & 4 / Wobble Spin: twirls of varying strength. */
function twirl(o) {
  return (c, A, B, p, W, H, t) => {
    const b = bell(p, 0.5, 0.5);
    const img = mid(A, B, p);
    radialWarp(c, img, W, H, (rn) => {
      const fall = Math.max(0, 1 - rn / (o.radius ?? 1));
      const wob = o.wobble ? Math.sin(p * 18 + rn * 6) * 0.25 : 0;
      return [1 + b * (o.zoom || 0) * fall, (o.dir || 1) * b * (o.turns || 1) * TAU * fall ** (o.curve ?? 1.6) + wob * b];
    });
    if (o.blur) {
      c.save();
      c.globalAlpha = b * 0.35;
      c.drawImage(blurred(c.canvas, W, H, 8, 'p5:tw'), 0, 0, W, H);
      c.restore();
    }
    void t;
  };
}

/** Ripple / Wave / Droplet: concentric waves roll out from a point. */
function ripple(o) {
  return (c, A, B, p, W, H) => {
    const b = bell(p, 0.5, 0.5);
    const img = mid(A, B, p);
    radialWarp(
      c,
      img,
      W,
      H,
      (rn) => {
        const front = o.drop ? p * 1.4 : 1;
        const env = o.drop ? Math.max(0, 1 - Math.abs(rn - front * 0.8) * 4) : 1 - rn;
        return [1 + b * (o.amp ?? 0.08) * Math.sin(rn * (o.freq ?? 34) - p * 30) * env, o.spin ? b * Math.sin(rn * 8) * 0.3 : 0];
      },
      W / 2,
      H / 2,
      56,
    );
    flash(c, W, H, bell(p, 0.5, 0.06) * 0.3);
  };
}

/** Fast Spin 1 / 2 and Rotation: the frame spins with motion-blur echoes; the next shot spins out. */
function spinT(o) {
  return (c, A, B, p, W, H) => {
    const first = p < 0.5;
    const k = first ? ease(p * 2) : 1 - ease((p - 0.5) * 2);
    const turn = (o.turn ?? TAU) * (first ? k : -k) * (o.dir || 1);
    c.fillStyle = '#000';
    c.fillRect(0, 0, W, H);
    const s = o.shrink ? 1 - k * 0.45 : 1 + k * (o.zoom ?? 0.35);
    ghosts(c, first ? A : B, W, H, o.blur === false ? 1 : 6, (i) => ({ rot: turn - (o.dir || 1) * i * 0.06 * k * (first ? 1 : -1), s }));
  };
}

/** Memory Screen: the shot shrinks into the middle while mirrored copies tile around it, then the next one expands out. */
function memoryScreen(c, A, B, p, W, H) {
  const first = p < 0.5;
  const k = first ? ease(p * 2) : 1 - ease((p - 0.5) * 2);
  const img = first ? A : B;
  if (!img) return;
  const s = 1 - k * 0.55;
  const w = W * s;
  const h = H * s;
  for (let r = -2; r <= 2; r++)
    for (let q = -2; q <= 2; q++) {
      c.save();
      c.translate(W / 2 + q * w, H / 2 + r * h);
      c.scale(q % 2 ? -1 : 1, r % 2 ? -1 : 1);
      c.globalAlpha = q || r ? 0.85 : 1;
      c.drawImage(img, -w / 2, -h / 2, w, h);
      c.restore();
    }
  c.save();
  c.strokeStyle = `rgba(255,255,255,${k})`;
  c.lineWidth = 3 * UU(W, H);
  c.strokeRect(W / 2 - w / 2, H / 2 - h / 2, w, h);
  c.restore();
}

/** Vertical Stretch / Stretch Transition 1 & 2: the shot stretches into streaks of light, the next one snaps back. */
function stretch(o) {
  return (c, A, B, p, W, H) => {
    const first = p < 0.5;
    const k = first ? ease(p * 2) : 1 - ease((p - 0.5) * 2);
    const img = first ? A : B;
    if (!img) return;
    c.fillStyle = '#000';
    c.fillRect(0, 0, W, H);
    c.save();
    c.translate(W / 2, H / 2);
    if (o.vertical) c.scale(1, 1 + k * 6);
    else c.scale(1 + k * 6, 1);
    c.filter = `brightness(${1 + k * (o.bright ?? 0.6)})`;
    c.drawImage(img, -W / 2, -H / 2, W, H);
    c.restore();
    if (o.bright) flash(c, W, H, bell(p, 0.5, 0.15) * 0.8);
  };
}

/** Vibration: the frame shakes hard with an RGB split, cutting on the strongest hit. */
function vibration(c, A, B, p, W, H) {
  const u = UU(W, H);
  const b = bell(p, 0.5, 0.5);
  const r = rng(Math.floor(p * 40) + 3);
  const img = mid(A, B, p);
  const dx = (r() - 0.5) * 60 * u * b;
  const dy = (r() - 0.5) * 40 * u * b;
  scaled(c, img, W, H, 1 + b * 0.08, 1, dx, dy);
  if (img && b > 0.05) {
    c.save();
    c.globalCompositeOperation = 'screen';
    c.globalAlpha = 0.5 * b;
    c.filter = 'sepia(1) saturate(6) hue-rotate(-50deg)';
    c.drawImage(img, dx + 14 * u * b, dy, W, H);
    c.filter = 'sepia(1) saturate(6) hue-rotate(160deg)';
    c.drawImage(img, dx - 14 * u * b, dy, W, H);
    c.restore();
  }
}

/** Butterfly Scrawler: the shot ripples like a flag in vertical waves while the next one waves in. */
function flagWave(c, A, B, p, W, H) {
  const b = bell(p, 0.5, 0.5);
  stripWarp(c, mid(A, B, p), W, H, (x) => Math.sin(x * TAU * 1.5 + p * 16) * H * 0.12 * b, true, 80);
}

/** Wave: horizontal sine bands wobble the shot across the cut. */
function waveH(c, A, B, p, W, H) {
  const b = bell(p, 0.5, 0.5);
  stripWarp(c, mid(A, B, p), W, H, (y) => Math.sin(y * TAU * 3 + p * 20) * W * 0.06 * b, false, 90);
  flash(c, W, H, bell(p, 0.5, 0.06) * 0.3);
}

/** Film Motion 1 / 3: a directional motion-blur rush with colour streaks carries the cut. */
function filmMotion(o) {
  return (c, A, B, p, W, H) => {
    const first = p < 0.5;
    const k = first ? ease(p * 2) : 1 - ease((p - 0.5) * 2);
    const img = first ? A : B;
    const dir = first ? -1 : 1;
    c.fillStyle = '#000';
    c.fillRect(0, 0, W, H);
    ghosts(c, img, W, H, 8, (i) => ({ dx: dir * (k * W * 0.35 - i * W * 0.05 * k), s: 1 + k * 0.1 }));
    if (o.colour) {
      c.save();
      c.globalCompositeOperation = 'screen';
      const g = c.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, `rgba(0,200,255,${k * 0.7})`);
      g.addColorStop(0.5, `rgba(255,220,40,${k * 0.6})`);
      g.addColorStop(1, `rgba(255,40,160,${k * 0.7})`);
      c.fillStyle = g;
      c.fillRect(0, 0, W, H);
      c.restore();
    }
  };
}

/** Lens: a round lens grows from the centre, showing the next shot magnified inside its rim. */
function lens(c, A, B, p, W, H) {
  const u = UU(W, H);
  full(c, A, W, H);
  const R = ease(p) * Math.hypot(W, H) * 0.6;
  if (R < 1) return;
  c.save();
  c.beginPath();
  c.arc(W / 2, H / 2, R, 0, TAU);
  c.clip();
  const mag = 1 + (1 - p) * 0.6;
  scaled(c, B, W, H, mag);
  const g = c.createRadialGradient(W / 2, H / 2, R * 0.6, W / 2, H / 2, R);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, `rgba(0,0,0,${0.5 * (1 - p)})`);
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  c.restore();
  c.save();
  c.strokeStyle = `rgba(255,255,255,${0.7 * (1 - p)})`;
  c.lineWidth = 6 * u;
  c.beginPath();
  c.arc(W / 2, H / 2, R, 0, TAU);
  c.stroke();
  c.restore();
}

export const TRANSITIONS5 = {
  'diagonal-out': diagonal({ out: true }),
  'diagonal-in': diagonal({}),
  'line-split-02': lineSplit,
  'split-flash-cut-1': splitFlashCut({ n: 3 }),
  'split-flash-cut-2': splitFlashCut({ n: 4, horizontal: true }),
  'split-flash-cut-3': splitFlashCut({ n: 5, rgb: '120,200,255' }),
  'comic-glitch-flash-2': comicGlitch,
  'strobe-split-01': strobe({ kind: 'vertical', beats: 8 }),
  'strobe-split-02': strobe({ kind: 'diagonal', beats: 10 }),
  'geometric-strobe-02': strobe({ kind: 'shards', beats: 9 }),
  'subject-flash-cut': subjectFlash,
  'cross-transition': crossSplit,
  'multiple-open': multiple({}),
  'multiple-close': multiple({ close: true }),
  'ghost-drop': ghostDrop,
  'split-slide-1': splitSlide({ vertical: true }),
  'split-slide-2': splitSlide({}),
  'nine-grid-flash': nineFlash,
  'triple-slide-in': stripsIn({ n: 3, stag: 0.15 }),
  'vertical-split-1': stripsIn({ n: 5, stag: 0.08 }),
  'horizontal-split': horizontalSplit,
  'zoom-ghost': zoomGhost,
  'slice-offset-echo': sliceEcho,
  'grid-transition-02': grid02,
  'split-transition-02': split02,
  'filter-push-left': filterPush,
  'fast-split-01': fastSplit,
  'orb-1': orb({}),
  'orb-2': orb({ pinch: true }),
  'orb-3': orb({ power: 3, radius: 0.6 }),
  'orb-4': orb({ cx: 0.35, travel: true, power: 2.6 }),
  'orb-twist-1': orb({ twist: 0.6 }),
  'orb-twist-2': orb({ twist: -0.6 }),
  'orb-twist-3': orb({ twist: 1.1, power: 1.6 }),
  'orb-twist-4': orb({ twist: -1.1, pinch: true }),
  'warp-through': orb({ power: 5, radius: 0.5, glow: '255,255,255', flash: 0.8 }),
  wave: ripple({ amp: 0.1, freq: 20, spin: true }),
  'wobble-spin': twirl({ turns: 0.6, wobble: true }),
  'memory-screen': memoryScreen,
  'fast-spin-1': spinT({ dir: 1 }),
  'fast-spin-2': spinT({ dir: -1, zoom: 0.6 }),
  'whirl-1': twirl({ turns: 1.2, radius: 0.9 }),
  ripple: ripple({}),
  swirl: twirl({ turns: 2, curve: 1.2, blur: true }),
  'swirl-1': twirl({ turns: -1.5, curve: 1.4 }),
  'action-rotation-2': twirl({ turns: 2.6, curve: 0.9, zoom: 0.4, blur: true }),
  'action-rotation-4': twirl({ turns: -3.2, curve: 0.8, zoom: 0.6, blur: true }),
  'vertical-stretch': stretch({ vertical: true, bright: 0 }),
  droplet: ripple({ drop: true, amp: 0.14, freq: 50 }),
  rotation: spinT({ turn: Math.PI, shrink: true, blur: false }),
  vibration,
  'butterfly-scrawler': flagWave,
  'film-motion-1': filmMotion({}),
  'film-motion-3': filmMotion({ colour: true }),
  lens,
  'stretch-transition-1': stretch({ bright: 1.2 }),
  'stretch-transition-2': stretch({ vertical: true, bright: 1.2 }),
};
Object.assign(FX_TRANSITIONS, TRANSITIONS5);
void drawPlane;
void scratch;
