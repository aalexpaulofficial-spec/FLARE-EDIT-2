/*
 * FLARE 1.0 — tiny on-device language model.
 *
 * all-MiniLM-L6-v2 (6 layers, 384-dim, 8-bit quantised, ≈23 MB) turns the user's
 * prompt into sentence embeddings. FLARE 1.0 uses them to:
 *   1. rank the editing styles against what the user asked for (recommended style);
 *   2. understand phrasings the rule-based parser doesn't know
 *      ("get rid of the boring bits", "make it feel expensive") by matching them to
 *      known editing intents.
 * The model and its WebAssembly runtime are served from this site (public/models,
 * public/ort), so it loads quickly and works offline. Typical inference: a few ms.
 */

import { loadPipeline } from '../hfEnv.js';

let extractor = null;
let loading = null;
let failed = false;
const listeners = new Set();
let status = { state: 'idle', progress: 0 }; // idle | loading | ready | error

const setStatus = (s) => {
  status = { ...status, ...s };
  listeners.forEach((l) => l(status));
};
export const modelStatus = () => status;
export const onModelStatus = (l) => (listeners.add(l), () => listeners.delete(l));

export function loadModel() {
  if (extractor) return Promise.resolve(extractor);
  if (failed) return Promise.resolve(null);
  loading ||= (async () => {
    setStatus({ state: 'loading', progress: 0 });
    try {
      const files = new Map();
      // Bundled with the site (public/models) — local only, see hfEnv.js.
      extractor = await loadPipeline({ local: true }, ({ pipeline }) => pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2', {
        dtype: 'q8',
        device: 'wasm',
        progress_callback: (e) => {
          if (e.status === 'progress' && e.total) {
            files.set(e.file, e.loaded / e.total);
            const vals = [...files.values()];
            setStatus({ progress: vals.reduce((a, b) => a + b, 0) / Math.max(vals.length, 1) });
          }
        },
      }));
      setStatus({ state: 'ready', progress: 1 });
      return extractor;
    } catch (e) {
      console.warn('FLARE 1.0 model unavailable, using rules only', e);
      failed = true;
      setStatus({ state: 'error', progress: 0, error: e.message });
      return null;
    }
  })();
  return loading;
}

const cache = new Map();
/** L2-normalised sentence embeddings (Float32Array[]). */
export async function embed(texts) {
  const ex = await loadModel();
  if (!ex) return null;
  const todo = texts.filter((t) => !cache.has(t));
  if (todo.length) {
    const out = await ex(todo, { pooling: 'mean', normalize: true });
    const dim = out.dims[out.dims.length - 1];
    todo.forEach((t, i) => cache.set(t, out.data.slice(i * dim, (i + 1) * dim)));
  }
  return texts.map((t) => cache.get(t));
}

const dot = (a, b) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
};

/** Rank styles: [{ id, score }] best first. */
export async function rankStyles(prompt, styles) {
  if (!prompt.trim()) return null;
  const vecs = await embed([prompt, ...styles.map((s) => s.semantic)]);
  if (!vecs) return null;
  const [p, ...rest] = vecs;
  return styles.map((s, i) => ({ id: s.id, score: dot(p, rest[i]) })).sort((a, b) => b.score - a.score);
}

/*
 * Known editing intents, written the way people talk. Each maps to an intent patch.
 * Used only for parts of the prompt the rule parser did not already understand.
 */
