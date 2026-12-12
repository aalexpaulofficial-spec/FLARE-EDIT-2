/*
 * FLARE CLEAN 1.0 — the watermark / overlay removal worker. Everything runs on this device.
 *
 * Messages in:  { id, type: 'probe' | 'detect' | 'track' | 'bench' | 'process' | 'cancel', ... }
 * Messages out: { id, type: 'result' | 'error' | 'progress', ... }
 *
 * process pipeline (real stages, real counts):
 *   1 Analyzing video                → probe tracks, frame count, codecs, memory budget
 *   2 Detecting selected regions     → per-frame masks (static boxes, tracked boxes, brush)
 *   3 Reconstructing frames          → decode every frame, propagate from neighbours, network fill
 *   4 Optimizing temporal consistency → forward/backward smoothing of network-filled pixels
 *   5 Encoding video                 → re-encode the picture at the original size and frame rate,
 *                                      audio copied unchanged when the container allows it
 */
import { Input, ALL_FORMATS, BlobSource, CanvasSink, Conversion, Output, Mp4OutputFormat, BufferTarget, QUALITY_VERY_HIGH } from 'mediabunny';
import { detectOverlays, gradient, luma, patchOf, trackStep, dilate, components } from './vision.js';
import { FrameCrop, QUALITY, ringPointsBox, matchMotion, propagate } from './reconstruct.js';
import { loadModel, inpaint, modelCached, MODEL_FILES, setModelBase } from './model.js';

let cancelled = false;
let activeConversion = null;
class Cancelled extends Error {}
const checkCancel = () => {
  if (cancelled) throw new Cancelled('Processing was cancelled.');
};
const post = (msg, transfer) => self.postMessage(msg, transfer || []);

self.onmessage = async (e) => {
  const msg = e.data;
  if (msg.type === 'cancel') {
    cancelled = true;
    activeConversion?.cancel?.().catch?.(() => {});
    return;
  }
  cancelled = false;
  setModelBase(msg.modelBase);
  const progress = (p) => post({ id: msg.id, type: 'progress', ...p });
  try {
    let result;
    if (msg.type === 'probe') result = await probe(msg.file);
    else if (msg.type === 'detect') result = await detect(msg.file, progress);
    else if (msg.type === 'track') result = await track(msg.file, msg.box, msg.at, progress);
    else if (msg.type === 'bench') result = await bench(msg.quality, progress);
    else if (msg.type === 'cached') result = { cached: await modelCached(msg.model) };
    else if (msg.type === 'process') result = await processVideo(msg, progress);
    else throw new Error(`Unknown request ${msg.type}`);
    post({ id: msg.id, type: 'result', result }, result?.transfer || []);
  } catch (err) {
    post({ id: msg.id, type: 'error', cancelled: err instanceof Cancelled || cancelled, message: friendly(err) });
  }
};

function friendly(err) {
  const m = String(err?.message || err);
  if (/memory|allocation|OOM|out of memory/i.test(m)) return 'This device ran out of memory. Try Fast quality, a shorter video, or a smaller selection.';
  if (/unsupported|not supported|No decoder|codec/i.test(m) && !/FLARE/.test(m)) return `This video’s format or codec can’t be decoded here (${m}). Convert it to MP4 (H.264) and try again.`;
  return m;
}

async function openInput(file) {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  let video;
  try {
    video = await input.getPrimaryVideoTrack();
  } catch (e) {
    throw new Error('This file could not be read. It may be corrupted, or its format isn’t supported (MP4, MOV, WebM and MKV are).');
  }
  if (!video) throw new Error('No video track was found in this file.');
  if (!(await video.canDecode())) throw new Error(`This video’s codec (${video.codec || 'unknown'}) can’t be decoded by this browser. Convert it to MP4 (H.264) and try again.`);
  return { input, video };
}

async function probe(file) {
  const { input, video } = await openInput(file);
  const duration = await input.computeDuration();
  const stats = await video.computePacketStats(120);
  const audio = await input.getPrimaryAudioTrack().catch(() => null);
  const format = await input.getFormat();
  return {
    width: video.displayWidth,
    height: video.displayHeight,
    duration,
    fps: Math.round((stats.averagePacketRate || 30) * 100) / 100,
    codec: video.codec,
    audio: audio ? { codec: audio.codec, channels: audio.numberOfChannels, sampleRate: audio.sampleRate } : null,
    container: format?.name || '',
    gpu: 'gpu' in navigator,
    cores: navigator.hardwareConcurrency || 2,
    memoryGB: navigator.deviceMemory || null,
  };
}

