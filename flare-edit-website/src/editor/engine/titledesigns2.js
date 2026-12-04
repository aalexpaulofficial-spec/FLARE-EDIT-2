/*
 * Social / creator title designs (library “Titles”): lower thirds with platform badges,
 * subscribe buttons, outro end screens, news & road-trip bars and a typewriter call-out.
 * All graphics (WhatsApp / Facebook / Instagram / YouTube-style badges) are simple drawn
 * shapes, so they preview and export identically. Editable: text (line 1 / line 2),
 * text colour, accent colour, font, position, size, and timing (the clip's length).
 */
import { drawFlareTitle } from './flaretitles.js';
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const easeOut = (p) => 1 - (1 - clamp(p)) ** 3;
const easeBack = (p) => {
  const x = clamp(p) - 1;
  return x * x * (2.7 * x + 1.7) + 1;
};
const TAU = Math.PI * 2;
/** Phone receiver glyph (24×24 grid). */
const PHONE = typeof Path2D !== 'undefined' ? new Path2D('M6.62 10.79c1.44 2.83 3.76 5.14 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z') : null;

export const DESIGNS2 = {
  'sm-lt03': { title: 'YOUR TITLE HERE', sub: '', accent: '#25d366', color: '#1b1b1b', x: 0.5, y: 0.82, badge: 'whatsapp' },
  'sm-lt05': { title: 'YOUR TITLE HERE', sub: '', accent: '#1877f2', color: '#1b1b1b', x: 0.5, y: 0.82, badge: 'facebook' },
  'outro-yt06': { title: 'YOUR CHANNEL', sub: 'SUBSCRIBE', accent: '#ff2a2a', color: '#141414', x: 0.5, y: 0.5 },
  'creator-yt01': { title: 'YouTube', sub: 'YOUR CHANNEL NAME', accent: '#ff0000', color: '#1b1b1b', x: 0.5, y: 0.5 },
  'subscribe09': { title: 'YOUR CHANNEL NAME', sub: 'SUBSCRIBE', accent: '#ff2a2a', color: '#1b1b1b', x: 0.5, y: 0.5 },
  'sm-title01': { title: '@your_name', sub: 'Follow for more', accent: '#ff3b6b', color: '#1b1b1b', x: 0.5, y: 0.5 },
  'sm-lt12': { title: 'SAMPLE TEXT', sub: 'YOUR SUBTITLE', accent: '#ff7a3d', color: '#ffffff', x: 0.5, y: 0.78 },
  'sm-lt04': { title: '@socialname', sub: '', accent: '#e1306c', color: '#1b1b1b', x: 0.5, y: 0.82, badge: 'instagram' },
  'sm-lt04b': { title: 'YOUR TITLE HERE', sub: '', accent: '#e1306c', color: '#1b1b1b', x: 0.5, y: 0.82, badge: 'instagram', wide: true },
  'sm-lt01': { title: 'YOUR TITLE HERE', sub: '', accent: '#ff0000', color: '#1b1b1b', x: 0.5, y: 0.82, badge: 'youtube', wide: true },
  'sp-lt01': { title: 'YOUR TITLE HERE', sub: '', accent: '#ff0000', color: '#1b1b1b', x: 0.5, y: 0.82, badge: 'youtube' },
  'sm-lt02': { title: '@socialname', sub: '', accent: '#1877f2', color: '#1b1b1b', x: 0.5, y: 0.82, badge: 'facebook' },
  'outro-yt01': { title: 'Channel name', sub: 'SUBSCRIBE', accent: '#ff2a8a', color: '#2a2a2a', x: 0.5, y: 0.5 },
  'se-title14': { title: 'Channel Name', sub: 'SUBSCRIBE NOW', accent: '#ff1f1f', color: '#ffffff', x: 0.5, y: 0.5 },
  'subscribe05': { title: 'SUBSCRIBE', sub: '', accent: '#ff1f1f', color: '#ffffff', x: 0.5, y: 0.5 },
  'road-trip-lt3': { title: 'LOWER THIRD', sub: 'ROAD TRIP', accent: '#ff9a2a', color: '#ffffff', x: 0.32, y: 0.8 },
  'news-lt03': { title: 'NEWS STYLE PACK', sub: 'BREAKING', accent: '#ff3a1f', color: '#ffffff', x: 0.5, y: 0.8 },
  'typewriter04': { title: 'COMMENT BELOW', sub: '', accent: '#ff1f1f', color: '#ff2a2a', x: 0.5, y: 0.5 },
};

