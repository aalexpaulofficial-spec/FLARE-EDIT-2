/*
 * FLARE EDIT FX pack 2 — the extended Filmora-style library (Transitions + Effects).
 * Pure Canvas 2D, drawn from the real frames, shared by the live preview, the
 * library thumbnails / preview window and the offline exporter (so the export
 * matches the preview exactly). No third-party assets: every graphic is drawn.
 *
 * Registers into fxpack.js' FX_TRANSITIONS / FX_COMPOSERS when imported.
 */
import { FX_TRANSITIONS, FX_COMPOSERS, drawPlane, drawCover, scratch, rng, card, floorFade, blurred, bolt, clamp, ease, easeOut, smooth, full, scaled } from './fxpack.js';
import { glowDot, sparkle } from './overlays.js';

const TAU = Math.PI * 2;
const lerp = (a, b, k) => a + (b - a) * k;
const black = (c, W, H, col = '#000') => {
  c.fillStyle = col;
  c.fillRect(0, 0, W, H);
};
/** Crossfade A→B over the window [a, b] of p. */
function cross(c, A, B, p, W, H, a = 0.4, b = 0.6) {
  const k = smooth(a, b, p);
  if (k < 1) full(c, A, W, H);
  if (k > 0) full(c, B, W, H, k);
}
function flash(c, W, H, amt, col = '255,255,255') {
  if (amt <= 0.003) return;
  c.save();
  c.fillStyle = `rgba(${col},${clamp(amt, 0, 1)})`;
  c.fillRect(0, 0, W, H);
  c.restore();
}
/** Stable particle sets. */
const sets = new Map();
function pset(key, n, make) {
  let s = sets.get(key);
  if (!s) {
    const r = rng([...key].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7));
    s = Array.from({ length: n }, () => make(r));
    sets.set(key, s);
  }
  return s;
}
function snowflake(c, x, y, s, a, rgb) {
  if (a <= 0.01) return;
  c.save();
  c.globalAlpha = clamp(a, 0, 1);
  c.strokeStyle = `rgb(${rgb})`;
  c.lineWidth = Math.max(1, s * 0.12);
  c.lineCap = 'round';
  c.translate(x, y);
  for (let i = 0; i < 6; i++) {
    c.rotate(TAU / 6);
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(0, -s);
    c.moveTo(0, -s * 0.55);
    c.lineTo(-s * 0.25, -s * 0.78);
    c.moveTo(0, -s * 0.55);
    c.lineTo(s * 0.25, -s * 0.78);
    c.stroke();
  }
  c.restore();
  glowDot(c, x, y, s * 1.6, rgb, a * 0.5);
}
function sequin(c, x, y, s, a, rgb, rot) {
  if (a <= 0.01) return;
  c.save();
  c.globalAlpha = clamp(a, 0, 1);
  c.translate(x, y);
  c.rotate(rot);
  c.scale(1, 0.45 + 0.55 * Math.abs(Math.sin(rot * 3)));
  c.fillStyle = `rgb(${rgb})`;
  c.beginPath();
  c.arc(0, 0, s * 0.5, 0, TAU);
  c.fill();
  c.restore();
  glowDot(c, x, y, s * 1.4, rgb, a * 0.45);
}
/** A glowing sleigh + reindeer silhouette (drawn with strokes), heading in direction dir. */
function sleigh(c, x, y, s, a, rgb, dir = 1) {
  if (a <= 0.01) return;
  c.save();
  c.globalAlpha = clamp(a, 0, 1);
  c.translate(x, y);
  c.scale(dir * s, s);
  c.strokeStyle = `rgb(${rgb})`;
  c.fillStyle = `rgba(${rgb},0.85)`;
  c.lineWidth = 0.05;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.shadowColor = `rgb(${rgb})`;
  c.shadowBlur = 18;
  // sleigh body + runner
  c.beginPath();
  c.moveTo(-1.6, -0.1);
  c.quadraticCurveTo(-1.5, 0.35, -0.9, 0.35);
  c.lineTo(-0.3, 0.35);
  c.quadraticCurveTo(0, 0.3, 0, 0);
  c.lineTo(-0.2, -0.35);
  c.lineTo(-1.3, -0.35);
  c.closePath();
  c.fill();
  c.beginPath();
  c.moveTo(-1.75, 0.5);
  c.lineTo(-0.1, 0.5);
  c.quadraticCurveTo(0.15, 0.5, 0.18, 0.3);
  c.stroke();
  // three reindeer
  for (let i = 0; i < 3; i++) {
    const rx = 0.55 + i * 0.75;
    const bob = Math.sin(i * 1.7) * 0.06;
    c.beginPath();
    c.ellipse(rx, -0.2 + bob, 0.28, 0.12, 0, 0, TAU);
    c.fill();
    c.beginPath();
    c.moveTo(rx + 0.22, -0.26 + bob);
    c.lineTo(rx + 0.36, -0.52 + bob);
    c.moveTo(rx + 0.36, -0.52 + bob);
    c.lineTo(rx + 0.3, -0.7 + bob);
    c.moveTo(rx + 0.36, -0.52 + bob);
    c.lineTo(rx + 0.48, -0.68 + bob);
    c.moveTo(rx - 0.18, -0.12 + bob);
    c.lineTo(rx - 0.3, 0.12 + bob);
    c.moveTo(rx + 0.15, -0.12 + bob);
    c.lineTo(rx + 0.28, 0.12 + bob);
    c.stroke();
  }
  // reins
  c.beginPath();
  c.moveTo(-0.05, -0.2);
  c.lineTo(2.1, -0.25);
  c.stroke();
  c.restore();
}

/* ================================================================== */
/* TRANSITIONS                                                          */
/* ================================================================== */

/** Seasonal / sparkle sweeps: a comet of particles crosses the frame; the shot changes in a flash behind it. */
function particleSweep(o) {
  return (c, A, B, p, W, H, t) => {
    const u = Math.max(0.32, Math.min(W, H) / 1080); // floor keeps sparkles readable in small library thumbnails
    cross(c, A, B, p, W, H, 0.42, 0.58);
    flash(c, W, H, Math.max(0, 1 - Math.abs(p - 0.5) / 0.14) * (o.flash ?? 0.85), o.flashRgb || '255,255,255');
    const P = pset(`ps:${o.seed}`, o.n || 140, (r) => [r(), r(), r(), r(), r()]);
    if (o.path === 'burst') {
      // particles blow outward from the centre, peaking at the cut
      const cx = W * (o.cx ?? 0.5);
      const cy = H * (o.cy ?? 0.5);
      if (o.big) snowflake(c, cx, cy, 260 * u * Math.sin(Math.PI * p), Math.sin(Math.PI * p), o.rgb);
      for (const [a, d, s, ph, k] of P) {
        const ang = a * TAU;
        const life = clamp((p - k * 0.3) / 0.7, 0, 1);
        if (life <= 0 || life >= 1) continue;
        const rr = easeOut(life) * Math.hypot(W, H) * (0.25 + d * 0.5);
        const x = cx + Math.cos(ang) * rr;
        const y = cy + Math.sin(ang) * rr * 0.8 + life * life * H * 0.15;
        const al = Math.sin(Math.PI * life);
        const sz = (6 + s * 20) * u;
        if (o.shape === 'snow' && s > 0.6) snowflake(c, x, y, sz * 1.6, al, o.rgb);
        else if (o.shape === 'sequin') sequin(c, x, y, sz, al, o.rgb, ph * TAU + t * 3);
        else if (s > 0.7) sparkle(c, x, y, sz * 1.4, al, o.rgb);
        else glowDot(c, x, y, sz, o.rgb, al);
      }
      return;
    }
    // comet path across the frame
    const dir = o.dir || 1;
    const head = lerp(-0.25, 1.25, p);
    const pathY = (x) => (o.path === 'arc' ? 0.72 - 0.5 * Math.sin(Math.PI * clamp(x, 0, 1)) : (o.y0 ?? 0.75) + ((o.y1 ?? 0.25) - (o.y0 ?? 0.75)) * x);
    const hx = dir > 0 ? head : 1 - head;
    for (const [a, d, s, ph, k] of P) {
      const lag = a * 0.45; // how far behind the head this particle is
      const px = hx - dir * lag;
      if (px < -0.1 || px > 1.1) continue;
      const fade = 1 - a;
      const x = px * W + (ph - 0.5) * 40 * u;
      const y = pathY(dir > 0 ? px : 1 - px) * H + (d - 0.5) * (60 + lag * 260) * u + lag * lag * 120 * u;
      const tw = 0.6 + 0.4 * Math.sin(t * 9 + ph * 20);
      const al = fade * tw;
      const sz = (4 + s * 16) * u * (1 - a * 0.5);
      if (o.shape === 'snow' && k > 0.7) snowflake(c, x, y, sz * 1.5, al, o.rgb);
      else if (o.shape === 'sequin') sequin(c, x, y, sz, al, o.rgb, ph * TAU + t * 4);
      else if (k > 0.75) sparkle(c, x, y, sz * 1.5, al, o.rgb);
      else glowDot(c, x, y, sz * 1.2, o.rgb, al * 0.9);
    }
    const hy = pathY(dir > 0 ? hx : 1 - hx) * H;
    glowDot(c, hx * W, hy, 120 * u, o.rgb, 0.65);
    if (o.sleigh) sleigh(c, hx * W + dir * 40 * u, hy - 20 * u, 70 * u, 1, o.sleighRgb || o.rgb, dir);
  };
}

