/*
 * The 5 viral video effects kept in FLARE EDIT — canvas port of claude-video-effects/scripts/fx.py
 * (51 Free Video Effects for Claude, © 2026 Vibha Ramprakash, MIT): orbit, lean-in,
 * backdrop-word, spotlight (+ its glitter look) and glass-widgets. Same names, timings and options.
 */
import {
  clamp, easeOut, easeInout, easeBack, ramp, fade, pop, rng, uniform, CREAM, PEACH, ORANGE, rgb, css, F, textImg, fitText, txt, rrect, rrectPath, shadowed,
  place, faceCam, lightPool, gradeFrame, card, vary, cardsFor, cached, textW, star, faceChip, glass, ctx2d, canvas, copyOf,
} from './core.js';

const W_ = [255, 255, 255];
const varied = (c, e, w, radius) => cached(e, `cards${w}`, () => cardsFor(c, e).map((im, i) => card(e.o.images ? im : vary(im, i), w, radius)));

function spotlightSparkle(c, e) {
  const k = ramp(c, e, 0.25, 0.2);
  const W = c.W;
  const H = c.H;
  faceCam(c, 1 + (+(e.o.push || 1.12) - 1) * easeInout(c.lt / e.d), 0.46);
  const gold = rgb(e.o.color, [255, 190, 128]);
  lightPool(
    c,
    (g) => {
      g.save();
      g.translate(c.fx, c.fy + H * 0.15);
      g.scale(W * 0.55, H * 0.5);
      const rg = g.createRadialGradient(0, 0, 0, 0, 0, 1);
      rg.addColorStop(0, 'rgb(97,97,97)');
      rg.addColorStop(1, 'rgb(20,20,20)');
      g.fillStyle = rg;
      g.fillRect(-3, -3, 6, 6);
      g.restore();
    },
    k,
  );
  const ox = c.fx;
  const oy = c.fy - c.fw * 1.1;
  lightPool(
    c,
    (g) => {
      g.save();
      g.globalCompositeOperation = 'lighter';
      const n = 16;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + c.lt * 0.06;
        const grd = g.createRadialGradient(ox, oy, 0, ox, oy, H * 0.9);
        grd.addColorStop(0, css(gold, 0.32));
        grd.addColorStop(1, css(gold, 0));
        g.fillStyle = grd;
        g.beginPath();
        g.moveTo(ox, oy);
        g.arc(ox, oy, H, a - 0.05, a + 0.05);
        g.closePath();
        g.fill();
      }
      const core = g.createRadialGradient(ox, oy, 0, ox, oy, H * 0.22);
      core.addColorStop(0, css(gold, 0.8));
      core.addColorStop(1, css(gold, 0));
      g.fillStyle = core;
      g.fillRect(0, 0, W, H);
      g.restore();
    },
    k,
    'lighter',
  );
  const word = e.o.text || 'CLAUDE';
  const wi = cached(e, 'w', () => {
    let size = Math.round(H * 0.2);
    while (size > 20 && textW(word, 'didonei', size) > W * 0.86) size = Math.floor(size * 0.94);
    return shadowed(textImg(word, size, 'didonei', [255, 236, 200], { glow: [gold, size * 0.06] }), Math.round(size * 0.05), 0, 200);
  });
  const s = 1.08 - 0.08 * easeOut(c.lt / 0.5);
  place(c, wi, W / 2, Math.max(wi.height * 0.5 + H * 0.06, c.fy - c.fw * 1.05 - wi.height * 0.28), s, 0, k, true);
  const spr = cached(e, 'star', () => star(W * 0.07));
  const spots = cached(e, 'sp', () => {
    const r = rng(9);
    return Array.from({ length: 48 }, () => [uniform(r, 0.04, 0.96), uniform(r, 0.07, 0.62), uniform(r, 0.025, 0.07), uniform(r, 0, 6.3), uniform(r, 5, 9), r() < 0.35]);
  });
  for (const [x, y, sz, ph, sp, front] of spots) {
    const a = Math.max(0, Math.sin(ph + c.lt * sp)) ** 2 * k;
    if (a < 0.03) continue;
    place(c, spr, x * W, y * H, (sz / 0.07) * (0.45 + 0.75 * a), c.lt * 40 + ph * 30, a, !front, front);
  }
}