/* ------------------------------------------------------------------ */
/* Auto detect                                                         */
/* ------------------------------------------------------------------ */
async function detect(file, progress) {
  const { input, video } = await openInput(file);
  const duration = await input.computeDuration();
  const W = video.displayWidth, H = video.displayHeight;
  const aw = Math.min(640, W), ah = Math.round((H * aw) / W);
  const sink = new CanvasSink(video, { width: aw, height: ah, fit: 'fill', poolSize: 0 });
  const n = Math.max(8, Math.min(48, Math.round(duration * 4)));
  const times = Array.from({ length: n }, (_, i) => ((i + 0.5) / n) * duration);
  const frames = [];
  let k = 0;
  for await (const wc of sink.canvasesAtTimestamps(times)) {
    checkCancel();
    if (wc) frames.push(wc.canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, aw, ah).data);
    progress({ stage: 'detect', pct: (++k / n) * 0.9 });
  }
  if (frames.length < 6) throw new Error('This video is too short to detect overlays automatically. Select the watermark manually.');
  const { boxes, reason } = detectOverlays(frames, aw, ah);
  const s = W / aw;
  return {
    boxes: boxes.map((b) => ({ x: Math.round(b.x * s), y: Math.round(b.y * s), w: Math.round(b.w * s), h: Math.round(b.h * s), score: Math.round(b.score * 100) / 100 })),
    reason,
    samples: frames.length,
  };
}

/* ------------------------------------------------------------------ */
/* Moving overlay tracking                                             */
/* ------------------------------------------------------------------ */
async function track(file, box, at, progress) {
  const { video } = await openInput(file);
  const W = video.displayWidth, H = video.displayHeight;
  const aw = Math.min(480, W), ah = Math.round((H * aw) / W), s = aw / W;
  const sink = new CanvasSink(video, { width: aw, height: ah, fit: 'fill', poolSize: 1 });
  const stats = await video.computePacketStats(120);
  const total = stats.packetCount || 1;
  // Decode every frame once at analysis size, keeping the gradient maps (small) for both directions.
  const grads = [];
  const times = [];
  for await (const wc of sink.canvases()) {
    checkCancel();
    const d = wc.canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, aw, ah).data;
    // Brightness, not edges: tested on a moving caption over a moving scene, brightness tracked
    // every frame (≈5 px error) while edge maps drifted onto the background.
    grads.push(luma(d, aw, ah));
    times.push(wc.timestamp);
    progress({ stage: 'track', pct: Math.min(0.6, (grads.length / total) * 0.6) });
  }
  if (!grads.length) throw new Error('No frames could be decoded for tracking.');
  let start = 0;
  for (let i = 0; i < times.length; i++) if (Math.abs(times[i] - at) < Math.abs(times[start] - at)) start = i;
  const pw = Math.max(8, Math.round(box.w * s)), ph = Math.max(8, Math.round(box.h * s));
  const x0 = Math.max(0, Math.min(aw - pw, Math.round(box.x * s))), y0 = Math.max(0, Math.min(ah - ph, Math.round(box.y * s)));
  const R = Math.round(Math.max(pw, ph) * 0.35) + 10;
  const out = new Array(grads.length);
  out[start] = { t: times[start], x: x0, y: y0, c: 1 };
  const base = patchOf(grads[start], aw, x0, y0, pw, ph);
  let steps = 0;
  for (const dir of [1, -1]) {
    let tpl = base.slice();
    let px = x0, py = y0, vx = 0, vy = 0;
    for (let i = start + dir; i >= 0 && i < grads.length; i += dir) {
      checkCancel();
      const r = trackStep(tpl, grads[i], aw, ah, pw, ph, Math.round(px + vx), Math.round(py + vy), R);
      out[i] = { t: times[i], x: r.x, y: r.y, c: Math.round(r.score * 100) / 100 };
      if (r.score > 0.45) {
        vx = 0.6 * vx + 0.4 * (r.x - px);
        vy = 0.6 * vy + 0.4 * (r.y - py);
        px = r.x;
        py = r.y;
        // Slowly adapt the template, anchored to the user's frame so it can't drift away.
        const cur = patchOf(grads[i], aw, r.x, r.y, pw, ph);
        for (let k = 0; k < tpl.length; k++) tpl[k] = 0.85 * tpl[k] + 0.1 * cur[k] + 0.05 * base[k];
      }
      progress({ stage: 'track', pct: 0.6 + (++steps / grads.length) * 0.4 });
    }
  }
  const inv = 1 / s;
  const path = out.map((p) => ({ t: p.t, x: Math.round(p.x * inv), y: Math.round(p.y * inv), w: box.w, h: box.h, c: p.c }));
  const weak = path.filter((p) => p.c < 0.45).length;
  return { path, weak, frames: path.length };
}