/** Photo Freeze SFX: the shot freezes into a photo (camera click), tilts away, and the next shot is revealed. */
function photoFreeze(c, A, B, p, W, H) {
  if (!A) {
    // at the very start of a track there is no outgoing shot: freeze a black frame instead
    A = scratch('pf:black', W, H);
    const g = A.getContext('2d');
    g.fillStyle = '#000';
    g.fillRect(0, 0, W, H);
  }
  if (p < 0.5) {
    const k = easeOut(p / 0.5);
    full(c, blurred(A, W, H, 8, 'pf:a'), W, H);
    flash(c, W, H, 0.35 * k, '0,0,0');
    const s = lerp(1, 0.78, k);
    c.save();
    c.translate(W / 2, H / 2);
    c.rotate(-0.08 * k);
    const w = W * s;
    const h = H * s;
    const b = 18 * (Math.min(W, H) / 1080) * k;
    c.shadowColor = 'rgba(0,0,0,0.5)';
    c.shadowBlur = 40 * k;
    c.fillStyle = '#fff';
    c.fillRect(-w / 2 - b, -h / 2 - b, w + 2 * b, h + 2 * b);
    c.shadowBlur = 0;
    c.drawImage(A, -w / 2, -h / 2, w, h);
    c.restore();
    flash(c, W, H, Math.max(0, 1 - p / 0.08));
  } else {
    const k = ease((p - 0.5) / 0.5);
    full(c, B, W, H);
    const s = 0.78;
    c.save();
    c.translate(W / 2 - k * W * 1.15, H / 2 + k * H * 0.1);
    c.rotate(-0.08 - k * 0.25);
    const w = W * s;
    const h = H * s;
    const b = 18 * (Math.min(W, H) / 1080);
    c.shadowColor = 'rgba(0,0,0,0.5)';
    c.shadowBlur = 40;
    c.fillStyle = '#fff';
    c.fillRect(-w / 2 - b, -h / 2 - b, w + 2 * b, h + 2 * b);
    c.shadowBlur = 0;
    c.drawImage(A, -w / 2, -h / 2, w, h);
    c.restore();
  }
}

/** Glitch Blocks SFX: blocks tear and shift with RGB offsets, swapping to the next shot. */
function glitchBlocks(c, A, B, p, W, H, t) {
  const amt = Math.sin(Math.PI * p);
  const src = p < 0.5 ? A : B;
  full(c, src, W, H);
  if (!src) return;
  const frame = Math.floor(p * 24);
  const r = rng(1000 + frame * 7);
  const n = Math.round(6 + amt * 22);
  for (let i = 0; i < n; i++) {
    const bh = H * (0.02 + r() * 0.12);
    const by = r() * (H - bh);
    const bw = W * (0.2 + r() * 0.8);
    const bx = r() * (W - bw);
    const dx = (r() - 0.5) * W * 0.18 * amt;
    const pick = r() < 0.5 ? A : B;
    if (!pick) continue;
    c.drawImage(pick, bx, by, bw, bh, bx + dx, by, bw, bh);
  }
  // RGB split slices
  c.save();
  c.globalCompositeOperation = 'screen';
  c.globalAlpha = 0.45 * amt;
  c.drawImage(src, 10 * amt * (W / 1280), 0, W, H);
  c.restore();
  if (r() < 0.3 * amt) flash(c, W, H, 0.25, r() < 0.5 ? '255,40,90' : '40,220,255');
}

/** Flash Zoom Out SFX: the shot rushes forward into a white flash, the next shot zooms out of it. */
function flashZoomOut(c, A, B, p, W, H) {
  if (p < 0.5) {
    const k = ease(p / 0.5);
    for (let i = 4; i >= 0; i--) scaled(c, A, W, H, 1 + k * 0.6 + i * 0.04 * k, i ? 0.18 : 1);
  } else {
    const k = ease((p - 0.5) / 0.5);
    for (let i = 4; i >= 0; i--) scaled(c, B, W, H, 1.6 - k * 0.6 + i * 0.04 * (1 - k), i ? 0.18 : 1);
  }
  flash(c, W, H, Math.max(0, 1 - Math.abs(p - 0.5) / 0.16));
}

/** Directional motion-blur push (Train Right, Fast Motion Blur Right). */
function motionPush(o) {
  return (c, A, B, p, W, H) => {
    const e = ease(p);
    const dir = o.dir || 1;
    const blur = Math.sin(Math.PI * p);
    const draw = (img, off) => {
      if (!img) return;
      const taps = 7;
      for (let i = 0; i < taps; i++) {
        const dx = off + dir * (i - taps / 2) * blur * W * (o.smear || 0.035);
        c.globalAlpha = i === Math.floor(taps / 2) ? 1 : 0.22;
        c.drawImage(img, dx, 0, W, H);
      }
      c.globalAlpha = 1;
    };
    black(c, W, H);
    if (o.whip) {
      // whip pan: the picture smears, switches mid-blur
      const img = p < 0.5 ? A : B;
      const off = p < 0.5 ? dir * e * W * 0.6 : -dir * (1 - e) * W * 0.6;
      draw(img, off);
      if (img) {
        const g = c.createLinearGradient(0, 0, W, 0);
        g.addColorStop(0, `rgba(255,255,255,${0.25 * blur})`);
        g.addColorStop(0.5, 'rgba(255,255,255,0)');
        g.addColorStop(1, `rgba(255,255,255,${0.25 * blur})`);
        c.fillStyle = g;
        c.fillRect(0, 0, W, H);
      }
    } else {
      draw(A, dir * e * W);
      draw(B, dir * (e - 1) * W);
    }
  };
}

/** Glitch Blur: horizontal smear + slice jitter, cut mid-way. */
function glitchBlur(c, A, B, p, W, H) {
  const amt = Math.sin(Math.PI * p);
  const img = p < 0.5 ? A : B;
  black(c, W, H);
  if (!img) return;
  const small = blurred(img, W, H, 16, 'gb');
  c.drawImage(img, 0, 0, W, H);
  c.globalAlpha = amt;
  c.drawImage(small, 0, 0, W, H);
  c.globalAlpha = 1;
  const r = rng(77 + Math.floor(p * 30));
  for (let i = 0; i < 10 * amt; i++) {
    const y = r() * H;
    const h = H * (0.01 + r() * 0.05);
    c.drawImage(img, 0, y, W, h, (r() - 0.5) * W * 0.25 * amt, y, W, h);
  }
}

