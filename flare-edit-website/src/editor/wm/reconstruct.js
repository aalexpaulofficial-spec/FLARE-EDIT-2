/*
 * FLARE CLEAN 1.0 — temporal reconstruction (FLAMESONE's own pipeline).
 *
 * Every frame keeps a "context crop" around its removal mask: RGBA pixels + the mask in crop
 * coordinates, positioned in absolute frame pixels. For a frame i:
 *   1. motion: the local translation (and per-channel gain) of the visible ring around the
 *      mask is measured against each neighbouring frame j (block matching, coarse → fine,
 *      chained from the nearer neighbour so larger camera moves are followed);
 *   2. propagation: each masked pixel takes the real background seen at the matching spot of
 *      up to three neighbours where that spot is NOT covered (median → no ghosting);
 *   3. what no neighbour reveals is filled by the inpainting network (model.js) — or reused
 *      from the previous frame's network fill when the surroundings didn't change, which keeps
 *      static areas perfectly stable;
 *   4. temporal smoothing (later stage) blends network-filled pixels along the motion links.
 */

export const QUALITY = {
  fast: { window: 3, reuse: 24, search: 16, alpha: 0.7, model: 'fast', maxModelSide: 960, candidates: 1 },
  // Balanced uses the Ultra network: the Fast one can invent letter shapes on smooth shiny
  // surfaces (tested on a car bonnet), the Ultra one didn't.
  balanced: { window: 8, reuse: 10, search: 28, alpha: 0.55, model: 'ultra', maxModelSide: 512, candidates: 3 },
  ultra: { window: 14, reuse: 4, search: 40, alpha: 0.45, model: 'ultra', maxModelSide: 512, candidates: 3 },
};

/** A frame's working data. */
export class FrameCrop {
  constructor(index, t, x, y, w, h, rgba, mask) {
    this.index = index;
    this.t = t;
    this.x = x;
    this.y = y;
    this.w = w;
    this.h = h;
    this.rgba = rgba; // Uint8ClampedArray w*h*4 (original pixels)
    this.mask = mask; // Uint8Array w*h, 1 = remove (dilated core), 2 = feather band
    this.gray = null;
  }
  grayMap() {
    if (this.gray) return this.gray;
    const g = new Float32Array(this.w * this.h);
    const p = this.rgba;
    for (let i = 0, k = 0; i < g.length; i++, k += 4) g[i] = 0.299 * p[k] + 0.587 * p[k + 1] + 0.114 * p[k + 2];
    return (this.gray = g);
  }
  /** Is absolute pixel (ax, ay) inside this crop and not masked? → crop index or -1. */
  visible(ax, ay) {
    const x = ax - this.x, y = ay - this.y;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return -1;
    const i = y * this.w + x;
    return this.mask[i] ? -1 : i;
  }
}

/** Ring sample points (absolute coords) around frame f's mask, at most ~3000. */
export function ringPoints(f, ringPx) {
  const { w, h, mask } = f;
  // distance band: unmasked pixels within ringPx of the mask
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (mask[y * w + x]) (x0 = Math.min(x0, x)), (x1 = Math.max(x1, x)), (y0 = Math.min(y0, y)), (y1 = Math.max(y1, y));
  if (x1 < 0) return null;
  const bx0 = Math.max(0, x0 - ringPx), by0 = Math.max(0, y0 - ringPx), bx1 = Math.min(w - 1, x1 + ringPx), by1 = Math.min(h - 1, y1 + ringPx);
  const area = (bx1 - bx0 + 1) * (by1 - by0 + 1);
  const step = Math.max(1, Math.round(Math.sqrt(area / 3000)));
  const pts = [];
  for (let y = by0; y <= by1; y += step) for (let x = bx0; x <= bx1; x += step) if (!mask[y * w + x]) pts.push(y * w + x);
  return { pts: Int32Array.from(pts), box: { x0, y0, x1, y1 } };
}

/**
 * Translation of frame j relative to frame i over i's ring: content at absolute p in i is at p+d in j.
 * → { dx, dy, cost (mean abs diff 0..255), cover (0..1), gain:[r,g,b] } or null.
 */
