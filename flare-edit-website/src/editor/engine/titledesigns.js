/*
 * Designed title templates (library “Titles”): Modern Title 11, Gaming Lower Third 1,
 * Gaming Title 03, Gaming Lower Third 2, World Cup Lower Third 04, Modern Title 22.
 * Drawn by the renderer (plates, bars, badges + text) so they preview and export the same.
 * Editable: text (line 1 = title, line 2 = subtitle), text colour, accent colour, font,
 * position (x/y), size and animation timing (the clip's length).
 */
import { drawDesignTitle2 } from './titledesigns2.js';

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const easeOut = (p) => 1 - (1 - clamp(p)) ** 3;
const easeBack = (p) => {
  const x = clamp(p) - 1;
  return x * x * (2.7 * x + 1.7) + 1;
};

export const DESIGNS = {
  modern11: { title: 'PUT YOUR TEXT HERE', sub: '', accent: '#ffd23f', color: '#141414', font: 'Sora', x: 0.5, y: 0.8 },
  'gaming-lt1': { title: 'RACING PACK', sub: 'SUBSCRIBE FOR MORE', accent: '#1f6bff', color: '#ffffff', font: 'Sora', x: 0.3, y: 0.78 },
  gaming03: { title: 'GAMING LOGO EXPERIENCE', sub: 'SUBSCRIBE TO THE CHANNEL', accent: '#ff5a1f', color: '#ffffff', font: 'Sora', x: 0.5, y: 0.5 },
  'gaming-lt2': { title: 'RAD SPEED', sub: 'NEW EPISODE', accent: '#1aa3ff', color: '#ffffff', font: 'Sora', x: 0.32, y: 0.78 },
  worldcup04: { title: 'YOUR TITLE HERE', sub: 'MATCH DAY', accent: '#ff3b2f', color: '#ffffff', font: 'Sora', x: 0.5, y: 0.8 },
  modern22: { title: 'YOUR TITLE HERE', sub: '', accent: '#c6ff3d', color: '#141414', font: 'Inter', x: 0.5, y: 0.78 },
};

function font(tx, weight, px, italic = false) {
  return `${italic ? 'italic ' : ''}${weight} ${px}px "${tx.font || 'Sora'}", Inter, sans-serif`;
}
function shade(hex, k) {
  const h = String(hex || '#888888').replace('#', '');
  const n = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) || 0);
  return `rgb(${n.map((v) => Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k))).join(',')})`;
}