/** Chevron wipe (YouTube Transition 01 / 02): layered arrows sweep across and reveal the next shot. */
function chevronWipe(o) {
  return (c, A, B, p, W, H) => {
    const cols = o.colors;
    const n = cols.length;
    const span = W * 1.9;
    const head = lerp(-0.6 * W, W + span * 0.55, ease(p));
    const depth = H * 0.55;
    // what's behind the layers: B where the last layer has passed
    full(c, A, W, H);
    const last = head - (n - 1) * W * 0.18;
    c.save();
    c.beginPath();
    c.moveTo(-W, 0);
    c.lineTo(last - depth * 0.6, 0);
    c.lineTo(last, H / 2);
    c.lineTo(last - depth * 0.6, H);
    c.lineTo(-W, H);
    c.closePath();
    c.clip();
    full(c, B, W, H);
    c.restore();
    for (let i = 0; i < n; i++) {
      const x = head - i * W * 0.18;
      const thick = W * 0.16;
      c.fillStyle = cols[i];
      c.beginPath();
      c.moveTo(x - thick - depth * 0.6, 0);
      c.lineTo(x - depth * 0.6, 0);
      c.lineTo(x, H / 2);
      c.lineTo(x - depth * 0.6, H);
      c.lineTo(x - thick - depth * 0.6, H);
      c.lineTo(x - thick, H / 2);
      c.closePath();
      c.fill();
    }
  };
}

/** Dynamic Commercial 1–5: bold diagonal colour bands slide through and wipe to the next shot. */
function commercial(o) {
  return (c, A, B, p, W, H) => {
    const ang = o.angle ?? -0.5;
    const L = Math.hypot(W, H) * 1.4;
    const e = ease(p);
    full(c, A, W, H);
    c.save();
    c.translate(W / 2, H / 2);
    c.rotate(ang);
    const bands = o.colors.length;
    const bw = L * (o.band || 0.16);
    const travel = L * 1.6;
    const front = -travel / 2 + e * travel;
    // reveal B behind the bands
    c.save();
    c.beginPath();
    c.rect(-L, -L, front - bands * bw * 0.6 + L, 2 * L);
    c.clip();
    c.rotate(-ang);
    c.translate(-W / 2, -H / 2);
    full(c, B, W, H);
    c.restore();
    o.colors.forEach((col, i) => {
      const x = front - i * bw * 0.6;
      c.fillStyle = col;
      c.beginPath();
      c.moveTo(x - bw * 0.5, -L);
      c.lineTo(x, -L);
      c.lineTo(x + (o.skew ?? 0.4) * L * 0.2, L);
      c.lineTo(x - bw * 0.5 + (o.skew ?? 0.4) * L * 0.2, L);
      c.closePath();
      c.fill();
    });
    c.restore();
  };
}

/** Organic ink / paint mask: a rough blob grows from `origins`. */
function blobPath(c, W, H, k, origins, seed, rough = 0.28) {
  const R = Math.hypot(W, H) * 1.05 * k;
  c.beginPath();
  for (const [ox, oy] of origins) {
    const r = rng(seed + Math.round(ox * 100) + Math.round(oy * 1000));
    const harm = Array.from({ length: 6 }, () => [r() * TAU, 0.3 + r() * 0.7]);
    const steps = 72;
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * TAU;
      let wob = 0;
      harm.forEach(([ph, amp], j) => (wob += Math.sin(a * (j + 2) + ph) * amp));
      const rr = R * (1 + (rough * wob) / 3);
      const x = ox * W + Math.cos(a) * rr;
      const y = oy * H + Math.sin(a) * rr;
      i ? c.lineTo(x, y) : c.moveTo(x, y);
    }
    c.closePath();
  }
}
function inkReveal(o) {
  return (c, A, B, p, W, H) => {
    const col = o.color || '#000';
    // phase 1: ink floods over A · phase 2: ink retreats revealing B (with the ink edge still visible)
    if (p < 0.5) {
      full(c, A, W, H);
      c.save();
      blobPath(c, W, H, ease(p / 0.5), o.origins, o.seed, o.rough);
      c.fillStyle = col;
      c.fill();
      if (o.edge) {
        c.strokeStyle = o.edge;
        c.lineWidth = Math.min(W, H) * 0.012;
        c.stroke();
      }
      c.restore();
    } else {
      c.fillStyle = col;
      c.fillRect(0, 0, W, H);
      c.save();
      blobPath(c, W, H, ease((p - 0.5) / 0.5), o.reveal || o.origins, o.seed + 9, o.rough);
      c.clip();
      full(c, B, W, H);
      c.restore();
    }
  };
}

/** Grid Transition 01: tiles flip from the old shot to the new one in a diagonal wave. */
function gridFlip(c, A, B, p, W, H) {
  black(c, W, H, '#0d0d10');
  const cols = 4;
  const rows = 3;
  const tw = W / cols;
  const th = H / rows;
  for (let r = 0; r < rows; r++)
    for (let q = 0; q < cols; q++) {
      const delay = ((q + r) / (cols + rows - 2)) * 0.5;
      const k = ease(clamp((p - delay) / 0.5, 0, 1));
      const ang = k * Math.PI;
      const img = ang < Math.PI / 2 ? A : B;
      if (!img) continue;
      const sx = Math.abs(Math.cos(ang));
      const pad = 3;
      const w = (tw - pad * 2) * sx;
      const cx = q * tw + tw / 2;
      c.drawImage(img, q * tw, r * th, tw, th, cx - w / 2, r * th + pad, w, th - pad * 2);
    }
}

/** Tear Paper Recovery: the shot rips apart along a jagged paper edge to reveal the next one. */
function tearPaper(c, A, B, p, W, H) {
  full(c, B, W, H);
  const e = ease(p);
  const r = rng(4242);
  const pts = [];
  const n = 26;
  for (let i = 0; i <= n; i++) pts.push([W * 0.5 + (r() - 0.5) * W * 0.08, (H * i) / n]);
  const half = (side) => {
    c.save();
    const off = side * e * W * 0.62;
    const rot = side * e * 0.12;
    c.translate(off + W / 2, H / 2);
    c.rotate(rot);
    c.translate(-W / 2, -H / 2);
    c.beginPath();
    if (side < 0) {
      c.moveTo(0, 0);
      pts.forEach(([x, y]) => c.lineTo(x, y));
      c.lineTo(0, H);
    } else {
      c.moveTo(W, 0);
      pts.forEach(([x, y]) => c.lineTo(x, y));
      c.lineTo(W, H);
    }
    c.closePath();
    c.save();
    c.clip();
    full(c, A, W, H);
    c.restore();
    // white torn paper fibre along the edge
    c.strokeStyle = '#f4f1ea';
    c.lineWidth = Math.min(W, H) * 0.012;
    c.beginPath();
    pts.forEach(([x, y], i) => (i ? c.lineTo(x + side * 2, y) : c.moveTo(x + side * 2, y)));
    c.stroke();
    c.restore();
  };
  c.shadowColor = 'rgba(0,0,0,0.45)';
  c.shadowBlur = 30;
  half(-1);
  half(1);
  c.shadowBlur = 0;
}

