/*
 * FLARE EDIT glow & neon titles: glowing, neon-tube, light-ray, scan, flame and handwritten write-on looks.
 * Pure Canvas 2D, so the preview, the thumbnails and the export all match.
 * Editable: text (line 1 / line 2), text colour (color), glow colour (accent), font, size, position.
 */
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const easeOut = (p) => 1 - (1 - clamp(p)) ** 3;
const TAU = Math.PI * 2;
const hash = (a, b = 0) => {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
function rgba(hex, a) {
  const h = String(hex || '#ffffff').replace('#', '');
  const f = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.padEnd(6, '0');
  const n = parseInt(f.slice(0, 6), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/** The glow / neon title designs. */
export const GLOW_TITLES = [
  // [name, glow style, line 1, line 2, font, weight, italic, text colour, glow colour, upper]
  ['Basic Glowing Title 02', 'soft', 'Basic Glowing', '', 'Segoe Script', 400, false, '#ffffff', '#ffffff', false],
  ['Basic Glowing Title 03', 'flare', 'BASIC GLOWING', '', 'Inter', 800, false, '#ffffff', '#cfe3ff', true],
  ['Basic Glowing Title 04', 'sparkle', 'BASIC GLOWING', '', 'Georgia', 700, false, '#ffffff', '#ffffff', true],
  ['Basic Glowing Title 05', 'streaks', 'BASIC GLOWING', '', 'Inter', 800, false, '#ffffff', '#9fd0ff', true],
  ['Basic Glowing Title 06', 'halo', 'GLOWING', '', 'Inter', 700, false, '#ffffff', '#ffffff', true],
  ['Basic Glowing Title 10', 'flame', 'GLOW', '', 'Impact', 900, false, '#ffd23f', '#ff5a1f', true],
  ['Neon Motion Title 04', 'tube', 'NIGHT', '', 'Sora', 800, false, '#e9fdff', '#2de2ff', true],
  ['Neon Motion Title 10', 'tube', 'Rain', '', 'Inter', 600, false, '#ffeef8', '#ff7ac8', false],
  ['Neon Style Title 01', 'halo', 'GLOWING', '', 'Inter', 600, false, '#f2f2f2', '#bfc6d6', true],
  ['Neon Style Title 02', 'gradient', 'NEON LIGHT', '', 'Sora', 700, false, '#2de2ff', '#ff3df0', true],
  ['Neon Style Title 06', 'soft', 'Shining', '', 'Inter', 700, false, '#fff27a', '#ffd23f', false],
  ['Light First Dance', 'write', 'First', 'Dance', 'Segoe Script', 400, false, '#dff6ff', '#7fd6ff', false],
  ['Glow FX Title 06', 'motion', 'FOLLOW ME', '', 'Inter', 900, true, '#ffffff', '#ffffff', true],
  ['Glow Scan Title 05', 'scan', 'GAMESTART', '', 'Sora', 800, true, '#f2f4ff', '#ff2a3d', true],
  ['Dynamic Title 1', 'shake', 'shake baby', '', 'Inter', 900, false, '#ffffff', '#ffffff', false],
  ['Neon VFX Title 11', 'rainbow', 'WELCOME', '', 'Sora', 800, false, '#ffffff', '#ff3df0', true],
  ['Ray Text Effect 01', 'rays', 'THANKS', '', 'Inter', 900, true, '#ffffff', '#6aa8ff', true],
  ['Neon Cyberpunk City', 'cyber', 'Cyberpunk', 'City', 'Segoe Script', 400, false, '#2de2ff', '#ff2a3d', false],
  ['Neon Light Title 05', 'chrome', 'START', '', 'Inter', 900, true, '#e8ecf4', '#9fb4d8', true],
  ['Cool Text Title 06', 'soft', 'Thank you', '', 'Segoe Print', 400, false, '#ffffff', '#ffffff', false],
];

function measure(l, s, font) {
  l.font = font;
  return l.measureText(s).width;
}

/** Draws one glow title. Returns true. */
export function drawGlowTitle(l, tx, st, local, dur, R, W, H) {
  const lines = String(tx.content ?? st.content).split('\n');
  let t1 = lines[0] ?? '';
  let t2 = lines.slice(1).join(' ');
  if (st.upper) {
    t1 = t1.toUpperCase();
    t2 = t2.toUpperCase();
  }
  const kind = st.glow;
  let k = (H / 1080) * ((tx.size || 100) / 100);
  const face = tx.font || st.font || 'Inter';
  const fam = `"${face}", ${/Script|Print/.test(face) ? '"Brush Script MT", "Comic Sans MS", cursive' : 'Inter, sans-serif'}`;
  const weight = tx.weight || st.weight || 700;
  const italic = (tx.italic ?? st.italic) ? 'italic ' : '';
  const fontAt = (px) => `${italic}${weight} ${px}px ${fam}`;
  {
    const w0 = measure(l, t1, fontAt(130 * k));
    const maxW = R.w * 0.84;
    if (w0 > maxW) k *= maxW / w0;
  }
  const fs = 130 * k;
  const fs2 = fs * (kind === 'cyber' || kind === 'write' ? 0.9 : 0.4);
  const col = tx.color || st.color || '#ffffff';
  const glow = tx.accent || st.accent || '#ffffff';
  const cx = R.x + (tx.x ?? 0.5) * R.w;
  const cy = R.y + (tx.y ?? 0.5) * R.h;
  const w1 = measure(l, t1, fontAt(fs));
  const w2 = t2 ? measure(l, t2, fontAt(fs2)) : 0;
  const bw = Math.max(w1, w2);
  const gap = t2 ? fs2 * 0.35 : 0;
  const bh = fs + (t2 ? gap + fs2 : 0);
  const y1 = cy - bh / 2 + fs / 2;
  const y2 = y1 + fs / 2 + gap + fs2 / 2;
  const x1 = kind === 'cyber' ? cx - bw / 2 + w1 / 2 - fs * 0.3 : cx;
  const x2 = kind === 'cyber' ? cx + bw / 2 - w2 / 2 + fs * 0.3 : cx;

  const p = clamp(local / 0.8);
  const e = easeOut(p);
  const outA = clamp((dur - local) / 0.45);
  l.save();
  l.globalAlpha *= outA;
  l.textAlign = 'center';
  l.textBaseline = 'middle';

  // flicker-on for neon tubes
  let on = 1;
  if (kind === 'tube' || kind === 'cyber' || kind === 'rainbow') {
    if (local < 0.9) on = hash(Math.floor(local * 18)) > 0.35 ? 1 : 0.15;
    else if (hash(Math.floor(local * 6), 3) > 0.93) on = 0.4;
  }

  /* ---------- behind the text ---------- */
  if (kind === 'flare' || kind === 'streaks' || kind === 'chrome') {
    const sweep = kind === 'flare' ? ((local * 0.5) % 1) : 0.5;
    const lw = (bw + fs * 3) * e;
    const g = l.createLinearGradient(cx - lw / 2, 0, cx + lw / 2, 0);
    g.addColorStop(0, rgba(glow, 0));
    g.addColorStop(clamp(sweep, 0.05, 0.95), rgba(glow, 0.9));
    g.addColorStop(1, rgba(glow, 0));
    l.save();
    l.globalCompositeOperation = 'lighter';
    l.fillStyle = g;
    l.fillRect(cx - lw / 2, y1 - 3 * k, lw, 6 * k);
    if (kind === 'streaks') {
      for (let i = 0; i < 7; i++) {
        const yy = y1 + (hash(i, 1) - 0.5) * fs * 0.9;
        const len = (bw * (0.4 + hash(i, 2) * 0.8)) * e;
        const xx = cx + (hash(i, 3) - 0.5) * bw * 0.6 + Math.sin(local * 2 + i) * fs * 0.3;
        l.fillStyle = rgba(glow, 0.35 + 0.3 * hash(i, 4));
        l.fillRect(xx - len / 2, yy, len, 2 * k);
      }
    }
    l.restore();
  }
  if (kind === 'rays') {
    l.save();
    l.globalCompositeOperation = 'lighter';
    const n = 28;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + local * 0.25;
      const len = (bw * 0.6 + fs * (1 + hash(i) * 1.5)) * e;
      const g = l.createLinearGradient(cx, y1, cx + Math.cos(a) * len, y1 + Math.sin(a) * len * 0.55);
      g.addColorStop(0, rgba(glow, 0.55));
      g.addColorStop(1, rgba(glow, 0));
      l.strokeStyle = g;
      l.lineWidth = (3 + hash(i, 2) * 8) * k;
      l.beginPath();
      l.moveTo(cx, y1);
      l.lineTo(cx + Math.cos(a) * len, y1 + Math.sin(a) * len * 0.55);
      l.stroke();
    }
    l.restore();
  }
  if (kind === 'scan') {
    const pad = fs * 0.35;
    const fw = (bw + pad * 2) * e;
    const fh = fs + pad;
    l.save();
    l.strokeStyle = glow;
    l.shadowColor = glow;
    l.shadowBlur = 16 * k;
    l.lineWidth = 4 * k;
    l.beginPath();
    l.moveTo(cx - fw / 2 + fs * 0.25, y1 - fh / 2);
    l.lineTo(cx + fw / 2, y1 - fh / 2);
    l.lineTo(cx + fw / 2 - fs * 0.25, y1 + fh / 2);
    l.lineTo(cx - fw / 2, y1 + fh / 2);
    l.closePath();
    l.stroke();
    for (let i = 0; i < 4; i++) {
      const yy = y1 - fh / 2 + ((local * 0.6 + i / 4) % 1) * fh;
      l.globalAlpha = 0.35;
      l.fillStyle = glow;
      l.fillRect(cx - fw / 2, yy, fw, 2 * k);
    }
    l.restore();
  }
  if (kind === 'halo' || kind === 'soft' || kind === 'sparkle') {
    const g = l.createRadialGradient(cx, cy, 0, cx, cy, bw * 0.75);
    g.addColorStop(0, rgba(glow, kind === 'halo' ? 0.28 * e : 0.14 * e));
    g.addColorStop(1, rgba(glow, 0));
    l.save();
    l.globalCompositeOperation = 'lighter';
    l.fillStyle = g;
    l.fillRect(cx - bw, cy - bw, bw * 2, bw * 2);
    l.restore();
  }

  /* ---------- the text ---------- */
  const reveal = kind === 'write' ? clamp(local / 1.6) : 1;
  const drawLine = (str, x, y, px, li) => {
    if (!str) return;
    const font = fontAt(px);
    l.font = font;
    const w = l.measureText(str).width;
    l.save();
    if (kind === 'write') {
      const r = clamp(reveal * 2 - li);
      l.beginPath();
      l.rect(x - w / 2 - px, y - px, (w + px * 2) * r, px * 2);
      l.clip();
    }
    let dx = 0;
    let dy = 0;
    let a = e;
    if (kind === 'shake') {
      const amp = (1 - clamp(local / 1.2)) * 18 * k + 2 * k;
      dx = (hash(Math.floor(local * 24), 1) - 0.5) * amp;
      dy = (hash(Math.floor(local * 24), 2) - 0.5) * amp;
    }
    if (kind === 'motion') {
      dx = (1 - e) * -px * 3;
      l.save();
      for (let g = 4; g >= 1; g--) {
        l.globalAlpha *= 0.12;
        l.fillStyle = col;
        l.fillText(str, x + dx - g * px * 0.18 * (1 - e * 0.7), y);
      }
      l.restore();
    }
    if (kind === 'shake') {
      l.save();
      for (let g = 3; g >= 1; g--) {
        l.globalAlpha *= 0.18;
        l.fillStyle = col;
        l.fillText(str, x + dx * g * 1.5, y + dy * g * 1.5);
      }
      l.restore();
    }
    l.globalAlpha *= a * on;
    const X = x + dx;
    const Y = y + dy;
    let fill = col;
    if (kind === 'gradient' || kind === 'rainbow') {
      const g = l.createLinearGradient(X - w / 2, 0, X + w / 2, 0);
      if (kind === 'rainbow') ['#ff3b30', '#ff9500', '#ffcc00', '#34c759', '#00c7ff', '#5856d6', '#ff2d92'].forEach((c, i, arr) => g.addColorStop(i / (arr.length - 1), c));
      else {
        g.addColorStop(0, col);
        g.addColorStop(1, glow);
      }
      fill = g;
    }
    if (kind === 'flame') {
      const g = l.createLinearGradient(0, Y - px / 2, 0, Y + px / 2);
      g.addColorStop(0, '#fff6b0');
      g.addColorStop(0.45, col);
      g.addColorStop(1, glow);
      fill = g;
    }
    if (kind === 'chrome') {
      const g = l.createLinearGradient(0, Y - px / 2, 0, Y + px / 2);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.48, col);
      g.addColorStop(0.52, '#6b7488');
      g.addColorStop(1, '#dfe6f2');
      fill = g;
    }
    const tube = kind === 'tube' || kind === 'cyber' || kind === 'write' || kind === 'rainbow';
    // glow passes: wide, medium, tight
    const passes = kind === 'flame' ? [[60, 0.9], [26, 0.9], [8, 1]] : tube ? [[40, 0.8], [18, 0.9], [6, 1]] : [[46, 0.7], [20, 0.8], [6, 0.9]];
    for (const [blur, ga] of passes) {
      l.save();
      l.shadowColor = kind === 'flame' ? rgba(glow, ga) : rgba(kind === 'cyber' && li ? glow : kind === 'cyber' ? col : glow, ga);
      l.shadowBlur = blur * k * (kind === 'flame' ? 1 + 0.15 * Math.sin(local * 9) : 1);
      if (tube) {
        l.strokeStyle = kind === 'cyber' ? (li ? glow : col) : kind === 'rainbow' ? fill : glow;
        l.lineWidth = Math.max(1.5, px * 0.045);
        l.strokeText(str, X, Y);
      } else {
        l.fillStyle = fill;
        l.fillText(str, X, Y);
      }
      l.restore();
    }
    if (tube) {
      l.strokeStyle = 'rgba(255,255,255,0.92)';
      l.lineWidth = Math.max(1, px * 0.015);
      l.strokeText(str, X, Y);
    } else {
      l.fillStyle = fill;
      l.fillText(str, X, Y);
      if (kind === 'chrome') {
        l.strokeStyle = rgba(glow, 0.9);
        l.lineWidth = px * 0.025;
        l.strokeText(str, X, Y);
      }
    }
    l.restore();
  };
  drawLine(t1, x1, y1, fs, 0);
  drawLine(t2, x2, y2, fs2, 1);

  /* ---------- on top ---------- */
  if (kind === 'sparkle' || kind === 'flare') {
    const n = kind === 'sparkle' ? 10 : 3;
    for (let i = 0; i < n; i++) {
      const tw = 0.5 + 0.5 * Math.sin(local * 4 + i * 1.9);
      const x = cx + (hash(i, 5) - 0.5) * bw * 1.1;
      const y = y1 + (hash(i, 6) - 0.5) * fs * 0.9;
      const r = (8 + hash(i, 7) * 18) * k * tw * e;
      l.save();
      l.globalCompositeOperation = 'lighter';
      l.fillStyle = rgba(glow, tw);
      l.beginPath();
      l.moveTo(x - r * 2, y);
      l.lineTo(x, y - r * 0.25);
      l.lineTo(x + r * 2, y);
      l.lineTo(x, y + r * 0.25);
      l.closePath();
      l.moveTo(x, y - r * 2);
      l.lineTo(x + r * 0.25, y);
      l.lineTo(x, y + r * 2);
      l.lineTo(x - r * 0.25, y);
      l.closePath();
      l.fill();
      l.restore();
    }
  }
  if (kind === 'flame') {
    for (let i = 0; i < 18; i++) {
      const ph = (local * (0.5 + hash(i) * 0.6) + hash(i, 9)) % 1;
      const x = cx + (hash(i, 8) - 0.5) * bw;
      const y = y1 + fs * 0.4 - ph * fs * 1.6;
      l.save();
      l.globalCompositeOperation = 'lighter';
      l.fillStyle = `rgba(255,${120 + Math.floor(hash(i, 2) * 100)},40,${(1 - ph) * 0.9})`;
      l.beginPath();
      l.arc(x + Math.sin(local * 3 + i) * 6 * k, y, (2 + hash(i, 4) * 4) * k, 0, TAU);
      l.fill();
      l.restore();
    }
  }
  if (kind === 'rainbow') {
    l.fillStyle = `rgba(255,255,255,${Math.floor(local * 2) % 2 ? 0.9 : 0.2})`;
    l.fillRect(cx - w1 * 0.08, y1 + fs * 0.62, w1 * 0.16, 5 * k);
  }
  l.restore();
  return true;
}