export function matchMotion(fi, fj, ring, guess, radius) {
  const gi = fi.grayMap(), gj = fj.grayMap();
  const pts = ring.pts;
  const cost = (dx, dy, stride) => {
    let s = 0, n = 0;
    for (let k = 0; k < pts.length; k += stride) {
      const p = pts[k];
      const ax = fi.x + (p % fi.w) + dx, ay = fi.y + ((p / fi.w) | 0) + dy;
      const q = fj.visible(ax, ay);
      if (q < 0) continue;
      s += Math.abs(gi[p] - gj[q]);
      n++;
    }
    return n < (pts.length / stride) * 0.45 ? Infinity : s / n;
  };
  let best = { dx: guess.dx, dy: guess.dy, c: cost(guess.dx, guess.dy, 2) };
  const coarse = radius > 6 ? 3 : 1;
  for (let dy = -radius; dy <= radius; dy += coarse) {
    for (let dx = -radius; dx <= radius; dx += coarse) {
      const c = cost(guess.dx + dx, guess.dy + dy, 2);
      if (c < best.c) best = { dx: guess.dx + dx, dy: guess.dy + dy, c };
    }
  }
  if (!Number.isFinite(best.c)) return null;
  {
    // Refine at full density around the coarse winner.
    const cx = best.dx, cy = best.dy;
    const r = coarse > 1 ? 2 : 0;
    let b = { dx: cx, dy: cy, c: cost(cx, cy, 1) };
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (!dx && !dy) continue;
        const c = cost(cx + dx, cy + dy, 1);
        if (c < b.c) b = { dx: cx + dx, dy: cy + dy, c };
      }
    }
    best = b;
  }
  if (!Number.isFinite(best.c)) return null;
  const c = best.c;
  // Per-channel gain (exposure changes between frames).
  let si = [0, 0, 0], sj = [0, 0, 0], n = 0;
  for (let k = 0; k < pts.length; k++) {
    const p = pts[k];
    const q = fj.visible(fi.x + (p % fi.w) + best.dx, fi.y + ((p / fi.w) | 0) + best.dy);
    if (q < 0) continue;
    for (let ch = 0; ch < 3; ch++) (si[ch] += fi.rgba[p * 4 + ch]), (sj[ch] += fj.rgba[q * 4 + ch]);
    n++;
  }
  const gain = si.map((v, ch) => (sj[ch] > n * 4 ? Math.max(0.8, Math.min(1.25, v / sj[ch])) : 1));
  return { dx: best.dx, dy: best.dy, cost: c, cover: n / pts.length, gain };
}

/**
 * Ring sample points (crop indices) for one tile: unmasked pixels within ringPx of the tile box,
 * at most ~maxPts. → { pts } or null when there is too little visible context.
 */
export function ringPointsBox(f, box, ringPx, maxPts = 900) {
  const { w, h, mask } = f;
  const bx0 = Math.max(0, box.x0 - ringPx), by0 = Math.max(0, box.y0 - ringPx), bx1 = Math.min(w - 1, box.x1 + ringPx), by1 = Math.min(h - 1, box.y1 + ringPx);
  const area = (bx1 - bx0 + 1) * (by1 - by0 + 1);
  const step = Math.max(1, Math.round(Math.sqrt(area / (maxPts * 1.6))));
  const pts = [];
  for (let y = by0; y <= by1; y += step) for (let x = bx0; x <= bx1; x += step) if (!mask[y * w + x]) pts.push(y * w + x);
  return pts.length >= 40 ? { pts: Int32Array.from(pts) } : null;
}

/**
 * Propagate background from neighbours into frame i's mask, inside `box` (crop coords).
 * links: [{ f, m }] sorted nearest first. Writes into out / filled; returns pixels filled.
 */
export function propagate(fi, links, maxCand, box, out, filled, maxSpread = 40) {
  const { w, mask } = fi;
  let count = 0;
  const vals = [[], [], []];
  for (let y = box.y0; y <= box.y1; y++) {
    for (let x = box.x0; x <= box.x1; x++) {
      const i = y * w + x;
      if (!mask[i] || filled[i]) continue;
      let n = 0;
      vals[0].length = vals[1].length = vals[2].length = 0;
      for (const { f, m } of links) {
        const q = f.visible(fi.x + x + m.dx, fi.y + y + m.dy);
        if (q < 0) continue;
        for (let c = 0; c < 3; c++) vals[c].push(f.rgba[q * 4 + c] * m.gain[c]);
        if (++n >= maxCand) break;
      }
      if (!n) continue;
      if (n >= 2) {
        // Neighbours must agree — disagreement means a wrong motion or a moving object; leave
        // such pixels to the network instead of pasting a mismatch.
        let lo = 1e9, hi = -1e9;
        for (let k = 0; k < n; k++) {
          const l = 0.299 * vals[0][k] + 0.587 * vals[1][k] + 0.114 * vals[2][k];
          if (l < lo) lo = l;
          if (l > hi) hi = l;
        }
        if (hi - lo > maxSpread) continue;
      }
      for (let c = 0; c < 3; c++) {
        const v = vals[c];
        out[i * 4 + c] = n === 1 ? v[0] : n === 2 ? (v[0] + v[1]) / 2 : v.sort((a, b) => a - b)[(n - 1) >> 1];
      }
      filled[i] = 1;
      count++;
    }
  }
  return count;
}

/** Bilinear sample of an RGB(A) buffer at float coords. */
export function bilinear(buf, w, h, ch, x, y, c) {
  const x0 = Math.max(0, Math.min(w - 1, Math.floor(x))), y0 = Math.max(0, Math.min(h - 1, Math.floor(y)));
  const x1 = Math.min(w - 1, x0 + 1), y1 = Math.min(h - 1, y0 + 1);
  const fx = Math.max(0, Math.min(1, x - x0)), fy = Math.max(0, Math.min(1, y - y0));
  const a = buf[(y0 * w + x0) * ch + c], b = buf[(y0 * w + x1) * ch + c], d = buf[(y1 * w + x0) * ch + c], e = buf[(y1 * w + x1) * ch + c];
  return (a * (1 - fx) + b * fx) * (1 - fy) + (d * (1 - fx) + e * fx) * fy;
}