/** Depth Slice: the shot splits into horizontal slices that fall back in depth, the new shot's slices come forward. */
function depthSlice(c, A, B, p, W, H) {
  black(c, W, H, '#0c0d12');
  const n = 5;
  const sh = H / n;
  for (let i = 0; i < n; i++) {
    const delay = (i / n) * 0.3;
    const k = clamp((p - delay) / 0.7, 0, 1);
    const out = k < 0.5;
    const img = out ? A : B;
    if (!img) continue;
    const kk = out ? ease(k / 0.5) : 1 - ease((k - 0.5) / 0.5);
    const s = 1 - kk * 0.45;
    const y = i * sh + sh / 2;
    const dx = (i % 2 ? 1 : -1) * kk * W * 0.08;
    c.save();
    c.globalAlpha = 1 - kk * 0.4;
    c.translate(W / 2 + dx, H / 2 + (y - H / 2) * s);
    c.scale(s, s);
    c.drawImage(img, 0, i * sh, W, sh, -W / 2, -sh / 2, W, sh + 1);
    c.restore();
  }
}

/** Photo Switch Left: both shots become photos — the old one slides off left as the new one slides in and fills. */
function photoSwitch(c, A, B, p, W, H) {
  black(c, W, H, '#e9e6df');
  const e = ease(p);
  const s = 0.72 + 0.28 * Math.abs(1 - 2 * p) ** 1.5;
  const photo = (img, x, rot) => {
    if (!img) return;
    c.save();
    c.translate(x, H / 2);
    c.rotate(rot);
    const w = W * s;
    const h = H * s;
    const b = 14 * (Math.min(W, H) / 1080);
    c.shadowColor = 'rgba(0,0,0,0.35)';
    c.shadowBlur = 30;
    c.fillStyle = '#fff';
    c.fillRect(-w / 2 - b, -h / 2 - b, w + 2 * b, h + 2 * b);
    c.shadowBlur = 0;
    c.drawImage(img, -w / 2, -h / 2, w, h);
    c.restore();
  };
  photo(B, lerp(W * 1.4, W / 2, e), lerp(0.12, 0, e));
  photo(A, lerp(W / 2, -W * 0.5, e), lerp(0, -0.12, e));
}

