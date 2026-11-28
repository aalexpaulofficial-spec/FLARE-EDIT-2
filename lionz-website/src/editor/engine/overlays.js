/*
 * Overlay effects (library “Effects”): Cinema 21:9, Shiny Gold Overlay 08,
 * Star Particles Overlay 04, Spark Orbit, Fire Particles Overlay 04, Starlight,
 * Pet Dream Spark. Each draws the clip's frame F, then its animated overlay.
 * Pure Canvas 2D with seeded randomness, so preview and export render identically.
 */
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
function rng(seed) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const parts = new Map();
/** A fixed particle set per effect (seeded): [x, y, size, phase, speed, hue, ...]. */
function particles(key, n, make) {
  if (!parts.has(key)) {
    const r = rng(key.length * 7919 + n);
    parts.set(key, Array.from({ length: n }, () => make(r)));
  }
  return parts.get(key);
}
function glowDot(g, x, y, r, rgb, a) {
  if (a <= 0.004 || r <= 0.2) return;
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, `rgba(${rgb},${a})`);
  gr.addColorStop(0.35, `rgba(${rgb},${a * 0.45})`);
  gr.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = gr;
  g.fillRect(x - r, y - r, 2 * r, 2 * r);
}
function sparkle(g, x, y, s, a, rgb = '255,255,255') {
  if (a <= 0.01) return;
  g.save();
  g.globalAlpha = clamp(a);
  g.fillStyle = `rgb(${rgb})`;
  g.beginPath();
  const t = s * 0.16;
  g.moveTo(x, y - s);
  g.lineTo(x + t, y - t);
  g.lineTo(x + s, y);
  g.lineTo(x + t, y + t);
  g.lineTo(x, y + s);
  g.lineTo(x - t, y + t);
  g.lineTo(x - s, y);
  g.lineTo(x - t, y - t);
  g.closePath();
  g.fill();
  g.restore();
  glowDot(g, x, y, s * 1.4, rgb, a * 0.55);
}
const base = (g, F, W, H) => g.drawImage(F, 0, 0, W, H);
const ease = (p) => 1 - (1 - clamp(p)) ** 3;

/** Cinema 21:9 — bars glide in to a 21:9 widescreen frame. */
function cinema219(g, F, W, H, t) {
  base(g, F, W, H);
  const target = W / (21 / 9);
  const bar = Math.max(0, (H - target) / 2) * ease(t / 0.45);
  g.fillStyle = '#000';
  g.fillRect(0, 0, W, bar);
  g.fillRect(0, H - bar, W, bar);
}

/** Shiny Gold Overlay 08 — warm golden bokeh rising and twinkling. */
function shinyGold(g, F, W, H, t) {
  base(g, F, W, H);
  const u = W / 1280;
  const P = particles('gold08', 46, (r) => [r(), r(), 4 + r() * 22, r() * 6.28, 0.02 + r() * 0.05, r()]);
  g.save();
  g.globalCompositeOperation = 'screen';
  const warm = g.createLinearGradient(0, H, 0, H * 0.4);
  warm.addColorStop(0, 'rgba(255,170,60,0.28)');
  warm.addColorStop(1, 'rgba(255,170,60,0)');
  g.fillStyle = warm;
  g.fillRect(0, 0, W, H);
  for (const [x, y, s, ph, v, k] of P) {
    const yy = (((y - t * v) % 1) + 1) % 1;
    const tw = 0.45 + 0.55 * Math.sin(ph + t * (1.5 + k * 2)) ** 2;
    glowDot(g, x * W + Math.sin(t * 0.5 + ph) * 12 * u, yy * H, s * u * 1.6, k > 0.6 ? '255,236,170' : '255,196,92', 0.75 * tw);
  }
  for (let i = 0; i < 10; i++) {
    const [x, y, , ph] = P[i * 4];
    const a = Math.max(0, Math.sin(ph + t * 2.2)) ** 6;
    sparkle(g, x * W, (((y - t * 0.03) % 1) + 1) % 1 * H, 16 * u, a, '255,240,200');
  }
  g.restore();
}

