/**
 * Clip audio processing shared by the live preview (AudioContext) and export (OfflineAudioContext),
 * so what you hear while editing is exactly what ends up in the file.
 *
 *   input → channel routing → pitch shift → 10-band EQ (+ legacy bass/treble) → balance → gain → output
 */
import { kfValue } from './keyframes.js'; // same curves as video keyframes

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

/* ------------------------------------------------------------------ */
/* Voice Changer (free on every plan): clip.voice = { on, preset, mix 0…100 }                  */
/* Built from Web Audio nodes only, so the preview and the export sound identical.             */
/* ------------------------------------------------------------------ */
export const VOICE_PRESETS = [
  { id: 'deep', name: 'Deep', desc: 'Lower, fuller voice', semis: -4, lowBoost: 3 },
  { id: 'monster', name: 'Monster', desc: 'Huge and growly', semis: -9, drive: 0.35, lowBoost: 4 },
  { id: 'chipmunk', name: 'Chipmunk', desc: 'High and fast-sounding', semis: 7 },
  { id: 'kid', name: 'Kid', desc: 'Younger and brighter', semis: 4, hp: 180 },
  { id: 'robot', name: 'Robot', desc: 'Metallic ring modulation', ring: 55, semis: -1 },
  { id: 'alien', name: 'Alien', desc: 'Wobbly sci-fi voice', ring: 18, semis: 3, delay: 0.045, fb: 0.55, wet: 0.5 },
  { id: 'radio', name: 'Radio', desc: 'Old AM radio', band: [380, 3400], drive: 0.25 },
  { id: 'phone', name: 'Telephone', desc: 'Phone call', band: [500, 3000], drive: 0.1 },
  { id: 'megaphone', name: 'Megaphone', desc: 'Loud and distorted', band: [700, 2900], drive: 0.65 },
  { id: 'echo', name: 'Echo', desc: 'Repeating echo', delay: 0.32, fb: 0.42, wet: 0.5 },
  { id: 'hall', name: 'Hall', desc: 'Big room reverb', reverb: 2.6, wet: 0.45 },
  { id: 'cave', name: 'Cave', desc: 'Deep cave reverb', reverb: 4.5, wet: 0.6, semis: -1 },
];
export const VOICE_MIX_DEFAULT = 100;
export const voicePreset = (c) => (c?.voice?.on ? VOICE_PRESETS.find((v) => v.id === c.voice.preset) || null : null);
const voiceMix = (c) => Math.max(0, Math.min(100, c?.voice?.mix ?? VOICE_MIX_DEFAULT)) / 100;

/** Pitch shift in semitones that actually has to be applied (clip pitch + voice preset). */
export const pitchOf = (c) => Math.max(-24, Math.min(24, (c.pitch || 0) + (voicePreset(c)?.semis || 0) * voiceMix(c)));
export const needsPitch = (c) => Math.abs(pitchOf(c)) > 0.01;

/** Noise Cancellation (free on every plan): clip.denoise = { on, amount 0…100 }. Returns 0…1. */
export const DENOISE_DEFAULT = 60;
export const denoiseOf = (c) => (c.denoise?.on ? Math.max(0, Math.min(100, c.denoise.amount ?? DENOISE_DEFAULT)) / 100 : 0);
export const needsDenoise = (c) => denoiseOf(c) > 0.001;
/** The worklet module (pitch + noise cancellation) is needed by this clip. */
export const needsWorklet = (c) => needsPitch(c) || needsDenoise(c);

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

/* Noise Cancellation: STFT spectral gating (1024-pt FFT, 75% overlap, sqrt-Hann windows).
   The noise floor of every frequency bin is tracked continuously (minimum statistics: follows the
   level down at once, creeps up slowly), and each bin is turned down by how close it sits to that
   floor — steady hiss, hum and room noise drop away while speech and music pass. Constant latency
   of N - H samples, also while bypassed, so switching it on/off never shifts the sound. */
