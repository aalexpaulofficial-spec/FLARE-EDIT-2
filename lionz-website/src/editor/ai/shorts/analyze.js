/*
 * AI Short Video Editor — on-device video understanding.
 *
 *  · Shots     — colour-histogram shot-change detection
 *  · Motion    — frame-difference energy (where the action is)
 *  · Exposure  — brightness / saturation per moment (for auto-enhance)
 *  · Audio     — loudness envelope, speech vs. silence, onsets and tempo (BPM)
 *  · Speech    — Whisper transcript with timestamps (FLARE 1.0 ULTRA only)
 *
 * Results are cached per media item, so refinement prompts re-plan instantly.
 */
import { decodeAudio } from '../../engine/media.js';

const cache = new Map(); // mediaId -> analysis

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const mean = (arr) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0);
const percentile = (arr, p) => {
  if (!arr.length) return 0;
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(p * s.length))];
};

/* ------------------------------------------------------------------ */
/* Pictures                                                            */
/* ------------------------------------------------------------------ */
async function sampleFrames(url, duration, onProgress) {
  const v = document.createElement('video');
  v.muted = true;
  v.preload = 'auto';
  v.playsInline = true;
  v.src = url;
  await new Promise((res, rej) => {
    v.addEventListener('loadeddata', res, { once: true });
    v.addEventListener('error', () => rej(new Error('This video could not be decoded.')), { once: true });
  });
  const W = 64;
  const H = 36;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  // ~2-4 samples per second, at most 480 samples for a 5-minute video.
  const step = clamp(duration / 480, 0.25, 0.75);
  const samples = [];
  let prevPix = null;
  let prevHist = null;
  const seek = (t) =>
    new Promise((res) => {
      const done = () => {
        clearTimeout(to);
        res();
      };
      const to = setTimeout(done, 2500);
      v.addEventListener('seeked', done, { once: true });
      v.currentTime = t;
    });
  try {
    for (let t = 0; t < duration - 0.05; t += step) {
      await seek(t);
      ctx.drawImage(v, 0, 0, W, H);
      const d = ctx.getImageData(0, 0, W, H).data;
      const n = W * H;
      const hist = new Float32Array(48);
      const pix = new Uint8ClampedArray(n);
      let lum = 0;
      let sat = 0;
      let rb = 0;
      let edge = 0;
      // Per-third detail (top / middle / bottom): brightness and busyness, for text placement.
      const bandLum = [0, 0, 0];
      const bandEdge = [0, 0, 0];
      let sr = 0;
      let sgc = 0;
      let sbc = 0;
      for (let i = 0, j = 0; i < d.length; i += 4, j++) {
        const r = d[i];
        const g = d[i + 1];
        const b = d[i + 2];
        sr += r;
        sgc += g;
        sbc += b;
        hist[r >> 4]++;
        hist[16 + (g >> 4)]++;
        hist[32 + (b >> 4)]++;
        const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        pix[j] = y;
        lum += y;
        sat += Math.max(r, g, b) - Math.min(r, g, b);
        rb += r - b;
        const band = Math.min(2, Math.floor(((j / W) | 0) / (H / 3)));
        bandLum[band] += y;
        if (j % W) {
          const e = Math.abs(y - pix[j - 1]);
          edge += e;
          bandEdge[band] += e;
        }
      }
      const perBand = n / 3;
      for (let k = 0; k < 48; k++) hist[k] /= n * 3;
      let motion = 0;
      if (prevPix) {
        for (let j = 0; j < n; j++) motion += Math.abs(pix[j] - prevPix[j]);
        motion /= n * 255;
      }
      let cut = 0;
      if (prevHist) for (let k = 0; k < 48; k++) cut += Math.abs(hist[k] - prevHist[k]);
      samples.push({
        t,
        motion,
        cut,
        bright: lum / n / 255,
        sat: sat / n / 255,
        warm: rb / n / 255,
        sharp: edge / n / 255,
        bands: bandLum.map((v, k) => ({ lum: v / perBand / 255, busy: bandEdge[k] / perBand / 255 })),
        rgb: [sr / n, sgc / n, sbc / n],
      });
      prevPix = pix;
      prevHist = hist;
      onProgress?.(t / duration);
    }
  } finally {
    v.removeAttribute('src');
    v.load();
  }
  return { step, samples };
}