function glassWidgetsV1(c, e) {
  const k0 = ramp(c, e, 0.3, 0);
  if ((e.o.grade || 'warm') !== 'none') gradeFrame(c, e.o.grade || 'warm', 0.6 * k0);
  const al = fade(c, e);
  const W = c.W;
  const mg = W * 0.055;
  const S = W * 0.31;
  const yTop = c.H * 0.07;
  const gd = +(e.o.dark ?? 0.2);
  const a = glass(c, S, S, S * 0.2, mg + S / 2, yTop + S / 2, { amt: 0.14, dark: gd });
  let d = ctx2d(a);
  d.beginPath();
  d.arc(S * 0.13, S * 0.145, S * 0.03, 0, Math.PI * 2);
  d.fillStyle = css(ORANGE);
  d.fill();
  txt(d, e.o.title || 'Claude', S * 0.2, S * 0.145, F('uim', S * 0.085), [255, 255, 255, 235], 'lm');
  txt(d, e.o.text || '22', S * 0.08, S * 0.2, F('uib', S * 0.44), W_);
  String(e.o.sub || 'effects|one clip').split('|').forEach((ln, j) => txt(d, ln, S * 0.1, S * (0.7 + 0.11 * j), F('uim', S * 0.085), [255, 255, 255, 235]));
  place(c, a, mg + S / 2, yTop + S / 2, 0.6 + 0.4 * pop(c, 0), 0, al * clamp(c.lt / 0.1), true);
  const bw = W * 0.37;
  const bh = W * 0.15;
  const bx = W - mg - bw / 2;
  const b = glass(c, bw, bh, bh * 0.28, bx, yTop + bh / 2, { amt: 0.14, dark: gd });
  d = ctx2d(b);
  renderBar(d, bw, bh, easeInout(c.lt / Math.max(0.3, e.d * 0.85)), `${e.o.label || 'glass UI'}`);
  place(c, b, bx, yTop + bh / 2, 0.6 + 0.4 * pop(c, 0.12), 0, al * clamp((c.lt - 0.12) / 0.1), true);
  const cy2 = yTop + bh + mg * 0.45 + bh / 2;
  const pg = glass(c, bw, bh, bh * 0.28, bx, cy2, { amt: 0.14, dark: gd });
  profile(c, e, ctx2d(pg), bw, bh);
  place(c, pg, bx, cy2, 0.6 + 0.4 * pop(c, 0.24), 0, al * clamp((c.lt - 0.24) / 0.1), true);
  editedPill(c, e, c.H * 0.865, al * clamp((c.lt - 0.4) / 0.1), 0.7 + 0.3 * pop(c, 0.4));
}

function renderBar(d, bw, bh, p, label) {
  d.beginPath();
  d.arc(bh * 0.225, bh * 0.255, bh * 0.055, 0, Math.PI * 2);
  d.fillStyle = 'rgb(255,69,58)';
  d.fill();
  txt(d, 'Rendering', bh * 0.36, bh * 0.255, F('uim', bh * 0.19), [255, 255, 255, 240], 'lm');
  rrectPath(d, bh * 0.17, bh * 0.5, bw - bh * 0.34, bh * 0.1, bh * 0.05);
  d.fillStyle = 'rgba(255,255,255,0.27)';
  d.fill();
  rrectPath(d, bh * 0.17, bh * 0.5, (bw - bh * 0.34) * Math.max(0.04, p), bh * 0.1, bh * 0.05);
  d.fillStyle = 'rgba(255,255,255,0.96)';
  d.fill();
  txt(d, `${label}  ·  ${Math.floor(p * 100)}%`, bh * 0.17, bh * 0.78, F('uim', bh * 0.14), [255, 255, 255, 210], 'lm');
}

function profile(c, e, d, bw, bh) {
  const av = faceChip(c, e, bh * 0.62);
  d.drawImage(av, bw - bh * 0.19 - av.width, (bh - av.height) / 2);
  txt(d, e.o.name || 'Vibha', bh * 0.2, bh * 0.36, F('uib', bh * 0.22), W_, 'lm');
  txt(d, e.o.handle || '@vibha.in.progress', bh * 0.2, bh * 0.66, F('uim', bh * 0.14), [255, 255, 255, 215], 'lm');
}

function editedPill(c, e, py, al, sc) {
  const W = c.W;
  const raw = e.o.pill || 'Edited by |Claude';
  const [pre, hi] = raw.includes('|') ? raw.split('|') : [raw, ''];
  const tw = textW(pre, 'uim', W * 0.045) + textW(hi, 'uib', W * 0.045);
  const ph = W * 0.105;
  const pw = tw + ph * 0.9;
  const q = glass(c, pw, ph, ph / 2, W / 2, py, { amt: 0.16, tint: [70, 70, 76] });
  const d = ctx2d(q);
  txt(d, pre, (pw - tw) / 2, ph / 2, F('uim', W * 0.045), W_, 'lm');
  txt(d, hi, (pw - tw) / 2 + textW(pre, 'uim', W * 0.045), ph / 2, F('uib', W * 0.045), [255, 176, 146], 'lm');
  place(c, shadowed(q, 14, 6, 70), W / 2, py, sc, 0, al, false, true);
}

