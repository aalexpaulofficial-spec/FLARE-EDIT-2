/*
 * FLARE CLEAN 1.0 — image analysis used by the watermark remover (pure functions, worker-safe).
 *   · luma / gradient maps
 *   · automatic detection of persistent visible overlays (edges that stay put while the scene changes)
 *   · template tracking of a moving overlay (normalised cross-correlation on gradient maps)
 */

/** Rec.709 luma of RGBA pixels → Float32Array. */
export function luma(rgba, w, h) {
  const y = new Float32Array(w * h);
  for (let i = 0, p = 0; i < y.length; i++, p += 4) y[i] = 0.2126 * rgba[p] + 0.7152 * rgba[p + 1] + 0.0722 * rgba[p + 2];
  return y;
}

/** Sobel gradient magnitude of a luma map → Float32Array (borders 0). */
export function gradient(y, w, h) {
  const g = new Float32Array(w * h);
  for (let r = 1; r < h - 1; r++) {
    for (let c = 1; c < w - 1; c++) {
      const i = r * w + c;
      const a = y[i - w - 1], b = y[i - w], d = y[i - w + 1], e = y[i - 1], f = y[i + 1], k = y[i + w - 1], l = y[i + w], m = y[i + w + 1];
      const gx = d + 2 * f + m - a - 2 * e - k;
      const gy = k + 2 * l + m - a - 2 * b - d;
      g[i] = Math.sqrt(gx * gx + gy * gy);
    }
  }
  return g;
}

/** Binary dilation with a square of radius r (separable). */
export function dilate(mask, w, h, r) {
  if (r <= 0) return mask;
  const tmp = new Uint8Array(w * h);
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    let run = -1e9;
    for (let x = 0; x < w; x++) if (mask[y * w + x]) run = x, (tmp[y * w + x] = 1);
    // two sweeps give a window of ±r
    let last = -1e9;
    for (let x = 0; x < w; x++) {
      if (mask[y * w + x]) last = x;
      if (x - last <= r) tmp[y * w + x] = 1;
    }
    last = 1e9;
    for (let x = w - 1; x >= 0; x--) {
      if (mask[y * w + x]) last = x;
      if (last - x <= r) tmp[y * w + x] = 1;
    }
    void run;
  }
  for (let x = 0; x < w; x++) {
    let last = -1e9;
    for (let y = 0; y < h; y++) {
      if (tmp[y * w + x]) last = y;
      if (y - last <= r) out[y * w + x] = 1;
    }
    last = 1e9;
    for (let y = h - 1; y >= 0; y--) {
      if (tmp[y * w + x]) last = y;
      if (last - y <= r) out[y * w + x] = 1;
    }
  }
  return out;
}

export function erode(mask, w, h, r) {
  const inv = new Uint8Array(w * h);
  for (let i = 0; i < inv.length; i++) inv[i] = mask[i] ? 0 : 1;
  const d = dilate(inv, w, h, r);
  for (let i = 0; i < d.length; i++) d[i] = d[i] ? 0 : 1;
  return d;
}

/** Connected components (8-neighbour) → [{x0,y0,x1,y1,area,sum}] where sum adds score[] over the component. */
export function components(mask, w, h, score) {
  const seen = new Uint8Array(w * h);
  const out = [];
  const stack = new Int32Array(w * h);
  for (let s = 0; s < mask.length; s++) {
    if (!mask[s] || seen[s]) continue;
    let sp = 0;
    stack[sp++] = s;
    seen[s] = 1;
    let x0 = w, y0 = h, x1 = 0, y1 = 0, area = 0, sum = 0;
    while (sp) {
      const i = stack[--sp];
      const x = i % w, y = (i / w) | 0;
      area++;
      sum += score ? score[i] : 1;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      for (let dy = -1; dy <= 1; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= h) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx;
          if (xx < 0 || xx >= w) continue;
          const j = yy * w + xx;
          if (mask[j] && !seen[j]) (seen[j] = 1), (stack[sp++] = j);
        }
      }
    }
    out.push({ x0, y0, x1, y1, area, sum });
  }
  return out;
}

