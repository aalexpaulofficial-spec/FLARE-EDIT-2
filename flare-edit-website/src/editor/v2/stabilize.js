/**
 * FLARE EDIT V2 — Video Stabilization (on device, no AI).
 *
 * Analysis: the clip is sampled at 10–15 fps, each frame shrunk to 160 px wide greyscale, and the
 * global camera motion between frames is found by block matching (median of 24 blocks → robust to
 * people moving in the shot). The summed motion is the camera path.
 * Render: the path is smoothed (Smoothness = window length); the difference between the real and the
 * smooth path is shifted back, with a small zoom so the edges never show.
 */
import { mediaFiles } from '../engine/media.js';

const AW = 160;
const SEARCH = 10;
const BS = 16;

function grey(ctx, w, h) {
  const d = ctx.getImageData(0, 0, w, h).data;
  const g = new Float32Array(w * h);
  for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = d[j] * 0.299 + d[j + 1] * 0.587 + d[j + 2] * 0.114;
  return g;
}

/** Global shift (dx, dy in px) that moves frame a onto frame b. */
function motion(a, b, w, h) {
  const xs = [];
  const ys = [];
  const cols = 6;
  const rows = 4;
  for (let r = 0; r < rows; r++)
    for (let q = 0; q < cols; q++) {
      const bx = Math.round(SEARCH + ((w - 2 * SEARCH - BS) * (q + 0.5)) / cols);
      const by = Math.round(SEARCH + ((h - 2 * SEARCH - BS) * (r + 0.5)) / rows);
      // skip flat blocks (sky, walls): no texture → no reliable match
      let mean = 0;
      for (let y = 0; y < BS; y++) for (let x = 0; x < BS; x++) mean += a[(by + y) * w + bx + x];
      mean /= BS * BS;
      let varc = 0;
      for (let y = 0; y < BS; y += 2) for (let x = 0; x < BS; x += 2) varc += Math.abs(a[(by + y) * w + bx + x] - mean);
      if (varc / 64 < 4) continue;
      let best = Infinity;
      let bdx = 0;
      let bdy = 0;
      for (let dy = -SEARCH; dy <= SEARCH; dy++)
        for (let dx = -SEARCH; dx <= SEARCH; dx++) {
          let s = 0;
          for (let y = 0; y < BS && s < best; y += 2) {
            const ra = (by + y) * w + bx;
            const rb = (by + y + dy) * w + bx + dx;
            for (let x = 0; x < BS; x += 2) s += Math.abs(a[ra + x] - b[rb + x]);
          }
          if (s < best) (best = s), (bdx = dx), (bdy = dy);
        }
      xs.push(bdx);
      ys.push(bdy);
    }
  if (xs.length < 3) return [0, 0];
  const med = (v) => v.sort((p, q) => p - q)[v.length >> 1];
  return [med(xs), med(ys)];
}

/**
 * Camera path of a video between source times [t0, t1].
 * Returns { fps, t0, pts: [[x, y], …] } with x, y as fractions of the frame size.
 */
export async function analyseShake(media, t0, t1, onProgress = () => {}) {
  const file = mediaFiles.get(media.id);
  const v = document.createElement('video');
  v.muted = true;
  v.preload = 'auto';
  v.playsInline = true;
  v.src = file ? URL.createObjectURL(file) : media.url;
  await new Promise((res, rej) => {
    v.onloadeddata = res;
    v.onerror = () => rej(new Error('Could not read the video.'));
  });
  const len = Math.max(0.1, t1 - t0);
  if (len > 300) throw new Error('Stabilize clips up to 5 minutes long — split longer clips first.');
  const fps = len > 90 ? 8 : len > 30 ? 10 : 15;
  const w = AW;
  const h = Math.max(48, Math.round((AW * v.videoHeight) / v.videoWidth) || 90);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  const n = Math.max(2, Math.ceil(len * fps) + 1);
  const pts = [[0, 0]];
  let prev = null;
  let x = 0;
  let y = 0;
  for (let i = 0; i < n; i++) {
    const t = Math.min(t0 + i / fps, (v.duration || t1) - 0.02);
    v.currentTime = t;
    await new Promise((res) => (v.onseeked = res));
    ctx.drawImage(v, 0, 0, w, h);
    const g = grey(ctx, w, h);
    if (prev) {
      const [dx, dy] = motion(prev, g, w, h);
      x += dx / w;
      y += dy / h;
      pts.push([+x.toFixed(5), +y.toFixed(5)]);
    }
    prev = g;
    if (i % 3 === 0) onProgress(i / n);
  }
  if (file) URL.revokeObjectURL(v.src);
  return { fps, t0, pts };
}

/* ------------------------------------------------------------------ */
/* Render-time correction                                              */
/* ------------------------------------------------------------------ */
const cache = new Map(); // key -> { corr: [[dx,dy]], zoom }
function corrections(stab) {
  const key = `${stab.t0}:${stab.fps}:${stab.pts.length}:${stab.strength}:${stab.pts[stab.pts.length - 1]}`;
  let hit = cache.get(key);
  if (hit) return hit;
  const pts = stab.pts;
  const n = pts.length;
  // Smoothness 0…100 → moving-average window of 0.2 … 3 s of the camera path
  const win = Math.max(1, Math.round(((0.2 + (stab.strength / 100) * 2.8) * stab.fps) / 2));
  const corr = [];
  let maxX = 0;
  let maxY = 0;
  for (let i = 0; i < n; i++) {
    let sx = 0;
    let sy = 0;
    let k = 0;
    for (let j = Math.max(0, i - win); j <= Math.min(n - 1, i + win); j++) (sx += pts[j][0]), (sy += pts[j][1]), k++;
    const dx = sx / k - pts[i][0];
    const dy = sy / k - pts[i][1];
    corr.push([dx, dy]);
    maxX = Math.max(maxX, Math.abs(dx));
    maxY = Math.max(maxY, Math.abs(dy));
  }
  // zoom just enough to hide the moving edges (capped at 25 %)
  const zoom = Math.min(1.25, 1 + 2 * Math.max(maxX, maxY) + 0.01);
  hit = { corr, zoom };
  if (cache.size > 40) cache.clear();
  cache.set(key, hit);
  return hit;
}

/** { dx, dy (fractions of the frame), zoom } for a clip at source time srcT, or null. */
export function stabAt(clip, srcT) {
  const s = clip.stab;
  if (!s?.on || !s.pts?.length) return null;
  const { corr, zoom } = corrections(s);
  const f = (srcT - s.t0) * s.fps;
  const i = Math.max(0, Math.min(corr.length - 1, Math.floor(f)));
  const j = Math.min(corr.length - 1, i + 1);
  const k = Math.max(0, Math.min(1, f - i));
  return { dx: corr[i][0] * (1 - k) + corr[j][0] * k, dy: corr[i][1] * (1 - k) + corr[j][1] * k, zoom };
}
