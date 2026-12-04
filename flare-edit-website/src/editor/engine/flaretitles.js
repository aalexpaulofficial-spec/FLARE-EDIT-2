/*
 * FLARE EDIT Originals — parametric title designs (specs in ../flarelib.js → FLARE_TITLES).
 * One renderer draws every design from its style: layout (centre / lower third), decoration and
 * entrance animation, using the clip's editable text (line 1 = title, line 2 = subtitle), font,
 * size, position, text colour and accent colour. Shared by preview, thumbnails and export.
 */
import { FLARE_TITLES } from '../flarelib.js';

const BY_ID = new Map(FLARE_TITLES.map((t) => [t.id, t.style]));
export const isFlareTitle = (design) => BY_ID.has(design);

const TAU = Math.PI * 2;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const easeOut = (p) => 1 - (1 - clamp(p)) ** 3;
const easeBack = (p) => {
  const x = clamp(p) - 1;
  return 1 + x * x * (2.6 * x + 1.6);
};
const fract = (x) => x - Math.floor(x);
const hash = (i, j = 0) => fract(Math.sin(i * 127.1 + j * 311.7) * 43758.5453);
const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#$%&*+<>/';
function rgb(h) {
  const s = String(h || '#ffffff').replace('#', '');
  return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16) || 0);
}
const rgba = (h, a) => `rgba(${rgb(h).join(',')},${a})`;
const shade = (h, k) => `rgb(${rgb(h).map((v) => Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k))).join(',')})`;

/** Lay out a line as individual glyphs (manual tracking), returns { chars, xs, w }. */
function layout(l, str, font, track) {
  l.font = font;
  const chars = [...str];
  const xs = [];
  let x = 0;
  chars.forEach((ch, i) => {
    xs.push(x);
    x += l.measureText(ch).width + (i < chars.length - 1 ? track : 0);
  });
  return { chars, xs, w: x };
}

/**
 * Draw a FLARE EDIT title. Returns false when `tx.design` isn't one of ours.
 */