/** Cinematic Transition 02: warm light leak + blur cross-dissolve. */
function cinematic02(c, A, B, p, W, H) {
  const b = Math.sin(Math.PI * p);
  const k = smooth(0.3, 0.7, p);
  if (A && k < 1) full(c, b > 0.2 ? blurred(A, W, H, Math.round(2 + b * 6) * 2, 'c2a') : A, W, H);
  if (B && k > 0) full(c, b > 0.2 ? blurred(B, W, H, Math.round(2 + b * 6) * 2, 'c2b') : B, W, H, k);
  c.save();
  c.globalCompositeOperation = 'screen';
  const x = lerp(-0.2, 1.2, p) * W;
  const g = c.createRadialGradient(x, H * 0.4, 0, x, H * 0.4, W * 0.7);
  g.addColorStop(0, `rgba(255,190,110,${0.85 * b})`);
  g.addColorStop(0.4, `rgba(255,90,40,${0.45 * b})`);
  g.addColorStop(1, 'rgba(255,60,20,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  c.restore();
}

/** Strobe Split 03: vertical strips flicker between the shots with offset slides. */
function strobeSplit(c, A, B, p, W, H) {
  const n = 6;
  const sw = W / n;
  black(c, W, H);
  for (let i = 0; i < n; i++) {
    const delay = ((i * 3) % n) / n * 0.45;
    const k = clamp((p - delay) / 0.4, 0, 1);
    const strobe = k > 0 && k < 1 && Math.floor(p * 40 + i) % 2 === 0;
    const img = k >= 0.5 !== strobe ? B : A;
    if (!img) continue;
    const dy = (i % 2 ? 1 : -1) * Math.sin(Math.PI * k) * H * 0.12;
    c.drawImage(img, i * sw, 0, sw, H, i * sw, dy, sw + 1, H);
  }
  flash(c, W, H, Math.max(0, 0.35 - Math.abs(p - 0.5)) * 1.2);
}

/** Multilayer Prism 1: the next shot appears inside a glass prism circle of refracted rings that expands to fill. */
function prism(c, A, B, p, W, H) {
  full(c, A, W, H);
  if (!B) return;
  const e = ease(p);
  const R = Math.hypot(W, H) * 0.55 * e;
  const rings = 4;
  for (let i = rings; i >= 0; i--) {
    const rr = R * (1 - i * 0.12);
    if (rr <= 1) continue;
    c.save();
    c.beginPath();
    c.arc(W / 2, H / 2, rr, 0, TAU);
    c.clip();
    const s = 1 + i * 0.08 * (1 - e);
    scaled(c, B, W, H, s, 1, (i % 2 ? 1 : -1) * i * 8 * (1 - e), 0);
    c.restore();
    c.strokeStyle = `rgba(255,255,255,${0.35 * (1 - e)})`;
    c.lineWidth = 2;
    c.beginPath();
    c.arc(W / 2, H / 2, rr, 0, TAU);
    c.stroke();
  }
}

/** Row Split: horizontal rows slide in from alternating sides. */
function rowSplit(c, A, B, p, W, H) {
  full(c, A, W, H);
  if (!B) return;
  const n = 4;
  const rh = H / n;
  for (let i = 0; i < n; i++) {
    const k = ease(clamp((p - i * 0.08) / 0.7, 0, 1));
    const dir = i % 2 ? 1 : -1;
    const x = dir * (1 - k) * W;
    c.drawImage(B, 0, i * rh, W, rh, x, i * rh, W, rh + 1);
  }
}

/** Flashback Zoom: radial zoom streaks into a bright flash, out of the new shot. */
function flashbackZoom(c, A, B, p, W, H) {
  const img = p < 0.5 ? A : B;
  const k = p < 0.5 ? ease(p / 0.5) : 1 - ease((p - 0.5) / 0.5);
  black(c, W, H);
  if (img) for (let i = 7; i >= 0; i--) scaled(c, img, W, H, 1 + k * (0.15 + i * 0.07), i ? 0.16 : 1);
  c.save();
  c.globalCompositeOperation = 'screen';
  const r = rng(31);
  c.strokeStyle = `rgba(200,230,255,${0.6 * k})`;
  c.lineWidth = 2;
  for (let i = 0; i < 70; i++) {
    const a = r() * TAU;
    const r0 = Math.hypot(W, H) * (0.12 + r() * 0.2);
    const r1 = r0 + Math.hypot(W, H) * 0.5 * k;
    c.beginPath();
    c.moveTo(W / 2 + Math.cos(a) * r0, H / 2 + Math.sin(a) * r0);
    c.lineTo(W / 2 + Math.cos(a) * r1, H / 2 + Math.sin(a) * r1);
    c.stroke();
  }
  c.restore();
  flash(c, W, H, Math.max(0, 1 - Math.abs(p - 0.5) / 0.12), '235,245,255');
}

/** Lightning Zoom: an electric ring charges around the centre and zooms through to the next shot. */
function lightningZoom(c, A, B, p, W, H, t) {
  const img = p < 0.5 ? A : B;
  const k = p < 0.5 ? ease(p / 0.5) : 1 - ease((p - 0.5) / 0.5);
  black(c, W, H);
  if (img) for (let i = 4; i >= 0; i--) scaled(c, img, W, H, 1 + k * (0.3 + i * 0.06), i ? 0.2 : 1);
  flash(c, W, H, 0.35 * k, '10,20,60');
  const R = Math.min(W, H) * (0.18 + 0.35 * k);
  c.save();
  c.globalCompositeOperation = 'screen';
  c.lineCap = 'round';
  const r = rng(500 + Math.floor(t * 20) + Math.floor(p * 18));
  for (let i = 0; i < 14; i++) {
    const a0 = (i / 14) * TAU + r() * 0.3;
    const a1 = a0 + 0.4 + r() * 0.3;
    c.strokeStyle = `rgba(120,200,255,${0.9 * Math.sin(Math.PI * p)})`;
    c.lineWidth = 3 * (Math.min(W, H) / 720);
    c.shadowColor = '#5ab8ff';
    c.shadowBlur = 18;
    bolt(c, W / 2 + Math.cos(a0) * R, H / 2 + Math.sin(a0) * R, W / 2 + Math.cos(a1) * R, H / 2 + Math.sin(a1) * R, r, R * 0.12);
  }
  for (let i = 0; i < 24; i++) {
    const a = r() * TAU;
    glowDot(c, W / 2 + Math.cos(a) * R, H / 2 + Math.sin(a) * R, 26 * (Math.min(W, H) / 720), '130,200,255', 0.8 * Math.sin(Math.PI * p));
  }
  c.restore();
  flash(c, W, H, Math.max(0, 1 - Math.abs(p - 0.5) / 0.1), '200,230,255');
}

/** Fade (through black) and Dissolve (cross-fade). */
function fadeBlack(c, A, B, p, W, H) {
  black(c, W, H);
  if (p < 0.5) full(c, A, W, H, 1 - ease(p / 0.5));
  else full(c, B, W, H, ease((p - 0.5) / 0.5));
}
function dissolve(c, A, B, p, W, H) {
  black(c, W, H);
  full(c, A, W, H);
  full(c, B, W, H, ease(p));
}

const SANTA_GOLD = '255,196,90';
export const TRANSITIONS2 = {
  'christmas-02': particleSweep({ seed: 'xm2', path: 'burst', shape: 'snow', rgb: '220,240,255', big: true, n: 120, flashRgb: '235,245,255' }),
  'santa-sparkle-01': particleSweep({ seed: 'ss1', path: 'diag', y0: 0.62, y1: 0.3, shape: 'star', rgb: '255,140,40', sleigh: true, sleighRgb: '255,170,70', n: 170 }),
  'merry-christmas-06': particleSweep({ seed: 'mc6', path: 'burst', shape: 'snow', rgb: '235,240,255', cx: 0.45, n: 160 }),
  'sequin-particles-01': particleSweep({ seed: 'sq1', path: 'burst', shape: 'sequin', rgb: '230,240,120', cy: 0.45, n: 150, flashRgb: '255,250,200' }),
  'santa-sparkle-02': particleSweep({ seed: 'ss2', path: 'arc', shape: 'star', rgb: SANTA_GOLD, sleigh: true, n: 160 }),
  'santa-sparkle-05': particleSweep({ seed: 'ss5', path: 'diag', y0: 0.35, y1: 0.55, dir: -1, shape: 'star', rgb: '255,120,60', sleigh: true, sleighRgb: '255,210,120', n: 170 }),
  'sparkle-07': particleSweep({ seed: 'sp7', path: 'diag', y0: 0.7, y1: 0.35, shape: 'star', rgb: '80,230,255', n: 180, flashRgb: '210,250,255' }),
  'photo-freeze-sfx': photoFreeze,
  'glitch-blocks-sfx': glitchBlocks,
  'flash-zoom-out-sfx': flashZoomOut,
  'train-right': motionPush({ dir: 1, smear: 0.03 }),
  'glitch-blur': glitchBlur,
  'fast-motion-blur-right': motionPush({ dir: 1, whip: true, smear: 0.06 }),
  'youtube-02': chevronWipe({ colors: ['#2b2b2e', '#ffffff', '#ff3b30'] }),
  'dynamic-commercial-4': commercial({ colors: ['#ff6a3d', '#ffffff', '#ff8a5c'], angle: -0.55 }),
  'dynamic-commercial-2': commercial({ colors: ['#ffffff', '#ff6a3d', '#2f6bff'], angle: -0.45, band: 0.2 }),
  'dynamic-commercial-5': commercial({ colors: ['#2f6bff', '#ff6a3d', '#ffffff', '#ff6a3d'], angle: -0.7, band: 0.13 }),
  'dynamic-commercial-1': commercial({ colors: ['#ff6a3d', '#ff6a3d', '#ffffff'], angle: -0.5, skew: 0.8 }),
  'dynamic-commercial-3': commercial({ colors: ['#ffffff', '#ff6a3d', '#3a4a6a'], angle: -0.85, band: 0.18 }),
  'youtube-01': chevronWipe({ colors: ['#ff3b30', '#ffffff', '#2b2b2e'] }),
  'moonlight-04': inkReveal({ color: '#0b0b0d', origins: [[0.15, 0.35]], reveal: [[0.85, 0.6]], seed: 41, rough: 0.35 }),
  'romantic-03': inkReveal({ color: '#0b0b0d', origins: [[0.5, 0.5]], seed: 53, rough: 0.3 }),
  'ink-brush': inkReveal({ color: '#101012', origins: [[0.3, 0.6], [0.75, 0.35]], seed: 67, rough: 0.42, edge: '#f2f2f2' }),
  'moonlight-05': inkReveal({ color: '#0b0b0d', origins: [[0.85, 0.3]], reveal: [[0.2, 0.7]], seed: 71, rough: 0.38 }),
  'travel-memories-2': inkReveal({ color: '#111', origins: [[0.4, 0.5]], seed: 83, rough: 0.33, edge: '#ffffff' }),
  'grid-01': gridFlip,
  'tear-paper-recovery': tearPaper,
  'depth-slice': depthSlice,
  'photo-switch-left': photoSwitch,
  'cinematic-02': cinematic02,
  'strobe-split-03': strobeSplit,
  'multilayer-prism-1': prism,
  'row-split': rowSplit,
  'flashback-zoom': flashbackZoom,
  'lightning-zoom': lightningZoom,
  fade: fadeBlack,
  dissolve,
};
Object.assign(FX_TRANSITIONS, TRANSITIONS2);

/* ================================================================== */
/* EFFECTS — compose(l, F, W, H, t): rebuild the frame from the clip      */
/* ================================================================== */
const U = (W, H) => Math.min(W, H) / 1080;
function bgBlur(l, F, W, H, dark = 0.45) {
  l.drawImage(blurred(F, W, H, 16, 'e:bg'), 0, 0, W, H);
  flash(l, W, H, dark, '6,8,14');
}
function bgSolid(l, W, H, top = '#f3f4f6', bottom = '#dfe2e8') {
  const g = l.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, top);
  g.addColorStop(1, bottom);
  l.fillStyle = g;
  l.fillRect(0, 0, W, H);
}
/** A rounded card of the clip (crop focus varies per card so copies don't look identical). */
const fcard = (F, key, w, h, i = 0, r = 0.04) => card(`e2:${key}:${i}`, F, w, h, h * r, { zoom: 1 + (i % 3) * 0.12, fx: 0.35 + ((i * 37) % 30) / 100, fy: 0.45 });

/** Cards around a ring (Circular Display, Rotating Prism, Double Rotation). */
function ring(o) {
  return (l, F, W, H, t) => {
    o.light ? bgSolid(l, W, H) : bgBlur(l, F, W, H, 0.5);
    const n = o.n;
    const cw = W * o.cw;
    const ch = cw * (o.portrait ? 1.3 : 0.62);
    const intro = easeOut(clamp(t / 0.8, 0, 1));
    const rad = W * o.r * intro;
    const rings = o.double ? [[1, H * 0.5 - ch * 0.38], [-1, H * 0.5 + ch * 0.38]] : [[1, H * (o.cy ?? 0.5)]];
    for (const [dir, cy] of rings) {
      const spin = dir * t * (o.speed ?? 0.5);
      const items = Array.from({ length: n }, (_, i) => {
        const a = spin + (i / n) * TAU;
        return { i, a, z: Math.cos(a) };
      }).sort((a, b) => a.z - b.z);
      for (const it of items) {
        const x = W / 2 + Math.sin(it.a) * rad;
        const depth = 0.55 + 0.45 * (it.z + 1) / 2;
        const img = fcard(F, `ring${n}${o.cw}${dir}`, cw, ch, it.i);
        drawPlane(l, img, { cx: x, cy, w: cw * depth, h: ch * depth, rotY: o.face ? -it.a : -it.a * 0.35, alpha: clamp(0.25 + it.z, 0.2, 1), reflect: o.light ? 0 : 0.12, strips: 32 });
      }
    }
  };
}

