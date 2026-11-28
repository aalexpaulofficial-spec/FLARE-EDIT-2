/*
 * FLARE EDIT motion graphics — kinetic typography and animated overlay layers.
 *
 * Everything here is a pure function of (clip settings, local time), with seeded
 * randomness only, so the preview and the frame-by-frame export render the exact
 * same frames.
 */

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const easeOut = (p) => 1 - (1 - p) ** 3;
const easeInOut = (p) => (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2);
const back = (p, s = 1.7) => 1 + (s + 1) * (p - 1) ** 3 + s * (p - 1) ** 2; // overshoot
const prog = (t, start, len) => clamp((t - start) / Math.max(len, 1e-3), 0, 1);

/** 1 right on a beat, decaying over ~0.3 s (music-synced glow / motion). */
function beatPulse(beats, t) {
  if (!beats?.length) return 0;
  let best = 0;
  for (let i = 0; i < beats.length; i++) {
    const d = t - beats[i];
    if (d >= 0 && d < 0.4) best = Math.max(best, Math.exp(-d * 9));
    if (beats[i] > t) break;
  }
  return best;
}

/** Deterministic pseudo-random in [0,1) from integers. */
export function hash(...n) {
  let h = 2166136261;
  for (const v of n) {
    h ^= Math.floor(v * 1000) | 0;
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 13;
  h = Math.imul(h, 0x5bd1e995);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

function hexToRgb(c) {
  if (!c || c[0] !== '#') return null;
  const n = c.length === 4 ? c.slice(1).replace(/./g, (x) => x + x) : c.slice(1, 7);
  const v = parseInt(n, 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

/* ================================================================== */
/* Kinetic typography                                                  */
/* ================================================================== */
/* ---------------- fast blur (GPU down/up-sampling) ----------------
 * `ctx.filter = 'blur()'` on individual glyphs costs ~70 ms per letter in
 * Chrome, which froze playback. Instead the glyphs are drawn once into a small
 * strip and blurred copies are made by halving the strip 1–4 times and scaling
 * it back up with bilinear filtering — the GPU does this in well under 1 ms.
 * Used identically by the preview and the export, so both match.
 */
const pool = new Map();
export function scratch(key, w, h) {
  let c = pool.get(key);
  if (!c) {
    c = document.createElement('canvas');
    pool.set(key, c);
  }
  w = Math.max(1, Math.ceil(w));
  h = Math.max(1, Math.ceil(h));
  if (c.width !== w || c.height !== h) {
    c.width = w;
    c.height = h;
  } else c.getContext('2d').clearRect(0, 0, w, h);
  return c;
}

/**
 * Blurred copies of `src` (w×h) at downscale levels 2, 4, 8, 16.
 * Returns { 2: canvas, 4: canvas, ... } each w×h.
 */
export function blurPyramid(src, w, h, key, maxLevel = 16) {
  const out = {};
  let prev = src;
  let pw = w;
  let ph = h;
  for (let lv = 2; lv <= maxLevel; lv *= 2) {
    const sw = Math.max(1, Math.round(w / lv));
    const sh = Math.max(1, Math.round(h / lv));
    const small = scratch(`${key}:s${lv}`, sw, sh);
    const sg = small.getContext('2d');
    sg.imageSmoothingEnabled = true;
    sg.imageSmoothingQuality = 'high';
    sg.drawImage(prev, 0, 0, pw, ph, 0, 0, sw, sh);
    const big = scratch(`${key}:b${lv}`, w, h);
    const bg = big.getContext('2d');
    bg.imageSmoothingEnabled = true;
    bg.imageSmoothingQuality = 'high';
    bg.drawImage(small, 0, 0, sw, sh, 0, 0, w, h);
    out[lv] = big;
    prev = small;
    pw = sw;
    ph = sh;
  }
  return out;
}

/** Cheap full-frame soft blur of `src` into a reusable canvas (used by glow / glass). */
export function softBlur(src, w, h, level, key) {
  const lv = Math.max(2, Math.min(32, level));
  let prev = src;
  let pw = w;
  let ph = h;
  let small = null;
  for (let d = 2; d <= lv; d *= 2) {
    const sw = Math.max(1, Math.round(w / d));
    const sh = Math.max(1, Math.round(h / d));
    small = scratch(`${key}:sb${d}`, sw, sh);
    const sg = small.getContext('2d');
    sg.imageSmoothingEnabled = true;
    sg.imageSmoothingQuality = 'high';
    sg.drawImage(prev, 0, 0, pw, ph, 0, 0, sw, sh);
    prev = small;
    pw = sw;
    ph = sh;
  }
  return { canvas: small, sw: pw, sh: ph };
}

const pickLevel = (blur, fs) => {
  // Equivalent gaussian radius of a 2^n down/up sample ≈ 0.55·2^n px.
  if (blur < 1.2) return 0;
  if (blur < 2.6) return 2;
  if (blur < 5.5) return 4;
  if (blur < 11) return 8;
  return 16;
};

/**
 * tx.motion: 'rise-blur' | 'tracking' | 'mask-up' | 'word-blur' | 'neon' |
 *            'pop-chars' | 'slam' | 'words-focus' | 'karaoke'
 * tx.shimmer: moving highlight across a gradient fill.
 */
export function drawKineticText(l, tx, local, dur, R, W, H) {
  const k = H / 1080;
  const fs = tx.size * k;
  const type = tx.motion;
  const lsBase = (tx.letter || 0) * k;
  const lines = tx.content.split('\n');
  const lh = fs * 1.15;
  const x0 = R.x + tx.x * R.w;
  const yc = R.y + tx.y * R.h;
  const yTop = yc - ((lines.length - 1) * lh) / 2;
  const font = `${tx.italic ? 'italic ' : ''}${tx.weight} ${fs}px "${tx.font}", Inter, sans-serif`;

  // Shared exit: quick lift + blur + fade.
  const outLen = Math.min(0.45, dur * 0.18);
  const outP = easeInOut(clamp((dur - local) / outLen, 0, 1));

  l.save();
  l.font = font;
  l.textBaseline = 'middle';
  l.textAlign = 'left';
  if ('letterSpacing' in l) l.letterSpacing = '0px';

  let ls = lsBase;
  if (type === 'tracking') ls = lsBase + (1 - easeOut(prog(local, 0.05, 0.9))) * fs * 0.55;

  const wordList = tx.content.split(/\s+/).filter(Boolean);
  const allWords = wordList.length;
  // Emphasised words (chosen by FLARE 1.0) get the emphasis colour and a little lift.
  const norm = (w) => w.toLowerCase().replace(/[^a-z0-9\u00c0-\u024f]/g, '');
  const emph = new Set((tx.emphasis || []).map(norm));
  const emphWord = wordList.map((w) => emph.has(norm(w)));
  // Word timings (seconds from clip start) — captions carry Whisper's per-word times.
  const wt = Array.isArray(tx.wordTimes) && tx.wordTimes.length ? tx.wordTimes : null;
  let activeWord = -1;
  if (type === 'karaoke') {
    if (wt) {
      for (let i = 0; i < wt.length; i++) if (wt[i] <= local + 0.02) activeWord = i;
    } else activeWord = Math.min(allWords - 1, Math.floor((local / Math.max(dur, 0.01)) * allWords));
  }

  /* ---- 1 · layout + per-glyph animation state ---- */
  const glyphs = [];
  const lineInfo = [];
  let ci = 0;
  let wi = 0;
  lines.forEach((line, li) => {
    const chars = [...line];
    const widths = chars.map((c) => l.measureText(c).width);
    const lineW = widths.reduce((a, b) => a + b, 0) + ls * Math.max(0, chars.length - 1);
    const startX = tx.align === 'left' ? x0 : tx.align === 'right' ? x0 - lineW : x0 - lineW / 2;
    const y = yTop + li * lh;
    lineInfo.push({ startX, lineW, y });
    let x = startX;
    let inSpace = true;
    let ciw = 0;
    chars.forEach((ch, i) => {
      const w = widths[i];
      const gx = x;
      x += w + ls;
      if (/\s/.test(ch)) {
        if (!inSpace) wi++;
        inSpace = true;
        ci++;
        ciw = 0;
        return;
      }
      inSpace = false;
      const idx = ci++;
      const s = { ch, w, gx, cx: gx + w / 2, y, li, idx, wi, dx: 0, dy: 0, sc: 1, a: 1, blur: 0, fill: null, glow: 0, split: 0 };
      // Start time of this glyph's animation: the moment its word is spoken (captions),
      // or a stagger by position (titles).
      const wStart = wt ? wt[Math.min(s.wi, wt.length - 1)] ?? 0 : 0;
      const D = (k) => (wt ? wStart + ciw * 0.014 : idx * k);
      const DW = (k, base = 0) => (wt ? wStart : base + s.wi * k);
      const L = (len) => (wt ? Math.min(len, 0.32) : len);
      ciw++;
      switch (type) {
        case 'rise-blur': {
          const p = easeOut(prog(local, D(0.035), L(0.6)));
          s.dy = (1 - p) * fs * 0.55;
          s.blur = (1 - p) * fs * 0.22;
          s.sc = 1 + (1 - p) * 0.18;
          s.a = p;
          break;
        }
        case 'tracking':
          s.a = easeOut(prog(local, 0.05, 0.6));
          s.blur = (1 - s.a) * fs * 0.15;
          break;
        case 'mask-up':
          s.dy = (1 - easeOut(prog(local, D(0.03), L(0.55)))) * lh * 0.95;
          break;
        case 'word-blur': {
          const p = easeOut(prog(local, DW(0.14, 0.25), L(0.7)));
          s.blur = (1 - p) * fs * 0.3;
          s.a = p;
          s.dx = (1 - p) * fs * 0.15;
          break;
        }
        case 'neon': {
          const on = local > 0.75 || hash(idx, Math.floor(local * 22)) > 0.55 - local * 0.6;
          s.a = local < 0.05 ? 0 : on ? 1 : 0.18;
          s.glow = 0.75 + 0.25 * Math.sin(local * 3.2 + idx * 0.2);
          s.sc = 0.6 + 0.4 * back(prog(local, D(0.025), 0.4));
          break;
        }
        case 'pop-chars': {
          const p = prog(local, D(0.04), L(0.42));
          s.sc = p >= 1 ? 1 : 0.2 + 0.8 * back(p, 2.2);
          s.a = clamp(p * 2.5, 0, 1);
          break;
        }
        case 'slam': {
          const p = prog(local, D(0.018), 0.28);
          s.sc = p >= 1 ? 1 : 2.6 - 1.6 * easeOut(p);
          s.a = clamp(p * 3, 0, 1);
          const shake = Math.exp(-local * 6) * fs * 0.06;
          s.dx = Math.sin(local * 70 + idx) * shake;
          s.dy = Math.cos(local * 63 + idx * 2) * shake;
          s.split = clamp(1 - local / 0.6, 0, 1) * fs * 0.05 + (Math.sin(local * 9) > 0.96 ? fs * 0.03 : 0);
          s.blur = (1 - easeOut(p)) * fs * 0.1;
          break;
        }
        case 'words-focus': {
          const p = easeOut(prog(local, DW(0.12), L(0.75)));
          s.blur = (1 - p) * fs * 0.2;
          s.dy = (1 - p) * fs * 0.18;
          s.a = p;
          break;
        }
        case 'karaoke': {
          const p = prog(local, 0, 0.18);
          s.sc = p >= 1 ? 1 : 0.6 + 0.4 * back(p);
          s.a = clamp(p * 3, 0, 1);
          if (s.wi === activeWord) {
            s.fill = tx.highlight || '#ffe27a';
            s.sc *= 1.1;
            s.dy = -fs * 0.04;
          }
          break;
        }
        default:
          s.a = clamp(local / 0.3, 0, 1);
      }
      if (emphWord[s.wi] && tx.emphasisColor) {
        s.fill = s.fill || tx.emphasisColor;
        s.sc *= 1.06;
      }
      s.a *= outP;
      s.dy -= (1 - outP) * fs * 0.25;
      s.blur += (1 - outP) * fs * 0.12;
      glyphs.push(s);
    });
    if (!inSpace) wi++;
  });

  /* ---- 2 · draw every glyph once into a padded strip (sharp) ---- */
  const visible = glyphs.filter((g) => g.a > 0.003);
  if (!visible.length) {
    l.restore();
    return;
  }
  const maxBlur = Math.max(...visible.map((g) => g.blur));
  const glowColor = tx.glowColor || (type === 'neon' ? tx.color : null);
  const pad = Math.ceil(fs * (glowColor ? 0.6 : tx.shadow ? 0.38 : 0.3) + (tx.stroke ? fs * 0.12 : 0) + Math.min(maxBlur, fs * 0.4) * 2);
  const cellH = Math.ceil(lh + pad * 2);
  const MAXW = 4096;
  let cx = 0;
  let cy = 0;
  let stripW = 0;
  visible.forEach((g) => {
    const cw = Math.ceil(g.w + pad * 2);
    if (cx + cw > MAXW) {
      cx = 0;
      cy += cellH;
    }
    g.cellX = cx;
    g.cellY = cy;
    g.cellW = cw;
    cx += cw;
    stripW = Math.max(stripW, cx);
  });
  const stripH = cy + cellH;
  const strip = scratch('kt:strip', stripW, stripH);
  const sg = strip.getContext('2d');
  sg.font = font;
  sg.textBaseline = 'middle';
  sg.textAlign = 'left';
  if ('letterSpacing' in sg) sg.letterSpacing = '0px';
  const gradFor = (li) => {
    if (!(tx.gradient?.length > 1)) return tx.color;
    const { startX, lineW } = lineInfo[li];
    const g = sg.createLinearGradient(startX, -fs / 2, startX + lineW, fs / 2);
    const n = tx.gradient.length;
    tx.gradient.forEach((c, i) => g.addColorStop(i / (n - 1), c));
    if (tx.shimmer) {
      const ph = ((local * 0.42) % 1.7) - 0.35;
      if (ph > 0.02 && ph < 0.98) {
        const rgb = hexToRgb(tx.gradient[Math.min(n - 1, Math.round(ph * (n - 1)))]) || [255, 255, 255];
        const mix = `rgb(${Math.round(rgb[0] + (255 - rgb[0]) * 0.85)},${Math.round(rgb[1] + (255 - rgb[1]) * 0.85)},${Math.round(rgb[2] + (255 - rgb[2]) * 0.85)})`;
        g.addColorStop(clamp(ph - 0.06, 0, 1), tx.gradient[Math.min(n - 1, Math.floor(clamp(ph - 0.06, 0, 1) * (n - 1)))]);
        g.addColorStop(ph, mix);
        g.addColorStop(clamp(ph + 0.06, 0, 1), tx.gradient[Math.min(n - 1, Math.ceil(clamp(ph + 0.06, 0, 1) * (n - 1)))]);
      }
    }
    return g;
  };
  const fills = lineInfo.map((_, li) => gradFor(li));
  // Shadow / neon glow are baked into the strip once (not re-blurred per glyph).
  const passes = glowColor ? [{ c: glowColor, b: fs * 0.5 }, { c: glowColor, b: fs * 0.18 }] : tx.shadow ? [{ c: 'rgba(0,0,0,0.5)', b: fs * 0.22, oy: fs * 0.03 }] : [{ c: null }];
  passes.forEach((ps) => {
    sg.shadowColor = ps.c || 'transparent';
    sg.shadowBlur = ps.c ? ps.b : 0;
    sg.shadowOffsetY = ps.oy || 0;
    visible.forEach((g) => {
      // Translate so the line gradient keeps its on-screen alignment inside the cell.
      sg.setTransform(1, 0, 0, 1, g.cellX + pad - g.gx, g.cellY + pad + lh / 2);
      if (tx.stroke) {
        // Outline (reel-style captions): thick round-joined stroke under the fill.
        sg.strokeStyle = tx.stroke;
        sg.lineWidth = fs * (tx.strokeWidth || 0.16);
        sg.lineJoin = 'round';
        sg.strokeText(g.ch, g.gx, 0);
      }
      sg.fillStyle = g.fill || fills[g.li];
      sg.fillText(g.ch, g.gx, 0);
    });
  });
  sg.shadowColor = 'transparent';
  sg.shadowBlur = 0;
  sg.shadowOffsetY = 0;
  sg.setTransform(1, 0, 0, 1, 0, 0);

  /* ---- 3 · blurred copies only when something is blurred ---- */
  const levels = maxBlur >= 1.2 ? blurPyramid(strip, stripW, stripH, 'kt', 16) : null;

  /* ---- 4 · plates, then glyphs with their own transform / alpha / shadow ---- */
  if (tx.bg) {
    lineInfo.forEach(({ startX, lineW, y }) => {
      l.save();
      l.globalAlpha = outP * clamp(local / 0.25, 0, 1);
      l.fillStyle = tx.bg;
      l.beginPath();
      l.roundRect(startX - fs * 0.4, y - lh / 2 - fs * 0.08, lineW + fs * 0.8, lh + fs * 0.16, fs * 0.22);
      l.fill();
      l.restore();
    });
  }
  // Tracking highlight: a box that glides under the word being spoken right now.
  if (tx.trackBox && wordList.length) {
    const boxes = [];
    glyphs.forEach((g) => {
      const b = (boxes[g.wi] ||= { x0: Infinity, x1: -Infinity, y: g.y });
      b.x0 = Math.min(b.x0, g.gx);
      b.x1 = Math.max(b.x1, g.gx + g.w);
    });
    let a = -1;
    if (wt) {
      for (let i = 0; i < wt.length; i++) if (wt[i] <= local + 0.02) a = i;
    } else {
      a = Math.min(allWords - 1, Math.floor((local / Math.max(dur, 0.01)) * allWords));
    }
    const cur = boxes[a];
    if (cur && Number.isFinite(cur.x0)) {
      const prev = boxes[a - 1] && Number.isFinite(boxes[a - 1].x0) ? boxes[a - 1] : cur;
      const p = easeOut(clamp((local - (wt ? wt[a] : 0)) / 0.14, 0, 1));
      const x0 = prev.x0 + (cur.x0 - prev.x0) * p;
      const x1 = prev.x1 + (cur.x1 - prev.x1) * p;
      const y = prev.y + (cur.y - prev.y) * p;
      const padX = fs * 0.2;
      const bh = lh * 0.92;
      l.save();
      l.globalAlpha = outP * (wt ? clamp((local - wt[0]) / 0.1, 0, 1) : 1);
      l.fillStyle = tx.trackBox;
      l.beginPath();
      l.roundRect(x0 - padX, y - bh / 2, x1 - x0 + padX * 2, bh, bh * 0.24);
      l.fill();
      l.restore();
    }
  }
  visible.forEach((g) => {
    const lv = levels ? pickLevel(g.blur, fs) : 0;
    const src = lv ? levels[lv] : strip;
    l.save();
    if (type === 'mask-up') {
      const { y } = lineInfo[g.li];
      l.beginPath();
      l.rect(R.x, y - lh * 0.62, R.w, lh * 1.2);
      l.clip();
    }
    l.translate(g.cx + g.dx, g.y + g.dy);
    if (g.sc !== 1) l.scale(g.sc, g.sc);
    if (g.split > 0.5) {
      // Chromatic split (cheap: plain coloured glyphs, no filters)
      l.globalCompositeOperation = 'lighter';
      l.globalAlpha = g.a * 0.75;
      l.font = font;
      l.textBaseline = 'middle';
      l.fillStyle = '#2de2ff';
      l.fillText(g.ch, -g.w / 2 - g.split, 0);
      l.fillStyle = '#ff2dd4';
      l.fillText(g.ch, -g.w / 2 + g.split, 0);
      l.globalCompositeOperation = 'source-over';
    }
    l.globalAlpha = g.a * (g.glow ? 0.85 + 0.15 * g.glow : 1);
    l.drawImage(src, g.cellX, g.cellY, g.cellW, cellH, -g.w / 2 - pad, -lh / 2 - pad, g.cellW, cellH);
    l.restore();
  });
  l.restore();
}

/* ================================================================== */
/* Motion-graphics layers                                              */
/* ================================================================== */
/**
 * mg: { type, ...params }. `frame` is the composited picture so far (for glass).
 * Returns nothing; draws into `l` (a full-frame layer, W×H).
 */
export function drawMograph(l, mg, local, dur, W, H, frame) {
  const S = Math.min(W, H);
  const cx = W / 2;
  const cy = H * (mg.y ?? 0.5);
  const inP = easeOut(prog(local, mg.delay || 0, mg.inLen || 0.9));
  const outP = easeInOut(clamp((dur - local) / Math.min(0.5, dur * 0.2), 0, 1));
  const A = outP;
  l.save();
  switch (mg.type) {
    case 'grid-build': {
      // Dashed guides grow out from the centre, dots pop where they cross, slow drift.
      const cell = Math.round(S / (mg.cells || 7));
      const band = H * (mg.band || 0.3);
      const drift = (local * cell * 0.06) % cell;
      l.lineWidth = Math.max(1, H / 900);
      l.setLineDash([cell / 9, cell / 13]);
      l.lineDashOffset = -local * cell * 0.4;
      const col = mg.color || '255,255,255';
      for (let x = cx - Math.ceil(W / 2 / cell) * cell + drift; x <= W + cell; x += cell) {
        const d = Math.abs(x - cx) / (W / 2);
        const p = clamp((inP - d * 0.5) / 0.5, 0, 1);
        if (p <= 0) continue;
        const g = l.createLinearGradient(x, cy - band, x, cy + band);
        g.addColorStop(0, `rgba(${col},0)`);
        g.addColorStop(0.5, `rgba(${col},${0.28 * A * (1 - d * 0.6)})`);
        g.addColorStop(1, `rgba(${col},0)`);
        l.strokeStyle = g;
        l.beginPath();
        l.moveTo(x, cy - band * p);
        l.lineTo(x, cy + band * p);
        l.stroke();
      }
      for (let y = cy - Math.floor(band / cell) * cell; y <= cy + band; y += cell) {
        const fall = 1 - Math.abs(y - cy) / band;
        const g = l.createLinearGradient(0, y, W, y);
        g.addColorStop(0, `rgba(${col},0)`);
        g.addColorStop(0.5, `rgba(${col},${0.28 * A * fall})`);
        g.addColorStop(1, `rgba(${col},0)`);
        l.strokeStyle = g;
        l.beginPath();
        l.moveTo(cx - (W / 2) * inP, y);
        l.lineTo(cx + (W / 2) * inP, y);
        l.stroke();
        for (let x = cx - Math.ceil(W / 2 / cell) * cell + drift; x <= W + cell; x += cell) {
          const d = Math.abs(x - cx) / (W / 2);
          const p = clamp((inP - d * 0.5) / 0.5, 0, 1);
          if (p < 0.6) continue;
          const pop = back(clamp((p - 0.6) / 0.4, 0, 1));
          l.fillStyle = `rgba(${col},${0.42 * A * fall})`;
          l.beginPath();
          l.arc(x, y, Math.max(1.3, H / 420) * pop, 0, Math.PI * 2);
          l.fill();
        }
      }
      break;
    }
    case 'light-sweep': {
      // Soft diagonal streak of light travelling across the frame (screen-blended).
      const colors = mg.colors || ['#ff6a1a', '#ffb36b'];
      const period = mg.period || 3.2;
      const ph = ((local + (mg.offset || 0)) % period) / period;
      const x = -W * 0.6 + ph * W * 2.2;
      l.translate(x, H * 0.5);
      l.rotate((mg.angle ?? -24) * (Math.PI / 180));
      const bw = W * (mg.width || 0.35);
      const g = l.createLinearGradient(-bw / 2, 0, bw / 2, 0);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(0.35, colors[0]);
      g.addColorStop(0.5, colors[1] || colors[0]);
      g.addColorStop(0.65, colors[0]);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      l.globalAlpha = (mg.alpha ?? 0.45) * A * inP;
      l.fillStyle = g;
      l.fillRect(-bw / 2, -H * 1.5, bw, H * 3);
      break;
    }
    case 'node-arc': {
      // Reference 1: three nodes on a gently curved line, drawn in, then floating.
      const rx = W * 0.62;
      const sag = H * 0.035;
      const draw = easeInOut(prog(local, (mg.delay || 0) + 0.1, 0.8));
      l.globalAlpha = A;
      l.strokeStyle = 'rgba(255,255,255,0.85)';
      l.lineWidth = Math.max(1.5, H / 520);
      l.beginPath();
      const steps = 60;
      for (let i = 0; i <= steps * draw; i++) {
        const u = i / steps;
        const px = cx - rx + u * rx * 2;
        const py = cy + sag * 4 * (u - 0.5) ** 2 * 4 - sag;
        i ? l.lineTo(px, py) : l.moveTo(px, py);
      }
      l.stroke();
      const nodes = [0.22, 0.5, 0.78];
      nodes.forEach((u, i) => {
        const p = prog(local, (mg.delay || 0) + 0.45 + i * 0.12, 0.45);
        if (p <= 0) return;
        const s = back(p, 2);
        const px = cx - rx + u * rx * 2;
        const py = cy + sag * 4 * (u - 0.5) ** 2 * 4 - sag + Math.sin(local * 1.6 + i) * H * 0.004;
        const r = S * (i === 1 ? 0.07 : 0.055) * s;
        l.fillStyle = '#ffffff';
        l.shadowColor = 'rgba(0,0,0,0.45)';
        l.shadowBlur = r * 0.6;
        l.beginPath();
        l.arc(px, py, r, 0, Math.PI * 2);
        l.fill();
        l.shadowBlur = 0;
        // person glyph
        l.fillStyle = '#0b0b12';
        l.beginPath();
        l.arc(px, py - r * 0.22, r * 0.28, 0, Math.PI * 2);
        l.fill();
        l.beginPath();
        l.ellipse(px, py + r * 0.42, r * 0.5, r * 0.34, 0, Math.PI, 0);
        l.fill();
      });
      break;
    }
    case 'rings': {
      // Concentric rings radiating from the centre (reference 2 / 4).
      const period = mg.period || 2.6;
      const n = mg.count || 4;
      l.lineWidth = Math.max(1, H / 700);
      for (let i = 0; i < n; i++) {
        const ph = ((local / period + i / n) % 1);
        const r = S * (0.12 + ph * (mg.max || 0.55));
        l.strokeStyle = `rgba(${mg.color || '200,225,255'},${0.32 * (1 - ph) * A * inP})`;
        l.beginPath();
        l.arc(cx, cy, r, 0, Math.PI * 2);
        l.stroke();
      }
      break;
    }
    case 'glass-card': {
      // Reference 2: a frosted-glass panel that scales in behind the title.
      const p = back(prog(local, mg.delay || 0, 0.7), 1.2);
      const w = W * (mg.w || 0.7) * (0.9 + 0.1 * p);
      const h = H * (mg.h || 0.26) * (0.9 + 0.1 * p);
      const x = cx - w / 2;
      const y = cy - h / 2 + Math.sin(local * 1.1) * H * 0.004;
      const r = Math.min(w, h) * 0.12;
      const a = clamp(p, 0, 1) * A;
      l.globalAlpha = a;
      l.save();
      l.beginPath();
      l.roundRect(x, y, w, h, r);
      l.clip();
      if (frame) {
        const sb = softBlur(frame, W, H, 16, 'glass');
        l.imageSmoothingEnabled = true;
        l.imageSmoothingQuality = 'high';
        l.drawImage(sb.canvas, 0, 0, sb.sw, sb.sh, 0, 0, W, H);
        l.fillStyle = 'rgba(255,255,255,0.06)';
        l.fillRect(x, y, w, h);
      }
      const g = l.createLinearGradient(x, y, x + w, y + h);
      g.addColorStop(0, 'rgba(255,255,255,0.18)');
      g.addColorStop(0.5, 'rgba(255,255,255,0.05)');
      g.addColorStop(1, 'rgba(255,255,255,0.1)');
      l.fillStyle = g;
      l.fillRect(x, y, w, h);
      // moving sheen
      const sx = x - w + ((local * 0.35) % 1.4) * w * 2;
      const sg = l.createLinearGradient(sx, y, sx + w * 0.4, y + h);
      sg.addColorStop(0, 'rgba(255,255,255,0)');
      sg.addColorStop(0.5, 'rgba(255,255,255,0.14)');
      sg.addColorStop(1, 'rgba(255,255,255,0)');
      l.fillStyle = sg;
      l.fillRect(x, y, w, h);
      l.restore();
      l.globalAlpha = a;
      l.strokeStyle = 'rgba(255,255,255,0.35)';
      l.lineWidth = Math.max(1, H / 600);
      l.beginPath();
      l.roundRect(x, y, w, h, r);
      l.stroke();
      break;
    }
    case 'shards': {
      // Floating pale crystals drifting in depth (reference 2).
      const n = mg.count || 5;
      for (let i = 0; i < n; i++) {
        const side = i % 2 ? 1 : -1;
        const bx = cx + side * W * (0.3 + hash(i, 1) * 0.22);
        const by = H * (0.2 + hash(i, 2) * 0.6);
        const s = S * (0.05 + hash(i, 3) * 0.07);
        const px = bx + Math.sin(local * (0.4 + hash(i, 4) * 0.4) + i) * W * 0.02;
        const py = by + Math.cos(local * (0.35 + hash(i, 5) * 0.3) + i) * H * 0.02;
        const rot = local * (0.25 + hash(i, 6) * 0.4) * side + i;
        l.save();
        l.translate(px, py);
        l.rotate(rot);
        l.globalAlpha = (0.55 + hash(i, 7) * 0.35) * A * inP;
        if (hash(i, 8) > 0.5) l.globalAlpha *= 0.7; // depth: farther shards are fainter
        const g = l.createLinearGradient(-s, -s, s, s);
        g.addColorStop(0, '#f2f8ff');
        g.addColorStop(0.55, '#9fb8cc');
        g.addColorStop(1, '#3d5566');
        l.fillStyle = g;
        l.beginPath();
        l.moveTo(0, -s);
        l.lineTo(s * 0.85, -s * 0.15);
        l.lineTo(s * 0.35, s * 0.9);
        l.lineTo(-s * 0.8, s * 0.35);
        l.closePath();
        l.fill();
        l.restore();
      }
      break;
    }
    case 'chart-line': {
      // Reference 4: a glowing line chart drawing itself upward.
      const pts = [
        [0.04, 0.92],
        [0.28, 0.42],
        [0.46, 0.82],
        [0.7, 0.18],
        [0.96, 0.02],
      ];
      const draw = easeInOut(prog(local, mg.delay || 0, mg.inLen || 1.4));
      const segs = pts.length - 1;
      l.globalAlpha = (mg.alpha ?? 0.55) * A;
      l.strokeStyle = mg.color || '#7f9dff';
      l.lineWidth = Math.max(3, H / 170);
      l.lineJoin = 'round';
      l.lineCap = 'round';
      l.shadowColor = mg.color || '#7f9dff';
      l.shadowBlur = H / 60;
      l.beginPath();
      let last = null;
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        if (t > draw) {
          const a = pts[i - 1];
          const b = pts[i];
          const f = (draw - (i - 1) / segs) * segs;
          last = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
          l.lineTo(last[0] * W, last[1] * H);
          break;
        }
        const [px, py] = pts[i];
        last = [px, py];
        i ? l.lineTo(px * W, py * H) : l.moveTo(px * W, py * H);
      }
      l.stroke();
      if (last && draw < 1) {
        l.fillStyle = '#ffffff';
        l.beginPath();
        l.arc(last[0] * W, last[1] * H, Math.max(3, H / 140), 0, Math.PI * 2);
        l.fill();
      }
      break;
    }
    case 'bolts': {
      // Lightning strikes + flash on every cut / beat (FLAMESONE identity).
      const times = mg.times || [];
      for (let bi = 0; bi < times.length; bi++) {
        const dt = local - times[bi];
        if (dt < 0 || dt > 0.22) continue;
        const life = 1 - dt / 0.22;
        // flash
        l.globalCompositeOperation = 'lighter';
        l.globalAlpha = 0.3 * life * life * A;
        l.fillStyle = '#b9a6ff';
        l.fillRect(0, 0, W, H);
        l.globalAlpha = life * A;
        for (let k = 0; k < 2; k++) {
          const sx = W * (0.15 + hash(bi, k, 1) * 0.7);
          let x = sx;
          let y = -H * 0.02;
          l.beginPath();
          l.moveTo(x, y);
          const steps = 9;
          for (let s = 1; s <= steps; s++) {
            x += (hash(bi, k, s, 2) - 0.5) * W * 0.12;
            y += (H * (0.55 + hash(bi, k, 3) * 0.35)) / steps;
            l.lineTo(x, y);
          }
          const g = l.createLinearGradient(sx, 0, x, y);
          g.addColorStop(0, '#5be0ff');
          g.addColorStop(0.5, '#ffffff');
          g.addColorStop(1, '#ff5fc8');
          l.strokeStyle = g;
          l.shadowColor = '#7b4dff';
          l.shadowBlur = H / 35;
          l.lineWidth = Math.max(2, H / 260) * (0.6 + life * 0.6);
          l.stroke();
        }
        l.globalCompositeOperation = 'source-over';
      }
      break;
    }
    case 'speedlines': {
      // Radial streaks burst out from the centre, then calm down.
      const n = mg.count || 46;
      const burst = 1 - prog(local, 0, mg.inLen || 0.9);
      const idle = 0.25;
      l.globalCompositeOperation = 'lighter';
      for (let i = 0; i < n; i++) {
        const ang = hash(i, 11) * Math.PI * 2;
        const sp = 0.6 + hash(i, 12) * 0.8;
        const ph = ((local * sp + hash(i, 13)) % 1);
        const r0 = S * (0.18 + ph * 0.9);
        const len = S * (0.05 + hash(i, 14) * 0.12) * (0.4 + burst * 1.2);
        const a = (burst * 0.6 + idle * 0.35) * (1 - ph) * A;
        if (a < 0.01) continue;
        l.strokeStyle = `rgba(${hash(i, 15) > 0.5 ? '91,224,255' : '255,95,200'},${a})`;
        l.lineWidth = Math.max(1, H / 500);
        l.beginPath();
        l.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0);
        l.lineTo(cx + Math.cos(ang) * (r0 + len), cy + Math.sin(ang) * (r0 + len));
        l.stroke();
      }
      l.globalCompositeOperation = 'source-over';
      break;
    }
    case 'underline': {
      const p = easeInOut(prog(local, mg.delay || 0.35, 0.7));
      const w = W * (mg.w || 0.32) * p;
      const g = l.createLinearGradient(cx - w / 2, 0, cx + w / 2, 0);
      (mg.colors || ['#3d8bff', '#b04de0', '#ff5fc8']).forEach((c, i, a) => g.addColorStop(i / (a.length - 1), c));
      l.globalAlpha = A;
      l.fillStyle = g;
      l.beginPath();
      l.roundRect(cx - w / 2, cy - H * 0.003, w, H * 0.006, H * 0.003);
      l.fill();
      break;
    }
    case 'beam': {
      // Soft light rays from above (cinematic haze).
      const breathe = 0.75 + 0.25 * Math.sin(local * 0.9);
      const g = l.createRadialGradient(cx, -H * 0.15, 0, cx, -H * 0.15, H * 1.1);
      g.addColorStop(0, `rgba(${mg.color || '180,215,235'},${0.5 * breathe})`);
      g.addColorStop(0.45, `rgba(${mg.color || '180,215,235'},${0.12 * breathe})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      l.globalAlpha = A * inP;
      l.fillStyle = g;
      l.fillRect(0, 0, W, H);
      break;
    }
    case 'bubble': {
      // Keyword bubble (reference: glowing glass circles "Delhi", "Mumbai"):
      // a lens that magnifies the shot, a glowing rim and the spoken keyword.
      const p = prog(local, mg.delay || 0, 0.45);
      if (p <= 0) break;
      const sc = back(p, 1.9);
      const r = S * (mg.r || 0.13) * sc;
      const bx = W * (mg.x ?? 0.5);
      const by = H * (mg.y ?? 0.3) + Math.sin(local * 1.7 + (mg.x || 0) * 9) * H * 0.006;
      l.globalAlpha = A * clamp(p * 2, 0, 1);
      l.save();
      l.beginPath();
      l.arc(bx, by, r, 0, Math.PI * 2);
      l.clip();
      if (frame) {
        // magnified view of the frame behind the bubble (2.2×), slowly drifting
        const z = 2.2;
        const fx = bx + Math.sin(local * 0.6) * r * 0.2;
        const sw = (r * 2) / z;
        l.drawImage(frame, fx - sw / 2, by - sw / 2, sw, sw, bx - r, by - r, r * 2, r * 2);
      }
      const ig = l.createRadialGradient(bx, by - r * 0.3, r * 0.1, bx, by, r);
      ig.addColorStop(0, 'rgba(255,255,255,0.12)');
      ig.addColorStop(0.7, 'rgba(10,20,40,0.25)');
      ig.addColorStop(1, 'rgba(10,20,40,0.6)');
      l.fillStyle = ig;
      l.fillRect(bx - r, by - r, r * 2, r * 2);
      l.restore();
      // rim
      l.lineWidth = Math.max(2, r * 0.07);
      l.strokeStyle = mg.rim || '#7fd4ff';
      l.shadowColor = mg.rim || '#7fd4ff';
      l.shadowBlur = r * 0.35;
      l.beginPath();
      l.arc(bx, by, r, 0, Math.PI * 2);
      l.stroke();
      l.shadowBlur = 0;
      // label
      if (mg.label) {
        const fsz = Math.max(10, r * 0.34);
        l.font = `600 ${fsz}px "Inter", sans-serif`;
        l.textAlign = 'center';
        l.textBaseline = 'middle';
        l.shadowColor = 'rgba(0,0,0,0.7)';
        l.shadowBlur = fsz * 0.5;
        l.fillStyle = '#ffffff';
        l.fillText(mg.label, bx, by + r * 0.05, r * 1.8);
      }
      break;
    }
    case 'pills': {
      // Keyword pill tags popping in one after another (reference: red tags).
      const labels = mg.labels || [];
      const fsz = S * (mg.size || 0.032);
      l.font = `700 ${fsz}px "Inter", sans-serif`;
      l.textBaseline = 'middle';
      l.textAlign = 'center';
      const padX = fsz * 0.9;
      const ph = fsz * 2;
      const gap = fsz * 0.6;
      const widths = labels.map((t) => l.measureText(t).width + padX * 2);
      // lay out in rows that fit 90% of the width
      const rows = [];
      let row = [];
      let rw = 0;
      widths.forEach((w, i) => {
        if (row.length && rw + gap + w > W * 0.9) {
          rows.push({ items: row, w: rw });
          row = [];
          rw = 0;
        }
        rw += (row.length ? gap : 0) + w;
        row.push(i);
      });
      if (row.length) rows.push({ items: row, w: rw });
      const y0 = H * (mg.y ?? 0.2) - ((rows.length - 1) * (ph + gap)) / 2;
      rows.forEach((rw2, ri) => {
        let x = W / 2 - rw2.w / 2;
        rw2.items.forEach((i) => {
          const w = widths[i];
          const p = prog(local, mg.delays ? mg.delays[i] ?? 0 : (mg.delay || 0) + i * (mg.stagger ?? 0.28), 0.4);
          if (p > 0) {
            const sc = back(p, 2.2);
            const cx = x + w / 2;
            const cy = y0 + ri * (ph + gap);
            l.save();
            l.globalAlpha = A * clamp(p * 2.5, 0, 1);
            l.translate(cx, cy);
            l.scale(sc, sc);
            const g = l.createLinearGradient(-w / 2, 0, w / 2, 0);
            (mg.colors || ['#ff4d4d', '#d10f2f']).forEach((c, k, a) => g.addColorStop(k / (a.length - 1), c));
            l.fillStyle = g;
            l.shadowColor = 'rgba(0,0,0,0.35)';
            l.shadowBlur = fsz * 0.6;
            l.shadowOffsetY = fsz * 0.15;
            l.beginPath();
            l.roundRect(-w / 2, -ph / 2, w, ph, ph / 2);
            l.fill();
            l.shadowColor = 'transparent';
            l.fillStyle = mg.textColor || '#ffffff';
            l.fillText(labels[i], 0, fsz * 0.04);
            l.restore();
          }
          x += w + gap;
        });
      });
      break;
    }
    case 'scrim': {
      const p = easeOut(prog(local, 0, 0.4));
      const h = H * (mg.h || 0.3) * 1.3;
      const g = l.createLinearGradient(0, cy - h / 2, 0, cy + h / 2);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(0.5, `rgba(0,0,0,${0.42 * A * p})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      l.fillStyle = g;
      l.fillRect(0, cy - h / 2, W, h);
      break;
    }
    case 'ribbons': {
      // Glowing curved light ribbons sweeping in from the corners (Motion Grid / Lightning).
      // Each ribbon breathes slowly and flares on every beat of the music.
      const cols = mg.colors || ['#ff7a1a', '#ffb347'];
      const pulse = beatPulse(mg.beats, local);
      const n = mg.count || 2;
      l.globalCompositeOperation = 'lighter';
      for (let i = 0; i < n; i++) {
        const top = i % 2 === 0;
        const drift = Math.sin(local * 0.35 + i * 1.7);
        const drift2 = Math.cos(local * 0.27 + i);
        const p0 = top ? [-0.1 * W, (0.3 + 0.04 * drift) * H] : [0.35 * W, 1.08 * H];
        const p3 = top ? [0.75 * W, -0.06 * H] : [1.1 * W, (0.68 + 0.04 * drift2) * H];
        const c1 = top ? [0.25 * W, (0.05 + 0.06 * drift2) * H] : [0.7 * W, (1.02 + 0.03 * drift) * H];
        const c2 = top ? [0.42 * W, (0.28 + 0.05 * drift) * H] : [0.78 * W, (0.72 + 0.05 * drift2) * H];
        const reveal = easeOut(prog(local, (mg.delay || 0) + i * 0.15, 1.1));
        const glow = (0.55 + 0.45 * pulse) * A * reveal;
        const passes = [
          [S * 0.05, 0.08],
          [S * 0.018, 0.22],
          [S * 0.005, 0.9],
        ];
        for (const [lw, a] of passes) {
          const g = l.createLinearGradient(p0[0], p0[1], p3[0], p3[1]);
          g.addColorStop(0, 'rgba(0,0,0,0)');
          g.addColorStop(0.3, cols[0]);
          g.addColorStop(0.7, cols[1] || cols[0]);
          g.addColorStop(1, 'rgba(0,0,0,0)');
          l.strokeStyle = g;
          l.lineWidth = lw * (mg.width || 1);
          l.lineCap = 'round';
          l.globalAlpha = a * glow * (mg.alpha ?? 1);
          l.beginPath();
          l.moveTo(p0[0], p0[1]);
          // draw only the revealed part of the curve
          const steps = 48;
          for (let k = 1; k <= steps * reveal; k++) {
            const u = k / steps;
            const v = 1 - u;
            l.lineTo(v * v * v * p0[0] + 3 * v * v * u * c1[0] + 3 * v * u * u * c2[0] + u * u * u * p3[0], v * v * v * p0[1] + 3 * v * v * u * c1[1] + 3 * v * u * u * c2[1] + u * u * u * p3[1]);
          }
          l.stroke();
        }
      }
      l.globalCompositeOperation = 'source-over';
      break;
    }
    case 'perspective-grid': {
      // A glowing 3D floor grid receding to the horizon, scrolling toward the viewer.
      const hy = H * (mg.horizon ?? 0.66);
      const vx = W / 2;
      const col = mg.color || '255,138,40';
      const pulse = beatPulse(mg.beats, local);
      const fade = A * easeOut(prog(local, mg.delay || 0, 0.9)) * (mg.alpha ?? 0.6);
      l.lineWidth = Math.max(1, H / 700);
      l.globalCompositeOperation = 'lighter';
      // converging lines
      const nV = 14;
      for (let i = -nV; i <= nV; i++) {
        const xb = vx + (i / nV) * W * 1.6;
        const g = l.createLinearGradient(vx, hy, xb, H);
        g.addColorStop(0, `rgba(${col},0)`);
        g.addColorStop(1, `rgba(${col},${0.5 * fade})`);
        l.strokeStyle = g;
        l.beginPath();
        l.moveTo(vx + (i / nV) * W * 0.08, hy);
        l.lineTo(xb, H);
        l.stroke();
      }
      // horizontal lines (perspective spacing, scrolling)
      const speed = 0.35 + 0.4 * pulse;
      const ph = (local * speed) % 1;
      for (let k = 0; k < 12; k++) {
        const z = (k + 1 - ph) / 12; // 0 = horizon, 1 = near
        const y = hy + (H - hy) * z * z;
        l.strokeStyle = `rgba(${col},${(0.12 + 0.55 * z) * fade * (0.7 + 0.5 * pulse)})`;
        l.beginPath();
        l.moveTo(0, y);
        l.lineTo(W, y);
        l.stroke();
      }
      // horizon glow
      const hg = l.createLinearGradient(0, hy - H * 0.05, 0, hy + H * 0.05);
      hg.addColorStop(0, `rgba(${col},0)`);
      hg.addColorStop(0.5, `rgba(${col},${0.35 * fade})`);
      hg.addColorStop(1, `rgba(${col},0)`);
      l.fillStyle = hg;
      l.fillRect(0, hy - H * 0.05, W, H * 0.1);
      l.globalCompositeOperation = 'source-over';
      break;
    }
    case 'glass-panes': {
      // Large frosted glass panes drifting at the edges, refracting the picture behind them.
      const n = mg.count || 2;
      const sb = frame ? softBlur(frame, W, H, 16, 'panes') : null;
      for (let i = 0; i < n; i++) {
        const side = i % 2 === 0 ? 1 : -1;
        const pw = W * (0.55 + 0.1 * hash(i, 3));
        const ph = H * (0.38 + 0.1 * hash(i, 4));
        const px = W / 2 + side * W * (0.42 + 0.05 * Math.sin(local * 0.25 + i));
        const py = H * (i % 2 === 0 ? 0.2 : 0.82) + Math.cos(local * 0.22 + i) * H * 0.015;
        const rot = side * (0.18 + 0.03 * Math.sin(local * 0.3 + i));
        const a = A * easeOut(prog(local, (mg.delay || 0) + i * 0.2, 1));
        l.save();
        l.translate(px, py);
        l.rotate(rot);
        const r = Math.min(pw, ph) * 0.16;
        l.beginPath();
        l.roundRect(-pw / 2, -ph / 2, pw, ph, r);
        l.save();
        l.clip();
        l.globalAlpha = 0.85 * a;
        if (sb) {
          l.rotate(-rot);
          l.translate(-px, -py);
          l.filter = 'brightness(1.25) saturate(1.2)';
          l.drawImage(sb.canvas, 0, 0, sb.sw, sb.sh, 0, 0, W, H);
          l.filter = 'none';
          l.translate(px, py);
          l.rotate(rot);
        }
        const tint = l.createLinearGradient(-pw / 2, -ph / 2, pw / 2, ph / 2);
        tint.addColorStop(0, `rgba(${mg.tint || '120,230,235'},0.18)`);
        tint.addColorStop(1, 'rgba(255,255,255,0.04)');
        l.fillStyle = tint;
        l.fillRect(-pw / 2, -ph / 2, pw, ph);
        l.restore();
        const edge = l.createLinearGradient(-pw / 2, -ph / 2, pw / 2, ph / 2);
        edge.addColorStop(0, `rgba(255,255,255,${0.55 * a})`);
        edge.addColorStop(0.5, `rgba(255,255,255,${0.08 * a})`);
        edge.addColorStop(1, `rgba(${mg.tint || '120,230,235'},${0.5 * a})`);
        l.strokeStyle = edge;
        l.lineWidth = Math.max(1.5, S / 360);
        l.stroke();
        l.restore();
      }
      break;
    }
    case 'fluid': {
      // Soft pastel fluid waves flowing at the edges (Bright Glow); amplitude follows the beat.
      const cols = mg.colors || ['#7aa8ff', '#c9a4ff', '#ffc4ec'];
      const pulse = beatPulse(mg.beats, local);
      const a = A * easeOut(prog(local, mg.delay || 0, 1.1)) * (mg.alpha ?? 0.55);
      l.globalCompositeOperation = mg.blend || 'screen';
      const wave = (yBase, amp, ph, colA, colB, fromTop) => {
        const g = l.createLinearGradient(0, yBase - amp * 2, W, yBase + amp * 2);
        g.addColorStop(0, colA);
        g.addColorStop(1, colB);
        l.fillStyle = g;
        l.beginPath();
        l.moveTo(0, fromTop ? 0 : H);
        for (let x = 0; x <= W; x += W / 40) {
          const u = x / W;
          const y = yBase + Math.sin(u * 4.2 + local * 0.7 + ph) * amp * (1 + 0.5 * pulse) + Math.sin(u * 9 - local * 0.4 + ph) * amp * 0.25;
          l.lineTo(x, y);
        }
        l.lineTo(W, fromTop ? 0 : H);
        l.closePath();
        l.fill();
      };
      l.globalAlpha = a;
      wave(H * 0.12, H * 0.05, 0, cols[0], 'rgba(255,255,255,0)', true);
      wave(H * 0.88, H * 0.05, 1.7, 'rgba(255,255,255,0)', cols[1], false);
      l.globalAlpha = a * 0.7;
      wave(H * 0.93, H * 0.035, 3.1, cols[2] || cols[0], 'rgba(255,255,255,0)', false);
      l.globalCompositeOperation = 'source-over';
      break;
    }
    case 'silver-curves': {
      // Brushed-metal curved surfaces gliding in the corners (Pure Minimal).
      const a = A * easeOut(prog(local, mg.delay || 0, 1.2)) * (mg.alpha ?? 0.55);
      const shape = (top) => {
        const d = Math.sin(local * 0.2 + (top ? 0 : 2)) * H * 0.02;
        l.beginPath();
        if (top) {
          l.moveTo(W * 0.35, -2);
          l.bezierCurveTo(W * 0.6, H * 0.08 + d, W * 0.8, H * 0.12 + d, W + 2, H * 0.26 + d);
          l.lineTo(W + 2, -2);
        } else {
          l.moveTo(-2, H * 0.86 - d);
          l.bezierCurveTo(W * 0.3, H * 0.8 - d, W * 0.65, H * 0.74 - d, W + 2, H * 0.66 - d);
          l.lineTo(W + 2, H + 2);
          l.lineTo(-2, H + 2);
        }
        l.closePath();
      };
      for (const top of [true, false]) {
        shape(top);
        const g = top ? l.createLinearGradient(W * 0.4, 0, W, H * 0.3) : l.createLinearGradient(0, H * 0.7, W, H);
        g.addColorStop(0, `rgba(210,212,220,${0.5 * a})`);
        g.addColorStop(0.45, `rgba(60,62,70,${0.7 * a})`);
        g.addColorStop(1, `rgba(20,20,24,${0.85 * a})`);
        l.fillStyle = g;
        l.fill();
        // specular edge line sliding along the curve
        l.save();
        shape(top);
        l.clip();
        const sx = ((local * 0.12 + (top ? 0 : 0.5)) % 1.4) * W * 1.4 - W * 0.2;
        const hl = l.createLinearGradient(sx - W * 0.15, 0, sx + W * 0.15, 0);
        hl.addColorStop(0, 'rgba(255,255,255,0)');
        hl.addColorStop(0.5, `rgba(255,255,255,${0.25 * a})`);
        hl.addColorStop(1, 'rgba(255,255,255,0)');
        l.fillStyle = hl;
        l.fillRect(0, 0, W, H);
        l.restore();
      }
      break;
    }
    case 'streaks': {
      // Diagonal light streaks shooting across on beats (Lightning Kinetic).
      const cols = mg.colors || ['#9b6bff', '#e0c8ff'];
      const times = (mg.beats && mg.beats.length ? mg.beats : Array.from({ length: Math.ceil(dur / 0.9) }, (_, k) => k * 0.9)).filter((b) => b <= local && local - b < 0.55);
      l.globalCompositeOperation = 'lighter';
      for (const b of times) {
        const k = Math.round(b * 100);
        const life = (local - b) / 0.55;
        for (let j = 0; j < 3; j++) {
          const yy = H * (0.1 + hash(k, j, 1) * 0.8);
          const len = W * (0.25 + hash(k, j, 2) * 0.35);
          const x = -len + (W + len * 2) * easeOut(life) * (0.8 + hash(k, j, 3) * 0.4);
          const ang = -0.38;
          l.save();
          l.translate(x, yy);
          l.rotate(ang);
          const g = l.createLinearGradient(-len, 0, 0, 0);
          g.addColorStop(0, 'rgba(0,0,0,0)');
          g.addColorStop(0.7, cols[0]);
          g.addColorStop(1, cols[1] || '#fff');
          l.strokeStyle = g;
          l.globalAlpha = (1 - life) * A * (mg.alpha ?? 0.8);
          l.lineWidth = Math.max(2, S / 150) * (1 - life * 0.5);
          l.lineCap = 'round';
          l.shadowColor = cols[0];
          l.shadowBlur = S / 40;
          l.beginPath();
          l.moveTo(-len, 0);
          l.lineTo(0, 0);
          l.stroke();
          l.restore();
        }
      }
      l.globalCompositeOperation = 'source-over';
      break;
    }
    case 'callout': {
      // Dynamic callout: a pulsing marker on the subject, a leader line drawing out,
      // and a label card popping in — timed to the moment the word is spoken.
      const px = W * (mg.x ?? 0.5);
      const py = H * (mg.y ?? 0.45);
      const side = mg.side || 1;
      const lx = px + side * W * (mg.dx ?? 0.22);
      const ly = py - H * (mg.dy ?? 0.12);
      const col = mg.color || '#ffffff';
      const accent = mg.accent || '#7b4dff';
      const pDot = back(prog(local, 0, 0.3), 2);
      const pLine = easeInOut(prog(local, 0.12, 0.35));
      const pCard = back(prog(local, 0.38, 0.4), 1.8);
      l.globalAlpha = A;
      // marker + ripple
      const ring = (local * 1.4) % 1;
      l.strokeStyle = accent;
      l.lineWidth = Math.max(1.5, S / 400);
      l.globalAlpha = A * (1 - ring) * 0.8;
      l.beginPath();
      l.arc(px, py, S * (0.012 + ring * 0.04), 0, Math.PI * 2);
      l.stroke();
      l.globalAlpha = A;
      l.fillStyle = accent;
      l.beginPath();
      l.arc(px, py, S * 0.011 * pDot, 0, Math.PI * 2);
      l.fill();
      l.fillStyle = '#fff';
      l.beginPath();
      l.arc(px, py, S * 0.005 * pDot, 0, Math.PI * 2);
      l.fill();
      // leader line (elbow)
      const ex = px + (lx - px) * 0.55;
      l.strokeStyle = col;
      l.lineWidth = Math.max(1.5, S / 420);
      l.beginPath();
      l.moveTo(px, py);
      const segA = Math.min(1, pLine * 2);
      const segB = Math.max(0, pLine * 2 - 1);
      l.lineTo(px + (ex - px) * segA, py + (ly - py) * segA);
      if (segB > 0) l.lineTo(ex + (lx - ex) * segB, ly);
      l.stroke();
      // label card
      if (pCard > 0 && mg.label) {
        const fsz = S * (mg.size || 0.045);
        l.font = `700 ${fsz}px "${mg.font || 'Sora'}", Inter, sans-serif`;
        const tw = l.measureText(mg.label).width;
        const bw = tw + fsz * 1.2;
        const bh = fsz * 1.8;
        const bx = side > 0 ? lx : lx - bw;
        l.save();
        l.translate(bx + bw / 2, ly);
        l.scale(pCard, pCard);
        const g = l.createLinearGradient(-bw / 2, 0, bw / 2, 0);
        g.addColorStop(0, mg.cardA || 'rgba(20,20,30,0.78)');
        g.addColorStop(1, mg.cardB || 'rgba(40,30,70,0.78)');
        l.fillStyle = g;
        l.beginPath();
        l.roundRect(-bw / 2, -bh / 2, bw, bh, bh * 0.28);
        l.fill();
        l.strokeStyle = accent;
        l.lineWidth = Math.max(1, S / 600);
        l.stroke();
        l.fillStyle = mg.textColor || '#ffffff';
        l.textAlign = 'center';
        l.textBaseline = 'middle';
        l.fillText(mg.label, 0, fsz * 0.04);
        l.restore();
      }
      break;
    }
    case 'wash': {
      // Colour wash (Bright Glow's airy lavender veil).
      l.globalAlpha = (mg.alpha ?? 0.35) * A * inP;
      const g = l.createLinearGradient(0, 0, W, H);
      (mg.colors || ['#eef0ff', '#cfd5ff']).forEach((c, i, a) => g.addColorStop(i / (a.length - 1), c));
      l.fillStyle = g;
      l.fillRect(0, 0, W, H);
      break;
    }
    default:
      break;
  }
  l.restore();
}

export const MOGRAPH_TYPES = ['grid-build', 'light-sweep', 'node-arc', 'rings', 'glass-card', 'shards', 'chart-line', 'bolts', 'speedlines', 'underline', 'beam', 'wash', 'bubble', 'pills', 'scrim', 'ribbons', 'perspective-grid', 'glass-panes', 'fluid', 'silver-curves', 'streaks', 'callout'];
