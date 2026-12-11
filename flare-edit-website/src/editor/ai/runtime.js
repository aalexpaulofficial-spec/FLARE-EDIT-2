/*
 * FLARE EDIT ULTRA — on-device AI.
 *  · Background removal  — MediaPipe selfie segmentation (WASM/GPU)
 *  · Smart reframe        — MediaPipe EfficientDet object tracking
 *  · Auto captions        — Whisper (Transformers.js) speech recognition
 *  · Scene detection      — colour-histogram shot-change analysis
 *  · Auto enhance         — exposure / contrast / colour balance analysis
 *  · AI generate          — prompt → procedural motion scene
 * Everything runs locally in the browser; models load on first use.
 */
import { aiHooks, engine } from '../engine/engine.js';
import { getProject, setUI, update, toast, makeClip, clipEnd, uid } from '../store.js';
import { mediaFiles, decodeAudio } from '../engine/media.js';
import { splitAt, addGenerated, setClip, titleTrackFor } from '../actions.js';
import { interpretPrompt } from '../library.js';
import { loadPipeline } from './hfEnv.js';
import { srcHooks, needsFaces, needsMask } from '../engine/srcfx.js';

const WASM = '/mediapipe/wasm';
const SEG_MODEL = '/mediapipe/models/selfie_segmenter.tflite';
const DET_MODEL = '/mediapipe/models/efficientdet_lite0.tflite';
const FACE_MODEL = '/mediapipe/models/blaze_face_short_range.tflite';
const MULTI_MODEL = '/mediapipe/models/selfie_multiclass_256x256.tflite';

const busy = (label, progress = null) => setUI({ busy: label ? { label, progress } : null });

let visionFs;
async function vision() {
  const mp = await import('@mediapipe/tasks-vision');
  visionFs ||= await mp.FilesetResolver.forVisionTasks(WASM);
  return { mp, fs: visionFs };
}

async function create(Kind, options) {
  const { mp, fs } = await vision();
  try {
    return await mp[Kind].createFromOptions(fs, { ...options, baseOptions: { ...options.baseOptions, delegate: 'GPU' } });
  } catch {
    return mp[Kind].createFromOptions(fs, { ...options, baseOptions: { ...options.baseOptions, delegate: 'CPU' } });
  }
}

let tsClock = 0;
const nextTs = () => (tsClock = Math.max(tsClock + 1, performance.now()));

/* ------------------------------------------------------------------ */
/* Background removal                                                 */
/* ------------------------------------------------------------------ */
let segmenter;
let segLoading;
const cutCache = new Map(); // clipId -> { key, canvas }

export async function loadSegmenter() {
  if (segmenter) return segmenter;
  segLoading ||= (async () => {
    busy('Loading background-removal model…');
    try {
      segmenter = await create('ImageSegmenter', {
        baseOptions: { modelAssetPath: SEG_MODEL },
        runningMode: 'VIDEO',
        outputCategoryMask: false,
        outputConfidenceMasks: true,
      });
      aiHooks.cutout = cutout;
      aiHooks.personMask = personMask;
      return segmenter;
    } finally {
      busy(null);
    }
  })();
  return segLoading;
}

function cutout(clip, src, frameKey) {
  if (!segmenter) return null;
  const key = frameKey ?? (src instanceof HTMLVideoElement ? src.currentTime : src.src || 'img');
  const hit = cutCache.get(clip.id);
  if (hit && hit.key === key) return hit.canvas;
  const sw = src.videoWidth || src.naturalWidth || src.width;
  const sh = src.videoHeight || src.naturalHeight || src.height;
  if (!sw || !sh) return null;
  let result;
  try {
    result = segmenter.segmentForVideo(src, nextTs());
  } catch (e) {
    console.warn('segmentation failed', e);
    return null;
  }
  const mask = result.confidenceMasks?.[0];
  if (!mask) return null;
  const mw = mask.width;
  const mh = mask.height;
  const data = mask.getAsFloat32Array();
  const entry = hit || { canvas: document.createElement('canvas'), mask: document.createElement('canvas') };
  entry.mask.width = mw;
  entry.mask.height = mh;
  const mctx = entry.mask.getContext('2d');
  const img = mctx.createImageData(mw, mh);
  for (let i = 0; i < data.length; i++) {
    const a = Math.min(1, Math.max(0, (data[i] - 0.25) / 0.5));
    img.data[i * 4 + 3] = a * 255;
  }
  mctx.putImageData(img, 0, 0);
  result.close?.();
  const c = entry.canvas;
  c.width = sw;
  c.height = sh;
  const ctx = c.getContext('2d');
  ctx.globalCompositeOperation = 'source-over';
  ctx.clearRect(0, 0, sw, sh);
  ctx.drawImage(src, 0, 0, sw, sh);
  ctx.globalCompositeOperation = 'destination-in';
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(entry.mask, 0, 0, sw, sh);
  ctx.globalCompositeOperation = 'source-over';
  entry.key = key;
  cutCache.set(clip.id, entry);
  return c;
}