/** Helix of cards (Spiral Staircase 1/2, Spiral Upward). */
function helix(o) {
  return (l, F, W, H, t) => {
    bgBlur(l, F, W, H, 0.55);
    const n = 14;
    const cw = W * 0.2;
    const ch = cw * 0.62;
    const items = [];
    for (let i = 0; i < n; i++) {
      const a = i * 0.62 + t * (o.speed ?? 0.6) * (o.dir || 1);
      const y = o.up ? H * (1.15 - ((i / n + t * 0.06) % 1) * 1.3) : H * (-0.15 + ((i / n + t * 0.06) % 1) * 1.3);
      items.push({ i, a, y, z: Math.cos(a) });
    }
    items.sort((a, b) => a.z - b.z);
    for (const it of items) {
      const depth = 0.6 + 0.4 * (it.z + 1) / 2;
      drawPlane(l, fcard(F, `helix${o.up ? 1 : 0}`, cw, ch, it.i), { cx: W / 2 + Math.sin(it.a) * W * 0.28, cy: it.y, w: cw * depth, h: ch * depth, rotY: -it.a, alpha: clamp(0.3 + it.z, 0.25, 1), strips: 28 });
    }
  };
}

/** Screen Projection 1–3: the shot projected on angled walls of a dark room. */
function projection(o) {
  return (l, F, W, H, t) => {
    black(l, W, H, '#07080c');
    const intro = easeOut(clamp(t / 0.9, 0, 1));
    const cw = W * 0.38;
    const ch = cw * 0.62;
    const panels = o.panels;
    panels.forEach(([x, rot, s], i) => {
      const sway = Math.sin(t * 0.6 + i) * 0.04;
      drawPlane(l, fcard(F, `proj${o.v}`, cw, ch, i), { cx: W * (0.5 + (x - 0.5) * intro), cy: H * 0.48, w: cw * s, h: ch * s, rotY: rot + sway, alpha: intro, reflect: 0.22, strips: 40, persp: 1.6 });
    });
    floorFade(l, W, H, H * 0.72, 'rgba(7,8,12,0.95)');
    // projector glow
    const g = l.createRadialGradient(W / 2, H * 0.45, 0, W / 2, H * 0.45, W * 0.6);
    g.addColorStop(0, 'rgba(120,170,255,0.12)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    l.fillStyle = g;
    l.fillRect(0, 0, W, H);
  };
}

/** Big card flipping to reveal the clip (Dynamic Flip 1/2). */
function dynamicFlip(o) {
  return (l, F, W, H, t) => {
    o.light ? bgSolid(l, W, H, '#cdb8ff', '#ffc0e3') : bgBlur(l, F, W, H, 0.35);
    const cw = W * 0.62;
    const ch = cw * 0.56;
    const n = 3;
    for (let i = n - 1; i >= 0; i--) {
      const ph = (t * 0.5 + i / n) % 1;
      const flip = ease(clamp(ph * 2, 0, 1)) * Math.PI;
      const off = (i - 1) * W * 0.2;
      drawPlane(l, fcard(F, `dflip${o.v}`, cw * 0.55, ch * 0.55, i), { cx: W / 2 + off, cy: H * 0.5 + Math.abs(i - 1) * H * 0.05, w: cw * (i === 1 ? 1 : 0.55), h: ch * (i === 1 ? 1 : 0.55), rotY: i === 1 ? Math.sin(flip) * 0.5 * (o.v === 2 ? -1 : 1) : (i - 1) * 0.6, strips: 36 });
    }
  };
}

/** Film strip (3D Film Rolling, Film Rolling, Film Slides 2, Rolling Screen Open). */
function filmStrip(o) {
  return (l, F, W, H, t) => {
    o.light ? bgSolid(l, W, H, '#eef0f3', '#d9dde4') : bgBlur(l, F, W, H, 0.55);
    const fw = W * (o.fw || 0.3);
    const fh = fw * 0.6;
    const gap = fw * 0.08;
    const step = fw + gap;
    const n = Math.ceil(W / step) + 3;
    const shift = (t * step * (o.speed ?? 0.6)) % step;
    const sy = H * 0.5;
    const roll = o.roll ?? 0;
    for (let i = -1; i < n; i++) {
      const x = i * step - shift + fw / 2;
      const nx = (x - W / 2) / (W / 2);
      const rot = roll * nx;
      const y = sy + roll * nx * nx * H * 0.1;
      const s = 1 - Math.abs(nx) * roll * 0.3;
      drawPlane(l, fcard(F, `film${o.v}`, fw, fh, i + 10, 0.02), { cx: x, cy: y, w: fw * s, h: fh * s, rotY: rot, strips: 24 });
      if (o.sprockets) {
        l.fillStyle = 'rgba(15,15,18,0.95)';
        l.fillRect(x - (step * s) / 2, y - (fh * s) / 2 - fh * 0.16 * s, step * s, fh * 0.12 * s);
        l.fillRect(x - (step * s) / 2, y + (fh * s) / 2 + fh * 0.04 * s, step * s, fh * 0.12 * s);
        l.fillStyle = 'rgba(240,240,240,0.85)';
        for (let k = 0; k < 6; k++) {
          const hx = x - (step * s) / 2 + (k + 0.3) * (step * s) / 6;
          l.fillRect(hx, y - (fh * s) / 2 - fh * 0.13 * s, step * s * 0.06, fh * 0.06 * s);
          l.fillRect(hx, y + (fh * s) / 2 + fh * 0.07 * s, step * s * 0.06, fh * 0.06 * s);
        }
      }
    }
    if (o.open) {
      // Rolling Screen Open: the strip rolls open to the full clip
      const k = easeOut(clamp((t - 1.2) / 1, 0, 1));
      if (k > 0) {
        l.save();
        l.globalAlpha = k;
        const w = lerp(fw, W, k);
        const h = lerp(fh, H, k);
        l.drawImage(F, W / 2 - w / 2, H / 2 - h / 2, w, h);
        l.restore();
      }
    }
  };
}

/** Grids of tiles (9-Grid Slide, 9 Grid Flip). */
function nineGrid(o) {
  return (l, F, W, H, t) => {
    black(l, W, H, '#0b0c10');
    const g = 3;
    const pad = W * 0.008;
    const tw = W / g;
    const th = H / g;
    for (let r = 0; r < g; r++)
      for (let q = 0; q < g; q++) {
        const i = r * g + q;
        const k = easeOut(clamp((t - i * 0.08) / 0.6, 0, 1));
        const x = q * tw + pad;
        const y = r * th + pad;
        const w = tw - pad * 2;
        const h = th - pad * 2;
        if (o.flip) {
          const ang = (1 - k) * Math.PI + Math.max(0, Math.sin((t - 2 - i * 0.1) * 1.5)) * 0;
          drawPlane(l, fcard(F, 'g9f', w, h, i, 0.03), { cx: x + w / 2, cy: y + h / 2, w, h, rotY: ang, strips: 20, alpha: k > 0 ? 1 : 0 });
        } else {
          const from = [[-1, 0], [1, 0], [0, -1], [0, 1]][i % 4];
          l.save();
          l.globalAlpha = k;
          l.drawImage(F, q * tw, r * th, tw, th, x + from[0] * (1 - k) * W * 0.4, y + from[1] * (1 - k) * H * 0.4, w, h);
          l.restore();
        }
      }
  };
}

/** Sliding photo rows / slideshows (4-Film Slide 1, Album Sliding, Simple Sliding, 3D Slideshow Style 6/9, Lineup Draw). */
function slides(o) {
  return (l, F, W, H, t) => {
    o.light ? bgSolid(l, W, H) : bgBlur(l, F, W, H, 0.5);
    const u = U(W, H);
    if (o.kind === 'album') {
      // big frame + sliding thumbnail row
      const mw = W * 0.7;
      const mh = mw * 0.56;
      l.save();
      l.shadowColor = 'rgba(0,0,0,0.5)';
      l.shadowBlur = 30 * u;
      l.drawImage(fcard(F, 'alb:m', mw, mh, 0, 0.02), W / 2 - mw / 2, H * 0.06);
      l.restore();
      const tw = W * 0.16;
      const th = tw * 0.62;
      const shift = (t * tw * 0.5) % (tw * 1.1);
      for (let i = -1; i < 8; i++) {
        const x = i * tw * 1.1 - shift + W * 0.05;
        l.drawImage(fcard(F, 'alb:t', tw, th, i + 3, 0.06), x, H * 0.06 + mh + H * 0.05);
      }
      return;
    }
    if (o.kind === 'lineup') {
      // cards draw out of a stack into a line
      const n = 5;
      const cw = W * 0.17;
      const ch = cw * 1.35;
      for (let i = n - 1; i >= 0; i--) {
        const k = easeOut(clamp((t - i * 0.18) / 0.7, 0, 1));
        const x = lerp(W / 2, W * (0.15 + i * 0.175), k);
        const rot = lerp(0.3 - i * 0.12, 0, k);
        l.save();
        l.translate(x, H / 2);
        l.rotate(rot);
        l.shadowColor = 'rgba(0,0,0,0.45)';
        l.shadowBlur = 24 * u;
        l.drawImage(fcard(F, 'lineup', cw, ch, i, 0.06), -cw / 2, -ch / 2);
        l.restore();
      }
      return;
    }
    const n = 5;
    const cw = W * (o.cw || 0.36);
    const ch = cw * 0.6;
    const step = cw * 1.12;
    const shift = (t * step * (o.speed ?? 0.4)) % step;
    for (let i = -2; i < n; i++) {
      const x = W / 2 + (i - 1) * step - shift + (o.offset || 0) * W;
      const nx = (x - W / 2) / W;
      const rot = (o.tilt || 0) * nx * 2.2;
      const y = H / 2 + (o.stagger ? (i % 2 ? -1 : 1) * H * 0.12 : 0) + (o.arc || 0) * nx * nx * H;
      drawPlane(l, fcard(F, `sl${o.v}`, cw, ch, i + 5, 0.04), { cx: x, cy: y, w: cw, h: ch, rotY: rot, alpha: clamp(1.4 - Math.abs(nx) * 1.6, 0, 1), reflect: o.reflect || 0, strips: 26 });
    }
  };
}

/** IG Popup: the clip pops up as an Instagram-style post card. */
function igPopup(l, F, W, H, t) {
  bgSolid(l, W, H, '#7aa3ff', '#b58cff');
  const u = U(W, H);
  const k = clamp(t / 0.5, 0, 1);
  const s = 0.6 + 0.4 * (1 - (1 - k) ** 3) + Math.sin(k * Math.PI) * 0.04;
  const cw = H * 0.62;
  const ch = H * 0.86;
  l.save();
  l.translate(W / 2, H / 2);
  l.scale(s, s);
  l.shadowColor = 'rgba(0,0,0,0.35)';
  l.shadowBlur = 40 * u;
  l.fillStyle = '#fff';
  l.beginPath();
  l.roundRect(-cw / 2, -ch / 2, cw, ch, 22 * u);
  l.fill();
  l.shadowBlur = 0;
  // header
  const avR = 22 * u;
  const hy = -ch / 2 + 44 * u;
  const g = l.createLinearGradient(-cw / 2, hy, -cw / 2 + 60 * u, hy);
  g.addColorStop(0, '#f9ce34');
  g.addColorStop(0.5, '#ee2a7b');
  g.addColorStop(1, '#6228d7');
  l.strokeStyle = g;
  l.lineWidth = 4 * u;
  l.beginPath();
  l.arc(-cw / 2 + 40 * u, hy, avR, 0, TAU);
  l.stroke();
  l.fillStyle = '#222';
  l.font = `600 ${20 * u}px Inter, sans-serif`;
  l.textBaseline = 'middle';
  l.fillText('your_channel', -cw / 2 + 74 * u, hy);
  // photo
  const px = -cw / 2 + 14 * u;
  const pw = cw - 28 * u;
  const ph = ch * 0.68;
  l.save();
  l.beginPath();
  l.roundRect(px, hy + 32 * u, pw, ph, 10 * u);
  l.clip();
  drawCover(l, F, px, hy + 32 * u, pw, ph);
  l.restore();
  // actions: heart (pops), comment, share
  const ay = hy + 32 * u + ph + 34 * u;
  const beat = 1 + Math.max(0, Math.sin((t - 0.8) * 6)) * 0.25 * (t > 0.8 ? 1 : 0);
  l.save();
  l.translate(px + 20 * u, ay);
  l.scale(beat, beat);
  l.fillStyle = '#ff2d55';
  l.beginPath();
  l.moveTo(0, 6 * u);
  l.bezierCurveTo(-18 * u, -8 * u, -6 * u, -20 * u, 0, -10 * u);
  l.bezierCurveTo(6 * u, -20 * u, 18 * u, -8 * u, 0, 6 * u);
  l.fill();
  l.restore();
  l.strokeStyle = '#222';
  l.lineWidth = 2.5 * u;
  l.beginPath();
  l.arc(px + 64 * u, ay - 2 * u, 11 * u, 0, TAU);
  l.stroke();
  l.beginPath();
  l.moveTo(px + 98 * u, ay - 10 * u);
  l.lineTo(px + 120 * u, ay - 2 * u);
  l.lineTo(px + 98 * u, ay + 6 * u);
  l.closePath();
  l.stroke();
  l.restore();
}

/** Lightning Strikes 01: storm bolts strike across the shot with flashes. */
function lightningStrikes(l, F, W, H, t) {
  l.drawImage(F, 0, 0, W, H);
  flash(l, W, H, 0.38, '8,12,30');
  const beat = Math.floor(t * 2.2);
  const ph = (t * 2.2) % 1;
  const r = rng(900 + beat * 13);
  const on = ph < 0.35;
  if (on) {
    l.save();
    l.globalCompositeOperation = 'screen';
    l.lineCap = 'round';
    l.lineJoin = 'round';
    l.strokeStyle = `rgba(190,215,255,${1 - ph * 2.5})`;
    l.lineWidth = 4 * U(W, H);
    l.shadowColor = '#7fb2ff';
    l.shadowBlur = 25;
    const x0 = W * (0.15 + r() * 0.7);
    bolt(l, x0, -10, x0 + (r() - 0.5) * W * 0.3, H * (0.55 + r() * 0.4), r, W * 0.05);
    l.restore();
    flash(l, W, H, (0.35 - ph) * 0.9, '200,220,255');
  }
}

/** Retro Phoframe 1: vintage polaroid frame, warm faded print, light grain. */
function retroPhoframe(l, F, W, H, t) {
  bgSolid(l, W, H, '#d9c7a7', '#bfa57d');
  const u = U(W, H);
  const pw = W * 0.62;
  const ph = pw * 0.62;
  const sway = Math.sin(t * 0.8) * 0.02;
  l.save();
  l.translate(W / 2, H / 2 - 10 * u);
  l.rotate(-0.04 + sway);
  l.shadowColor = 'rgba(60,40,20,0.45)';
  l.shadowBlur = 30 * u;
  l.fillStyle = '#f5efe1';
  l.fillRect(-pw / 2 - 26 * u, -ph / 2 - 26 * u, pw + 52 * u, ph + 110 * u);
  l.shadowBlur = 0;
  l.filter = 'sepia(0.45) saturate(0.85) contrast(1.05)';
  l.drawImage(F, -pw / 2, -ph / 2, pw, ph);
  l.filter = 'none';
  l.restore();
  grain(l, W, H, t, 0.08);
}
function grain(l, W, H, t, a) {
  const r = rng(Math.floor(t * 24) + 3);
  l.save();
  l.globalAlpha = a;
  for (let i = 0; i < 260; i++) {
    l.fillStyle = r() < 0.5 ? '#000' : '#fff';
    l.fillRect(r() * W, r() * H, 1.5, 1.5);
  }
  l.restore();
}

/** Retro Fade Overlay 02: faded film look, rounded vintage frame with a red edge glow. */
function retroFade(l, F, W, H, t) {
  l.drawImage(F, 0, 0, W, H);
  l.save();
  l.globalCompositeOperation = 'soft-light';
  l.fillStyle = 'rgba(255,180,120,0.55)';
  l.fillRect(0, 0, W, H);
  l.restore();
  const u = U(W, H);
  const m = 40 * u;
  l.save();
  l.fillStyle = '#efe6d6';
  l.beginPath();
  l.rect(0, 0, W, H);
  l.roundRect(m, m, W - 2 * m, H - 2 * m, 60 * u);
  l.fill('evenodd');
  const g = l.createLinearGradient(W, 0, W * 0.7, H);
  g.addColorStop(0, `rgba(230,40,40,${0.5 + 0.2 * Math.sin(t * 2)})`);
  g.addColorStop(1, 'rgba(230,40,40,0)');
  l.fillStyle = g;
  l.fillRect(W * 0.8, 0, W * 0.2, H);
  l.restore();
  grain(l, W, H, t, 0.1);
}

/** Colorful Glow Overlay 07: a neon border that cycles colours around the frame. */
function colorfulOverlay(l, F, W, H, t) {
  l.drawImage(F, 0, 0, W, H);
  const u = U(W, H);
  const m = 26 * u;
  const hue = (t * 70) % 360;
  l.save();
  l.lineWidth = 14 * u;
  l.shadowBlur = 40 * u;
  for (let i = 0; i < 2; i++) {
    const g = l.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, `hsl(${hue},95%,60%)`);
    g.addColorStop(0.5, `hsl(${(hue + 120) % 360},95%,60%)`);
    g.addColorStop(1, `hsl(${(hue + 240) % 360},95%,60%)`);
    l.strokeStyle = g;
    l.shadowColor = `hsl(${hue},95%,60%)`;
    l.beginPath();
    l.roundRect(m, m, W - 2 * m, H - 2 * m, 30 * u);
    l.stroke();
  }
  l.restore();
}