/**
 * Persistent-overlay detection over sampled frames (all w×h RGBA at analysis resolution).
 * An overlay pixel keeps a strong edge in (almost) every sample while its brightness hardly
 * changes; the scene underneath must change for this to be meaningful.
 * → { boxes: [{x,y,w,h,score}], reason } in analysis pixels; reason explains an empty result.
 */
export function detectOverlays(frames, w, h) {
  const n = frames.length;
  const N = w * h;
  const edge = new Float32Array(N);
  const sum = new Float32Array(N);
  const sum2 = new Float32Array(N);
  const gsum = new Float32Array(N);
  const gxs = new Float32Array(N);
  const gys = new Float32Array(N);
  const grads = [];
  for (const f of frames) {
    const y = luma(f, w, h);
    const g = gradient(y, w, h);
    grads.push(g);
    for (let i = 0; i < N; i++) {
      sum[i] += y[i];
      sum2[i] += y[i] * y[i];
      gsum[i] += g[i];
    }
    // signed gradient (direction) — an overlay's edges point the same way in every frame
    for (let r = 1; r < h - 1; r++) for (let c = 1; c < w - 1; c++) {
      const i = r * w + c;
      gxs[i] += y[i + 1] - y[i - 1];
      gys[i] += y[i + w] - y[i - w];
    }
  }
  // Adaptive edge threshold: well above the median gradient of the footage.
  const sample = [];
  for (let i = 0; i < N; i += 97) sample.push(gsum[i] / n);
  sample.sort((a, b) => a - b);
  const gThr = Math.max(40, sample[Math.floor(sample.length * 0.5)] * 2.2);
  for (const g of grads) for (let i = 0; i < N; i++) if (g[i] > gThr) edge[i]++;
  const std = new Float32Array(N);
  let moving = 0;
  for (let i = 0; i < N; i++) {
    const m = sum[i] / n;
    std[i] = Math.sqrt(Math.max(0, sum2[i] / n - m * m));
    if (std[i] > 14) moving++;
  }
  if (moving / N < 0.08) return { boxes: [], reason: 'static' };
  const cand = new Uint8Array(N);
  const persist = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    persist[i] = edge[i] / n;
    // direction coherence: |mean gradient vector| relative to the mean central-difference magnitude
    const coh = Math.hypot(gxs[i], gys[i]) / n / Math.max(1, (gsum[i] / n) / 4);
    if (persist[i] >= 0.8 && std[i] < 12 && coh > 0.75) cand[i] = 1;
  }
  const grown = dilate(cand, w, h, Math.max(3, Math.round(w / 120)));
  const comps = components(grown, w, h, persist);
  const boxes = [];
  for (const c of comps) {
    const bw = c.x1 - c.x0 + 1, bh = c.y1 - c.y0 + 1;
    if (c.area < Math.max(24, N * 0.00012)) continue;
    if (bw * bh > N * 0.12) continue; // too big to be an overlay
    if ((bw > w * 0.85 && bh < h * 0.06) || (bh > h * 0.85 && bw < w * 0.06)) continue; // letterbox / frame edges
    // Real edge pixels inside the box (not just the dilation).
    let core = 0;
    for (let y = c.y0; y <= c.y1; y++) for (let x = c.x0; x <= c.x1; x++) core += cand[y * w + x];
    if (core < 12) continue;
    const pad = Math.round(Math.max(bw, bh) * 0.08) + 3;
    const x = Math.max(0, c.x0 - pad), y = Math.max(0, c.y0 - pad);
    boxes.push({ x, y, w: Math.min(w, c.x1 + pad + 1) - x, h: Math.min(h, c.y1 + pad + 1) - y, score: c.sum / c.area });
  }
  // Merge boxes that touch (a logo next to its text).
  let merged = true;
  while (merged) {
    merged = false;
    for (let i = 0; i < boxes.length && !merged; i++) {
      for (let j = i + 1; j < boxes.length && !merged; j++) {
        const a = boxes[i], b = boxes[j], gap = 6;
        if (a.x - gap < b.x + b.w && b.x - gap < a.x + a.w && a.y - gap < b.y + b.h && b.y - gap < a.y + a.h) {
          const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
          if ((Math.max(a.x + a.w, b.x + b.w) - x) * (Math.max(a.y + a.h, b.y + b.h) - y) > N * 0.12) continue;
          boxes[i] = { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y, score: Math.max(a.score, b.score) };
          boxes.splice(j, 1);
          merged = true;
        }
      }
    }
  }
  for (let i = boxes.length - 1; i >= 0; i--) if (boxes[i].w * boxes[i].h > N * 0.12) boxes.splice(i, 1);
  boxes.sort((a, b) => b.score * Math.sqrt(b.w * b.h) - a.score * Math.sqrt(a.w * a.h));
  return { boxes: boxes.slice(0, 6), reason: boxes.length ? null : 'none' };
}