function glassWidgetsV2(c, e) {
  const W = c.W;
  const H = c.H;
  const u = c.u;
  const k0 = ramp(c, e, 0.3, 0);
  if ((e.o.grade || 'warm') !== 'none') gradeFrame(c, e.o.grade || 'warm', 0.6 * k0);
  const al = fade(c, e);
  const gd = +(e.o.dark ?? 0.22);
  const bob = (i) => 6 * u * Math.sin(2 * Math.PI * (c.lt * 0.55 + i * 0.17));
  const show = (im, x, y, i, front = false) => {
    const t0 = 0.07 * i;
    if (c.lt < t0) return;
    place(c, im, x, y + bob(i), 0.6 + 0.4 * pop(c, t0, 0.32), 0, al * clamp((c.lt - t0) / 0.08), !front, front);
  };
  const G = (w, h, cx, cy, r) => glass(c, w, h, r || Math.min(w, h) * 0.2, cx, cy, { amt: 0.14, dark: gd });
  const S = 300 * u;
  const ax = 50 * u + S / 2;
  const ay = 118 * u + S / 2;
  const a = G(S, S, ax, ay);
  let d = ctx2d(a);
  d.beginPath();
  d.arc(S * 0.13, S * 0.145, S * 0.03, 0, Math.PI * 2);
  d.fillStyle = css(ORANGE);
  d.fill();
  txt(d, e.o.title || 'Claude', S * 0.2, S * 0.145, F('uim', S * 0.085), [255, 255, 255, 235], 'lm');
  txt(d, e.o.text || '38', S * 0.08, S * 0.2, F('uib', S * 0.44), W_);
  String(e.o.sub || 'effects|one clip').split('|').forEach((ln, j) => txt(d, ln, S * 0.1, S * (0.7 + 0.11 * j), F('uim', S * 0.085), [255, 255, 255, 235]));
  show(a, ax, ay, 0);
  const bw = 400 * u;
  const bh = 150 * u;
  const bx = W - 50 * u - bw / 2;
  const by = 118 * u + bh / 2;
  const b = G(bw, bh, bx, by, bh * 0.28);
  renderBar(ctx2d(b), bw, bh, easeInout(c.lt / Math.max(0.3, e.d * 0.85)), '4K render');
  show(b, bx, by, 1);
  const cy3 = by + bh / 2 + 22 * u + bh / 2;
  const pg = G(bw, bh, bx, cy3, bh * 0.28);
  profile(c, e, ctx2d(pg), bw, bh);
  show(pg, bx, cy3, 2);
  // views artifact
  const aw = 330 * u;
  const ah = 330 * u;
  const dx = 50 * u + aw / 2;
  const dy = ay + S / 2 + 26 * u + ah / 2;
  const art = G(aw, ah, dx, dy, 44 * u);
  d = ctx2d(art);
  txt(d, 'artifact · views.html', 24 * u, 30 * u, F('mono', 15 * u), [255, 255, 255, 220], 'lm');
  const iw = aw - 36 * u;
  const ih = ah - 74 * u;
  const inn = rrect(iw, ih, 20 * u, [250, 248, 244]);
  const di = ctx2d(inn);
  [
    [255, 95, 87],
    [255, 189, 46],
    [40, 200, 64],
  ].forEach((col, j) => {
    di.beginPath();
    di.arc(19 * u + j * 16 * u, 19 * u, 5 * u, 0, Math.PI * 2);
    di.fillStyle = css(col);
    di.fill();
  });
  txt(di, 'Top reels', 16 * u, 40 * u, F('uib', 26 * u), [24, 22, 26]);
  txt(di, '197K', 16 * u, 72 * u, F('anton', 44 * u), [200, 85, 61]);
  const vals = [197, 140, 124, 83, 50, 40, 38];
  const gx0 = 16 * u;
  const gx1 = iw - 16 * u;
  const gy1 = ih - 18 * u;
  const bwid = ((gx1 - gx0) / 7) * 0.66;
  vals.forEach((v, j) => {
    const q = easeOut((c.lt - 0.35 - 0.05 * j) / 0.4);
    const hh = ((ih * 0.42 * v) / 197) * q;
    const x0 = gx0 + ((gx1 - gx0) * j) / 7;
    if (hh > 1) {
      rrectPath(di, x0, gy1 - hh, bwid, hh, 5 * u);
      di.fillStyle = j === 0 ? 'rgb(242,196,109)' : 'rgb(200,85,61)';
      di.fill();
    }
  });
  d.drawImage(inn, 18 * u, 56 * u);
  show(art, dx, dy, 3);
  // now playing
  const mw = 360 * u;
  const mh = 220 * u;
  const mx = W - 50 * u - mw / 2;
  const my = cy3 + bh / 2 + 22 * u + mh / 2;
  const mu = G(mw, mh, mx, my, 40 * u);
  d = ctx2d(mu);
  const A = 96 * u;
  const lg = d.createLinearGradient(0, 22 * u, 0, 22 * u + A);
  lg.addColorStop(0, 'rgb(255,150,110)');
  lg.addColorStop(1, 'rgb(217,90,70)');
  rrectPath(d, 22 * u, 22 * u, A, A, 16 * u);
  d.fillStyle = lg;
  d.fill();
  d.strokeStyle = '#fff';
  d.lineWidth = 7 * u;
  for (let k = 0; k < 6; k++) {
    const ang = (k * Math.PI) / 3;
    d.beginPath();
    d.moveTo(22 * u + A / 2 - 26 * u * Math.cos(ang), 22 * u + A / 2 - 26 * u * Math.sin(ang));
    d.lineTo(22 * u + A / 2 + 26 * u * Math.cos(ang), 22 * u + A / 2 + 26 * u * Math.sin(ang));
    d.stroke();
  }
  txt(d, 'NOW EDITING', 134 * u, 44 * u, F('mono', 15 * u), [255, 255, 255, 200], 'lm');
  txt(d, e.o.song || 'soft UI pops', 134 * u, 78 * u, F('uib', 28 * u), W_, 'lm');
  txt(d, 'sfx · 25.7s', 134 * u, 108 * u, F('uim', 20 * u), [255, 255, 255, 200], 'lm');
  const pp = clamp(c.lt / Math.max(0.5, e.d));
  rrectPath(d, 22 * u, 140 * u, mw - 44 * u, 6 * u, 3 * u);
  d.fillStyle = 'rgba(255,255,255,0.27)';
  d.fill();
  rrectPath(d, 22 * u, 140 * u, (mw - 44 * u) * pp, 6 * u, 3 * u);
  d.fillStyle = 'rgba(255,255,255,0.94)';
  d.fill();
  const cxm = mw / 2;
  const cym = 184 * u;
  d.fillStyle = '#fff';
  d.beginPath();
  d.moveTo(cxm - 12 * u, cym - 16 * u);
  d.lineTo(cxm - 12 * u, cym + 16 * u);
  d.lineTo(cxm + 16 * u, cym);
  d.fill();
  for (const sg of [-1, 1]) {
    const x = cxm + sg * 80 * u;
    d.beginPath();
    d.moveTo(x - sg * 10 * u, cym - 11 * u);
    d.lineTo(x - sg * 10 * u, cym + 11 * u);
    d.lineTo(x + sg * 6 * u, cym);
    d.moveTo(x + sg * 4 * u, cym - 11 * u);
    d.lineTo(x + sg * 4 * u, cym + 11 * u);
    d.lineTo(x + sg * 20 * u, cym);
    d.fill();
  }
  show(mu, mx, my, 4);
  // calendar
  const kw = 330 * u;
  const kh = 190 * u;
  const kx = 50 * u + kw / 2;
  const ky = dy + ah / 2 + 26 * u + kh / 2;
  const ca = G(kw, kh, kx, ky, 40 * u);
  d = ctx2d(ca);
  txt(d, e.o.day || 'WED', 26 * u, 36 * u, F('uib', 22 * u), [255, 92, 82], 'lm');
  txt(d, e.o.date || '21', 26 * u, 82 * u, F('uib', 56 * u), W_, 'lm');
  rrectPath(d, 22 * u, 120 * u, kw - 44 * u, 48 * u, 12 * u);
  d.fillStyle = 'rgba(255,92,82,0.82)';
  d.fill();
  txt(d, e.o.event || 'Post 2 reels · tonight', 36 * u, 144 * u, F('uib', 22 * u), W_, 'lm');
  show(ca, kx, ky, 5);
  // 4K ring
  const R = 250 * u;
  const rx = W - 50 * u - R / 2;
  const ry = my + mh / 2 + 26 * u + R / 2;
  const rg = G(R, R, rx, ry, 56 * u);
  d = ctx2d(rg);
  const rp = easeInout((c.lt - 0.4) / 1);
  const rr = R * 0.34;
  d.lineWidth = 16 * u;
  d.strokeStyle = 'rgba(255,255,255,0.24)';
  d.beginPath();
  d.arc(R / 2, R / 2 - 8 * u, rr, 0, Math.PI * 2);
  d.stroke();
  if (rp > 0) {
    d.strokeStyle = 'rgb(52,199,89)';
    d.beginPath();
    d.arc(R / 2, R / 2 - 8 * u, rr, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * rp);
    d.stroke();
  }
  txt(d, '4K', R / 2, R / 2 - 8 * u, F('uib', 52 * u), W_, 'mm');
  txt(d, 'render', R / 2, R - 26 * u, F('uim', 20 * u), [255, 255, 255, 210], 'mm');
  show(rg, rx, ry, 6);
  editedPill(c, { o: { pill: 'Edited by |Claude' } }, H * 0.875, al * clamp((c.lt - 0.49) / 0.08), 0.6 + 0.4 * pop(c, 0.49, 0.32));
}