/** Tight Focus: a punchy zoom-in with a soft focus vignette that tightens on the subject. */
function tightFocus(l, F, W, H, t) {
  const k = easeOut(clamp(t / 0.9, 0, 1));
  const z = 1 + 0.35 * k + Math.sin(t * 1.4) * 0.01;
  l.save();
  l.translate(W / 2, H / 2);
  l.scale(z, z);
  l.drawImage(F, -W / 2, -H / 2, W, H);
  l.restore();
  const g = l.createRadialGradient(W / 2, H / 2, Math.min(W, H) * (0.5 - 0.2 * k), W / 2, H / 2, Math.hypot(W, H) * 0.6);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, `rgba(0,0,0,${0.75 * k})`);
  l.fillStyle = g;
  l.fillRect(0, 0, W, H);
}

/** Arc Whoosh SFX: a bright arc sweeps across the clip with a whoosh (sound added on the timeline). */
function arcWhoosh(l, F, W, H, t) {
  const cyc = (t % 2.2) / 2.2;
  const k = ease(clamp(cyc / 0.6, 0, 1));
  const z = 1 + Math.sin(Math.PI * clamp(cyc / 0.6, 0, 1)) * 0.08;
  l.save();
  l.translate(W / 2, H / 2);
  l.scale(z, z);
  l.drawImage(F, -W / 2, -H / 2, W, H);
  l.restore();
  if (cyc > 0.6) return;
  const u = U(W, H);
  l.save();
  l.globalCompositeOperation = 'screen';
  const a0 = Math.PI * (1.1 + k * 0.9);
  for (let i = 0; i < 12; i++) {
    const rr = H * (0.55 + i * 0.012);
    l.strokeStyle = `rgba(255,${200 - i * 8},${120 + i * 8},${(0.5 - i * 0.035) * Math.sin(Math.PI * k)})`;
    l.lineWidth = (18 - i) * u;
    l.beginPath();
    l.arc(W / 2, H * 1.05, rr, a0 - 0.9, a0);
    l.stroke();
  }
  l.restore();
}

