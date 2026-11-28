import { GEN_PALETTES } from '../library.js';

/** Deterministic pseudo-random in [0,1). */
const rnd = (i) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

const sky = (ctx, w, h, pal, shift = 0) => {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, pal[0]);
  g.addColorStop(0.35 + shift, pal[1]);
  g.addColorStop(0.65, pal[2]);
  g.addColorStop(0.88, pal[3]);
  g.addColorStop(1, pal[4]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
};

function stars(ctx, w, h, t, n = 160, drift = 0) {
  for (let i = 0; i < n; i++) {
    const x = (rnd(i) * w + drift * t * (0.3 + rnd(i + 9))) % w;
    const y = rnd(i + 3) * h * 0.65;
    const tw = 0.4 + 0.6 * Math.abs(Math.sin(t * (0.6 + rnd(i + 5) * 2) + i));
    ctx.globalAlpha = tw * (0.35 + rnd(i + 7) * 0.65);
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(x, y, (0.6 + rnd(i + 11) * 1.4) * (h / 1080) * 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function mountains(ctx, w, h, pal) {
  const layers = [
    [0.72, pal[1], 0.75],
    [0.82, '#05061A', 1],
  ];
  layers.forEach(([base, col, a], li) => {
    ctx.globalAlpha = a;
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let i = 0; i <= 12; i++) {
      const x = (i / 12) * w;
      const y = h * base - rnd(i * 7 + li * 31) * h * 0.12;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w, h);
    ctx.fill();
  });
  ctx.globalAlpha = 1;
}

/** Draw an animated procedural scene. `gen` = { palette, style, speed }. */
export function drawGenerated(ctx, w, h, gen, t) {
  const pal = GEN_PALETTES[gen.palette] || GEN_PALETTES.aurora;
  const s = gen.speed ?? 1;
  const tt = t * s;
  ctx.save();
  switch (gen.style) {
    case 'aurora': {
      sky(ctx, w, h, pal);
      stars(ctx, w, h, tt, 180);
      ctx.globalCompositeOperation = 'screen';
      ctx.filter = `blur(${Math.round(h / 60)}px)`;
      for (let r = 0; r < 3; r++) {
        const g = ctx.createLinearGradient(0, 0, w, 0);
        g.addColorStop(0, 'rgba(91,224,255,0)');
        g.addColorStop(0.3, `rgba(91,224,255,${0.45 - r * 0.1})`);
        g.addColorStop(0.6, `rgba(196,181,253,${0.4 - r * 0.08})`);
        g.addColorStop(1, 'rgba(229,139,224,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        const base = h * (0.18 + r * 0.1);
        ctx.moveTo(0, base);
        for (let x = 0; x <= w; x += w / 40) {
          ctx.lineTo(x, base + Math.sin(x / w * 5 + tt * (0.4 + r * 0.15) + r) * h * 0.06);
        }
        for (let x = w; x >= 0; x -= w / 40) {
          ctx.lineTo(x, base + h * 0.09 + Math.sin(x / w * 4 + tt * 0.5 + r * 2) * h * 0.05);
        }
        ctx.fill();
      }
      ctx.filter = 'none';
      ctx.globalCompositeOperation = 'source-over';
      const sun = ctx.createRadialGradient(w / 2, h * 0.7, 0, w / 2, h * 0.7, h * 0.4);
      sun.addColorStop(0, 'rgba(255,240,225,0.9)');
      sun.addColorStop(0.3, 'rgba(255,170,160,0.45)');
      sun.addColorStop(1, 'rgba(255,140,180,0)');
      ctx.fillStyle = sun;
      ctx.fillRect(0, 0, w, h);
      mountains(ctx, w, h, pal);
      break;
    }
    case 'waves': {
      sky(ctx, w, h, pal);
      for (let l = 0; l < 6; l++) {
        ctx.fillStyle = pal[Math.min(4, 1 + (l % 4))];
        ctx.globalAlpha = 0.18 + l * 0.08;
        ctx.beginPath();
        const base = h * (0.45 + l * 0.09);
        ctx.moveTo(0, h);
        for (let x = 0; x <= w; x += w / 60) {
          ctx.lineTo(x, base + Math.sin(x / w * (6 + l) + tt * (0.8 + l * 0.2)) * h * 0.03 + Math.sin(x / w * 13 - tt) * h * 0.01);
        }
        ctx.lineTo(w, h);
        ctx.fill();
      }
      break;
    }
    case 'particles': {
      sky(ctx, w, h, pal);
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 140; i++) {
        const sp = 0.03 + rnd(i) * 0.08;
        const x = (rnd(i + 1) * w + Math.sin(tt * 0.5 + i) * w * 0.02) % w;
        const y = h - ((rnd(i + 2) * h + tt * sp * h) % (h * 1.1));
        const r = (1 + rnd(i + 3) * 4) * (h / 1080) * 2;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r * 4);
        g.addColorStop(0, pal[3 + (i % 2)]);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.globalAlpha = 0.5 + 0.5 * Math.sin(tt * 2 + i);
        ctx.fillStyle = g;
        ctx.fillRect(x - r * 4, y - r * 4, r * 8, r * 8);
      }
      break;
    }
    case 'stars': {
      ctx.fillStyle = pal[0];
      ctx.fillRect(0, 0, w, h);
      const neb = ctx.createRadialGradient(w * 0.6, h * 0.4, 0, w * 0.6, h * 0.4, w * 0.6);
      neb.addColorStop(0, pal[3] + '88');
      neb.addColorStop(0.5, pal[2] + '44');
      neb.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = neb;
      ctx.fillRect(0, 0, w, h);
      const cx = w / 2;
      const cy = h / 2;
      for (let i = 0; i < 260; i++) {
        const z = ((rnd(i) + tt * 0.08) % 1) || 0.001;
        const a = rnd(i + 4) * Math.PI * 2;
        const d = (1 - z) ** -1.6 * 0.04;
        const x = cx + Math.cos(a) * d * w;
        const y = cy + Math.sin(a) * d * h;
        ctx.globalAlpha = Math.min(1, z * 1.4);
        ctx.fillStyle = i % 9 === 0 ? pal[4] : '#fff';
        ctx.beginPath();
        ctx.arc(x, y, (0.4 + z * 2.6) * (h / 1080) * 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'bokeh': {
      sky(ctx, w, h, pal);
      ctx.globalCompositeOperation = 'screen';
      for (let i = 0; i < 40; i++) {
        const x = (rnd(i) * w + Math.sin(tt * 0.3 + i) * w * 0.05 + w) % w;
        const y = (rnd(i + 1) * h + Math.cos(tt * 0.25 + i) * h * 0.05 + h) % h;
        const r = (30 + rnd(i + 2) * 90) * (h / 1080);
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, pal[2 + (i % 3)] + 'aa');
        g.addColorStop(0.7, pal[2 + (i % 3)] + '33');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    default: {
      const a = tt * 0.3;
      const g = ctx.createLinearGradient(w / 2 + Math.cos(a) * w, h / 2 + Math.sin(a) * h, w / 2 - Math.cos(a) * w, h / 2 - Math.sin(a) * h);
      pal.forEach((c, i) => g.addColorStop(i / (pal.length - 1), c));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }
  }
  ctx.restore();
}