function detectScenes(samples, duration) {
  const cuts = [0];
  const cutVals = samples.map((s) => s.cut).filter((x) => x > 0);
  const thr = Math.max(0.42, percentile(cutVals, 0.9) * 0.9);
  for (const s of samples) if (s.cut > thr && s.t - cuts[cuts.length - 1] > 1.2) cuts.push(s.t);
  cuts.push(duration);
  const scenes = [];
  for (let i = 0; i < cuts.length - 1; i++) scenes.push({ start: cuts[i], end: cuts[i + 1] });
  return scenes;
}

/* ------------------------------------------------------------------ */
/* Sound                                                               */
/* ------------------------------------------------------------------ */
export function analyseAudioBuffer(buf, win = 0.05) {
  const sr = buf.sampleRate;
  const hop = Math.max(1, Math.round(sr * win));
  const chs = Array.from({ length: buf.numberOfChannels }, (_, i) => buf.getChannelData(i));
  const frames = Math.floor(buf.length / hop);
  const rms = new Float32Array(frames);
  for (let f = 0; f < frames; f++) {
    let s = 0;
    for (const ch of chs) for (let i = f * hop; i < (f + 1) * hop; i++) s += ch[i] * ch[i];
    rms[f] = Math.sqrt(s / (hop * chs.length));
  }
  const arr = Array.from(rms);
  const floor = percentile(arr, 0.15);
  const peak = percentile(arr, 0.98) || 1e-6;
  const silenceThr = Math.max(floor * 2.2, peak * 0.1, 0.004);
  const voiced = arr.map((x) => x > silenceThr);

  // Onsets: positive flux of the loudness envelope above an adaptive threshold.
  const flux = arr.map((x, i) => Math.max(0, x - (arr[i - 1] ?? x)));
  const onsets = [];
  const W = 8;
  for (let i = 1; i < flux.length - 1; i++) {
    const lo = Math.max(0, i - W);
    const hi = Math.min(flux.length, i + W);
    let m = 0;
    for (let k = lo; k < hi; k++) m += flux[k];
    m /= hi - lo;
    if (flux[i] > m * 1.8 && flux[i] > peak * 0.06 && flux[i] >= flux[i - 1] && flux[i] >= flux[i + 1]) {
      const t = i * win;
      if (!onsets.length || t - onsets[onsets.length - 1] > 0.18) onsets.push(t);
    }
  }
  // Tempo: autocorrelation of the flux envelope between 70 and 180 BPM,
  // refined between lags with parabolic interpolation (a 0.05s grid alone is too coarse).
  let bpm = null;
  if (onsets.length > 8) {
    const lo = Math.floor(60 / 180 / win);
    const hi = Math.ceil(60 / 70 / win);
    const ac = [];
    for (let lag = lo - 1; lag <= hi + 1; lag++) {
      let s = 0;
      for (let i = lag; i < flux.length; i++) s += flux[i] * flux[i - lag];
      ac[lag] = s / (flux.length - lag);
    }
    let best = lo;
    for (let lag = lo; lag <= hi; lag++) if (ac[lag] > ac[best]) best = lag;
    const a = ac[best - 1] ?? ac[best];
    const b = ac[best];
    const c = ac[best + 1] ?? ac[best];
    const den = a - 2 * b + c;
    const lag = best + (den ? (0.5 * (a - c)) / den : 0);
    bpm = Math.round(60 / (lag * win));
    if (bpm < 70 || bpm > 180) bpm = null;
  }
  return { win, rms: arr, peak, floor, silenceThr, voiced, onsets, bpm, duration: buf.duration };
}

/* ------------------------------------------------------------------ */
/* Public API                                                          */
/* ------------------------------------------------------------------ */
export const getAnalysis = (mediaId) => cache.get(mediaId);

/**
 * Analyse a video. `stages` callbacks receive (label, progress 0-1).
 * With `speech: true` (FLARE 1.0 ULTRA) a Whisper transcript is added.
 */
