/**
 * FLARE EDIT V2 — audio analysis shared by Auto-ducking, Auto-cut Silences and Beat Sync.
 * Everything runs on the device from the decoded audio (no uploads, no AI models).
 */
import { bufferFor } from '../engine/exporter.js';
import { clipDuration, clipEnd } from '../store.js';

export const HOP = 0.02; // envelope resolution (seconds)

/* ------------------------------------------------------------------ */
/* Loudness envelope (RMS per 20 ms of source time), cached per media  */
/* ------------------------------------------------------------------ */
const envs = new Map(); // mediaId -> { rms: Float32Array, peak } | null
const pending = new Map(); // mediaId -> Promise

export function envelopeFromBuffer(buf, hop = HOP) {
  const sr = buf.sampleRate;
  const step = Math.max(1, Math.round(sr * hop));
  const n = Math.ceil(buf.length / step);
  const rms = new Float32Array(n);
  const chs = [];
  for (let c = 0; c < buf.numberOfChannels; c++) chs.push(buf.getChannelData(c));
  let peak = 1e-9;
  for (let i = 0; i < n; i++) {
    let sum = 0;
    let cnt = 0;
    const a = i * step;
    const b = Math.min(buf.length, a + step);
    for (const d of chs) for (let j = a; j < b; j += 2) (sum += d[j] * d[j]), cnt++;
    rms[i] = Math.sqrt(sum / Math.max(1, cnt));
    if (rms[i] > peak) peak = rms[i];
  }
  return { rms, peak, hop };
}

/** Envelope for a media item (decodes once). Resolves null for media without sound. */
export function loadEnvelope(media) {
  if (!media) return Promise.resolve(null);
  if (envs.has(media.id)) return Promise.resolve(envs.get(media.id));
  if (!pending.has(media.id)) {
    pending.set(
      media.id,
      bufferFor(media)
        .then((buf) => (buf ? envelopeFromBuffer(buf) : null))
        .catch(() => null)
        .then((e) => {
          envs.set(media.id, e);
          pending.delete(media.id);
          return e;
        }),
    );
  }
  return pending.get(media.id);
}
/** Cached envelope or undefined (starts loading it in the background). */
export function envelopeNow(media) {
  if (!media) return null;
  if (envs.has(media.id)) return envs.get(media.id);
  loadEnvelope(media);
  return undefined;
}

const dbOf = (x) => (x <= 1e-9 ? -120 : 20 * Math.log10(x));
const at = (env, srcT) => env.rms[Math.max(0, Math.min(env.rms.length - 1, Math.floor(srcT / env.hop)))] || 0;

/* ------------------------------------------------------------------ */
/* Auto-ducking                                                        */
/* ------------------------------------------------------------------ */
/** clip.duck = { on, amount (dB, negative), } — lowers this clip (music) while other clips speak. */
export const DUCK_DEFAULT = -14;
const audible = (p, c) => {
  if (c.kind !== 'audio' && c.kind !== 'video') return false;
  if (c.muted || c.duck?.on || (c.kind === 'video' && c.audioDetached)) return false;
  const tr = p.tracks.find((t) => t.id === c.trackId);
  if (!tr || tr.muted) return false;
  const m = p.media.find((x) => x.id === c.mediaId);
  return !!m && !(c.kind === 'video' && m.hasAudio === false);
};
/** Is any voice (non-ducked, audible clip) sounding at timeline time t? 0…1 */
function voiceActive(p, t, self) {
  let a = 0;
  for (const c of p.clips) {
    if (c === self || c.id === self.id || t < c.start || t >= clipEnd(c) || !audible(p, c)) continue;
    const m = p.media.find((x) => x.id === c.mediaId);
    const env = envelopeNow(m);
    if (env === undefined) return 1; // still analysing → duck to be safe
    if (!env) continue;
    const src = c.in + (t - c.start) * (c.speed || 1);
    const lvl = dbOf(at(env, src)) - dbOf(env.peak); // relative to that clip's loudest moment
    if (lvl > -30) a = Math.max(a, Math.min(1, (lvl + 30) / 8));
    if (a >= 1) return 1;
  }
  return a;
}
/** Gain multiplier (0…1) for a ducked clip at timeline time t. Looks a little ahead so the music dips before the voice starts. */
export function duckGainAt(p, c, t) {
  if (!c.duck?.on) return 1;
  let a = 0;
  for (let k = -0.45; k <= 0.12 + 1e-6; k += 0.05) {
    // release (look back 0.45 s) and attack (look ahead 0.12 s)
    const w = k < 0 ? 1 - Math.abs(k) / 0.6 : 1;
    a = Math.max(a, voiceActive(p, t + k, c) * w);
    if (a >= 1) break;
  }
  const floor = Math.pow(10, (c.duck.amount ?? DUCK_DEFAULT) / 20);
  return 1 - a * (1 - floor);
}
/** Make sure every envelope ducking needs is ready (export waits for this). */
export async function prepareDucking(p) {
  if (!p.clips.some((c) => c.duck?.on)) return;
  await Promise.all(p.clips.filter((c) => audible(p, c)).map((c) => loadEnvelope(p.media.find((m) => m.id === c.mediaId))));
}