const font = (tx, w, px) => `${w} ${px}px "${tx.font || 'Inter'}", Inter, sans-serif`;

/* ---------------- platform badges (simple drawn marks) ---------------- */
function badge(l, kind, cx, cy, r, accent) {
  l.save();
  if (kind === 'instagram') {
    const g = l.createLinearGradient(cx - r, cy + r, cx + r, cy - r);
    g.addColorStop(0, '#feda75');
    g.addColorStop(0.35, '#fa7e1e');
    g.addColorStop(0.65, '#d62976');
    g.addColorStop(1, '#4f5bd5');
    l.fillStyle = g;
    l.beginPath();
    l.roundRect(cx - r, cy - r, 2 * r, 2 * r, r * 0.55);
    l.fill();
    l.strokeStyle = '#fff';
    l.lineWidth = r * 0.16;
    l.beginPath();
    l.roundRect(cx - r * 0.58, cy - r * 0.58, r * 1.16, r * 1.16, r * 0.34);
    l.stroke();
    l.beginPath();
    l.arc(cx, cy, r * 0.28, 0, TAU);
    l.stroke();
    l.fillStyle = '#fff';
    l.beginPath();
    l.arc(cx + r * 0.33, cy - r * 0.33, r * 0.08, 0, TAU);
    l.fill();
  } else if (kind === 'youtube') {
    l.fillStyle = accent;
    l.beginPath();
    l.roundRect(cx - r * 1.2, cy - r * 0.85, r * 2.4, r * 1.7, r * 0.5);
    l.fill();
    l.fillStyle = '#fff';
    l.beginPath();
    l.moveTo(cx - r * 0.32, cy - r * 0.45);
    l.lineTo(cx + r * 0.48, cy);
    l.lineTo(cx - r * 0.32, cy + r * 0.45);
    l.closePath();
    l.fill();
  } else {
    l.fillStyle = accent;
    l.beginPath();
    l.arc(cx, cy, r, 0, TAU);
    l.fill();
    l.fillStyle = '#fff';
    l.font = `800 ${r * 1.2}px Inter, sans-serif`;
    l.textAlign = 'center';
    l.textBaseline = 'middle';
    if (kind === 'facebook') l.fillText('f', cx + r * 0.08, cy + r * 0.12);
    else {
      // WhatsApp icon: green disc, white speech-bubble outline with its tail at the lower left,
      // and a white phone receiver inside (earpiece top-left, mouthpiece bottom-right).
      const R = r * 0.6;
      const by = cy - r * 0.02;
      const a1 = 2.66; // gap for the tail, around the lower-left (135°)
      const a0 = 2.06;
      l.strokeStyle = '#fff';
      l.lineWidth = r * 0.12;
      l.lineJoin = 'round';
      l.lineCap = 'round';
      l.beginPath();
      l.arc(cx, by, R, a1, a0 + TAU);
      l.lineTo(cx + Math.cos(2.36) * R * 1.32, by + Math.sin(2.36) * R * 1.32);
      l.closePath();
      l.stroke();
      // receiver: standard handset outline on a 24-unit grid, scaled into the bubble
      const sc = (R * 1.02) / 18;
      l.save();
      l.translate(cx - 12 * sc + r * 0.01, by - 12 * sc + r * 0.01);
      l.scale(sc, sc);
      l.fillStyle = '#fff';
      l.fill(PHONE);
      l.restore();
    }
  }
  l.restore();
}
function avatar(l, cx, cy, r, ring) {
  l.save();
  l.fillStyle = '#d9dbe0';
  l.beginPath();
  l.arc(cx, cy, r, 0, TAU);
  l.fill();
  l.fillStyle = '#b4b8c1';
  l.beginPath();
  l.arc(cx, cy - r * 0.18, r * 0.36, 0, TAU);
  l.fill();
  l.beginPath();
  l.ellipse(cx, cy + r * 0.55, r * 0.6, r * 0.42, 0, Math.PI, TAU);
  l.fill();
  if (ring) {
    l.strokeStyle = ring;
    l.lineWidth = r * 0.12;
    l.beginPath();
    l.arc(cx, cy, r * 1.08, 0, TAU);
    l.stroke();
  }
  l.restore();
}
function subscribeBtn(l, cx, cy, h, label, accent, k, tx) {
  l.save();
  l.font = font(tx, 800, h * 0.42);
  const w = l.measureText(label).width + h * 1.6;
  l.fillStyle = accent;
  l.beginPath();
  l.roundRect(cx - w / 2, cy - h / 2, w, h, h * 0.2);
  l.fill();
  l.fillStyle = '#fff';
  l.textAlign = 'center';
  l.textBaseline = 'middle';
  l.fillText(label, cx + h * 0.25, cy + h * 0.03);
  // play icon
  l.beginPath();
  l.moveTo(cx - w / 2 + h * 0.45, cy - h * 0.2);
  l.lineTo(cx - w / 2 + h * 0.8, cy);
  l.lineTo(cx - w / 2 + h * 0.45, cy + h * 0.2);
  l.closePath();
  l.fill();
  l.restore();
  return w;
}