export async function analyseVideo(media, file, { speech = false, onStage } = {}) {
  let a = cache.get(media.id);
  if (!a) {
    onStage?.('shots', 0);
    const { step, samples } = await sampleFrames(media.url, media.duration, (p) => onStage?.('shots', p));
    onStage?.('shots', 1);
    // Normalise motion so prompts behave the same on calm and busy footage.
    const mMax = percentile(samples.map((s) => s.motion), 0.95) || 1e-6;
    samples.forEach((s) => (s.motionN = clamp(s.motion / mMax, 0, 1)));
    const scenes = detectScenes(samples, media.duration);

    onStage?.('audio', 0);
    let audio = null;
    if (media.hasAudio !== false) {
      try {
        audio = analyseAudioBuffer(await decodeAudio(file));
      } catch {
        audio = null;
      }
    }
    onStage?.('audio', 1);
    a = { mediaId: media.id, duration: media.duration, step, samples, scenes, audio, transcript: null };
    cache.set(media.id, a);
  }
  if (speech && !a.transcript && a.audio) {
    const { transcribeFile } = await import('../runtime.js');
    onStage?.('speech', 0);
    a.transcript = await transcribeFile(file, 0, media.duration, (p) => onStage?.('speech', p));
    onStage?.('speech', 1);
  }
  return a;
}

export async function analyseMusic(media, file) {
  const key = `music:${media.id}`;
  if (cache.has(key)) return cache.get(key);
  const a = analyseAudioBuffer(await decodeAudio(file));
  cache.set(key, a);
  return a;
}

/* Range helpers used by the planner */
export function statsBetween(a, t0, t1) {
  const s = a.samples.filter((x) => x.t >= t0 - 1e-6 && x.t < t1);
  const pick = s.length ? s : [a.samples.reduce((b, x) => (Math.abs(x.t - t0) < Math.abs(b.t - t0) ? x : b), a.samples[0])];
  let loud = 0;
  let voiced = 0;
  if (a.audio) {
    const { win, rms, voiced: vv, peak } = a.audio;
    const i0 = Math.floor(t0 / win);
    const i1 = Math.max(i0 + 1, Math.ceil(t1 / win));
    let n = 0;
    for (let i = i0; i < i1 && i < rms.length; i++, n++) {
      loud += rms[i];
      voiced += vv[i] ? 1 : 0;
    }
    loud = n ? clamp(loud / n / peak, 0, 1) : 0;
    voiced = n ? voiced / n : 0;
  }
  return {
    motion: mean(pick.map((x) => x.motionN ?? 0)),
    bright: mean(pick.map((x) => x.bright)),
    sat: mean(pick.map((x) => x.sat)),
    warm: mean(pick.map((x) => x.warm)),
    sharp: mean(pick.map((x) => x.sharp)),
    bands: [0, 1, 2].map((k) => ({ lum: mean(pick.map((x) => x.bands?.[k]?.lum ?? x.bright)), busy: mean(pick.map((x) => x.bands?.[k]?.busy ?? x.sharp)) })),
    rgb: [0, 1, 2].map((k) => mean(pick.map((x) => x.rgb?.[k] ?? 128))),
    loud,
    voiced,
  };
}

/** Non-silent stretches of the source (merged across short gaps, padded). */
export function voicedRanges(a, { minGap = 0.4, pad = 0.12 } = {}) {
  if (!a.audio) return [{ start: 0, end: a.duration }];
  const { win, voiced } = a.audio;
  const out = [];
  let s = null;
  voiced.forEach((v, i) => {
    const t = i * win;
    if (v && s == null) s = t;
    if (!v && s != null) {
      out.push({ start: s, end: t });
      s = null;
    }
  });
  if (s != null) out.push({ start: s, end: a.duration });
  const merged = [];
  for (const r of out) {
    const last = merged[merged.length - 1];
    if (last && r.start - last.end < minGap) last.end = r.end;
    else merged.push({ ...r });
  }
  return merged
    .map((r) => ({ start: Math.max(0, r.start - pad), end: Math.min(a.duration, r.end + pad) }))
    .filter((r) => r.end - r.start > 0.35);
}