/** Mean-removed, normalised patch of a gradient map (for NCC). */
export function patchOf(g, w, x, y, pw, ph) {
  const p = new Float32Array(pw * ph);
  let m = 0;
  for (let r = 0; r < ph; r++) for (let c = 0; c < pw; c++) m += p[r * pw + c] = g[(y + r) * w + x + c];
  m /= p.length;
  let s = 0;
  for (let i = 0; i < p.length; i++) {
    p[i] -= m;
    s += p[i] * p[i];
  }
  s = Math.sqrt(s) || 1;
  for (let i = 0; i < p.length; i++) p[i] /= s;
  return p;
}

/** Normalised cross-correlation of template t (pw×ph) with g at (x,y). */
export function ncc(t, g, w, x, y, pw, ph, step = 1) {
  let m = 0, n = 0;
  for (let r = 0; r < ph; r += step) for (let c = 0; c < pw; c += step) (m += g[(y + r) * w + x + c]), n++;
  m /= n;
  let num = 0, den = 0;
  for (let r = 0; r < ph; r += step) {
    for (let c = 0; c < pw; c += step) {
      const v = g[(y + r) * w + x + c] - m;
      num += v * t[r * pw + c];
      den += v * v;
    }
  }
  return den > 0 ? (num / Math.sqrt(den)) * Math.sqrt(step * step) : 0;
}

/**
 * One tracking step: best NCC position of template t around (px,py) within ±R in gradient map g.
 * → { x, y, score }
 */
export function trackStep(t, g, w, h, pw, ph, px, py, R) {
  // Every position near the prediction (a thin overlay gives a narrow correlation peak that a
  // 2-px grid can step over); the wide window only when nothing nearby matches well.
  const scan = (r, cx, cy, best) => {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const x = cx + dx, y = cy + dy;
        if (x < 0 || y < 0 || x + pw > w || y + ph > h) continue;
        const s = ncc(t, g, w, x, y, pw, ph, 1);
        if (s > best.score) best = { x, y, score: s };
      }
    }
    return best;
  };
  let best = scan(Math.min(R, 10), px, py, { x: px, y: py, score: -2 });
  if (best.score < 0.6 && R > 10) {
    let wide = { x: px, y: py, score: -2 };
    for (let dy = -R; dy <= R; dy += 2) {
      for (let dx = -R; dx <= R; dx += 2) {
        if (Math.abs(dx) <= 10 && Math.abs(dy) <= 10) continue;
        const x = px + dx, y = py + dy;
        if (x < 0 || y < 0 || x + pw > w || y + ph > h) continue;
        const s = ncc(t, g, w, x, y, pw, ph, 1);
        if (s > wide.score) wide = { x, y, score: s };
      }
    }
    wide = scan(1, wide.x, wide.y, wide);
    if (wide.score > best.score + 0.05) best = wide;
  }
  return best;
}