/* ------------------------------------------------------------------ */
/* Auto-cut silences                                                   */
/* ------------------------------------------------------------------ */
/**
 * Spoken parts of a clip in source seconds: [[in, out], …]. Quiet stretches longer than `minSilence`
 * (relative to the clip's loudest moment) are dropped; `pad` keeps a little air around every word.
 */
export function speechRanges(env, c, { threshold = -32, minSilence = 0.45, pad = 0.12 } = {}) {
  const a = c.in;
  const b = c.out;
  const i0 = Math.floor(a / env.hop);
  const i1 = Math.ceil(b / env.hop);
  const ref = dbOf(env.peak);
  const loud = [];
  for (let i = i0; i < i1; i++) loud.push(dbOf(env.rms[i] || 0) - ref > threshold);
  // runs of loud frames
  const runs = [];
  let s = -1;
  loud.forEach((v, k) => {
    if (v && s < 0) s = k;
    if (!v && s >= 0) runs.push([s, k]), (s = -1);
  });
  if (s >= 0) runs.push([s, loud.length]);
  if (!runs.length) return [];
  // merge runs separated by short pauses, then pad
  const merged = [runs[0].slice()];
  for (const r of runs.slice(1)) {
    const last = merged[merged.length - 1];
    if ((r[0] - last[1]) * env.hop < minSilence) last[1] = r[1];
    else merged.push(r.slice());
  }
  return merged
    .map(([x, y]) => [Math.max(a, a + x * env.hop - pad), Math.min(b, a + y * env.hop + pad)])
    .filter(([x, y]) => y - x > 0.08)
    .reduce((out, r) => {
      const last = out[out.length - 1];
      if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
      else out.push(r);
      return out;
    }, []);
}

/* ------------------------------------------------------------------ */
/* Beat detection (onset strength + tempo autocorrelation)             */
/* ------------------------------------------------------------------ */
/** Beat times in source seconds inside [from, to], plus the tempo (BPM). */
export function detectBeats(env, from, to) {
  const h = env.hop;
  const i0 = Math.max(1, Math.floor(from / h));
  const i1 = Math.min(env.rms.length, Math.ceil(to / h));
  const n = i1 - i0;
  if (n < 50) return { bpm: 0, beats: [] };
  // onset strength: positive change of log energy
  const on = new Float32Array(n);
  for (let k = 0; k < n; k++) {
    const i = i0 + k;
    const d = Math.log(1e-4 + env.rms[i]) - Math.log(1e-4 + env.rms[i - 1]);
    on[k] = d > 0 ? d : 0;
  }
  // tempo: autocorrelation over 60…180 BPM, gently favouring ~110 BPM
  let best = 0;
  let bestLag = Math.round(0.5 / h);
  for (let lag = Math.round(60 / 180 / h); lag <= Math.round(60 / 60 / h); lag++) {
    let s = 0;
    for (let k = lag; k < n; k++) s += on[k] * on[k - lag];
    const bpm = 60 / (lag * h);
    s *= Math.exp(-0.5 * Math.pow(Math.log2(bpm / 110) / 0.9, 2));
    if (s > best) (best = s), (bestLag = lag);
  }
  // phase: the offset whose comb collects the most onset energy
  let bestPh = 0;
  let bestSum = -1;
  for (let ph = 0; ph < bestLag; ph++) {
    let s = 0;
    for (let k = ph; k < n; k += bestLag) s += on[k] + 0.5 * (on[k - 1] || 0) + 0.5 * (on[k + 1] || 0);
    if (s > bestSum) (bestSum = s), (bestPh = ph);
  }
  const beats = [];
  for (let k = bestPh; k < n; k += bestLag) {
    // snap each beat to the strongest onset within ±2 frames
    let kk = k;
    for (let d = -2; d <= 2; d++) if ((on[k + d] || 0) > (on[kk] || 0)) kk = k + d;
    beats.push((i0 + kk) * h);
  }
  return { bpm: Math.round(60 / (bestLag * h)), beats };
}

/** Timeline times of the beats of an audio/video clip. */
export async function clipBeats(p, c) {
  const m = p.media.find((x) => x.id === c.mediaId);
  const env = await loadEnvelope(m);
  if (!env) return { bpm: 0, times: [] };
  const { bpm, beats } = detectBeats(env, c.in, c.out);
  const sp = c.speed || 1;
  const dur = clipDuration(c);
  return { bpm: Math.round(bpm * sp), times: beats.map((s) => c.start + (s - c.in) / sp).filter((t) => t >= c.start && t <= c.start + dur) };
}