export const PACK = {
  orbit(c, e) {
    const K = +(e.o.count || 6);
    const cards = varied(c, e, Math.round(c.W * +(e.o.size || 0.2)));
    const intro = easeOut(c.lt / 0.4);
    const out = clamp((e.d - c.lt) / 0.25);
    const rx = c.W * 0.38 * intro;
    const ry = Math.max(c.fw * 1.5, c.H * 0.1);
    const oy = c.fy + c.fw * 0.9;
    const items = Array.from({ length: K }, (_, i) => {
      const th = (i * 2 * Math.PI) / K + c.lt * +(e.o.speed || 1.9);
      return [Math.sin(th), th, i];
    }).sort((a, b) => a[0] - b[0]);
    for (const [depth, th, i] of items) {
      place(c, cards[i % cards.length], c.fx + rx * Math.cos(th), oy + ry * Math.sin(th), (0.78 + (0.24 * (depth + 1)) / 2) * (0.5 + 0.5 * intro), -6 * Math.cos(th), out * clamp(c.lt / 0.15), depth < 0, depth >= 0);
    }
  },

  'lean-in'(c, e) {
    const z = +(e.o.zoom || 1.45);
    faceCam(c, 1 + (z - 1) * easeOut(c.lt / +(e.o.speed || 0.18)), 0.42);
  },

  'backdrop-word'(c, e) {
    const word = e.o.text || 'CLAUDE';
    const im = cached(e, 'w', () => fitText(word, c.W * 0.94, e.o.font === 'serif' ? 'serif' : 'bold', 400, { fill: rgb(e.o.color, CREAM), shadow: 10 }));
    const k = easeBack(c.lt / 0.42);
    const yEnd = Math.max(im.height * 0.42, c.fy - c.fw * 1.05); // stays on-screen when your head is near the top (landscape)
    const y = -im.height + (yEnd + im.height) * k;
    place(c, im, (c.W / 2) * 0.6 + c.fx * 0.4, y, 1, 0, clamp((e.d - c.lt) / 0.2), true);
  },

  spotlight(c, e) {
    if (e.o.look === 'sparkle') return spotlightSparkle(c, e);
    faceCam(c, 1 + (+(e.o.push || 1.1) - 1) * easeInout(c.lt / e.d));
    const k = ramp(c, e, 0.3, 0.25);
    lightPool(
      c,
      (g, W, H) => {
        const cy = c.fy + H * 0.2;
        g.save();
        g.translate(c.fx, cy);
        g.scale(W * 0.5, H * 0.46);
        const rg = g.createRadialGradient(0, 0, 0, 0, 0, 1);
        rg.addColorStop(0, 'rgb(166,166,166)');
        rg.addColorStop(0.6, 'rgb(90,90,90)');
        rg.addColorStop(1, 'rgb(51,51,51)');
        g.fillStyle = rg;
        g.fillRect(-3, -3, 6, 6);
        g.restore();
      },
      k,
    );
    if (e.o.text) {
      const col = rgb(e.o.color, PEACH);
      const im = cached(e, 'w', () => fitText(e.o.text, c.W * 0.9, e.o.font === 'bold' ? 'bold' : 'serif', 400, { fill: col, glow: [col, 26 * c.u] }));
      place(c, im, c.W / 2, c.fy - c.fw * 1.1, 1, 0, k, true);
    }
  },

  'glass-widgets'(c, e) {
    (e.o.look === 'simple' ? glassWidgetsV1 : glassWidgetsV2)(c, e);
  },
};