export function drawFlareTitle(l, tx, local, dur, R, W, H) {
  const st = BY_ID.get(tx.design);
  if (!st) return false;
  const lines = String(tx.content ?? st.content).split('\n');
  let title = lines[0] ?? '';
  let sub = lines.slice(1).join(' ');
  if (st.upper || tx.upper) {
    title = title.toUpperCase();
    sub = sub.toUpperCase();
  }
  const lower = st.layout === 'lower';
  let k = (H / 1080) * ((tx.size || 100) / 100);
  {
    // auto-fit: shrink long / widely tracked titles so they stay inside the frame
    const fs0 = (lower ? 58 : 100) * k;
    const f0 = `${(tx.italic ?? st.italic) ? 'italic ' : ''}${tx.weight || st.weight || 700} ${fs0}px "${tx.font || st.font || 'Inter'}", Inter, sans-serif`;
    const w0 = layout(l, title, f0, (st.track ?? 0.04) * fs0).w;
    const maxW = R.w * (lower ? 0.62 : 0.86);
    if (w0 > maxW) k *= maxW / w0;
  }
  const fs = (lower ? 58 : 100) * k;
  const sfs = fs * (lower ? 0.52 : 0.34);
  const weight = tx.weight || st.weight || 700;
  const italic = tx.italic ?? st.italic;
  const family = `"${tx.font || st.font || 'Inter'}", Inter, sans-serif`;
  const fT = `${italic ? 'italic ' : ''}${weight} ${fs}px ${family}`;
  const fS = `${italic ? 'italic ' : ''}${Math.min(600, weight)} ${sfs}px ${family}`;
  const col = tx.color || st.color || '#ffffff';
  const acc = tx.accent || st.accent || '#ff7a1a';
  const track = (st.track ?? 0.04) * fs;
  const anim = st.anim;
  const deco = st.deco;

  // timing
  const inDur = ['type', 'decode', 'cascade', 'words', 'wordslide', 'wordblur', 'roll', 'digits'].includes(anim) ? 1.2 : anim === 'slam' || anim === 'punch' ? 0.35 : 0.8;
  const p = clamp(local / inDur);
  const e = easeOut(p);
  const outA = clamp((dur - local) / 0.45);

  const LT = layout(l, title, fT, track);
  const LS = sub ? layout(l, sub, fS, (st.track ?? 0.04) * sfs + sfs * 0.08) : null;
  const pad = (lower ? 26 : 30) * k;
  const gap = sub ? sfs * 0.9 : 0;
  const bw = Math.max(LT.w, LS?.w || 0);
  const bh = fs + (sub ? gap + sfs : 0);
  const cx = R.x + (tx.x ?? (lower ? 0.3 : 0.5)) * R.w;
  const cy = R.y + (tx.y ?? (lower ? 0.8 : 0.5)) * R.h;
  const left = cx - bw / 2;
  const top = cy - bh / 2;
  const tY = top + fs / 2; // title centre line
  const sY = top + fs + gap + sfs / 2;
  const tX = lower ? left : cx - LT.w / 2;
  const sX = lower ? left : cx - (LS?.w || 0) / 2;

  l.save();
  l.textBaseline = 'middle';
  l.globalAlpha *= outA;

  // block transforms
  let dx = 0;
  let dy = 0;
  let sc = 1;
  let rot = 0;
  let alpha = 1;
  switch (anim) {
    case 'fade':
    case 'track':
    case 'glow':
    case 'sparkle':
      alpha = e;
      break;
    case 'rise':
      dy = (1 - e) * 46 * k;
      alpha = e;
      break;
    case 'slide':
      dx = -(1 - e) * 120 * k;
      alpha = clamp(p * 2);
      break;
    case 'drop':
      dy = -(1 - easeBack(p)) * 160 * k;
      alpha = clamp(p * 3);
      break;
    case 'slam':
      sc = 1 + (1 - easeOut(p)) * 1.4;
      alpha = clamp(p * 2.5);
      break;
    case 'scale':
      sc = 0.7 + 0.3 * e;
      alpha = e;
      break;
    case 'pop':
      sc = Math.max(0.001, easeBack(p));
      break;
    case 'punch':
      sc = 1 + 0.35 * Math.exp(-local * 6) * (local < 0.05 ? 0 : 1);
      alpha = clamp(local / 0.08);
      break;
    case 'spin':
      rot = (1 - e) * TAU;
      sc = 0.3 + 0.7 * e;
      alpha = e;
      break;
    case 'wobble':
      rot = Math.sin(local * 9) * 0.12 * Math.exp(-local * 1.5);
      sc = Math.max(0.001, easeBack(p));
      break;
    case 'shake':
      dx = (hash(Math.floor(local * 30)) - 0.5) * 30 * k * Math.exp(-local * 2.5);
      dy = (hash(Math.floor(local * 30), 3) - 0.5) * 20 * k * Math.exp(-local * 2.5);
      alpha = clamp(p * 3);
      break;
    case 'flicker':
    case 'electric':
      alpha = p >= 1 ? (anim === 'electric' ? 0.85 + 0.15 * hash(Math.floor(local * 20)) : 1) : hash(Math.floor(local * 22)) > 0.45 ? 1 : 0.15;
      break;
    case 'roll':
      dy = (1 - clamp(local / Math.max(1, dur))) * H * 0.55 - H * 0.05;
      alpha = 1;
      break;
    case 'holo':
      alpha = 0.75 + 0.25 * Math.sin(local * 20) * (p < 1 ? 1 : 0.3);
      alpha *= clamp(p * 2);
      break;
    case 'blur':
    case 'mask':
    case 'wipe':
    case 'laser':
    case 'scan':
    case 'poweron':
      alpha = 1;
      break;
    default:
      alpha = clamp(p * 2);
  }
  l.translate(cx + dx, cy + dy);
  l.rotate(rot);
  l.scale(sc, sc);
  l.translate(-cx, -cy);
  l.globalAlpha *= alpha;
  if (anim === 'blur' && p < 1) l.filter = `blur(${((1 - e) * 18 * k).toFixed(1)}px)`;

  // reveal clips
  if (anim === 'wipe' || anim === 'laser') {
    const m = lower ? left - pad * 2 : cx - bw / 2 - pad * 2;
    l.beginPath();
    l.rect(m, top - bh, (bw + pad * 4) * (anim === 'laser' ? p : e), bh * 3);
    l.clip();
  } else if (anim === 'scan') {
    l.beginPath();
    l.rect(0, top - pad * 2, W * 2, (bh + pad * 4) * e);
    l.clip();
  } else if (anim === 'mask') {
    l.beginPath();
    l.rect(0, top - pad, W * 2, bh + pad * 2);
    l.clip();
  } else if (anim === 'poweron' && p < 1) {
    const ph = clamp(p * 2);
    const ph2 = clamp(p * 2 - 1);
    l.beginPath();
    l.rect(cx - (bw / 2 + pad * 2) * ph, cy - Math.max(2 * k, (bh / 2 + pad * 2) * ph2), (bw + pad * 4) * ph, Math.max(4 * k, (bh + pad * 4) * ph2));
    l.clip();
  }

  /* ---------------- decoration (behind the text) ---------------- */
  const grow = deco === 'none' ? 1 : e;
  const box = (x, y, w, h, r, fill, stroke, lw = 3 * k) => {
    l.beginPath();
    l.roundRect(x, y, w, h, r);
    if (fill) {
      l.fillStyle = fill;
      l.fill();
    }
    if (stroke) {
      l.strokeStyle = stroke;
      l.lineWidth = lw;
      l.stroke();
    }
  };
  const BX = (lower ? left : cx - bw / 2) - pad;
  const BY = top - pad * 0.7;
  const BW = bw + pad * 2;
  const BH = bh + pad * 1.4;
  l.save();
  switch (deco) {
    case 'lines': {
      const w = (bw + pad * 2) * grow;
      const x0 = lower ? BX : cx - w / 2;
      l.fillStyle = acc;
      l.fillRect(x0, BY - 6 * k, w, 2.5 * k);
      l.fillRect(x0, BY + BH + 4 * k, w, 2.5 * k);
      break;
    }
    case 'lineabove':
      l.fillStyle = acc;
      l.fillRect(cx - (bw / 2) * grow, BY - 8 * k, bw * grow, 4 * k);
      break;
    case 'underline':
    case 'thickline': {
      const h = (deco === 'thickline' ? 14 : 4) * k;
      l.fillStyle = acc;
      l.fillRect(lower ? left : cx - (bw / 2) * grow, top + bh + 12 * k, bw * grow, h);
      break;
    }
    case 'frame':
    case 'hud': {
      const L = Math.min(BW, BH) * 0.3 * grow;
      l.strokeStyle = acc;
      l.lineWidth = 3 * k;
      l.beginPath();
      for (const [x, y, sx, sy] of [
        [BX, BY, 1, 1],
        [BX + BW, BY, -1, 1],
        [BX, BY + BH, 1, -1],
        [BX + BW, BY + BH, -1, -1],
      ]) {
        l.moveTo(x + sx * L, y);
        l.lineTo(x, y);
        l.lineTo(x, y + sy * L);
      }
      l.stroke();
      if (deco === 'hud') {
        l.fillStyle = rgba(acc, 0.12);
        l.fillRect(BX, BY, BW, BH);
        const sy = BY + fract(local * 0.6) * BH;
        l.fillStyle = rgba(acc, 0.5);
        l.fillRect(BX, sy, BW, 2 * k);
        for (let i = 0; i < 8; i++) l.fillRect(BX + (i / 8) * BW + 6 * k, BY + BH + 10 * k, 3 * k, 10 * k);
      }
      break;
    }
    case 'brackets': {
      const h = BH * grow;
      l.strokeStyle = acc;
      l.lineWidth = 4 * k;
      const y0 = cy - h / 2;
      l.beginPath();
      l.moveTo(BX + 16 * k, y0);
      l.lineTo(BX, y0);
      l.lineTo(BX, y0 + h);
      l.lineTo(BX + 16 * k, y0 + h);
      l.moveTo(BX + BW - 16 * k, y0);
      l.lineTo(BX + BW, y0);
      l.lineTo(BX + BW, y0 + h);
      l.lineTo(BX + BW - 16 * k, y0 + h);
      l.stroke();
      break;
    }
    case 'bar':
    case 'vbar':
      l.fillStyle = acc;
      l.fillRect(BX - 4 * k, cy - (BH / 2) * grow, (deco === 'vbar' ? 4 : 10) * k, BH * grow);
      break;
    case 'ring': {
      const r = Math.max(bw, bh) * 0.62 + pad;
      l.strokeStyle = acc;
      l.lineWidth = 4 * k;
      l.beginPath();
      l.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + TAU * grow);
      l.stroke();
      break;
    }
    case 'plate':
    case 'stack':
    case 'tag': {
      if (deco === 'plate') box(BX, BY, BW * grow, BH, 6 * k, acc);
      else {
        box(BX, top - pad * 0.5, (LT.w + pad * 2) * grow, fs + pad, 4 * k, acc);
        if (sub) box(BX + (deco === 'stack' ? pad : 0), sY - sfs / 2 - pad * 0.35, ((LS?.w || 0) + pad * 2) * grow, sfs + pad * 0.7, 4 * k, deco === 'stack' ? '#ffffff' : 'rgba(10,10,14,0.85)');
      }
      break;
    }
    case 'glass':
      box(BX, BY, BW * grow, BH, 14 * k, 'rgba(18,18,24,0.55)', 'rgba(255,255,255,0.14)', 1.5 * k);
      l.fillStyle = acc;
      l.fillRect(BX, BY + 10 * k, 6 * k, BH - 20 * k);
      break;
    case 'softbox':
      box(BX, BY, BW, BH, 18 * k, `rgba(255,255,255,${0.12 * grow})`);
      break;
    case 'strip':
      l.fillStyle = acc;
      l.fillRect(R.x, BY, R.w * grow, BH);
      l.fillStyle = 'rgba(0,0,0,0.25)';
      l.fillRect(R.x, BY + BH - 6 * k, R.w * grow, 6 * k);
      break;
    case 'pill':
    case 'handle':
      box(BX - (deco === 'handle' ? BH : 0), BY, (BW + (deco === 'handle' ? BH : 0)) * grow, BH, BH / 2, acc);
      if (deco === 'handle') {
        l.fillStyle = '#ffffff';
        l.beginPath();
        l.arc(BX - BH / 2 + 6 * k, cy, BH * 0.32, 0, TAU);
        l.fill();
        l.fillStyle = acc;
        l.font = `800 ${BH * 0.4}px Inter, sans-serif`;
        l.textAlign = 'center';
        l.fillText('@', BX - BH / 2 + 6 * k, cy + 1);
        l.textAlign = 'left';
      }
      break;
    case 'slash':
    case 'highlight': {
      const sk = (deco === 'slash' ? 24 : 12) * k;
      l.fillStyle = deco === 'highlight' ? acc : acc;
      l.beginPath();
      const w = BW * grow;
      const y0 = deco === 'highlight' ? tY - fs * 0.42 : BY;
      const h = deco === 'highlight' ? fs * 0.84 : BH;
      l.moveTo(BX + sk, y0);
      l.lineTo(BX + w + sk, y0);
      l.lineTo(BX + w - sk, y0 + h);
      l.lineTo(BX - sk, y0 + h);
      l.closePath();
      l.fill();
      break;
    }
    case 'neonbox':
    case 'outlinebox':
    case 'stamp':
    case 'doubleframe': {
      if (deco === 'stamp') {
        l.translate(cx, cy);
        l.rotate(-0.06);
        l.translate(-cx, -cy);
      }
      if (deco === 'neonbox') {
        l.shadowColor = acc;
        l.shadowBlur = 24 * k;
      }
      box(BX, BY, BW, BH, deco === 'neonbox' ? 12 * k : 2 * k, null, rgba(acc, grow), (deco === 'stamp' ? 7 : 3) * k);
      if (deco === 'doubleframe') box(BX - 10 * k, BY - 10 * k, BW + 20 * k, BH + 20 * k, 2 * k, null, rgba(acc, 0.6 * grow), 1.2 * k);
      break;
    }
    case 'dot':
      l.fillStyle = acc;
      l.beginPath();
      l.arc(lower ? BX - 6 * k : cx - bw / 2 - 26 * k, tY, 9 * k * grow, 0, TAU);
      l.fill();
      break;
    case 'gradbar': {
      const g = l.createLinearGradient(BX, 0, BX + BW * 1.2, 0);
      g.addColorStop(0, acc);
      g.addColorStop(1, rgba(acc, 0));
      l.fillStyle = g;
      l.fillRect(BX, BY, BW * 1.2 * grow, BH);
      break;
    }
    case 'pin': {
      const x = BX - 30 * k;
      const y = cy - 6 * k;
      l.fillStyle = acc;
      l.beginPath();
      l.arc(x, y - 8 * k, 20 * k * grow, Math.PI, 0);
      l.lineTo(x, y + 32 * k * grow);
      l.closePath();
      l.fill();
      l.fillStyle = '#fff';
      l.beginPath();
      l.arc(x, y - 8 * k, 7 * k * grow, 0, TAU);
      l.fill();
      break;
    }
    case 'ribbon': {
      const n = 22 * k;
      l.fillStyle = shade(acc, -0.35);
      l.beginPath();
      l.moveTo(BX - n * 2, BY + 12 * k);
      l.lineTo(BX + 10 * k, BY + 12 * k);
      l.lineTo(BX + 10 * k, BY + BH + 12 * k);
      l.lineTo(BX - n * 2, BY + BH + 12 * k);
      l.lineTo(BX - n, BY + BH / 2 + 12 * k);
      l.closePath();
      l.moveTo(BX + BW + n * 2, BY + 12 * k);
      l.lineTo(BX + BW - 10 * k, BY + 12 * k);
      l.lineTo(BX + BW - 10 * k, BY + BH + 12 * k);
      l.lineTo(BX + BW + n * 2, BY + BH + 12 * k);
      l.lineTo(BX + BW + n, BY + BH / 2 + 12 * k);
      l.closePath();
      l.fill();
      box(BX, BY, BW * grow, BH, 0, acc);
      break;
    }
    case 'arrow': {
      const h = BH;
      l.fillStyle = acc;
      l.beginPath();
      l.moveTo(BX, BY);
      l.lineTo(BX + BW * grow, BY);
      l.lineTo(BX + BW * grow + h / 2, BY + h / 2);
      l.lineTo(BX + BW * grow, BY + h);
      l.lineTo(BX, BY + h);
      l.closePath();
      l.fill();
      break;
    }
    case 'index':
      l.fillStyle = acc;
      l.font = `800 ${fs * 0.5}px "JetBrains Mono", monospace`;
      l.textAlign = 'center';
      l.fillText('01', cx, top - fs * 0.45);
      l.textAlign = 'left';
      break;
    case 'quote':
      l.fillStyle = rgba(acc, grow);
      l.font = `400 ${fs * 1.8}px Georgia, serif`;
      l.textAlign = 'center';
      l.fillText('“', cx - bw / 2 - fs * 0.3, top + fs * 0.25);
      l.textAlign = 'left';
      break;
    case 'sticker':
      l.translate(cx, cy);
      l.rotate(-0.04);
      l.translate(-cx, -cy);
      l.shadowColor = 'rgba(0,0,0,0.4)';
      l.shadowBlur = 20 * k;
      l.shadowOffsetY = 8 * k;
      box(BX, BY, BW, BH, 18 * k, '#ffffff', acc, 6 * k);
      break;
    case 'tape':
      l.translate(cx, cy);
      l.rotate(-0.03);
      l.translate(-cx, -cy);
      box(BX - 10 * k, BY, (BW + 20 * k) * grow, BH, 0, rgba('#ffd23f', 0.95));
      break;
    case 'burst':
    case 'pow': {
      const n = deco === 'burst' ? 16 : 10;
      const r1 = Math.max(bw, bh) * 0.62 + pad;
      l.fillStyle = acc;
      l.beginPath();
      for (let i = 0; i <= n * 2; i++) {
        const a = (i / (n * 2)) * TAU;
        const r = (i % 2 ? r1 * 0.78 : r1) * grow;
        l[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * r * (deco === 'pow' ? 1.25 : 1), cy + Math.sin(a) * r * 0.72);
      }
      l.fill();
      if (deco === 'pow') {
        l.strokeStyle = '#111';
        l.lineWidth = 5 * k;
        l.stroke();
      }
      break;
    }
    case 'ornament': {
      const w = (bw / 2 + pad * 2) * grow;
      l.strokeStyle = acc;
      l.fillStyle = acc;
      l.lineWidth = 1.5 * k;
      for (const y of [BY - 10 * k, BY + BH + 10 * k]) {
        l.beginPath();
        l.moveTo(cx - w, y);
        l.lineTo(cx - 14 * k, y);
        l.moveTo(cx + 14 * k, y);
        l.lineTo(cx + w, y);
        l.stroke();
        l.beginPath();
        l.moveTo(cx, y - 7 * k);
        l.lineTo(cx + 7 * k, y);
        l.lineTo(cx, y + 7 * k);
        l.lineTo(cx - 7 * k, y);
        l.closePath();
        l.fill();
      }
      break;
    }
    case 'grid':
      box(BX, BY, BW, BH, 4 * k, 'rgba(5,10,20,0.7)', rgba(acc, 0.7), 2 * k);
      l.strokeStyle = rgba(acc, 0.18);
      l.lineWidth = 1;
      l.beginPath();
      for (let x = BX; x < BX + BW; x += 22 * k) (l.moveTo(x, BY), l.lineTo(x, BY + BH));
      for (let y = BY; y < BY + BH; y += 22 * k) (l.moveTo(BX, y), l.lineTo(BX + BW, y));
      l.stroke();
      break;
    case 'terminal': {
      box(BX - 20 * k, BY - 34 * k, BW + 40 * k, BH + 44 * k, 10 * k, 'rgba(8,12,10,0.88)', 'rgba(255,255,255,0.12)', 1.5 * k);
      ['#ff5f57', '#febc2e', '#28c840'].forEach((c, i) => {
        l.fillStyle = c;
        l.beginPath();
        l.arc(BX + i * 20 * k, BY - 16 * k, 6 * k, 0, TAU);
        l.fill();
      });
      break;
    }
    case 'sunset': {
      const r = Math.max(bw, bh) * 0.5;
      const g = l.createLinearGradient(0, cy - r, 0, cy + r);
      g.addColorStop(0, '#ffd23f');
      g.addColorStop(1, acc);
      l.fillStyle = g;
      l.globalAlpha *= 0.85 * grow;
      l.beginPath();
      l.arc(cx, cy, r, 0, TAU);
      l.fill();
      l.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 6; i++) l.fillRect(cx - r, cy + i * r * 0.16, r * 2, r * 0.05 + i * k);
      break;
    }
    case 'pixel':
      l.fillStyle = rgba(acc, 0.85);
      for (let i = 0; i < 18; i++) {
        const s = 10 * k;
        l.fillRect(BX + hash(i) * BW, BY + hash(i, 2) * BH, s, s);
      }
      break;
    case 'circuit':
      l.strokeStyle = acc;
      l.fillStyle = acc;
      l.lineWidth = 2 * k;
      for (let i = 0; i < 6; i++) {
        const y = BY + (i / 5) * BH;
        const w = (60 + hash(i) * 120) * k * grow;
        const side = i % 2 ? 1 : -1;
        const x0 = side > 0 ? BX + BW : BX;
        l.beginPath();
        l.moveTo(x0, y);
        l.lineTo(x0 + side * w, y);
        l.stroke();
        l.beginPath();
        l.arc(x0 + side * w, y, 4 * k, 0, TAU);
        l.fill();
      }
      break;
    case 'hazard': {
      l.save();
      l.beginPath();
      l.rect(BX - 14 * k, BY - 14 * k, BW + 28 * k, BH + 28 * k);
      l.rect(BX, BY, BW, BH);
      l.clip('evenodd');
      l.fillStyle = '#111';
      l.fillRect(BX - 14 * k, BY - 14 * k, BW + 28 * k, BH + 28 * k);
      l.fillStyle = acc;
      for (let x = BX - BH * 2; x < BX + BW + BH; x += 28 * k) {
        l.beginPath();
        l.moveTo(x, BY + BH + 14 * k);
        l.lineTo(x + 14 * k, BY + BH + 14 * k);
        l.lineTo(x + 14 * k + BH + 28 * k, BY - 14 * k);
        l.lineTo(x + BH + 28 * k, BY - 14 * k);
        l.fill();
      }
      l.restore();
      box(BX, BY, BW, BH, 0, 'rgba(0,0,0,0.75)');
      break;
    }
    case 'loader': {
      const y = top + bh + 22 * k;
      box(cx - bw / 2, y, bw, 10 * k, 5 * k, 'rgba(255,255,255,0.15)');
      box(cx - bw / 2, y, bw * clamp(local / Math.max(1, dur - 0.5)), 10 * k, 5 * k, acc);
      break;
    }
  }
  l.restore();

  /* ---------------- text ---------------- */
  const textFill = (x, y, w) => {
    if (deco === 'gradient' || anim === 'fire') {
      const g = l.createLinearGradient(x, y - fs / 2, x + w, y + fs / 2);
      if (anim === 'fire') {
        const f = local * 2;
        g.addColorStop(0, '#ff2d2d');
        g.addColorStop(clamp(0.45 + 0.1 * Math.sin(f)), '#ff7a1a');
        g.addColorStop(1, '#ffd23f');
      } else {
        g.addColorStop(0, acc);
        g.addColorStop(1, '#ffd23f');
      }
      return g;
    }
    if (deco === 'splitcolor') {
      const g = l.createLinearGradient(0, y - fs / 2, 0, y + fs / 2);
      g.addColorStop(0, col);
      g.addColorStop(0.5, col);
      g.addColorStop(0.5, acc);
      g.addColorStop(1, acc);
      return g;
    }
    if (deco === 'plate' || deco === 'tag' || deco === 'stack' || deco === 'strip' || deco === 'pill' || deco === 'handle' || deco === 'arrow' || deco === 'ribbon' || deco === 'highlight' || deco === 'slash') return col;
    return col;
  };

  const drawLine = (L, x0, y, font, isSub) => {
    if (!L || !L.chars.length) return;
    l.font = font;
    const n = L.chars.length;
    const fill = isSub && ['tag', 'stack'].includes(deco) ? (deco === 'stack' ? '#111111' : '#ffffff') : isSub && ['plate', 'pill', 'strip'].includes(deco) ? col : isSub ? (['lines', 'frame', 'doubleframe', 'index'].includes(deco) ? acc : rgba(col, 0.82)) : textFill(x0, y, L.w);
    const size = isSub ? sfs : fs;
    // effect styling
    l.save();
    if (deco === 'neon' || anim === 'glow' || anim === 'electric' || deco === 'neonbox') {
      l.shadowColor = acc;
      l.shadowBlur = (anim === 'glow' ? 18 + 10 * Math.sin(local * 3) : 22) * k;
    } else if (deco === 'hardshadow') {
      l.shadowColor = acc;
      l.shadowOffsetX = 8 * k;
      l.shadowOffsetY = 8 * k;
    } else if (deco === 'dshadow') {
      l.shadowColor = 'rgba(0,0,0,0.6)';
      l.shadowOffsetY = 10 * k;
      l.shadowBlur = 4 * k;
    } else if (!['plate', 'tag', 'stack', 'strip', 'pill', 'sticker', 'tape', 'highlight', 'terminal', 'grid', 'hud', 'glass', 'handle', 'arrow', 'ribbon', 'slash'].includes(deco)) {
      l.shadowColor = 'rgba(0,0,0,0.45)';
      l.shadowBlur = 14 * k;
      l.shadowOffsetY = 3 * k;
    }
    const stroke = deco === 'outline' || (deco === 'neon' && !isSub);
    for (let i = 0; i < n; i++) {
      let ch = L.chars[i];
      let x = x0 + L.xs[i];
      let yy = y;
      let a = 1;
      let blurF = '';
      const fi = i / Math.max(1, n - 1);
      const cp = clamp((local - (isSub ? 0.25 : 0)) / inDur);
      switch (anim) {
        case 'track':
          x = x0 + L.xs[i] + (L.xs[i] - L.w / 2) * (1 - e) * 0.5 + (lower ? 0 : 0);
          break;
        case 'cascade': {
          const q = clamp(cp * 1.6 - fi * 0.6);
          yy += (1 - easeOut(q)) * size * 0.8;
          a = q;
          break;
        }
        case 'type':
          if (i >= Math.floor(cp * n + 0.0001)) a = 0;
          break;
        case 'decode':
        case 'digits': {
          const lock = fi < cp * 1.1;
          if (!lock && ch !== ' ') ch = anim === 'digits' && /\d/.test(ch) ? String(Math.floor(hash(i, Math.floor(local * 20)) * 10)) : GLYPHS[Math.floor(hash(i, Math.floor(local * 24)) * GLYPHS.length)];
          if (cp <= 0) a = 0;
          break;
        }
        case 'words':
        case 'wordslide':
        case 'wordblur': {
          const before = L.chars.slice(0, i).join('');
          const wi = before.split(' ').length - 1;
          const nw = L.chars.join('').split(' ').length;
          const q = clamp(cp * 1.5 - (wi / Math.max(1, nw)) * 0.6);
          a = easeOut(q);
          if (anim === 'wordslide') x -= (1 - easeOut(q)) * 40 * k;
          if (anim === 'wordblur' && q < 1) blurF = `blur(${((1 - q) * 10 * k).toFixed(1)}px)`;
          break;
        }
        case 'mask':
          yy += (1 - e) * bh * 1.2;
          break;
        case 'split':
          x += (isSub ? 1 : -1) * (1 - e) * 200 * k;
          a = e;
          break;
        case 'glitch':
        case 'rgb':
        case 'holo':
          break;
        default:
      }
      if (a <= 0.01) continue;
      l.save();
      l.globalAlpha *= a;
      if (blurF) l.filter = blurF;
      if (anim === 'glitch' || anim === 'rgb' || anim === 'holo' || (anim === 'electric' && hash(Math.floor(local * 15), i) > 0.85)) {
        const amt = anim === 'rgb' ? (1 - e) * 14 * k + 2 * k : anim === 'holo' ? 3 * k : (p < 1 || hash(Math.floor(local * 8)) > 0.8 ? 8 * k : 0) * (hash(i, Math.floor(local * 12)) > 0.5 ? 1 : -1);
        l.save();
        l.globalCompositeOperation = 'screen';
        l.fillStyle = 'rgba(255,0,60,0.8)';
        l.fillText(ch, x - amt, yy);
        l.fillStyle = 'rgba(0,230,255,0.8)';
        l.fillText(ch, x + amt, yy);
        l.restore();
      }
      if (deco === 'extrude') {
        for (let d = 8; d >= 1; d--) {
          l.save();
          l.shadowColor = 'transparent';
          l.fillStyle = shade(acc, -0.3 - d * 0.04);
          l.fillText(ch, x + d * k, yy + d * k);
          l.restore();
        }
      }
      if (deco === 'dshadow') {
        l.save();
        l.shadowColor = 'transparent';
        l.fillStyle = acc;
        l.fillText(ch, x + 6 * k, yy + 6 * k);
        l.restore();
      }
      if (anim === 'echo') {
        for (let d = 3; d >= 1; d--) {
          l.save();
          l.globalAlpha *= 0.18 * (1 - p * 0.5);
          l.fillStyle = acc;
          const s = 1 + d * 0.08 * (0.4 + e);
          l.translate(cx, yy);
          l.scale(s, s);
          l.fillText(ch, x - cx, 0);
          l.restore();
        }
      }
      if (stroke) {
        l.strokeStyle = deco === 'neon' ? acc : fill;
        l.lineWidth = (deco === 'neon' ? 3 : 2.5) * k;
        l.strokeText(ch, x, yy);
        if (deco === 'neon') {
          l.fillStyle = rgba('#ffffff', 0.9);
          l.fillText(ch, x, yy);
        }
      } else {
        l.fillStyle = fill;
        l.fillText(ch, x, yy);
      }
      l.restore();
    }
    l.restore();
    // trailing cursor
    if ((anim === 'type' || deco === 'underscore' || deco === 'terminal') && !isSub && Math.floor(local * 2) % 2 === 0) {
      const shown = anim === 'type' ? Math.min(n, Math.floor(clamp(local / inDur) * n)) : n;
      const cxr = x0 + (shown >= n ? L.w + 6 * k : L.xs[shown]);
      l.fillStyle = acc;
      l.fillRect(cxr, y + size * 0.32, size * 0.5, size * 0.09);
    }
    if (deco === 'terminal' && !isSub) {
      l.fillStyle = acc;
      l.font = font;
      l.fillText('>', x0 - size * 0.8, y);
    }
  };
  drawLine(LT, tX, tY, fT, false);
  if (LS) drawLine(LS, sX + (deco === 'stack' ? pad : 0), sY, fS, true);

  // overlays on top of the text
  if (anim === 'laser' && p < 1) {
    const x = (lower ? left : cx - bw / 2) - pad * 2 + (bw + pad * 4) * p;
    l.save();
    l.shadowColor = acc;
    l.shadowBlur = 20 * k;
    l.fillStyle = acc;
    l.fillRect(x - 2 * k, top - pad, 4 * k, bh + pad * 2);
    l.restore();
  }
  if (anim === 'scan' && p < 1) {
    l.fillStyle = rgba(acc, 0.9);
    l.fillRect(0, top - pad * 2 + (bh + pad * 4) * e - 2 * k, W * 2, 3 * k);
  }
  if (anim === 'holo') {
    l.save();
    l.globalCompositeOperation = 'source-atop';
    l.fillStyle = rgba(acc, 0.25);
    for (let y = top - pad; y < top + bh + pad; y += 6 * k) l.fillRect(0, y, W * 2, 2 * k);
    l.restore();
  }
  if (anim === 'sparkle') {
    for (let i = 0; i < 14; i++) {
      const tw = 0.5 + 0.5 * Math.sin(local * 4 + i * 1.7);
      const x = cx + (hash(i, 1) - 0.5) * (bw + pad * 3);
      const y = cy + (hash(i, 2) - 0.5) * (bh + pad * 3);
      const r = (4 + hash(i, 3) * 7) * k * tw;
      l.fillStyle = rgba(acc, tw);
      l.beginPath();
      l.moveTo(x - r * 2, y);
      l.lineTo(x, y - r * 0.3);
      l.lineTo(x + r * 2, y);
      l.lineTo(x, y + r * 0.3);
      l.closePath();
      l.moveTo(x, y - r * 2);
      l.lineTo(x + r * 0.3, y);
      l.lineTo(x, y + r * 2);
      l.lineTo(x - r * 0.3, y);
      l.closePath();
      l.fill();
    }
  }
  l.restore();
  return true;
}