/** The speaker's soft alpha mask for this frame (low-res canvas), used by the viral video effects. */
function personMask(clip, src) {
  if (!segmenter) return null;
  cutout(clip, src);
  return cutCache.get(clip.id)?.mask || null;
}

export async function setBackground(clipId, mode, color) {
  if (mode) await loadSegmenter();
  setClip(clipId, (c) => {
    c.ai = { ...c.ai, bg: mode, ...(color ? { bgColor: color } : {}) };
  });
  cutCache.delete(clipId);
  engine.requestDraw();
}

/* ------------------------------------------------------------------ */
/* Faces (Face Mosaic · Relight) and portrait masks (Portrait Cutout) */
/* ------------------------------------------------------------------ */
let faceDet;
let faceLoading;
const faceCache = new Map(); // clipId -> { key, at, faces }

export async function loadFaceDetector() {
  if (faceDet) return faceDet;
  faceLoading ||= (async () => {
    busy('Loading face-detection model…');
    try {
      faceDet = await create('FaceDetector', {
        baseOptions: { modelAssetPath: FACE_MODEL },
        runningMode: 'VIDEO',
        minDetectionConfidence: 0.3,
        minSuppressionThreshold: 0.3,
      });
      srcHooks.faces = facesFor;
      engine.requestDraw();
      return faceDet;
    } finally {
      busy(null);
    }
  })();
  return faceLoading;
}

/** Faces in this frame (0…1 boxes, centre + size), smoothed so mosaics / lights don't jitter. */
function facesFor(clip, canvas, key) {
  if (!faceDet) return null;
  const hit = faceCache.get(clip.id);
  if (hit && hit.key === key) return hit.faces;
  // While playing, detect at most ~20×/s and reuse the last result in between.
  const now = performance.now();
  if (hit && !engine.offline && engine.playing && now - hit.at < 45 && Math.abs(key - hit.key) < 0.2) return hit.faces;
  let dets = [];
  try {
    dets = faceDet.detectForVideo(canvas, nextTs()).detections || [];
  } catch (e) {
    console.warn('face detection failed', e);
    return hit?.faces || [];
  }
  const W = canvas.width;
  const H = canvas.height;
  const raw = dets.map((d) => {
    const b = d.boundingBox;
    return { x: (b.originX + b.width / 2) / W, y: (b.originY + b.height / 2) / H, w: b.width / W, h: b.height / H };
  });
  // Temporal smoothing: match each face to the nearest one from the previous frame.
  const near = hit && Math.abs(key - hit.key) < 0.25;
  const faces = raw.map((f) => {
    const p = near && hit.faces.reduce((a, b) => (!a || Math.hypot(b.x - f.x, b.y - f.y) < Math.hypot(a.x - f.x, a.y - f.y) ? b : a), null);
    if (!p || Math.hypot(p.x - f.x, p.y - f.y) > f.w) return f;
    const k = 0.55;
    return { x: p.x + (f.x - p.x) * k, y: p.y + (f.y - p.y) * k, w: p.w + (f.w - p.w) * k, h: p.h + (f.h - p.h) * k };
  });
  // Keep a face that blinked out for a frame or two (motion blur, turned head).
  if (near && faces.length < hit.faces.length && (hit.miss || 0) < 4) {
    hit.faces.forEach((p) => !faces.some((f) => Math.hypot(f.x - p.x, f.y - p.y) < p.w) && faces.push(p));
    faceCache.set(clip.id, { key, at: now, faces, miss: (hit.miss || 0) + 1 });
  } else faceCache.set(clip.id, { key, at: now, faces, miss: 0 });
  return faces;
}