/** Draw one of the DESIGNS2 titles. Returns false when tx.design isn't one of them. */
export function drawDesignTitle2(l, tx, local, dur, R, W, H) {
  const d = DESIGNS2[tx.design];
  if (!d) return drawFlareTitle(l, tx, local, dur, R, W, H);
  const [title = d.title, sub = d.sub] = String(tx.content ?? d.title).split('\n');
  const k = (H / 1080) * ((tx.size || 100) / 100);
  const accent = tx.accent || d.accent;
  const col = tx.color || d.color;
  const inP = clamp(local / 0.55);
  const outP = clamp((dur - local) / 0.4);
  const enter = easeOut(inP);
  const pop = Math.max(0.001, easeBack(inP)); // never a negative size (canvas rejects negative radii)
  const cx = R.x + (tx.x ?? d.x) * R.w;
  const cy = R.y + (tx.y ?? d.y) * R.h;
  l.save();
  l.globalAlpha = Math.min(1, inP * 3, outP);
  l.textBaseline = 'middle';
  l.textAlign = 'left';
  const m = (s, f) => {
    l.font = f;
    return l.measureText(s).width;
  };
  switch (tx.design) {
    case 'sm-lt03':
    case 'sm-lt05':
    case 'sm-lt04':
    case 'sm-lt04b':
    case 'sm-lt01':
    case 'sp-lt01':
    case 'sm-lt02': {
      // white pill + platform badge + angled accent tab; slides open from the badge
      const fs = (d.wide ? 46 : 38) * k;
      const r = fs * 0.95;
      const tw = m(title, font(tx, 800, fs));
      const w = (tw + fs * 2.2) * enter;
      const h = fs * 1.7;
      const x0 = cx - (tw + fs * 2.2 + r * 2) / 2 + r * 2;
      l.save();
      l.shadowColor = 'rgba(0,0,0,0.25)';
      l.shadowBlur = 18 * k;
      l.fillStyle = '#ffffff';
      l.beginPath();
      l.moveTo(x0 - r * 0.3, cy - h / 2);
      l.lineTo(x0 + w, cy - h / 2);
      l.lineTo(x0 + w - h * 0.35, cy + h / 2);
      l.lineTo(x0 - r * 0.3, cy + h / 2);
      l.closePath();
      l.fill();
      l.restore();
      l.fillStyle = accent;
      l.beginPath();
      l.moveTo(x0 + w - h * 0.12, cy - h / 2);
      l.lineTo(x0 + w + h * 0.22, cy - h / 2);
      l.lineTo(x0 + w - h * 0.13, cy + h / 2);
      l.lineTo(x0 + w - h * 0.47, cy + h / 2);
      l.closePath();
      l.fill();
      badge(l, d.badge, x0 - r * 0.6, cy, r * pop, accent);
      l.save();
      l.beginPath();
      l.rect(x0, cy - h / 2, w, h);
      l.clip();
      l.fillStyle = col;
      l.font = font(tx, 800, fs);
      l.fillText(title, x0 + fs * 0.6, cy + fs * 0.04);
      l.restore();
      break;
    }
    case 'sm-lt12': {
      // painted brush stroke (purple → orange) with text
      const fs = 64 * k;
      const tw = m(title, font(tx, 900, fs));
      const w = (tw + fs * 2) * enter;
      const h = fs * 1.6;
      const g = l.createLinearGradient(cx - w / 2, 0, cx + w / 2, 0);
      g.addColorStop(0, '#7b3dff');
      g.addColorStop(0.5, '#e43dbb');
      g.addColorStop(1, accent);
      l.fillStyle = g;
      l.beginPath();
      const x0 = cx - (tw + fs * 2) / 2;
      l.moveTo(x0, cy - h * 0.35);
      for (let i = 0; i <= 12; i++) l.lineTo(x0 + (w * i) / 12, cy - h / 2 + Math.sin(i * 1.9) * h * 0.08);
      for (let i = 12; i >= 0; i--) l.lineTo(x0 + (w * i) / 12 + Math.sin(i) * 4 * k, cy + h / 2 + Math.cos(i * 2.3) * h * 0.1);
      l.closePath();
      l.fill();
      l.fillStyle = col;
      l.font = font(tx, 900, fs);
      l.textAlign = 'center';
      l.globalAlpha *= clamp((inP - 0.3) / 0.4);
      l.fillText(title, cx, cy - (sub ? fs * 0.12 : 0));
      if (sub) {
        l.font = font(tx, 600, fs * 0.32);
        l.fillText(sub, cx, cy + fs * 0.5);
      }
      break;
    }
    case 'outro-yt06':
    case 'outro-yt01': {
      // end screen: video box + channel circle + subscribe
      const light = tx.design === 'outro-yt01';
      const pw = W * 0.82;
      const ph = H * 0.72;
      l.fillStyle = light ? '#ffffff' : 'rgba(255,255,255,0.96)';
      l.globalAlpha *= enter;
      l.beginPath();
      l.roundRect(cx - pw / 2, cy - ph / 2, pw, ph, 26 * k);
      l.fill();
      const vr = ph * 0.24;
      avatar(l, cx - pw * 0.25, cy - ph * 0.08, vr * pop, accent);
      // phone / video placeholder
      l.strokeStyle = accent;
      l.lineWidth = 6 * k;
      const bw = pw * 0.3;
      const bh = ph * 0.62;
      l.beginPath();
      l.roundRect(cx + pw * 0.12, cy - bh / 2, bw, bh, 20 * k);
      l.stroke();
      l.fillStyle = col;
      l.textAlign = 'center';
      l.font = font(tx, 800, 44 * k);
      l.fillText(title, cx - pw * 0.25, cy + ph * 0.25);
      subscribeBtn(l, cx - pw * 0.25, cy + ph * 0.38, 46 * k * pop, sub || 'SUBSCRIBE', accent, k, tx);
      break;
    }
    case 'creator-yt01': {
      const cw = W * 0.42;
      const chh = H * 0.36;
      l.save();
      l.translate(cx, cy);
      l.scale(pop, pop);
      l.fillStyle = '#fff';
      l.shadowColor = 'rgba(0,0,0,0.25)';
      l.shadowBlur = 30 * k;
      l.beginPath();
      l.roundRect(-cw / 2, -chh / 2, cw, chh, 22 * k);
      l.fill();
      l.shadowBlur = 0;
      badge(l, 'youtube', -cw * 0.25, -chh * 0.08, 40 * k, accent);
      l.fillStyle = col;
      l.font = font(tx, 800, 64 * k);
      l.fillText(title, -cw * 0.25 + 60 * k, -chh * 0.08);
      l.textAlign = 'center';
      l.fillStyle = '#666';
      l.font = font(tx, 600, 28 * k);
      l.fillText(sub, 0, chh * 0.26);
      l.restore();
      break;
    }
    case 'subscribe09':
    case 'sm-title01': {
      const cw = W * 0.34;
      const chh = H * 0.5;
      l.save();
      l.translate(cx, cy);
      l.scale(pop, pop);
      l.fillStyle = tx.design === 'subscribe09' ? '#fff5ef' : '#ffffff';
      l.shadowColor = 'rgba(0,0,0,0.25)';
      l.shadowBlur = 30 * k;
      l.beginPath();
      l.roundRect(-cw / 2, -chh / 2, cw, chh, 22 * k);
      l.fill();
      l.shadowBlur = 0;
      avatar(l, 0, -chh / 2 + (tx.design === 'subscribe09' ? 0 : chh * 0.3), chh * 0.16, tx.design === 'subscribe09' ? '#fff' : accent);
      l.textAlign = 'center';
      l.fillStyle = col;
      l.font = font(tx, 800, 36 * k);
      l.fillText(title, 0, chh * (tx.design === 'subscribe09' ? -0.05 : 0.1));
      if (tx.design === 'subscribe09') subscribeBtn(l, 0, chh * 0.22, 46 * k, sub || 'SUBSCRIBE', accent, k, tx);
      else {
        l.fillStyle = '#777';
        l.font = font(tx, 500, 24 * k);
        l.fillText(sub, 0, chh * 0.26);
      }
      l.restore();
      break;
    }
    case 'se-title14': {
      const pw = W * 0.5;
      const ph = H * 0.62;
      l.globalAlpha *= enter;
      l.fillStyle = '#0b0b0d';
      l.beginPath();
      l.roundRect(cx - pw / 2, cy - ph / 2, pw, ph, 24 * k);
      l.fill();
      l.strokeStyle = accent;
      l.lineWidth = 8 * k;
      l.beginPath();
      l.arc(cx, cy - ph * 0.1, ph * 0.26 * pop, -Math.PI / 2, -Math.PI / 2 + TAU * enter);
      l.stroke();
      l.textAlign = 'center';
      l.fillStyle = col;
      l.font = font(tx, 700, 36 * k);
      l.fillText(title, cx, cy + ph * 0.25);
      subscribeBtn(l, cx, cy + ph * 0.38, 38 * k, sub || 'SUBSCRIBE', accent, k, tx);
      break;
    }
    case 'subscribe05': {
      l.save();
      l.translate(cx, cy);
      const press = local > 1 && local < 1.25 ? 0.92 : 1;
      l.scale(pop * press, pop * press);
      subscribeBtn(l, 0, 0, 92 * k, title || 'SUBSCRIBE', accent, k, tx);
      l.restore();
      break;
    }
    case 'road-trip-lt3': {
      const fs = 52 * k;
      const tw = Math.max(m(title, font(tx, 800, fs)), m(sub, font(tx, 600, fs * 0.5)));
      const w = (tw + fs * 1.6) * enter;
      const x0 = cx - (tw + fs * 1.6) / 2;
      l.fillStyle = 'rgba(12,12,16,0.85)';
      l.fillRect(x0, cy - fs * 0.9, w, fs * 1.8);
      // light streak
      const sx = x0 + w * ((local * 0.6) % 1);
      const g = l.createRadialGradient(sx, cy + fs * 0.9, 0, sx, cy + fs * 0.9, fs * 2);
      g.addColorStop(0, accent);
      g.addColorStop(1, 'rgba(255,150,40,0)');
      l.fillStyle = g;
      l.fillRect(x0, cy + fs * 0.75, w, fs * 0.3);
      l.save();
      l.beginPath();
      l.rect(x0, cy - fs, w, fs * 2);
      l.clip();
      l.fillStyle = col;
      l.font = font(tx, 800, fs);
      l.fillText(title, x0 + fs * 0.8, cy - fs * 0.15);
      l.fillStyle = accent;
      l.font = font(tx, 600, fs * 0.5);
      l.fillText(sub, x0 + fs * 0.8, cy + fs * 0.5);
      l.restore();
      break;
    }
    case 'news-lt03': {
      const fs = 50 * k;
      const w = W * 0.62 * enter;
      const x0 = cx - W * 0.31;
      const g = l.createLinearGradient(x0, 0, x0 + w, 0);
      g.addColorStop(0, '#b30d0d');
      g.addColorStop(0.6, accent);
      g.addColorStop(1, 'rgba(255,120,40,0)');
      l.fillStyle = g;
      l.fillRect(x0, cy - fs * 0.7, w, fs * 1.4);
      l.fillStyle = '#fff';
      l.fillRect(x0, cy - fs * 1.25, fs * 3.2 * enter, fs * 0.55);
      l.fillStyle = '#b30d0d';
      l.font = font(tx, 800, fs * 0.36);
      l.fillText(sub, x0 + fs * 0.2, cy - fs * 0.97);
      l.save();
      l.beginPath();
      l.rect(x0, cy - fs, w, fs * 2);
      l.clip();
      l.fillStyle = col;
      l.font = font(tx, 900, fs);
      l.fillText(title, x0 + fs * 0.4, cy + fs * 0.04);
      l.restore();
      break;
    }
    case 'typewriter04': {
      const fs = 80 * k;
      const shown = title.slice(0, Math.floor(clamp((local - 0.2) / 1.2) * title.length + 0.001));
      const tw = m(title, font(tx, 900, fs));
      const w = tw + fs * 1.2;
      const h = fs * 1.6;
      l.fillStyle = '#0b0b0d';
      l.beginPath();
      l.roundRect(cx - w / 2, cy - h / 2, w, h, h * 0.5);
      l.fill();
      l.fillStyle = col;
      l.font = font(tx, 900, fs);
      l.fillText(shown, cx - tw / 2, cy + fs * 0.04);
      if (Math.floor(local * 2) % 2 === 0) l.fillRect(cx - tw / 2 + m(shown, font(tx, 900, fs)) + 6 * k, cy - fs * 0.45, 6 * k, fs * 0.9);
      break;
    }
    default:
      break;
  }
  l.restore();
  return true;
}