/** Draw a designed title. Returns false if `tx.design` is unknown. */
export function drawDesignTitle(l, tx, local, dur, R, W, H) {
  const d = DESIGNS[tx.design];
  if (!d) return drawDesignTitle2(l, tx, local, dur, R, W, H);
  const [title = d.title, sub = d.sub] = String(tx.content ?? d.title).split('\n');
  const k = (H / 1080) * ((tx.size || 100) / 100);
  const accent = tx.accent || d.accent;
  const col = tx.color || d.color;
  const inP = clamp(local / 0.6);
  const outP = clamp((dur - local) / 0.4);
  const enter = easeOut(inP);
  const alpha = Math.min(1, inP * 3, outP);
  const cx = R.x + (tx.x ?? d.x) * R.w;
  const cy = R.y + (tx.y ?? d.y) * R.h;
  l.save();
  l.globalAlpha = alpha;
  l.textBaseline = 'middle';
  const measure = (s, f) => {
    l.font = f;
    return l.measureText(s).width;
  };
  switch (tx.design) {
    case 'modern11': {
      const fs = 58 * k;
      const tw = measure(title, font(tx, 800, fs));
      const w = tw + 90 * k;
      const h = fs * 1.55;
      const x0 = cx - w / 2;
      // slanted yellow bar wipes in from the left
      l.save();
      l.beginPath();
      l.rect(x0 - 20 * k, cy - h, w * enter + 40 * k, h * 2);
      l.clip();
      l.fillStyle = 'rgba(0,0,0,0.35)';
      l.beginPath();
      l.moveTo(x0 + 18 * k + 6 * k, cy - h / 2 + 8 * k);
      l.lineTo(x0 + w + 6 * k, cy - h / 2 + 8 * k);
      l.lineTo(x0 + w - 18 * k + 6 * k, cy + h / 2 + 8 * k);
      l.lineTo(x0 + 6 * k, cy + h / 2 + 8 * k);
      l.fill();
      l.fillStyle = accent;
      l.beginPath();
      l.moveTo(x0 + 18 * k, cy - h / 2);
      l.lineTo(x0 + w, cy - h / 2);
      l.lineTo(x0 + w - 18 * k, cy + h / 2);
      l.lineTo(x0, cy + h / 2);
      l.closePath();
      l.fill();
      l.fillStyle = col;
      l.textAlign = 'center';
      l.font = font(tx, 800, fs);
      l.fillText(title, cx, cy + 2 * k);
      l.restore();
      l.fillStyle = shade(accent, -0.55);
      l.fillRect(x0 + 30 * k, cy + h / 2 + 12 * k, (w - 60 * k) * easeOut((local - 0.25) / 0.5), 6 * k);
      break;
    }
    case 'gaming-lt1': {
      const fs = 64 * k;
      const ss = 26 * k;
      const tw = Math.max(measure(title, font(tx, 800, fs, true)), measure(sub, font(tx, 700, ss)));
      const w = tw + 120 * k;
      const h = fs * 1.9;
      const x0 = cx - w / 2 - (1 - enter) * W * 0.3;
      l.fillStyle = 'rgba(8,14,32,0.92)';
      l.beginPath();
      l.moveTo(x0, cy - h / 2);
      l.lineTo(x0 + w, cy - h / 2);
      l.lineTo(x0 + w - 40 * k, cy + h / 2);
      l.lineTo(x0, cy + h / 2);
      l.closePath();
      l.fill();
      l.fillStyle = accent;
      l.fillRect(x0, cy - h / 2, 12 * k, h);
      l.beginPath();
      l.moveTo(x0 + w - 6 * k, cy - h / 2);
      l.lineTo(x0 + w + 22 * k, cy - h / 2);
      l.lineTo(x0 + w - 18 * k, cy + h / 2);
      l.lineTo(x0 + w - 46 * k, cy + h / 2);
      l.closePath();
      l.fill();
      l.textAlign = 'left';
      l.fillStyle = col;
      l.font = font(tx, 800, fs, true);
      l.fillText(title, x0 + 38 * k, cy - h * 0.13);
      l.fillStyle = shade(accent, 0.35);
      l.font = font(tx, 700, ss);
      l.fillText(sub, x0 + 40 * k, cy + h * 0.28);
      break;
    }
    case 'gaming03': {
      const fs = 60 * k;
      const ss = 24 * k;
      const tw = measure(title, font(tx, 800, fs));
      const w = tw + 80 * k;
      const h = fs * 1.5;
      const s = 0.85 + 0.15 * easeBack(inP);
      l.translate(cx, cy);
      l.scale(s, s);
      const g = l.createLinearGradient(-w / 2, 0, w / 2, 0);
      g.addColorStop(0, shade(accent, -0.2));
      g.addColorStop(1, shade(accent, 0.2));
      l.fillStyle = g;
      l.fillRect(-w / 2, -h / 2 - 14 * k, w, h);
      l.fillStyle = 'rgba(12,12,16,0.92)';
      const sw = measure(sub, font(tx, 700, ss)) + 60 * k;
      l.fillRect(-sw / 2, h / 2 - 14 * k, sw, ss * 1.8);
      l.textAlign = 'center';
      l.fillStyle = col;
      l.font = font(tx, 800, fs);
      l.fillText(title, 0, -14 * k + 2 * k);
      l.fillStyle = '#ffffff';
      l.font = font(tx, 700, ss);
      l.fillText(sub, 0, h / 2 - 14 * k + ss * 0.9);
      break;
    }
    case 'gaming-lt2': {
      const fs = 70 * k;
      const ss = 24 * k;
      const tw = measure(title, font(tx, 800, fs, true));
      const w = tw + 140 * k;
      const h = fs * 1.6;
      const x0 = cx - w / 2;
      const glitch = inP < 1 ? Math.sin(local * 90) * (1 - inP) * 24 * k : 0;
      const g = l.createLinearGradient(x0, 0, x0 + w, 0);
      g.addColorStop(0, shade(accent, -0.5));
      g.addColorStop(0.6, accent);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      l.fillStyle = g;
      for (let i = 0; i < 4; i++) {
        const y = cy - h / 2 + (h / 4) * i;
        l.fillRect(x0 + (i % 2 ? glitch : -glitch) - (1 - enter) * w, y, w * enter, h / 4 + 1);
      }
      // light streak
      const sx = x0 + ((local * 0.8) % 1) * w * 1.4 - w * 0.2;
      const sg = l.createLinearGradient(sx - 60 * k, 0, sx + 60 * k, 0);
      sg.addColorStop(0, 'rgba(255,255,255,0)');
      sg.addColorStop(0.5, 'rgba(255,255,255,0.45)');
      sg.addColorStop(1, 'rgba(255,255,255,0)');
      l.fillStyle = sg;
      l.fillRect(x0, cy - h / 2, w, h);
      l.textAlign = 'left';
      l.fillStyle = col;
      l.font = font(tx, 800, fs, true);
      if (glitch) {
        l.fillStyle = 'rgba(255,40,90,0.7)';
        l.fillText(title, x0 + 40 * k + glitch, cy - 8 * k);
        l.fillStyle = col;
      }
      l.fillText(title, x0 + 40 * k, cy - 8 * k);
      l.font = font(tx, 700, ss);
      l.fillStyle = 'rgba(255,255,255,0.85)';
      l.fillText(sub, x0 + 44 * k, cy + h * 0.36);
      break;
    }
    case 'worldcup04': {
      const fs = 66 * k;
      const tw = measure(title, font(tx, 900, fs, true));
      const bw = tw + 190 * k;
      const h = fs * 1.6;
      const x0 = cx - bw / 2;
      const reveal = bw * enter;
      l.save();
      l.beginPath();
      l.rect(x0, cy - h, reveal, h * 2);
      l.clip();
      const g = l.createLinearGradient(x0, 0, x0 + bw, 0);
      g.addColorStop(0, shade(accent, -0.25));
      g.addColorStop(1, shade(accent, 0.25));
      l.fillStyle = g;
      l.beginPath();
      l.roundRect(x0, cy - h / 2, bw, h, h / 2);
      l.fill();
      l.textAlign = 'left';
      l.fillStyle = col;
      l.font = font(tx, 900, fs, true);
      l.fillText(title, x0 + h + 40 * k, cy + 2 * k);
      if (sub) {
        l.font = font(tx, 700, 20 * k);
        l.fillStyle = 'rgba(255,255,255,0.85)';
        l.fillText(sub, x0 + h + 42 * k, cy - h * 0.36);
      }
      l.restore();
      // ball badge pops in
      const bs = easeBack((local - 0.15) / 0.45);
      if (bs > 0) {
        const r = h * 0.62 * bs;
        const bx = x0 + h * 0.55;
        l.fillStyle = '#ffffff';
        l.beginPath();
        l.arc(bx, cy, r, 0, Math.PI * 2);
        l.fill();
        l.fillStyle = '#141414';
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2 - Math.PI / 2 + local * 2;
          l.beginPath();
          l.arc(bx + Math.cos(a) * r * 0.55, cy + Math.sin(a) * r * 0.55, r * 0.2, 0, Math.PI * 2);
          l.fill();
        }
        l.beginPath();
        l.arc(bx, cy, r * 0.24, 0, Math.PI * 2);
        l.fill();
      }
      break;
    }
    case 'modern22': {
      const fs = 54 * k;
      const tw = measure(title, font(tx, 800, fs));
      const w = tw + 80 * k;
      const h = fs * 1.7;
      const s = 0.9 + 0.1 * easeBack(inP);
      l.translate(cx, cy);
      l.scale(s, s);
      l.shadowColor = 'rgba(0,0,0,0.35)';
      l.shadowBlur = 24 * k;
      l.fillStyle = '#ffffff';
      l.beginPath();
      l.roundRect(-w / 2, -h / 2, w, h, h / 2);
      l.fill();
      l.shadowBlur = 0;
      l.textAlign = 'center';
      l.fillStyle = col;
      l.font = font(tx, 800, fs);
      l.fillText(title, 0, 2 * k);
      const uw = (w - 70 * k) * easeOut((local - 0.3) / 0.5);
      const g = l.createLinearGradient(-uw / 2, 0, uw / 2, 0);
      g.addColorStop(0, '#ffd23f');
      g.addColorStop(1, accent);
      l.shadowColor = accent;
      l.shadowBlur = 16 * k;
      l.fillStyle = g;
      l.beginPath();
      l.roundRect(-uw / 2, h / 2 + 10 * k, Math.max(0, uw), 8 * k, 4 * k);
      l.fill();
      break;
    }
    default:
  }
  l.restore();
  return true;
}