class FlareDenoise extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [{ name: 'amount', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' }];
  }
  constructor() {
    super();
    const N = (this.N = 1024), H = (this.H = 256), B = N / 2 + 1;
    this.win = new Float32Array(N);
    for (let i = 0; i < N; i++) this.win[i] = Math.sqrt(0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
    this.rev = new Uint16Array(N);
    for (let i = 0, bits = Math.log2(N); i < N; i++) {
      let r = 0;
      for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b);
      this.rev[i] = r;
    }
    this.cos = new Float32Array(N / 2);
    this.sin = new Float32Array(N / 2);
    for (let i = 0; i < N / 2; i++) {
      this.cos[i] = Math.cos((2 * Math.PI * i) / N);
      this.sin[i] = Math.sin((2 * Math.PI * i) / N);
    }
    this.re = new Float32Array(N);
    this.im = new Float32Array(N);
    this.ch = [0, 1].map(() => ({
      inF: new Float32Array(N),
      outF: new Float32Array(H),
      acc: new Float32Array(N),
      pow: new Float32Array(B),
      noise: new Float32Array(B),
      gain: new Float32Array(B).fill(1),
      frames: 0,
    }));
    this.rover = N - H;
    this.g = new Float32Array(B);
  }
  fft(inv) {
    const { N, re, im, rev, cos, sin } = this;
    for (let i = 0; i < N; i++) {
      const j = rev[i];
      if (j > i) {
        let t = re[i]; re[i] = re[j]; re[j] = t;
        t = im[i]; im[i] = im[j]; im[j] = t;
      }
    }
    const sg = inv ? 1 : -1;
    for (let size = 2; size <= N; size <<= 1) {
      const half = size >> 1, step = N / size;
      for (let s = 0; s < N; s += size) {
        for (let k = 0; k < half; k++) {
          const wr = cos[k * step], wi = sg * sin[k * step];
          const a = s + k, b = a + half;
          const xr = re[b] * wr - im[b] * wi, xi = re[b] * wi + im[b] * wr;
          re[b] = re[a] - xr; im[b] = im[a] - xi;
          re[a] += xr; im[a] += xi;
        }
      }
    }
  }
  frame(c, amount) {
    const { N, H, re, im, win, g } = this;
    const B = N / 2 + 1;
    if (amount > 0.001) {
      for (let i = 0; i < N; i++) { re[i] = c.inF[i] * win[i]; im[i] = 0; }
      this.fft(false);
      const over = 1 + amount * 1.5;      // over-subtraction
      const floor = 1 - 0.97 * Math.pow(amount, 0.7); // deepest cut: about -10 dB at 60 %, -30 dB at 100 %
      const first = c.frames < 6;
      for (let k = 0; k < B; k++) {
        const p = re[k] * re[k] + im[k] * im[k] + 1e-12;
        const s = (c.pow[k] = c.frames ? c.pow[k] * 0.5 + p * 0.5 : p);
        let n = c.noise[k];
        if (first) n = c.frames ? n + (s - n) / (c.frames + 1) : s; // start: average of the first frames
        else if (s < 3 * n) n = n * 0.95 + s * 0.05; // noise-like → track the average noise level
        else n *= 1.002; // signal present → creep up slowly (recovers if the noise gets louder)
        c.noise[k] = n;
        g[k] = Math.max(floor, 1 - (over * n) / s);
      }
      c.frames++;
      for (let k = 0; k < B; k++) {
        // smooth across neighbouring bins (less "musical noise"), open fast, close gently
        const v = (g[Math.max(0, k - 1)] + 2 * g[k] + g[Math.min(B - 1, k + 1)]) / 4;
        c.gain[k] = v > c.gain[k] ? c.gain[k] * 0.3 + v * 0.7 : c.gain[k] * 0.6 + v * 0.4;
      }
      for (let k = 0; k < B; k++) {
        re[k] *= c.gain[k]; im[k] *= c.gain[k];
        if (k > 0 && k < N / 2) { re[N - k] = re[k]; im[N - k] = -im[k]; }
      }
      this.fft(true);
      const sc = (2 * H) / N / N; // 1/N for the inverse FFT, sqrt-Hann² at 75% overlap sums to 2
      for (let i = 0; i < N; i++) c.acc[i] += re[i] * win[i] * sc;
      for (let i = 0; i < H; i++) c.outF[i] = c.acc[i];
    } else {
      // bypass with the same latency: the sample from N - H ago
      for (let i = 0; i < H; i++) c.outF[i] = c.inF[i];
      c.frames = 0;
      c.gain.fill(1);
    }
    c.acc.copyWithin(0, H);
    c.acc.fill(0, N - H);
    c.inF.copyWithin(0, H);
  }
  process(inputs, outputs, params) {
    const inp = inputs[0], out = outputs[0];
    const n = out[0].length, N = this.N, H = this.H;
    const amount = params.amount[0];
    for (let i = 0; i < n; i++) {
      const j = this.rover - (N - H);
      for (let ch = 0; ch < 2; ch++) {
        const c = this.ch[ch];
        const src = inp[ch] || inp[0];
        c.inF[this.rover] = src ? src[i] : 0;
        if (out[ch]) out[ch][i] = c.outF[j];
      }
      if (++this.rover >= N) {
        this.rover = N - H;
        for (let ch = 0; ch < 2; ch++) this.frame(this.ch[ch], amount);
      }
    }
    return true;
  }
}
registerProcessor('flare-denoise', FlareDenoise);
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
  let dnNode = null;
  // Voice Changer stage (between the tone controls and the balance): rebuilt only when the preset changes.
  const vIn = ctx.createGain();
  const vOut = ctx.createGain();
  node.connect(bass).connect(treble).connect(vIn);
  vIn.connect(vOut);
  vOut.connect(pan).connect(gain);
  let voiceKey = '';
  let voiceNodes = [];
  let voiceMixNodes = null;
  const buildVoice = (pr) => {
    try {
      vIn.disconnect();
    } catch {}
    for (const n of voiceNodes) {
      try {
        n.stop?.();
      } catch {}
      try {
        n.disconnect();
      } catch {}
    }
    voiceNodes = [];
    voiceMixNodes = null;
    const fx = pr && (pr.band || pr.drive || pr.ring || pr.delay || pr.reverb || pr.hp || pr.lowBoost);
    if (!fx) {
      vIn.connect(vOut);
      return;
    }
    const keep = (n) => (voiceNodes.push(n), n);
    // dry / wet blend for the whole preset (Mix slider)
    const dry = keep(ctx.createGain());
    const wet = keep(ctx.createGain());
    voiceMixNodes = { dry, wet };
    vIn.connect(dry).connect(vOut);
    let n = vIn;
    const chainTo = (x) => (n = n.connect(keep(x)));
    if (pr.hp) {
      const f = ctx.createBiquadFilter();
      f.type = 'highpass';
      f.frequency.value = pr.hp;
      chainTo(f);
    }
    if (pr.lowBoost) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowshelf';
      f.frequency.value = 220;
      f.gain.value = pr.lowBoost;
      chainTo(f);
    }
    if (pr.band) {
      const a = ctx.createBiquadFilter();
      a.type = 'highpass';
      a.frequency.value = pr.band[0];
      a.Q.value = 0.9;
      const b = ctx.createBiquadFilter();
      b.type = 'lowpass';
      b.frequency.value = pr.band[1];
      b.Q.value = 0.9;
      chainTo(a);
      chainTo(b);
    }
    if (pr.drive) {
      const ws = ctx.createWaveShaper();
      const k = 2 + pr.drive * 60;
      const curve = new Float32Array(1024);
      for (let i = 0; i < 1024; i++) {
        const x = (i / 1023) * 2 - 1;
        curve[i] = ((1 + k) * x) / (1 + k * Math.abs(x)) / (1 + pr.drive * 0.6);
      }
      ws.curve = curve;
      ws.oversample = '2x';
      chainTo(ws);
    }
    if (pr.ring) {
      // ring modulation: the signal times a low sine → metallic robot tone
      const rm = ctx.createGain();
      rm.gain.value = 0;
      const osc = keep(ctx.createOscillator());
      osc.frequency.value = pr.ring;
      osc.connect(rm.gain);
      osc.start();
      chainTo(rm);
      const make = ctx.createGain();
      make.gain.value = 1.3; // ring mod keeps ~0.7 of the RMS — match loudness without clipping
      chainTo(make);
    }
    if (pr.delay || pr.reverb) {
      const fxDry = keep(ctx.createGain());
      const fxWet = keep(ctx.createGain());
      fxDry.gain.value = 1 - (pr.wet ?? 0.4) * 0.5;
      fxWet.gain.value = pr.wet ?? 0.4;
      const sum = keep(ctx.createGain());
      n.connect(fxDry).connect(sum);
      if (pr.delay) {
        const d = keep(ctx.createDelay(2));
        d.delayTime.value = pr.delay;
        const fb = keep(ctx.createGain());
        fb.gain.value = pr.fb ?? 0.4;
        n.connect(d);
        d.connect(fb).connect(d);
        d.connect(fxWet);
      } else {
        const conv = keep(ctx.createConvolver());
        const len = Math.round(ctx.sampleRate * pr.reverb);
        const ir = ctx.createBuffer(2, len, ctx.sampleRate);
        // deterministic noise so preview and export use the same room
        let seed = 12345;
        for (let ch = 0; ch < 2; ch++) {
          const d = ir.getChannelData(ch);
          for (let i = 0; i < len; i++) {
            seed = (seed * 16807) % 2147483647;
            d[i] = ((seed / 2147483647) * 2 - 1) * Math.pow(1 - i / len, 2.4);
          }
        }
        conv.buffer = ir;
        n.connect(conv).connect(fxWet);
      }
      fxWet.connect(sum);
      n = sum;
    }
    n.connect(wet).connect(vOut);
  };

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
      // Noise Cancellation: inserted between the pitch stage and the EQ the first time it's switched on,
      // then kept (bypassed at amount 0) so turning it off/on doesn't rebuild the graph.
      const dn = denoiseOf(c);
      if (dn > 0.001 && !dnNode) {
        try {
          dnNode = new AudioWorkletNode(ctx, 'flare-denoise', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2] });
          post.disconnect(eq[0]);
          post.connect(dnNode).connect(eq[0]);
        } catch {
          dnNode = null;
          loadPitchWorklet(ctx);
        }
      }
      if (dnNode) dnNode.parameters.get('amount').value = dn;
      const vp = voicePreset(c);
      const vm = vp ? voiceMix(c) : 0;
      const vk = vp ? vp.id : '';
      if (vk !== voiceKey) {
        voiceKey = vk;
        buildVoice(vp);
      }
      if (voiceMixNodes) {
        voiceMixNodes.dry.gain.value = 1 - vm;
        voiceMixNodes.wet.gain.value = vm;
      }
    },
  };
  return chain;
}