/** Star Particles Overlay 04 — fine white stars drifting and twinkling. */
function starParticles(g, F, W, H, t) {
  base(g, F, W, H);
  g.save();
  g.fillStyle = 'rgba(20,30,70,0.18)';
  g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'screen';
  const u = W / 1280;
  const P = particles('star04', 150, (r) => [r(), r(), 0.6 + r() * 2.4, r() * 6.28, 0.6 + r() * 2.5]);
  for (const [x, y, s, ph, sp] of P) {
    const xx = (((x + t * 0.012 * sp) % 1) + 1) % 1;
    const yy = (((y + t * 0.006 * sp) % 1) + 1) % 1;
    const a = 0.25 + 0.75 * Math.max(0, Math.sin(ph + t * sp)) ** 2;
    glowDot(g, xx * W, yy * H, s * 2.6 * u, '220,235,255', a);
    if (s > 2.6) sparkle(g, xx * W, yy * H, s * 3.2 * u, a * 0.9, '235,245,255');
  }
  g.restore();
}

/** Spark Orbit — a ring of glowing sparks orbits the subject, with trails. */
function sparkOrbit(g, F, W, H, t) {
  base(g, F, W, H);
  const u = Math.min(W, H) / 720;
  const cx = W / 2;
  const cy = H * 0.47;
  const rx = Math.min(W, H) * 0.42;
  const ry = rx * 0.32;
  const tilt = -0.18;
  const P = particles('orbit', 60, (r) => [r() * 6.28, 0.7 + r() * 0.6, 1 + r() * 3, r()]);
  g.save();
  g.globalCompositeOperation = 'screen';
  // halo ring
  g.save();
  g.translate(cx, cy);
  g.rotate(tilt);
  g.globalCompositeOperation = 'source-over';
  g.strokeStyle = 'rgba(255,150,50,0.55)';
  g.shadowColor = 'rgba(255,150,40,0.9)';
  g.shadowBlur = 24 * u;
  g.lineWidth = 3 * u;
  g.beginPath();
  g.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  g.stroke();
  g.restore();
  for (const [a0, spd, s, k] of P) {
    for (let tr = 0; tr < 6; tr++) {
      const a = a0 + (t - tr * 0.025) * spd * 1.6;
      const x = Math.cos(a) * rx * (0.94 + k * 0.12);
      const y = Math.sin(a) * ry * (0.94 + k * 0.12);
      const px = cx + x * Math.cos(tilt) - y * Math.sin(tilt);
      const py = cy + x * Math.sin(tilt) + y * Math.cos(tilt);
      const front = Math.sin(a) > 0 ? 1 : 0.55;
      glowDot(g, px, py, s * 3.4 * u * (1 - tr * 0.13), k > 0.5 ? '255,214,120' : '255,150,60', 0.85 * front * (1 - tr * 0.16));
      if (tr === 0) {
        // solid core so the sparks read on bright footage too
        g.save();
        g.globalCompositeOperation = 'source-over';
        g.globalAlpha = 0.9 * front;
        g.fillStyle = k > 0.5 ? '#ffb43c' : '#ff7a1a';
        g.beginPath();
        g.arc(px, py, s * 0.9 * u, 0, Math.PI * 2);
        g.fill();
        g.restore();
      }
    }
  }
  g.restore();
}

/** Fire Particles Overlay 04 — embers rising from a warm glow at the bottom. */
function fireParticles(g, F, W, H, t) {
  base(g, F, W, H);
  const u = W / 1280;
  g.save();
  g.globalCompositeOperation = 'screen';
  const glow = g.createLinearGradient(0, H, 0, H * 0.55);
  glow.addColorStop(0, 'rgba(255,80,20,0.55)');
  glow.addColorStop(1, 'rgba(255,80,20,0)');
  g.fillStyle = glow;
  g.fillRect(0, 0, W, H);
  const P = particles('fire04', 90, (r) => [r(), r(), 1.5 + r() * 4, r() * 6.28, 0.08 + r() * 0.16, r()]);
  for (const [x, y, s, ph, v, k] of P) {
    const life = (((y + t * v) % 1) + 1) % 1; // 0 = bottom, 1 = top
    const yy = H * (1.02 - life * 1.05);
    const xx = x * W + Math.sin(t * 2 + ph) * 26 * u * life;
    const a = (1 - life) * (0.6 + 0.4 * Math.sin(t * 9 + ph));
    const rgb = k > 0.7 ? '255,220,120' : k > 0.35 ? '255,140,40' : '255,70,20';
    glowDot(g, xx, yy, s * 3.2 * u * (1 - life * 0.6), rgb, a);
  }
  g.restore();
}