/* ------------------------------------------------------------------ */
/* Device benchmark → realistic estimates                              */
/* ------------------------------------------------------------------ */
async function bench(quality, progress) {
  const q = QUALITY[quality] || QUALITY.balanced;
  const cached = await modelCached(q.model);
  const t0 = performance.now();
  const m = await loadModel(q.model, (p) => progress({ stage: 'model', pct: p }));
  const loadMs = performance.now() - t0;
  const side = q.model === 'ultra' ? 512 : 320;
  const rgba = new Uint8ClampedArray(side * side * 4);
  for (let i = 0; i < rgba.length; i += 4) (rgba[i] = (i * 7) & 255), (rgba[i + 1] = (i * 3) & 255), (rgba[i + 2] = 128), (rgba[i + 3] = 255);
  const hole = new Uint8Array(side * side);
  for (let y = side / 3; y < (side * 2) / 3; y++) for (let x = side / 4; x < (side * 3) / 4; x++) hole[y * side + x] = 1;
  await inpaint(m, rgba, side, side, hole, q.maxModelSide); // warm-up (shader compile)
  const t1 = performance.now();
  await inpaint(m, rgba, side, side, hole, q.maxModelSide);
  const inferMs = performance.now() - t1;
  return { device: m.device, inferMs: Math.round(inferMs), loadMs: Math.round(loadMs), downloaded: !cached, bytes: MODEL_FILES[q.model].bytes };
}

/* ------------------------------------------------------------------ */
/* Masks                                                               */
/* ------------------------------------------------------------------ */
/**
 * Region list → function giving frame i's removal mask in absolute coords as a set of rects +
 * the static brush mask. Tracked regions follow their path (nearest frame time).
 */
function maskBuilder(regions, brush, W, H) {
  const pathAt = (path, t) => {
    let lo = 0, hi = path.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (path[mid].t < t) lo = mid + 1;
      else hi = mid;
    }
    const a = path[Math.max(0, lo - 1)], b = path[lo];
    return Math.abs(a.t - t) < Math.abs(b.t - t) ? a : b;
  };
  return (t) => {
    const rects = [];
    for (const r of regions) {
      const p = r.path?.length ? pathAt(r.path, t) : r;
      const x = Math.max(0, Math.round(p.x)), y = Math.max(0, Math.round(p.y));
      const w = Math.min(W - x, Math.round(r.w)), h = Math.min(H - y, Math.round(r.h));
      if (w > 1 && h > 1) rects.push({ x, y, w, h });
    }
    return { rects, brush };
  };
}

