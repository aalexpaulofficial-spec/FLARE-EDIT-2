/**
 * Clip audio processing shared by the live preview (AudioContext) and export (OfflineAudioContext),
 * so what you hear while editing is exactly what ends up in the file.
 *
 *   input → channel routing → pitch shift → 10-band EQ (+ legacy bass/treble) → balance → gain → output
 */
/** Keyframe interpolation (same as engine.kfValue; kept local to avoid an import cycle). */
function kfValue(frames, t, base) {
  if (!frames || !frames.length) return base;
  if (t <= frames[0].t) return frames[0].v;
  for (let i = 1; i < frames.length; i++) {
    if (t <= frames[i].t) {
      const a = frames[i - 1];
      const b = frames[i];
      return a.v + (b.v - a.v) * ((t - a.t) / (b.t - a.t || 1));
    }
  }
  return frames[frames.length - 1].v;
}

/* ------------------------------------------------------------------ */
/* Settings                                                            */
/* ------------------------------------------------------------------ */
export const EQ_BANDS = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
export const EQ_LABELS = ['31', '62', '125', '250', '500', '1K', '2K', '4K', '8K', '16K'];
export const EQ_MIN = -12;
export const EQ_MAX = 12;

/** Built-in equalizer presets (dB per band, 31 Hz → 16 kHz). */
export const EQ_PRESETS = [
  { id: 'default', name: 'Default', g: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { id: 'classic', name: 'Classic', g: [0, 0, 0, 0, 0, 0, -3, -3, -3, -5] },
  { id: 'dance', name: 'Dance', g: [6, 5, 2, 0, 0, -2, -3, -3, 0, 0] },
  { id: 'lowbass', name: 'Low Bass', g: [8, 7, 5, 2, 0, 0, 0, 0, 0, 0] },
  { id: 'techno', name: 'Techno', g: [5, 4, 0, -3, -2, 0, 4, 5, 5, 4] },
  { id: 'acoustic', name: 'Acoustic', g: [4, 4, 3, 1, 2, 2, 3, 3, 3, 2] },
  { id: 'hardrock', name: 'Hard Rock', g: [6, 4, 2, -1, -2, 0, 2, 4, 6, 7] },
  { id: 'folk', name: 'Folk', g: [2, 2, 1, 0, 1, 2, 3, 2, 1, 0] },
  { id: 'pop', name: 'Pop', g: [-1, 1, 3, 4, 4, 2, 0, -1, -1, -1] },
  { id: 'rock', name: 'Rock', g: [5, 3, -2, -4, -1, 2, 4, 5, 5, 5] },
  { id: 'jazz', name: 'Jazz', g: [3, 2, 1, 2, -1, -1, 0, 1, 2, 3] },
  { id: 'classical', name: 'Classical', g: [4, 3, 2, 1, -1, -1, 0, 2, 3, 4] },
  { id: 'electronic', name: 'Electronic', g: [4, 3, 1, 0, -2, 2, 1, 1, 3, 4] },
  { id: 'hiphop', name: 'Hip-Hop', g: [5, 4, 1, 3, -1, -1, 1, -1, 2, 3] },
  { id: 'rnb', name: 'R&B', g: [3, 7, 6, 1, -2, -1, 2, 3, 3, 4] },
  { id: 'vocal', name: 'Vocal Boost', g: [-2, -3, -3, 1, 4, 4, 3, 1, 0, -2] },
  { id: 'bassboost', name: 'Bass Boost', g: [7, 6, 5, 3, 1, 0, 0, 0, 0, 0] },
  { id: 'trebleboost', name: 'Treble Boost', g: [0, 0, 0, 0, 0, 1, 3, 5, 6, 7] },
  { id: 'soft', name: 'Soft', g: [3, 1, 0, -1, 0, 2, 4, 5, 6, 7] },
  { id: 'live', name: 'Live', g: [-3, 0, 2, 3, 3, 3, 2, 1, 1, 1] },
  { id: 'club', name: 'Club', g: [0, 0, 3, 4, 4, 4, 3, 1, 0, 0] },
  { id: 'party', name: 'Party', g: [5, 5, 0, 0, 0, 0, 0, 0, 5, 5] },
  { id: 'metal', name: 'Metal', g: [5, 4, 2, 0, -2, -1, 2, 4, 5, 6] },
  { id: 'podcast', name: 'Podcast / Voice', g: [-6, -4, -1, 1, 3, 4, 3, 1, -1, -3] },
];
export const eqPreset = (id) => EQ_PRESETS.find((p) => p.id === id);

/** Audio Channels (Filmora): how the left/right channels are routed. */
export const CHANNEL_MODES = [
  { id: 'none', name: 'None' },
  { id: 'mono', name: 'Mono (mix L + R)' },
  { id: 'left', name: 'Left channel to both' },
  { id: 'right', name: 'Right channel to both' },
  { id: 'swap', name: 'Swap left & right' },
];
// [L→L, L→R, R→L, R→R]
const ROUTES = { none: [1, 0, 0, 1], mono: [0.5, 0.5, 0.5, 0.5], left: [1, 1, 0, 0], right: [0, 0, 1, 1], swap: [0, 1, 1, 0] };

/** Band gains for a clip (preset or custom). */
export function eqGains(c) {
  const eq = c.eq;
  if (!eq) return EQ_PRESETS[0].g;
  if (eq.preset === 'custom' && Array.isArray(eq.gains)) return eq.gains;
  return eqPreset(eq.preset)?.g || EQ_PRESETS[0].g;
}

export const dbToGain = (db) => (db <= -60 ? 0 : Math.pow(10, db / 20));
export const gainToDb = (g) => (g <= 0.001 ? -60 : 20 * Math.log10(g));

/** Volume (linear) and balance (−100…100) at clip-local time t, keyframes included. */
export const volumeAt = (c, t) => kfValue(c.keyframes?.['audio.volume'], t, c.volume ?? 1);
export const panAt = (c, t) => kfValue(c.keyframes?.['audio.pan'], t, c.pan ?? 0);

/** Pitch shift in semitones that actually has to be applied. */
export const pitchOf = (c) => Math.max(-24, Math.min(24, c.pitch || 0));
export const needsPitch = (c) => Math.abs(pitchOf(c)) > 0.01;

/* ------------------------------------------------------------------ */
/* Pitch shifter (AudioWorklet): two crossfaded delay taps sweeping    */
/* at the pitch ratio — changes pitch without changing speed.          */
/* ------------------------------------------------------------------ */
const WORKLET = `
class FlarePitch extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [{ name: 'semitones', defaultValue: 0, minValue: -36, maxValue: 36, automationRate: 'k-rate' }];
  }
  constructor() {
    super();
    this.win = Math.round(sampleRate * 0.06);
    this.len = this.win * 2 + 4;
    this.buf = [new Float32Array(this.len), new Float32Array(this.len)];
    this.w = 0;
    this.phase = 0;
  }
  tap(b, d) {
    let p = this.w - d;
    while (p < 0) p += this.len;
    const i = Math.floor(p), f = p - i;
    return b[i % this.len] * (1 - f) + b[(i + 1) % this.len] * f;
  }
  process(inputs, outputs, params) {
    const inp = inputs[0], out = outputs[0];
    const n = out[0].length;
    const ratio = Math.pow(2, params.semitones[0] / 12);
    const bypass = Math.abs(ratio - 1) < 1e-4;
    const step = (1 - ratio) / this.win;
    for (let i = 0; i < n; i++) {
      for (let ch = 0; ch < 2; ch++) {
        const src = inp[ch] || inp[0];
        this.buf[ch][this.w] = src ? src[i] : 0;
      }
      if (bypass) {
        for (let ch = 0; ch < out.length; ch++) out[ch][i] = this.buf[Math.min(ch, 1)][this.w];
      } else {
        this.phase += step;
        this.phase -= Math.floor(this.phase);
        const p2 = (this.phase + 0.5) % 1;
        const g1 = 1 - Math.abs(2 * this.phase - 1), g2 = 1 - g1;
        const d1 = this.phase * this.win + 1, d2 = p2 * this.win + 1;
        for (let ch = 0; ch < out.length; ch++) {
          const b = this.buf[Math.min(ch, 1)];
          out[ch][i] = this.tap(b, d1) * g1 + this.tap(b, d2) * g2;
        }
      }
      this.w = (this.w + 1) % this.len;
    }
    return true;
  }
}
registerProcessor('flare-pitch', FlarePitch);
`;
let workletUrl;
const loaded = new WeakMap(); // context -> Promise
export function loadPitchWorklet(ctx) {
  if (!ctx.audioWorklet) return Promise.resolve(false);
  if (!loaded.has(ctx)) {
    workletUrl ||= URL.createObjectURL(new Blob([WORKLET], { type: 'application/javascript' }));
    loaded.set(
      ctx,
      ctx.audioWorklet.addModule(workletUrl).then(
        () => true,
        () => false,
      ),
    );
  }
  return loaded.get(ctx);
}

/* ------------------------------------------------------------------ */
/* Per-clip chain                                                      */
/* ------------------------------------------------------------------ */
export function createChain(ctx) {
  const input = ctx.createGain();
  // Up-mix mono sources to stereo so channel routing always has two channels to work with.
  input.channelCount = 2;
  input.channelCountMode = 'explicit';
  input.channelInterpretation = 'speakers';
  const split = ctx.createChannelSplitter(2);
  const merge = ctx.createChannelMerger(2);
  const route = [0, 1, 2, 3].map(() => ctx.createGain());
  input.connect(split);
  split.connect(route[0], 0).connect(merge, 0, 0); // L→L
  split.connect(route[1], 0).connect(merge, 0, 1); // L→R
  split.connect(route[2], 1).connect(merge, 0, 0); // R→L
  split.connect(route[3], 1).connect(merge, 0, 1); // R→R

  const post = ctx.createGain(); // after the (optional) pitch shifter
  merge.connect(post);

  const eq = EQ_BANDS.map((f, i) => {
    const b = ctx.createBiquadFilter();
    b.type = i === 0 ? 'lowshelf' : i === EQ_BANDS.length - 1 ? 'highshelf' : 'peaking';
    b.frequency.value = f;
    b.Q.value = 1.1;
    b.gain.value = 0;
    return b;
  });
  const bass = ctx.createBiquadFilter();
  bass.type = 'lowshelf';
  bass.frequency.value = 200;
  const treble = ctx.createBiquadFilter();
  treble.type = 'highshelf';
  treble.frequency.value = 3500;
  const pan = ctx.createStereoPanner();
  const gain = ctx.createGain();
  let node = post;
  for (const b of eq) node = node.connect(b);
  node.connect(bass).connect(treble).connect(pan).connect(gain);

  let pitchNode = null;
  let mode = null;
  const chain = {
    input,
    output: gain,
    gain,
    pan,
    /** Apply a clip's static settings (channels, EQ, pitch). `extraSemis` compensates export speed changes. */
    apply(c, extraSemis = 0) {
      const m = ROUTES[c.channels] ? c.channels : 'none';
      if (m !== mode) {
        mode = m;
        ROUTES[m].forEach((v, i) => (route[i].gain.value = v));
      }
      const g = eqGains(c);
      eq.forEach((b, i) => (b.gain.value = g[i] || 0));
      bass.gain.value = c.eqBass || 0;
      treble.gain.value = c.eqTreble || 0;
      const semis = pitchOf(c) + extraSemis;
      const want = Math.abs(semis) > 0.01;
      if (want && !pitchNode) {
        // Only once the worklet module is ready (preview loads it in the background).
        try {
          pitchNode = new AudioWorkletNode(ctx, 'flare-pitch', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2] });
          merge.disconnect(post);
          merge.connect(pitchNode).connect(post);
        } catch {
          pitchNode = null;
          loadPitchWorklet(ctx);
        }
      }
      if (pitchNode) pitchNode.parameters.get('semitones').value = want ? semis : 0;
    },
  };
  return chain;
}