/** Faces for the overlay (selection on the preview). */
export const lastFaces = (clipId) => faceCache.get(clipId)?.faces || [];

let multiSeg;
let multiLoading;
export async function loadMultiSegmenter() {
  if (multiSeg) return multiSeg;
  multiLoading ||= (async () => {
    busy('Loading full-body cutout model…');
    try {
      multiSeg = await create('ImageSegmenter', {
        baseOptions: { modelAssetPath: MULTI_MODEL },
        runningMode: 'VIDEO',
        outputCategoryMask: false,
        outputConfidenceMasks: true,
      });
      engine.requestDraw();
      return multiSeg;
    } finally {
      busy(null);
    }
  })();
  return multiLoading;
}

const maskCache = new Map(); // clipId -> { key, canvas }
/** Person alpha mask for Portrait Cutout ('fast' = selfie model, 'hd' = multi-class 1 − background). */
function maskFor(clip, canvas, key, model, lo, hi, blur) {
  const seg = model === 'hd' ? multiSeg : segmenter;
  if (!seg) {
    (model === 'hd' ? loadMultiSegmenter : loadSegmenter)().then(() => engine.requestDraw());
    return null;
  }
  const ck = `${key}|${model}|${lo}|${hi}|${blur}`;
  const hit = maskCache.get(clip.id);
  if (hit && hit.key === ck) return hit.canvas;
  let res;
  try {
    res = seg.segmentForVideo(canvas, nextTs());
  } catch (e) {
    console.warn('segmentation failed', e);
    return hit?.canvas || null;
  }
  const masks = res.confidenceMasks || [];
  const m0 = masks[0];
  if (!m0) return null;
  const mw = m0.width;
  const mh = m0.height;
  const bg = model === 'hd' ? m0.getAsFloat32Array() : null;
  const fg = model === 'hd' ? null : m0.getAsFloat32Array();
  const entry = hit || { canvas: document.createElement('canvas'), raw: document.createElement('canvas') };
  entry.raw.width = mw;
  entry.raw.height = mh;
  const g = entry.raw.getContext('2d');
  const img = g.createImageData(mw, mh);
  for (let i = 0; i < mw * mh; i++) {
    const p = fg ? fg[i] : 1 - bg[i];
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = 255;
    img.data[i * 4 + 3] = Math.min(1, Math.max(0, (p - lo) / (hi - lo))) * 255;
  }
  g.putImageData(img, 0, 0);
  res.close?.();
  // Upscale with smoothing (and the mode's feather) so edges aren't blocky.
  const c = entry.canvas;
  const W = Math.min(canvas.width, 1280);
  const H = Math.round((W * canvas.height) / canvas.width);
  c.width = W;
  c.height = H;
  const cg = c.getContext('2d');
  cg.clearRect(0, 0, W, H);
  cg.imageSmoothingQuality = 'high';
  cg.filter = blur ? `blur(${blur * (W / 640)}px)` : 'none';
  cg.drawImage(entry.raw, 0, 0, W, H);
  cg.filter = 'none';
  entry.key = ck;
  maskCache.set(clip.id, entry);
  return c;
}

/** Load every model the project's clips use (called before export, and when a project opens). */
async function prepareModels(project) {
  const jobs = [];
  for (const c of project.clips || []) {
    if (needsFaces(c)) jobs.push(loadFaceDetector());
    if (needsMask(c)) jobs.push(c.portrait.model === 'hd' ? loadMultiSegmenter() : loadSegmenter());
  }
  await Promise.all(jobs);
}
srcHooks.mask = maskFor;
srcHooks.prepare = prepareModels;

/* ------------------------------------------------------------------ */
/* Smart reframe                                                      */
/* ------------------------------------------------------------------ */
let detector;
let detLoading;
const focus = new Map(); // clipId -> { x, y, at, key }

export async function loadDetector() {
  if (detector) return detector;
  detLoading ||= (async () => {
    busy('Loading subject-tracking model…');
    try {
      detector = await create('ObjectDetector', {
        baseOptions: { modelAssetPath: DET_MODEL },
        runningMode: 'VIDEO',
        scoreThreshold: 0.35,
        maxResults: 5,
      });
      aiHooks.reframeCenter = reframeCenter;
      return detector;
    } finally {
      busy(null);
    }
  })();
  return detLoading;
}