export const INTENT_EXAMPLES = [
  { text: 'make it punchy, exciting and high energy', cap: 'pacing', label: 'High-energy pacing', patch: { pace: 'fast', mood: 'energetic' } },
  { text: 'keep it chill, relaxed and slow', cap: 'pacing', label: 'Relaxed pacing', patch: { pace: 'slow', mood: 'calm' } },
  { text: 'cut out the boring parts and keep the good stuff', cap: 'highlights', label: 'Keep only the best parts', patch: { highlights: true } },
  { text: 'get rid of the quiet gaps where nothing is said', cap: 'trimSilence', label: 'Remove silences', patch: { trimSilence: true } },
  { text: 'make the colours pop and look vivid', cap: 'basicLook', label: 'Vivid colours', patch: { filter: 'vivid' } },
  { text: 'make it look expensive, premium and cinematic', cap: 'cinematicLook', label: 'Premium cinematic look', patch: { mood: 'cinematic', look: 'teal-orange' } },
  { text: 'dark moody atmosphere', cap: 'cinematicLook', label: 'Moody look', patch: { look: 'bleach', effects: ['vignette'] } },
  { text: 'old school retro nostalgic vibe', cap: 'basicLook', label: 'Retro film look', patch: { filter: 'faded' } },
  { text: 'show the words I say as text on screen', cap: 'captions', label: 'Auto captions', patch: { captions: true } },
  { text: 'for instagram reels or tiktok, phone screen', cap: 'aspect', label: 'Vertical 9:16', patch: { aspect: '9:16' } },
  { text: 'short and sweet, really quick', cap: 'duration', label: 'Short — about 15s', patch: { duration: 15 } },
  { text: 'start strong to grab attention immediately', cap: 'hook', label: 'Hook-first opening', patch: { hook: true } },
  { text: 'zoom in on the exciting moments', cap: 'zoom', label: 'Punch-in zooms', patch: { zoom: true } },
  { text: 'smooth flowing seamless transitions', cap: 'basicTransitions', label: 'Smooth dissolves', patch: { transition: 'dissolve' } },
  { text: 'sync the cuts with the music rhythm', cap: 'beatSync', label: 'Cut on the beat', patch: { beatSync: true } },
  { text: 'make the sound even and clear', cap: 'normalize', label: 'Normalise loudness', patch: { normalize: true } },
  { text: 'fix the lighting and make it look better', cap: 'autoEnhance', label: 'Auto-enhance', patch: { enhance: true } },
  { text: 'speed through the slow parts', cap: 'speedRamp', label: 'Speed ramps', patch: { speedRamp: true } },
  { text: 'dramatic slow motion moment', cap: 'slowmo', label: 'Slow motion', patch: { slowmo: true } },
  { text: 'no sound, turn the audio off', cap: 'music', label: 'Mute original audio', patch: { muteOriginal: true } },
  // extra phrasings
  { text: 'make it feel luxurious, classy and high end', cap: 'cinematicLook', label: 'Premium cinematic look', patch: { mood: 'cinematic', look: 'teal-orange' } },
  { text: 'something laid back and chill for a lazy day', cap: 'pacing', label: 'Relaxed pacing', patch: { pace: 'slow', mood: 'calm' } },
  { text: 'remove the parts where nobody talks', cap: 'trimSilence', label: 'Remove silences', patch: { trimSilence: true } },
  { text: 'only keep the highlights', cap: 'highlights', label: 'Keep only the best parts', patch: { highlights: true } },
  { text: 'make it go viral, hype and intense', cap: 'pacing', label: 'High-energy pacing', patch: { pace: 'fast', mood: 'energetic' } },
  { text: 'subtitles so people can watch without sound', cap: 'captions', label: 'Auto captions', patch: { captions: true } },
];

/**
 * Semantic understanding for clauses the rules missed.
 * Returns [{ cap, label, patch, score, clause }].
 */
export async function semanticIntents(prompt, alreadyCaps = new Set()) {
  const clauses = prompt
    .split(/[,.;!\n]|\band\b|\bthen\b|\bwith\b/i)
    .map((s) => s.trim())
    .filter((s) => s.split(/\s+/).length >= 3);
  if (!clauses.length) return [];
  const vecs = await embed([...clauses, ...INTENT_EXAMPLES.map((x) => x.text)]);
  if (!vecs) return [];
  const cv = vecs.slice(0, clauses.length);
  const ev = vecs.slice(clauses.length);
  const out = [];
  cv.forEach((c, ci) => {
    let best = -1;
    let bi = -1;
    ev.forEach((e, ei) => {
      const s = dot(c, e);
      if (s > best) {
        best = s;
        bi = ei;
      }
    });
    const ex = INTENT_EXAMPLES[bi];
    if (best >= 0.45 && !alreadyCaps.has(ex.cap) && !out.some((o) => o.cap === ex.cap)) out.push({ ...ex, score: best, clause: clauses[ci] });
  });
  return out;
}