/** Starlight — a sweeping, glittering trail of light that curves through the frame. */
function starlight(g, F, W, H, t) {
  base(g, F, W, H);
  const u = Math.min(W, H) / 720;
  g.save();
  g.fillStyle = 'rgba(10,20,40,0.2)';
  g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'screen';
  const head = (t * 0.32) % 1.4;
  const path = (s) => {
    const x = W * (0.05 + 0.9 * s);
    const y = H * (0.75 - 0.42 * s + 0.16 * Math.sin(s * 7 + t * 0.6));
    return [x, y];
  };
  const P = particles('starlight', 240, (r) => [r(), (r() - 0.5) * 2, 0.6 + r() * 2.4, r() * 6.28]);
  for (const [s, off, sz, ph] of P) {
    const d = head - s;
    if (d < 0 || d > 0.55) continue;
    const fadeT = 1 - d / 0.55;
    const [x, y] = path(s);
    const spread = (16 + 50 * d) * u;
    const a = fadeT * (0.4 + 0.6 * Math.max(0, Math.sin(ph + t * 6)) ** 2);
    glowDot(g, x + off * spread * 0.4, y + off * spread, sz * 3 * u, '205,230,255', a);
    if (sz > 2.4) sparkle(g, x + off * spread * 0.4, y + off * spread, sz * 4 * u, a, '235,245,255');
  }
  const [hx, hy] = path(Math.min(1, head));
  if (head <= 1) glowDot(g, hx, hy, 46 * u, '230,240,255', 0.9);
  g.restore();
}

/** Pet Dream Spark — dreamy bloom, light rays and sparkles bursting around the subject. */
function petDreamSpark(g, F, W, H, t) {
  base(g, F, W, H);
  const u = Math.min(W, H) / 720;
  const cx = W / 2;
  const cy = H * 0.45;
  g.save();
  // bloom: a brightened, soft copy screened on top
  g.globalCompositeOperation = 'screen';
  g.globalAlpha = 0.35;
  g.filter = `blur(${(10 * u).toFixed(1)}px) brightness(1.25)`;
  g.drawImage(F, 0, 0, W, H);
  g.filter = 'none';
  g.globalAlpha = 1;
  const R = Math.hypot(W, H);
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + t * 0.15;
    const gr = g.createRadialGradient(cx, cy, 0, cx, cy, R * 0.6);
    gr.addColorStop(0, 'rgba(150,200,255,0.35)');
    gr.addColorStop(1, 'rgba(150,200,255,0)');
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(cx, cy);
    g.arc(cx, cy, R, a - 0.035, a + 0.035);
    g.closePath();
    g.fill();
  }
  const P = particles('petdream', 70, (r) => [r() * 6.28, 0.2 + r() * 0.8, 4 + r() * 10, r() * 6.28, r()]);
  for (const [a, dist, s, ph, k] of P) {
    const cyc = ((t * 0.5 + ph / 6.28) % 1 + 1) % 1;
    const rr = dist * Math.min(W, H) * 0.55 * ease(cyc);
    const x = cx + Math.cos(a) * rr * 1.3;
    const y = cy + Math.sin(a) * rr;
    const alpha = Math.sin(Math.PI * cyc);
    if (k > 0.55) sparkle(g, x, y, s * u * 1.4, alpha, k > 0.8 ? '255,240,180' : '220,235,255');
    else glowDot(g, x, y, s * u * 1.2, '200,225,255', alpha * 0.8);
  }
  g.restore();
}

export const OVERLAYS = {
  cinema219,
  shinygold: shinyGold,
  starparticles: starParticles,
  sparkorbit: sparkOrbit,
  fireparticles: fireParticles,
  starlight,
  petdream: petDreamSpark,
};

export { glowDot, sparkle };