function reframeCenter(clip, src) {
  if (!detector) return null;
  const f = focus.get(clip.id) || { x: 0.5, y: 0.5, at: 0, key: -1 };
  const now = performance.now();
  const key = src instanceof HTMLVideoElement ? src.currentTime : 0;
  const moved = Math.abs(key - f.key) > 0.5;
  if (now - f.at > 120 || moved) {
    try {
      const res = detector.detectForVideo(src, nextTs());
      const sw = src.videoWidth || src.naturalWidth;
      const sh = src.videoHeight || src.naturalHeight;
      const dets = res.detections || [];
      const people = dets.filter((d) => d.categories?.[0]?.categoryName === 'person');
      const pool = people.length ? people : dets;
      if (pool.length && sw && sh) {
        const best = pool.reduce((a, b) => (b.boundingBox.width * b.boundingBox.height > a.boundingBox.width * a.boundingBox.height ? b : a));
        const bb = best.boundingBox;
        const tx = (bb.originX + bb.width / 2) / sw;
        const ty = (bb.originY + bb.height * 0.4) / sh;
        const k = moved || !engine.playing ? 1 : 0.18;
        f.x += (tx - f.x) * k;
        f.y += (ty - f.y) * k;
      }
    } catch (e) {
      console.warn('detection failed', e);
    }
    f.at = now;
    f.key = key;
    focus.set(clip.id, f);
  }
  return f;
}

export async function smartReframe(aspect) {
  if (aspect !== '16:9') await loadDetector();
  update((p) => {
    p.aspect = aspect;
    p.clips.forEach((c) => {
      if (c.kind === 'video' || c.kind === 'image') {
        c.ai = { ...c.ai, reframe: aspect !== '16:9' };
        c.fit = aspect !== '16:9' ? 'cover' : 'contain'; // Smart Reframe crops to follow the subject; back to 16:9 shows the whole picture
      }
    });
  });
  toast(aspect === '16:9' ? 'Back to 16:9' : `Smart Reframe · ${aspect}`, aspect === '16:9' ? 'Original framing restored.' : 'FLARE EDIT is tracking the main subject in every clip.');
}

/* ------------------------------------------------------------------ */
/* Auto captions (Whisper)                                            */
/* ------------------------------------------------------------------ */
let asr;
async function loadASR(onProgress) {
  if (asr) return asr;
  const device = 'gpu' in navigator ? 'webgpu' : 'wasm';
  const opts = { progress_callback: onProgress };
  // Whisper comes from the Hugging Face hub (remote only) — see hfEnv.js.
  asr = await loadPipeline({ local: false }, async ({ pipeline }) => {
    try {
      return await pipeline('automatic-speech-recognition', 'Xenova/whisper-tiny.en', { ...opts, device, dtype: device === 'webgpu' ? 'fp32' : 'q8' });
    } catch {
      return pipeline('automatic-speech-recognition', 'Xenova/whisper-tiny.en', { ...opts, device: 'wasm', dtype: 'q8' });
    }
  });
  return asr;
}

export async function audio16k(file, from, to) {
  const buf = await decodeAudio(file);
  const start = Math.max(0, from);
  const end = Math.min(buf.duration, to);
  const len = Math.max(1, Math.ceil((end - start) * 16000));
  const off = new OfflineAudioContext(1, len, 16000);
  const src = off.createBufferSource();
  src.buffer = buf;
  src.connect(off.destination);
  src.start(0, start, end - start);
  const out = await off.startRendering();
  return out.getChannelData(0);
}