export const COMPOSERS2 = {
  'dynamic-flip-2': dynamicFlip({ v: 2, light: true }),
  'spiral-staircase-2': helix({ dir: -1, speed: 0.5 }),
  'screen-projection-3': projection({ v: 3, panels: [[0.18, 0.9, 1], [0.5, 0, 1.05], [0.82, -0.9, 1]] }),
  'lineup-draw': slides({ kind: 'lineup', v: 'lu' }),
  'screen-projection-2': projection({ v: 2, panels: [[0.27, 0.6, 1.1], [0.73, -0.6, 1.1]] }),
  '3d-film-rolling': filmStrip({ v: '3d', roll: 0.9, sprockets: true, fw: 0.34 }),
  'rotating-prism': ring({ n: 4, cw: 0.36, r: 0.2, face: true, speed: 0.7 }),
  'circular-display-2': ring({ n: 8, cw: 0.17, r: 0.4, light: true, portrait: true, speed: 0.35 }),
  'screen-projection-1': projection({ v: 1, panels: [[0.5, 0, 1.35]] }),
  'circular-display-1': ring({ n: 8, cw: 0.24, r: 0.42, light: true, speed: 0.4 }),
  'circular-display-3': ring({ n: 6, cw: 0.28, r: 0.38, light: true, cy: 0.55, speed: 0.3 }),
  'ig-popup': igPopup,
  'album-sliding': slides({ kind: 'album', v: 'al' }),
  'double-rotation': ring({ n: 7, cw: 0.21, r: 0.4, double: true, speed: 0.45 }),
  'spiral-staircase-1': helix({ dir: 1, speed: 0.6 }),
  'spiral-upward': helix({ dir: 1, up: true, speed: 0.55 }),
  '9-grid-slide': nineGrid({ flip: false }),
  '9-grid-flip': nineGrid({ flip: true }),
  '4-film-slide-1': slides({ v: 'f41', cw: 0.3, tilt: 0.35, stagger: true, speed: 0.35 }),
  'dynamic-flip-1': dynamicFlip({ v: 1 }),
  'lightning-strikes-01': lightningStrikes,
  'film-rolling': filmStrip({ v: 'fr', light: true, fw: 0.28 }),
  '3d-slideshow-9': slides({ v: 's9', cw: 0.34, tilt: 0.5, arc: 0.25, reflect: 0.15 }),
  'retro-phoframe-1': retroPhoframe,
  '3d-slideshow-6': slides({ v: 's6', cw: 0.3, stagger: true, tilt: 0.2, speed: 0.5 }),
  'film-slides-2': filmStrip({ v: 'fs2', sprockets: true, fw: 0.3, speed: 0.4 }),
  'simple-sliding': slides({ v: 'ss', cw: 0.42, speed: 0.3 }),
  'retro-fade-overlay-02': retroFade,
  'colorful-overlay-07': colorfulOverlay,
  'rolling-screen-open': filmStrip({ v: 'rso', roll: 0.6, open: true, fw: 0.32 }),
  'tight-focus': tightFocus,
  'arc-whoosh-sfx': arcWhoosh,
};
Object.assign(FX_COMPOSERS, COMPOSERS2);

// Shared with fxpack3.js / fxpack4.js
export { ring, helix, projection, dynamicFlip, filmStrip, nineGrid, slides, bgBlur, bgSolid, fcard, U, black, flash, pset, cross, lerp, TAU };