/** Bounding box of a mask spec (rects + brush bbox). */
function maskBox(spec) {
  let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1;
  for (const r of spec.rects) (x0 = Math.min(x0, r.x)), (y0 = Math.min(y0, r.y)), (x1 = Math.max(x1, r.x + r.w)), (y1 = Math.max(y1, r.y + r.h));
  if (spec.brush?.box) {
    const b = spec.brush.box;
    (x0 = Math.min(x0, b.x)), (y0 = Math.min(y0, b.y)), (x1 = Math.max(x1, b.x + b.w)), (y1 = Math.max(y1, b.y + b.h));
  }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** Rasterise a mask spec into a crop (1 = remove; feather band = 2). */
function rasterMask(spec, cx, cy, cw, ch, feather) {
  const m = new Uint8Array(cw * ch);
  for (const r of spec.rects) {
    for (let y = Math.max(r.y, cy); y < Math.min(r.y + r.h, cy + ch); y++) for (let x = Math.max(r.x, cx); x < Math.min(r.x + r.w, cx + cw); x++) m[(y - cy) * cw + x - cx] = 1;
  }
  const b = spec.brush;
  if (b) {
    const { data, w: bw, h: bh, scale } = b; // brush mask at 1/scale of the frame
    for (let y = 0; y < ch; y++) {
      const by = Math.floor((y + cy) / scale);
      if (by < 0 || by >= bh) continue;
      for (let x = 0; x < cw; x++) {
        const bx = Math.floor((x + cx) / scale);
        if (bx >= 0 && bx < bw && data[by * bw + bx]) m[y * cw + x] = 1;
      }
    }
  }
  if (feather > 0) {
    const grown = dilate(m, cw, ch, feather);
    for (let i = 0; i < m.length; i++) if (grown[i] && !m[i]) m[i] = 2;
  }
  return m;
}

/* ------------------------------------------------------------------ */
/* Full processing                                                     */
/* ------------------------------------------------------------------ */
const bboxOf = (mask, w, h, test = (v) => v) => {
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let i = 0; i < mask.length; i++) {
    if (!test(mask[i])) continue;
    const x = i % w, y = (i / w) | 0;
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
  return x1 < 0 ? null : { x0, y0, x1, y1 };
};

/** Split a box into tiles of about `size` px (each followed with its own local motion). */
function tilesOf(b, size) {
  const nx = Math.max(1, Math.round((b.x1 - b.x0 + 1) / size)), ny = Math.max(1, Math.round((b.y1 - b.y0 + 1) / size));
  const out = [];
  for (let ty = 0; ty < ny; ty++) {
    for (let tx = 0; tx < nx; tx++) {
      const x0 = b.x0 + Math.floor(((b.x1 - b.x0 + 1) * tx) / nx), x1 = b.x0 + Math.floor(((b.x1 - b.x0 + 1) * (tx + 1)) / nx) - 1;
      const y0 = b.y0 + Math.floor(((b.y1 - b.y0 + 1) * ty) / ny), y1 = b.y0 + Math.floor(((b.y1 - b.y0 + 1) * (ty + 1)) / ny) - 1;
      out.push({ x0, y0, x1, y1 });
    }
  }
  return out;
}

async function processVideo(msg, progress) {
  const { file, regions = [], quality = 'balanced' } = msg;
  const q = QUALITY[quality] || QUALITY.balanced;
  const started = performance.now();
  const stage = (n, extra = {}) => progress({ stage: n, ...extra });

  // 1 · Analyzing video
  stage(1, { pct: 0, label: 'Analyzing video' });
  const { input, video } = await openInput(file);
  const W = video.displayWidth, H = video.displayHeight;
  const duration = await input.computeDuration();
  const stats = await video.computePacketStats();
  const totalFrames = stats.packetCount || Math.round(duration * 30);

  // Selection → independent groups: every box, and every separate brush stroke area.
  const groups = [];
  for (const r of regions) groups.push({ spec: maskBuilder([r], null, W, H) });
  if (msg.brush?.data) {
    const bw = msg.brush.w, bh = msg.brush.h, scale = msg.brush.scale;
    const data = new Uint8Array(msg.brush.data);
    const grown = dilate(data, bw, bh, Math.max(2, Math.round(24 / scale)));
    for (const c of components(grown, bw, bh)) {
      const sub = new Uint8Array(bw * bh);
      for (let y = c.y0; y <= c.y1; y++) for (let x = c.x0; x <= c.x1; x++) if (data[y * bw + x] && grown[y * bw + x]) sub[y * bw + x] = 1;
      const box = { x: c.x0 * scale, y: c.y0 * scale, w: (c.x1 - c.x0 + 1) * scale, h: (c.y1 - c.y0 + 1) * scale };
      const brush = { data: sub, w: bw, h: bh, scale, box };
      groups.push({ spec: () => ({ rects: [], brush }) });
    }
  }
  if (!groups.length) throw new Error('Select the watermark first — Auto detect, a box, or the brush.');
  stage(1, { pct: 1, label: 'Analyzing video', totalFrames });

  // 2 · Detecting selected regions (per-group geometry + memory budget), network ready
  stage(2, { pct: 0, label: 'Detecting selected regions', totalFrames });
  const feather = Math.max(1, Math.round(Math.min(W, H) / 540));
  let budget = 0;
  for (const g of groups) {
    const sb = maskBox(g.spec(duration / 2));
    if (!sb) throw new Error('The selection is empty.');
    g.ringPx = Math.round(Math.max(20, Math.min(120, Math.min(sb.w, sb.h) * 0.6 + 12)));
    g.tile = Math.max(64, Math.round(g.ringPx * 2.2));
    g.margin = g.ringPx + q.search + feather + 4;
    // Network context box: generous context and no extreme aspect ratio (a long thin strip makes
    // the network hallucinate streaks; tested), so frames keep enough surroundings to fill it.
    const ctxN = Math.max(32, Math.round(Math.max(sb.w, sb.h) * 0.35));
    let nbw = sb.w + 2 * ctxN, nbh = sb.h + 2 * ctxN;
    nbh = Math.max(nbh, nbw / 1.6);
    nbw = Math.max(nbw, nbh / 1.6);
    g.net = { w: Math.round(Math.min(W, nbw)), h: Math.round(Math.min(H, nbh)) };
    g.mx = Math.max(g.margin, g.net.w - sb.w);
    g.my = Math.max(g.margin, g.net.h - sb.h);
    g.win = [];
    g.results = [];
    g.lastModel = null;
    g.sinceModel = 1e9;
    const cropBytes = Math.min(W, sb.w + 2 * g.mx) * Math.min(H, sb.h + 2 * g.my) * 4;
    const patchBytes = (sb.w + 2 * feather + 2) * (sb.h + 2 * feather + 2) * 4;
    budget += (2 * q.window + 3) * cropBytes * 1.4 + totalFrames * patchBytes * 1.2;
  }
  if (budget > 1.6e9) throw new Error(`This selection on a ${W}×${H} video of ${Math.round(duration)} s needs about ${(budget / 1e9).toFixed(1)} GB of memory — more than is safe here. Use smaller selections, a shorter video, or Fast quality.`);
  const m = await loadModel(q.model, (p) => stage(2, { pct: p * 0.95, label: 'Loading the FLARE CLEAN network', totalFrames }));
  stage(2, { pct: 1, label: 'Detecting selected regions', totalFrames, device: m.device });

  // 3 · Reconstructing frames
  const sink = new CanvasSink(video, { poolSize: 2 });
  let decoded = 0, finalised = 0, modelRuns = 0, propagatedPx = 0, modelPx = 0, holePx = 0, inferMs = 0;
  const allTimes = [];
  const t3 = performance.now();
  // Scene cuts: nothing may be borrowed across a cut (propagation, network reuse, smoothing).
  const sig = new OffscreenCanvas(64, 36);
  const sigCtx = sig.getContext('2d', { willReadFrequently: true });
  let prevSig = null, segment = 0, cuts = 0;
  const frameSegment = (canvas) => {
    sigCtx.drawImage(canvas, 0, 0, 64, 36);
    const d = sigCtx.getImageData(0, 0, 64, 36).data;
    const l = new Float32Array(64 * 36), hist = new Float32Array(16);
    for (let i = 0, k = 0; i < l.length; i++, k += 4) {
      l[i] = 0.299 * d[k] + 0.587 * d[k + 1] + 0.114 * d[k + 2];
      hist[Math.min(15, l[i] >> 4)]++;
    }
    if (prevSig) {
      let diff = 0, hd = 0;
      for (let i = 0; i < l.length; i++) diff += Math.abs(l[i] - prevSig.l[i]);
      for (let b = 0; b < 16; b++) hd += Math.abs(hist[b] - prevSig.hist[b]);
      diff /= l.length;
      hd /= 2 * l.length;
      if (diff > 30 || hd > 0.45 || (diff > 18 && hd > 0.25)) (segment++), cuts++;
    }
    prevSig = { l, hist };
    return segment;
  };

  // Motion of frame k to each neighbour, chained outward. With `base` (the whole region's links)
  // a tile searches only a little around the region's motion and keeps its own estimate only
  // when it fits clearly better — local motion can't run away from the global one.
  const neighbourLinks = (g, k, fi, ring, radius0, maxCost, base) => {
    const links = [];
    for (const dir of [-1, 1]) {
      let guess = { dx: 0, dy: 0 };
      for (let s = 1; s <= q.window; s++) {
        const fj = g.win[k + dir * s];
        if (!fj || fj.seg !== fi.seg) break;
        const ref = base?.get(fj);
        let mm;
        if (ref) {
          const local = matchMotion(fi, fj, ring, { dx: ref.dx, dy: ref.dy }, 3);
          const atRef = matchMotion(fi, fj, ring, { dx: ref.dx, dy: ref.dy }, 0);
          mm = local && atRef && local.cost < atRef.cost * 0.8 ? local : atRef;
          // Exposure gain from the whole region: per-tile gains made tiles visibly lighter/darker.
          if (mm) mm = { ...mm, gain: ref.gain };
        } else mm = matchMotion(fi, fj, ring, guess, s === 1 ? radius0 : 6);
        if (!mm || mm.cost > maxCost || mm.cover < 0.45) break;
        guess = { dx: mm.dx + Math.round(mm.dx / s), dy: mm.dy + Math.round(mm.dy / s) };
        links.push({ f: fj, m: mm, s });
      }
    }
    return links.sort((a, b) => a.s - b.s);
  };

  const finalise = async (g, k) => {
    const fi = g.win[k];
    if (!fi) {
      g.results.push(null);
      g.lastModel = null;
      return;
    }
    const hb = bboxOf(fi.mask, fi.w, fi.h);
    if (!hb) {
      g.results.push(null);
      return;
    }
    // Whole-region motion to the previous frame (reuse + temporal smoothing links).
    const ringAll = ringPointsBox(fi, hb, g.ringPx, 1500);
    const prevF = g.win[k - 1]?.seg === fi.seg ? g.win[k - 1] : null;
    const regionLinks = ringAll ? neighbourLinks(g, k, fi, ringAll, q.search, 16) : [];
    const base = new Map(regionLinks.map((l) => [l.f, l.m]));
    const prevLink = prevF ? base.get(prevF) || (ringAll ? matchMotion(fi, prevF, ringAll, { dx: 0, dy: 0 }, q.search) : null) : null;
    // Local motion per tile → propagation from neighbours.
    const out = new Uint8ClampedArray(fi.rgba);
    const filled = new Uint8Array(fi.mask.length);
    let fromNeighbours = 0;
    for (const t of tilesOf(hb, g.tile)) {
      const ring = ringPointsBox(fi, t, g.ringPx);
      if (!ring) continue;
      const links = neighbourLinks(g, k, fi, ring, q.search, 16, base);
      if (links.length) fromNeighbours += propagate(fi, links, q.candidates, t, out, filled);
    }
    let holes = 0, left = 0;
    const leftMask = new Uint8Array(fi.mask.length);
    for (let i = 0; i < fi.mask.length; i++) {
      if (!fi.mask[i]) continue;
      holes++;
      if (!filled[i]) (leftMask[i] = 1), left++;
    }
    const fromModel = new Uint8Array(fi.mask.length);
    if (left > 0) {
      const L = g.lastModel;
      const canReuse = L && L.index === fi.index - 1 && prevLink && prevLink.cost < 7 && g.sinceModel < q.reuse;
      let reused = false;
      if (canReuse) {
        reused = true;
        for (let i = 0; i < leftMask.length && reused; i++) {
          if (!leftMask[i]) continue;
          const ax = fi.x + (i % fi.w) + prevLink.dx - L.frame.x, ay = fi.y + ((i / fi.w) | 0) + prevLink.dy - L.frame.y;
          if (ax < 0 || ay < 0 || ax >= L.frame.w || ay >= L.frame.h || !L.model[ay * L.frame.w + ax]) {
            reused = false; // the previous network fill doesn't cover this pixel → compute anew
            break;
          }
          const j = ay * L.frame.w + ax;
          for (let c = 0; c < 3; c++) out[i * 4 + c] = L.fill[j * 4 + c] * prevLink.gain[c];
        }
      }
      if (reused) g.sinceModel++;
      else {
        // Network crop: the whole region + context, the same size every frame (a new input size
        // would make the GPU recompile its shaders).
        const bw = Math.min(fi.w, g.net.w), bh = Math.min(fi.h, g.net.h);
        const bx = Math.max(0, Math.min(fi.w - bw, Math.round((hb.x0 + hb.x1 - bw) / 2))), by = Math.max(0, Math.min(fi.h - bh, Math.round((hb.y0 + hb.y1 - bh) / 2)));
        const sub = new Uint8ClampedArray(bw * bh * 4), subHole = new Uint8Array(bw * bh);
        for (let y = 0; y < bh; y++) {
          sub.set(out.subarray(((y + by) * fi.w + bx) * 4, ((y + by) * fi.w + bx + bw) * 4), y * bw * 4);
          for (let x = 0; x < bw; x++) subHole[y * bw + x] = leftMask[(y + by) * fi.w + x + bx];
        }
        const ti = performance.now();
        const res = await inpaint(m, sub, bw, bh, subHole, q.maxModelSide);
        inferMs += performance.now() - ti;
        modelRuns++;
        for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
          const si = y * bw + x, di = (y + by) * fi.w + x + bx;
          if (subHole[si]) for (let c = 0; c < 3; c++) out[di * 4 + c] = res[si * 4 + c];
        }
        g.sinceModel = 0;
      }
      for (let i = 0; i < leftMask.length; i++) if (leftMask[i]) fromModel[i] = 1;
      g.lastModel = { index: fi.index, fill: out, model: fromModel, frame: fi };
    } else g.lastModel = null;
    propagatedPx += fromNeighbours;
    modelPx += left;
    holePx += holes;
    // Patch to composite: mask bbox incl. feather band.
    const pw = hb.x1 - hb.x0 + 1, ph = hb.y1 - hb.y0 + 1;
    const patch = new Uint8ClampedArray(pw * ph * 4);
    const pm = new Uint8Array(pw * ph);
    for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) {
      const si = (y + hb.y0) * fi.w + x + hb.x0, di = y * pw + x;
      const mv = fi.mask[si];
      if (!mv) continue;
      for (let c = 0; c < 3; c++) patch[di * 4 + c] = out[si * 4 + c];
      patch[di * 4 + 3] = mv === 2 ? 110 : 255;
      pm[di] = fromModel[si] ? 2 : 1;
    }
    g.results.push({ t: fi.t, x: fi.x + hb.x0, y: fi.y + hb.y0, w: pw, h: ph, rgba: patch, model: pm, seg: fi.seg, link: prevLink ? { dx: prevLink.dx, dy: prevLink.dy, cost: prevLink.cost } : null });
  };

  const report = () => {
    finalised++;
    const el = (performance.now() - t3) / 1000;
    const rate = finalised / Math.max(0.001, el);
    stage(3, { pct: finalised / totalFrames, label: 'Reconstructing frames', frames: finalised, totalFrames, eta: (totalFrames - finalised) / rate + totalFrames / 120, device: m.device, modelRuns });
  };

  for await (const wc of sink.canvases()) {
    checkCancel();
    const ctx2 = wc.canvas.getContext('2d', { willReadFrequently: true });
    const seg = frameSegment(wc.canvas);
    for (const g of groups) {
      const spec = g.spec(wc.timestamp);
      const bx = maskBox(spec);
      let fc = null;
      if (bx) {
        const cx = Math.max(0, bx.x - g.mx), cy = Math.max(0, bx.y - g.my);
        const cw = Math.min(W, bx.x + bx.w + g.mx) - cx, ch = Math.min(H, bx.y + bx.h + g.my) - cy;
        if (cw > 2 && ch > 2) {
          fc = new FrameCrop(decoded, wc.timestamp, cx, cy, cw, ch, ctx2.getImageData(cx, cy, cw, ch).data, rasterMask(spec, cx, cy, cw, ch, feather));
          fc.seg = seg;
        }
      }
      g.win.push(fc);
    }
    allTimes.push(wc.timestamp);
    decoded++;
    const centre = decoded - 1 - q.window;
    if (centre >= 0) {
      for (const g of groups) {
        await finalise(g, centre);
        if (centre - q.window >= 0) g.win[centre - q.window] = undefined;
      }
      report();
    }
  }
  for (let k = Math.max(0, decoded - q.window); k < decoded; k++) {
    checkCancel();
    for (const g of groups) await finalise(g, k);
    report();
  }
  if (!decoded) throw new Error('No frames could be decoded from this video.');
  const frameTimes = allTimes;

  // 4 · Optimizing temporal consistency — smooth network-filled pixels along the motion links.
  const t4 = performance.now();
  let smoothed = 0;
  const steps = groups.length * 2 * decoded;
  let done = 0;
  // Non-recursive: every frame is blended with its two neighbours' *unsmoothed* fills (moved by
  // the measured motion), so a small motion error can't be dragged along into a streak.
  for (const g of groups) {
    const R = g.results;
    const orig = R.map((r) => (r ? r.rgba.slice() : null));
    for (let n = 0; n < R.length; n++) {
      checkCancel();
      done += 2;
      const cur = R[n];
      if (!cur) continue;
      // Neighbour → offset mapping cur pixel p to neighbour pixel p + d.
      const nb = [];
      const prev = R[n - 1], next = R[n + 1];
      if (prev && cur.link && cur.link.cost <= 6 && prev.seg === cur.seg) nb.push({ r: prev, o: orig[n - 1], dx: cur.link.dx, dy: cur.link.dy });
      if (next && next.link && next.link.cost <= 6 && next.seg === cur.seg) nb.push({ r: next, o: orig[n + 1], dx: -next.link.dx, dy: -next.link.dy });
      if (!nb.length) continue;
      const src = orig[n];
      for (let y = 0; y < cur.h; y++) {
        for (let x = 0; x < cur.w; x++) {
          const i = y * cur.w + x;
          const kind = cur.model[i];
          if (!kind) continue;
          const wSelf = kind === 2 ? q.alpha : 0.8;
          let acc0 = src[i * 4] * wSelf, acc1 = src[i * 4 + 1] * wSelf, acc2 = src[i * 4 + 2] * wSelf, wt = wSelf;
          for (const b of nb) {
            const px = cur.x + x + b.dx - b.r.x, py = cur.y + y + b.dy - b.r.y;
            if (px < 0 || py < 0 || px >= b.r.w || py >= b.r.h) continue;
            const j = py * b.r.w + px;
            if (!b.r.model[j]) continue;
            const w = (1 - wSelf) / 2;
            acc0 += b.o[j * 4] * w;
            acc1 += b.o[j * 4 + 1] * w;
            acc2 += b.o[j * 4 + 2] * w;
            wt += w;
          }
          if (wt === wSelf) continue;
          cur.rgba[i * 4] = acc0 / wt;
          cur.rgba[i * 4 + 1] = acc1 / wt;
          cur.rgba[i * 4 + 2] = acc2 / wt;
          smoothed++;
        }
      }
      if (n % 15 === 0) stage(4, { pct: done / steps, label: 'Optimizing temporal consistency', frames: n, totalFrames: decoded, device: m.device });
    }
  }
  stage(4, { pct: 1, label: 'Optimizing temporal consistency', frames: decoded, totalFrames: decoded, device: m.device });
  const smoothMs = performance.now() - t4;

  // 5 · Encoding video — original size / frame rate; audio copied when possible.
  const target = new BufferTarget();
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target });
  const canvas = new OffscreenCanvas(W, H);
  const ctx = canvas.getContext('2d');
  const scratch = new OffscreenCanvas(8, 8);
  const sctx = scratch.getContext('2d');
  let encoded = 0;
  const near = (t) => {
    let lo = 0, hi = frameTimes.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (frameTimes[mid] < t - 1e-6) lo = mid + 1;
      else hi = mid;
    }
    if (lo > 0 && Math.abs(frameTimes[lo - 1] - t) < Math.abs(frameTimes[lo] - t)) lo--;
    return lo;
  };
  const t5 = performance.now();
  const conversion = await Conversion.init({
    input,
    output,
    video: {
      allowTransformationMetadata: false,
      forceTranscode: true,
      bitrate: QUALITY_VERY_HIGH,
      processedWidth: W,
      processedHeight: H,
      process: (s) => {
        checkCancel();
        ctx.clearRect(0, 0, W, H);
        s.draw(ctx, 0, 0, W, H);
        const idx = near(s.timestamp);
        for (const g of groups) {
          const r = g.results[idx];
          if (!r) continue;
          if (scratch.width !== r.w || scratch.height !== r.h) (scratch.width = r.w), (scratch.height = r.h);
          sctx.putImageData(new ImageData(r.rgba, r.w, r.h), 0, 0);
          ctx.drawImage(scratch, r.x, r.y);
        }
        encoded++;
        if (encoded % 10 === 0) {
          const el = (performance.now() - t5) / 1000;
          stage(5, { pct: encoded / decoded, label: 'Encoding video', frames: encoded, totalFrames: decoded, eta: (decoded - encoded) / Math.max(0.1, encoded / el), device: m.device });
        }
        return canvas;
      },
    },
  });
  if (!conversion.isValid) {
    const why = conversion.discardedTracks.map((d) => `${d.track.type}: ${d.reason}`).join(', ');
    throw new Error(`The video could not be encoded on this device (${why}).`);
  }
  const audioCopied = conversion.utilizedTracks.some((t) => t.type === 'audio');
  const audioDiscarded = conversion.discardedTracks.filter((d) => d.track.type === 'audio').map((d) => d.reason);
  activeConversion = conversion;
  try {
    await conversion.execute();
  } finally {
    activeConversion = null;
  }
  checkCancel();
  const buf = target.buffer;
  if (!buf || buf.byteLength < 1000) throw new Error('Encoding failed — the output file is empty.');
  if (encoded < decoded * 0.98) throw new Error(`Encoding stopped early (${encoded} of ${decoded} frames). Nothing was saved.`);
  stage(6, { pct: 1, label: 'Completed', frames: encoded, totalFrames: decoded, device: m.device });
  const total = (performance.now() - started) / 1000;
  return {
    buffer: buf,
    transfer: [buf],
    stats: {
      width: W,
      height: H,
      frames: decoded,
      encodedFrames: encoded,
      duration,
      seconds: Math.round(total * 10) / 10,
      reconstructSeconds: Math.round((t4 - t3) / 100) / 10,
      smoothSeconds: Math.round(smoothMs / 100) / 10,
      encodeSeconds: Math.round((performance.now() - t5) / 100) / 10,
      fpsProcessed: Math.round((decoded / total) * 10) / 10,
      device: m.device,
      quality,
      regions: groups.length,
      sceneCuts: cuts,
      modelRuns,
      networkSeconds: Math.round(inferMs / 100) / 10,
      propagatedShare: holePx ? Math.round((propagatedPx / holePx) * 1000) / 10 : 0,
      modelShare: holePx ? Math.round((modelPx / holePx) * 1000) / 10 : 0,
      smoothedPixels: smoothed,
      audio: audioCopied ? 'kept' : audioDiscarded.length ? `dropped (${audioDiscarded.join(', ')})` : 'none',
      bytes: buf.byteLength,
    },
  };
}