/** Transcribe a media file with Whisper → [{ start, end, text }] in source seconds. */
export async function transcribeFile(file, from, to, onProgress) {
  const pipe = await loadASR((e) => {
    if (e.status === 'progress' && e.total) onProgress?.(0.4 * (e.loaded / e.total));
  });
  onProgress?.(0.45);
  const audio = await audio16k(file, from, Math.min(to, from + 600));
  // Word-level timestamps (Whisper cross-attention alignment) → captions sync to each spoken word.
  let res;
  let wordLevel = true;
  try {
    res = await pipe(audio, { chunk_length_s: 30, stride_length_s: 5, return_timestamps: 'word' });
  } catch {
    wordLevel = false;
    res = await pipe(audio, { chunk_length_s: 30, stride_length_s: 5, return_timestamps: true });
  }
  onProgress?.(1);
  const raw = (res.chunks || []).filter((c) => c.text?.trim());
  if (!wordLevel) {
    const out = raw.map((c, i) => {
      const s = c.timestamp?.[0] ?? 0;
      const e = c.timestamp?.[1] ?? raw[i + 1]?.timestamp?.[0] ?? s + 2.5;
      return { start: from + s, end: from + Math.max(e, s + 0.4), text: c.text.trim() };
    });
    return dropHallucinations(out);
  }
  // Group words into sentences (kept as {start,end,text,words}) so everything downstream
  // (keywords, planner, hallucination filter) still works sentence-wise.
  const words = raw.map((c, i) => {
    const s = c.timestamp?.[0] ?? 0;
    const e = c.timestamp?.[1] ?? raw[i + 1]?.timestamp?.[0] ?? s + 0.3;
    return { w: c.text.trim(), start: from + s, end: from + Math.max(e, s + 0.08) };
  });
  // Plausibility: real speech is dense. A word or two "heard" in music or noise is a hallucination.
  const span = Math.max(1, Math.min(to, from + 600) - from);
  if (words.length < 3 || words.length / span < 0.25) return [];
  const sentences = [];
  let cur = null;
  words.forEach((w, i) => {
    const gap = cur ? w.start - cur.end : 0;
    if (!cur || gap > 0.9) {
      cur = { start: w.start, end: w.end, words: [] };
      sentences.push(cur);
    }
    cur.words.push(w);
    cur.end = w.end;
    if (/[.!?]["”']?$/.test(w.w) && i < words.length - 1) cur = null;
  });
  const out = sentences.map((s) => ({ start: s.start, end: s.end, text: s.words.map((w) => w.w).join(' '), words: s.words }));
  return dropHallucinations(out);
}

/*
 * Whisper "hallucinates" on music, tones and noise: it repeats one stock phrase
 * ("Thank you.", "I'm going to go to the next one.") again and again. Real speech
 * rarely repeats a whole line, so heavy repetition means there's no speech.
 */
const STOCK = /^(thank you|thanks for watching|you|bye|okay|\[.*\]|\(.*\)|♪+|\.+)[.!]*$/i;
function dropHallucinations(chunks) {
  const norm = (t) => t.toLowerCase().replace(/[^a-z0-9' ]/g, '').trim();
  const kept = chunks.filter((c) => norm(c.text) && !STOCK.test(c.text.trim()));
  if (!kept.length) return [];
  const counts = new Map();
  kept.forEach((c) => counts.set(norm(c.text), (counts.get(norm(c.text)) || 0) + 1));
  const top = Math.max(...counts.values());
  // The same line is most of the transcript → it's a hallucination loop, not speech.
  if (kept.length >= 3 && top / kept.length > 0.5) return [];
  // Otherwise drop immediate repeats (keep the first).
  return kept.filter((c, i) => i === 0 || norm(c.text) !== norm(kept[i - 1].text));
}

export async function autoCaptions(clipId) {
  const p = getProject();
  const clip = p.clips.find((c) => c.id === clipId) || p.clips.find((c) => (c.kind === 'audio' || c.kind === 'video') && p.media.find((m) => m.id === c.mediaId)?.hasAudio !== false);
  if (!clip || !clip.mediaId) return toast('Select a clip with speech', 'Auto Captions transcribes the audio of a video or audio clip.');
  const file = mediaFiles.get(clip.mediaId);
  if (!file) return toast('Original file unavailable', 'Re-import the media to caption it.');
  try {
    busy('Downloading the speech-recognition model (first run only)…', 0);
    const pipe = await loadASR((e) => {
      if (e.status === 'progress' && e.total) busy('Downloading the speech-recognition model (first run only)…', e.loaded / e.total);
    });
    busy('Listening & transcribing…');
    const maxLen = Math.min(clip.out, clip.in + 600);
    const audio = await audio16k(file, clip.in, maxLen);
    const res = await pipe(audio, { chunk_length_s: 30, stride_length_s: 5, return_timestamps: true });
    const chunks = (res.chunks || []).filter((c) => c.text?.trim());
    if (!chunks.length) {
      toast('No speech detected', 'Try a clip with clear dialogue.');
      return;
    }
    let placed = 0;
    update((d) => {
      // Captions are title clips on a Titles track (created automatically when needed).
      d.clips = d.clips.filter((c) => !(c.kind === 'text' && c.name === 'Caption' && c.start < clipEnd(clip) && clipEnd(c) > clip.start));
      const sp = clip.speed || 1;
      let captionTrack = null;
      chunks.forEach((ch, i) => {
        const [s, e] = ch.timestamp;
        const start = clip.start + s / sp;
        const next = chunks[i + 1]?.timestamp?.[0];
        const end = clip.start + (e ?? next ?? s + 2.5) / sp;
        const dur = Math.max(0.6, end - start);
        // Keep all captions on one track; fall back to placement rules if that spot is taken.
        const fitsCaption = captionTrack && !d.clips.some((c) => c.trackId === captionTrack.id && start < clipEnd(c) - 1e-6 && start + dur > c.start + 1e-6);
        const track = fitsCaption ? captionTrack : titleTrackFor(d, captionTrack?.id, start, dur).track;
        captionTrack ||= track;
        placed++;
        d.clips.push(
          makeClip('text', {
            trackId: track.id,
            name: 'Caption',
            start,
            out: dur,
            text: { content: ch.text.trim(), font: 'Inter', weight: 600, size: 46, color: '#ffffff', align: 'center', x: 0.5, y: 0.88, bg: 'rgba(5,6,26,0.62)', shadow: true, animation: 'none', letter: 0, italic: false },
          }),
        );
      });
    });
    toast(`${placed} captions created`, 'Added as title clips on a video layer above the footage — click one to edit its text.');
  } catch (e) {
    console.error(e);
    toast('Captioning failed', e.message || 'The speech model could not run on this device.', 'error');
  } finally {
    busy(null);
  }
}

/* ------------------------------------------------------------------ */
/* Scene detection                                                    */
/* ------------------------------------------------------------------ */
export async function sceneDetect(clipId) {
  const p = getProject();
  const clip = p.clips.find((c) => c.id === clipId);
  if (!clip || clip.kind !== 'video') return toast('Select a video clip', 'Scene Detect splits a clip at every shot change.');
  const media = p.media.find((m) => m.id === clip.mediaId);
  const v = document.createElement('video');
  v.muted = true;
  v.preload = 'auto';
  v.src = media.url;
  await new Promise((r) => v.addEventListener('loadeddata', r, { once: true }));
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 36;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  const hist = () => {
    ctx.drawImage(v, 0, 0, 64, 36);
    const d = ctx.getImageData(0, 0, 64, 36).data;
    const h = new Float32Array(48);
    for (let i = 0; i < d.length; i += 4) {
      h[d[i] >> 4]++;
      h[16 + (d[i + 1] >> 4)]++;
      h[32 + (d[i + 2] >> 4)]++;
    }
    const n = (d.length / 4) * 3;
    return h.map((x) => x / n);
  };
  const step = Math.max(0.2, (clip.out - clip.in) / 400);
  const cuts = [];
  let prev = null;
  let lastCut = clip.in;
  try {
    for (let s = clip.in; s < clip.out; s += step) {
      busy('Analysing shots…', (s - clip.in) / (clip.out - clip.in));
      v.currentTime = s;
      await new Promise((r) => v.addEventListener('seeked', r, { once: true }));
      const h = hist();
      if (prev) {
        let diff = 0;
        for (let i = 0; i < h.length; i++) diff += Math.abs(h[i] - prev[i]);
        if (diff > 0.55 && s - lastCut > 0.8) {
          cuts.push(s);
          lastCut = s;
        }
      }
      prev = h;
    }
  } finally {
    busy(null);
    v.removeAttribute('src');
  }
  if (!cuts.length) return toast('No shot changes found', 'This clip looks like a single continuous shot.');
  // Tag the clip first: every scene made from it carries the tag, so Scene Detect can be switched off again.
  setClip(clip.id, (x) => void (x.ai = { ...x.ai, scenes: clip.id, scenesOut: clip.out }));
  let id = clip.id;
  for (const s of cuts) {
    const t = clip.start + (s - clip.in) / clip.speed;
    const nid = splitAt(id, t);
    if (nid) id = nid;
  }
  toast(`Split into ${cuts.length + 1} scenes`, 'Each shot is now its own clip.');
}

/** Scene Detect off: join the scenes cut from one clip back into the original clip. */
export function sceneDetectOff(clipId) {
  const p = getProject();
  const clip = p.clips.find((c) => c.id === clipId);
  const group = clip?.ai?.scenes;
  if (!group) return;
  const parts = p.clips.filter((c) => c.ai?.scenes === group && c.trackId === clip.trackId).sort((a, b) => a.start - b.start);
  const first = parts.find((c) => c.id === group) || parts[0];
  const last = parts[parts.length - 1];
  const keep = new Set(parts.map((c) => c.id));
  keep.delete(first.id);
  update((d) => {
    const f = d.clips.find((c) => c.id === first.id);
    f.out = first.ai.scenesOut ?? f.out;
    f.transitionOut = last.transitionOut || null;
    f.ai = { ...f.ai, scenes: null, scenesOut: null };
    d.clips = d.clips.filter((c) => !keep.has(c.id) && !keep.has(c.parentId));
  });
  toast('Scenes joined', `${parts.length} scenes are one clip again.`);
}

/* ------------------------------------------------------------------ */
/* Auto enhance                                                       */
/* ------------------------------------------------------------------ */
export function autoEnhance(clipId) {
  const clip = getProject().clips.find((c) => c.id === clipId);
  const el = engine.els.get(clipId);
  const img = clip?.kind === 'image' ? engine.images.get(clip.mediaId) : el;
  if (!clip || !img || !(img.videoWidth || img.naturalWidth)) return toast('Select a video or image clip', 'Move the playhead over it so FLARE EDIT can analyse the frame.');
  const c = document.createElement('canvas');
  c.width = 96;
  c.height = 54;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, 96, 54);
  const d = ctx.getImageData(0, 0, 96, 54).data;
  let sum = 0;
  let sq = 0;
  let sat = 0;
  let rb = 0;
  const n = d.length / 4;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i] / 255;
    const g = d[i + 1] / 255;
    const b = d[i + 2] / 255;
    const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    sum += y;
    sq += y * y;
    sat += Math.max(r, g, b) - Math.min(r, g, b);
    rb += r - b;
  }
  const mean = sum / n;
  const std = Math.sqrt(sq / n - mean * mean);
  const clampv = (v, a = -0.6, b = 0.6) => Math.max(a, Math.min(b, v));
  setClip(clipId, (x) => {
    x.ai = { ...x.ai, enhance: true, preEnhance: x.ai?.enhance ? x.ai.preEnhance : { ...(x.color || {}) } };
    x.color = {
      ...x.color,
      exposure: +clampv((0.48 - mean) * 1.1).toFixed(2),
      contrast: +clampv((0.21 - std) * 1.6, -0.3, 0.5).toFixed(2),
      saturation: +clampv((0.32 - sat / n) * 1.4, -0.3, 0.6).toFixed(2),
      temperature: +clampv(-(rb / n) * 0.8, -0.4, 0.4).toFixed(2),
    };
  });
  toast('Auto Enhance applied', `Exposure, contrast, saturation and white balance balanced for this shot.`);
}

/** Auto Enhance off: put the clip's colour back exactly as it was before enhancing. */
export function autoEnhanceOff(clipId) {
  setClip(clipId, (x) => {
    if (!x.ai?.enhance) return false;
    x.color = { ...(x.ai.preEnhance || {}) };
    x.ai = { ...x.ai, enhance: false, preEnhance: null };
  });
  toast('Auto Enhance off', 'Original colour restored.');
}

/* ------------------------------------------------------------------ */
/* AI generate (on-device procedural)                                 */
/* ------------------------------------------------------------------ */
export function aiGenerate(prompt) {
  if (!prompt.trim()) return toast('Describe the shot you want', 'e.g. “slow aurora over mountains, 6s”.');
  const g = interpretPrompt(prompt);
  addGenerated({ palette: g.palette, style: g.style, speed: g.speed, prompt }, { name: `✦ ${prompt.slice(0, 28)}`, duration: g.duration });
  toast('Scene generated', `${g.style} · ${g.palette} palette · ${g.duration}s — added at the playhead.`);
}
