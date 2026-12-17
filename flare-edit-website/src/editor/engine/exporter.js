/*
 * Frame-accurate offline export.
 *
 * Instead of screen-recording real-time playback (which drops frames, depends on the
 * tab staying visible and can miss short-lived text), every frame is rendered at its
 * exact timeline time with the same renderer as the preview, then encoded with
 * WebCodecs. Audio is mixed offline with the same volumes, fades, EQ and speed.
 * The file is exactly frames / fps long.
 */
import { createChain, loadPitchWorklet, needsWorklet, volumeAt, panAt } from './audiofx.js';
import { duckGainAt, prepareDucking } from '../v2/analysis.js';
import { srcHooks, needsFaces, needsMask } from './srcfx.js';
import { renderProject } from '../splits.js';
import {
  Output, Mp4OutputFormat, WebMOutputFormat, BufferTarget, StreamTarget, CanvasSource, AudioBufferSource,
  getFirstEncodableVideoCodec, getFirstEncodableAudioCodec, QUALITY_HIGH, Quality,
} from 'mediabunny';
import { getProject, projectDuration, clipDuration, clipEnd } from '../store.js';
import { engine } from './engine.js';
import { mediaFiles, decodeAudio } from './media.js';

export const canExportOffline = () => typeof window !== 'undefined' && 'VideoEncoder' in window && 'AudioEncoder' in window;

/**
 * Bits per pixel per frame for each Bit rate choice. The video bitrate is
 * width × height × fps × bpp, so 60 fps gets twice the bits of 30 fps and every frame keeps
 * the same quality; nothing is lowered for long timelines.
 * 1080p: Recommended ≈ 14 Mb/s at 30 fps / 29 Mb/s at 60 fps.
 */
export const BPP = { draft: 0.12, high: 0.23, max: 0.4 };
export const videoBitrate = (width, height, fps, quality = 'high') => Math.round(width * height * fps * (BPP[quality] || BPP.high));

/*
 * Rate control per codec (measured on a 10 s 4K test with motion and grain, brightness PSNR vs the editor frame):
 * H.264 / HEVC / VP9 honour the bitrate (720p–4K 50–53 dB, 8K VP9 55 dB — visually lossless).
 * Chrome's AV1 encoder does not: at 10K it wrote 6 Mb/s of 400 asked (37 dB, visibly soft). AV1 therefore encodes
 * at constant quality (quantizer 0–63, lower = better; 30 → 54 dB at 10K), with the bitrate as fallback.
 */
const AV1_QUANTIZER = { draft: 40, high: 30, max: 22 };
export const rateFor = (codec, bitrate, quality = 'high') => (codec === 'av1' ? new Quality({ quantizer: AV1_QUANTIZER[quality] ?? AV1_QUANTIZER.high, bitrate }) : bitrate);


/*
 * Hardware check. A codec string at a level high enough for the frame size (4K60, or the top level
 * for 8K / 10K — the same level mediabunny writes into the file) is asked of this device's
 * WebCodecs encoder with the exact size, frame rate and bitrate of the chosen export, first
 * on the GPU ('prefer-hardware'), then on any encoder. Nothing is ever lowered to make it fit:
 * an unsupported combination is reported to the user instead.
 * (H.264 / H.265 stop at about 4K; 8K needs VP9 or AV1, 10K needs AV1 — usually encoded on the CPU.)
 */
const PROBE_4K = { avc: 'avc1.640034', hevc: 'hvc1.1.6.L156.B0', vp9: 'vp09.00.51.08', av1: 'av01.0.13M.08', vp8: 'vp8' };
const PROBE_8K = { avc: 'avc1.64003E', hevc: 'hvc1.1.6.L186.B0', vp9: 'vp09.00.62.08', av1: 'av01.0.19M.08', vp8: 'vp8' };
const probeCodec = (codec, width, height) => (width * height > 4096 * 2176 ? PROBE_8K : PROBE_4K)[codec];
const probeCache = new Map();
export async function probeEncoder(codec, width, height, fps, bitrate) {
  const key = [codec, width, height, fps, bitrate].join('|');
  if (probeCache.has(key)) return probeCache.get(key);
  const run = (async () => {
    const id = probeCodec(codec, width, height);
    if (typeof VideoEncoder === 'undefined' || !id) return { ok: false, hardware: false };
    const base = { codec: id, width, height, framerate: fps, bitrate };
    for (const hardwareAcceleration of ['prefer-hardware', 'no-preference']) {
      try {
        const r = await VideoEncoder.isConfigSupported({ ...base, hardwareAcceleration });
        if (r.supported) return { ok: true, hardware: hardwareAcceleration === 'prefer-hardware' };
      } catch {
        /* invalid for this device */
      }
    }
    return { ok: false, hardware: false };
  })();
  probeCache.set(key, run);
  return run;
}

/** Rough device memory budget (bytes) for an export held in memory before download. */
export const memoryBudget = () => Math.max(1, Math.min(8, navigator.deviceMemory || 4)) * 1e9 * 0.3;

/** Pick codecs the browser can actually encode for this container. */
export const VIDEO_CODECS = {
  mp4: ['avc', 'hevc', 'vp9', 'av1'],
  webm: ['vp9', 'vp8', 'av1'],
};
export const CODEC_LABEL = { avc: 'H.264', hevc: 'H.265 / HEVC', vp9: 'VP9', vp8: 'VP8', av1: 'AV1', aac: 'AAC', opus: 'Opus', vorbis: 'Vorbis' };

export async function pickCodecs(container, width, height, prefer, channels = 2, bitrate) {
  const mp4 = container === 'mp4';
  const list = VIDEO_CODECS[mp4 ? 'mp4' : 'webm'];
  const order = prefer && list.includes(prefer) ? [prefer, ...list.filter((c) => c !== prefer)] : list;
  const video = await getFirstEncodableVideoCodec(order, { width, height, ...(bitrate ? { bitrate } : {}) });
  const audio = await getFirstEncodableAudioCodec(mp4 ? ['aac', 'opus'] : ['opus', 'vorbis'], { numberOfChannels: channels, sampleRate: 48000 });
  return { video, audio };
}

/** Video codecs this browser can actually encode for a container at this size. */
export async function encodableVideoCodecs(container, width, height, bitrate, fps = 30) {
  const out = [];
  for (const c of VIDEO_CODECS[container === 'mp4' ? 'mp4' : 'webm']) {
    try {
      if (!(await getFirstEncodableVideoCodec([c], { width, height, ...(bitrate ? { bitrate } : {}) }))) continue;
      const hw = await probeEncoder(c, width, height, fps, bitrate);
      if (hw.ok) out.push({ codec: c, hardware: hw.hardware });
    } catch {
      /* not supported */
    }
  }
  return out;
}

/** Fold a stereo mix down to one channel. */
function toMono(buf) {
  const out = new AudioBuffer({ numberOfChannels: 1, length: buf.length, sampleRate: buf.sampleRate });
  const m = out.getChannelData(0);
  const l = buf.getChannelData(0);
  const r = buf.numberOfChannels > 1 ? buf.getChannelData(1) : l;
  for (let i = 0; i < m.length; i++) m[i] = (l[i] + r[i]) * 0.5;
  return out;
}

/* ------------------------------------------------------------------ */
/* Offline audio mix                                                   */
/* ------------------------------------------------------------------ */
const decoded = new Map(); // mediaId -> AudioBuffer | null
export async function bufferFor(media) {
  if (decoded.has(media.id)) return decoded.get(media.id);
  let buf = null;
  let file = mediaFiles.get(media.id);
  if (!file && media.url) {
    // Voice-overs / generated audio only have an object URL.
    try {
      file = await (await fetch(media.url)).blob();
    } catch {
      file = null;
    }
  }
  if (file) {
    try {
      buf = await decodeAudio(file);
    } catch {
      buf = null; // video without an audio track
    }
  }
  decoded.set(media.id, buf);
  return buf;
}

export async function mixAudio(duration, sampleRate = 48000) {
  const p = renderProject(getProject());
  const length = Math.max(1, Math.ceil(duration * sampleRate));
  const ctx = new OfflineAudioContext(2, length, sampleRate);
  await prepareDucking(p);
  let sources = 0;
  for (const c of p.clips) {
    if (c.kind !== 'audio' && c.kind !== 'video') continue;
    const track = p.tracks.find((t) => t.id === c.trackId);
    if (!track || track.muted || c.muted || (c.kind === 'video' && c.audioDetached)) continue;
    const media = p.media.find((m) => m.id === c.mediaId);
    if (!media || (c.kind === 'video' && media.hasAudio === false)) continue;
    const buf = await bufferFor(media);
    if (!buf) continue;

    const start = c.start;
    const dur = clipDuration(c);
    const end = Math.min(duration, start + dur);
    if (end <= start) continue;
    const tv = track.volume ?? 1;
    const speed = c.speed || 1;

    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = speed;
    // Identical chain to the preview. The preview keeps pitch when speed changes (preservesPitch),
    // so here the pitch shifter also cancels the pitch change that playbackRate introduces.
    const speedSemis = Math.abs(speed - 1) > 1e-3 ? -12 * Math.log2(speed) : 0;
    if (needsWorklet(c) || speedSemis) await loadPitchWorklet(ctx);
    const chain = createChain(ctx);
    chain.apply(c, speedSemis);
    // Volume (keyframes) × fades and balance (keyframes), sampled every 20 ms like the preview.
    const fi = Math.min(c.fadeIn || 0, dur / 2);
    const fo = Math.min(c.fadeOut || 0, dur / 2);
    const gainAt = (local) => {
      let v = volumeAt(c, local) * tv;
      if (fi > 0) v *= Math.max(0, Math.min(1, local / fi));
      if (fo > 0) v *= Math.max(0, Math.min(1, (dur - local) / fo));
      if (c.duck?.on && v > 0) v *= duckGainAt(p, c, start + local);
      return v;
    };
    const animatedPan = !!c.keyframes?.['audio.pan']?.length;
    chain.gain.gain.setValueAtTime(gainAt(0), start);
    chain.pan.pan.setValueAtTime(Math.max(-1, Math.min(1, panAt(c, 0) / 100)), start);
    const STEP = 0.02;
    for (let lt = STEP; start + lt < end; lt += STEP) {
      chain.gain.gain.linearRampToValueAtTime(gainAt(lt), start + lt);
      if (animatedPan) chain.pan.pan.linearRampToValueAtTime(Math.max(-1, Math.min(1, panAt(c, lt) / 100)), start + lt);
    }
    chain.gain.gain.linearRampToValueAtTime(gainAt(end - start), end);
    src.connect(chain.input);
    chain.output.connect(ctx.destination);
    // offset & duration are in source seconds
    src.start(start, Math.max(0, c.in), Math.max(0.001, (end - start) * speed));
    sources++;
  }
  if (!sources) return null;
  return ctx.startRendering();
}

/* ------------------------------------------------------------------ */
/* Export                                                              */
/* ------------------------------------------------------------------ */
/**
 * @returns {Promise<{blob: Blob, ext: string, codecs: object, frames: number, duration: number}>}
 */
export async function exportProject({ width, height, fps = 30, container = 'mp4', quality = 'high', videoCodec, channels = 2, writable = null, from = null, to = null, audio: withAudio = true, hardware: hwPref }, onProgress, signal = {}) {
  const duration = projectDuration(getProject());
  if (duration <= 0) throw new Error('The timeline is empty.');
  // Optional range (Render Preview sections): frames [f0, f1) of the timeline, timestamps start at 0.
  const ranged = from != null;
  const f0 = ranged ? Math.max(0, Math.round(from * fps)) : 0;
  const f1 = ranged ? Math.max(f0 + 1, Math.round(Math.min(duration, to ?? duration) * fps)) : Math.max(1, Math.round(duration * fps));
  const frames = f1 - f0;

  const bitrate = videoBitrate(width, height, fps, quality);
  // Never switch container, size, frame rate or bitrate behind the user's back.
  const codecs = await pickCodecs(container, width, height, videoCodec, channels, bitrate);
  const hw = codecs.video ? await probeEncoder(codecs.video, width, height, fps, bitrate) : { ok: false };
  if (!codecs.video || !hw.ok) {
    throw new Error(`This device's video encoder can't produce ${width}×${height} at ${fps} fps (${container.toUpperCase()}). Choose a lower resolution or frame rate, or another format.`);
  }

  // Large exports stream straight into the chosen file instead of being held in memory.
  const target = writable ? new StreamTarget(writable, { chunked: true }) : new BufferTarget();
  const output = new Output({
    format: container === 'mp4' ? new Mp4OutputFormat({ fastStart: writable ? false : 'in-memory' }) : new WebMOutputFormat(),
    target,
  });

  let audioUsed = false;
  // AI tools (Face Mosaic, Relight, Portrait Cutout) need their models before the first frame.
  if (getProject().clips.some((c) => needsFaces(c) || needsMask(c))) {
    onProgress?.(0, 'Loading AI models…');
    await import('../ai/runtime.js');
    await srcHooks.prepare?.(getProject());
  }
  await engine.beginOffline(width, height);
  try {
    const videoSource = new CanvasSource(engine.canvas, { codec: codecs.video, bitrate: rateFor(codecs.video, bitrate, quality), keyFrameInterval: 2, latencyMode: 'quality', hardwareAcceleration: hwPref || (hw.hardware ? 'prefer-hardware' : 'no-preference') });
    output.addVideoTrack(videoSource, { frameRate: fps });

    if (withAudio) onProgress?.(0, 'Mixing audio…');
    const mixed = codecs.audio && withAudio && !ranged ? await mixAudio(frames / fps) : null;
    const audio = mixed && channels === 1 ? toMono(mixed) : mixed;
    let audioSource = null;
    if (audio) {
      audioSource = new AudioBufferSource({ codec: codecs.audio, bitrate: QUALITY_HIGH });
      output.addAudioTrack(audioSource);
    }

    await output.start();
    if (audioSource) await audioSource.add(audio);
    audioUsed = !!audioSource;

    for (let i = 0; i < frames; i++) {
      if (signal.cancelled) {
        await output.cancel();
        throw new Error('cancelled');
      }
      const t = (f0 + i) / fps;
      await engine.renderAt(t);
      await videoSource.add(i / fps, 1 / fps);
      if (i % 3 === 0) onProgress?.((i + 1) / frames, `Rendering frame ${i + 1} of ${frames}…`);
    }
    onProgress?.(1, 'Finalizing…');
    await output.finalize();
  } finally {
    engine.endOffline();
  }

  const ext = container === 'mp4' ? 'mp4' : 'webm';
  return {
    blob: writable ? null : new Blob([target.buffer], { type: ext === 'mp4' ? 'video/mp4' : 'video/webm' }),
    hardware: hw.hardware,
    ext,
    codecs: { ...codecs, container, hasAudio: !!audioUsed },
    width,
    height,
    fps,
    bitrate,
    frames,
    duration: frames / fps,
  };
}

/**
 * Short side (px) at which the sharpest video / photo on the timeline fills this project's frame
 * pixel-for-pixel — e.g. 2160 for 4K footage in a 16:9 project. The export dialog starts there (as far
 * as the plan allows), so nothing is scaled down unless the user chooses a smaller size.
 */
export function sourceShortSide(p, aspects) {
  const [aw, ah] = aspects[p.aspect] || aspects['16:9'];
  let k = 0;
  for (const c of p.clips) {
    if (c.kind !== 'video' && c.kind !== 'image') continue;
    const m = p.media.find((x) => x.id === c.mediaId);
    if (m?.width && m?.height) k = Math.max(k, Math.min(m.width / aw, m.height / ah));
  }
  return Math.round(k * Math.min(aw, ah));
}

/**
 * Snapshot size: the project's aspect ratio at the native resolution of the sharpest source on
 * screen at time t (a 4K clip gives a 4K PNG, a 10K photo a 10K PNG — never a downscaled preview),
 * at least 1080p and at most 10K (5760p short side).
 */
export function snapshotSize(aspect, t, aspects) {
  const [aw, ah] = aspects[aspect] || aspects['16:9'];
  const p = getProject();
  let k = 1080 / Math.min(aw, ah); // 1080p floor
  for (const a of engine.activeAt(t)) {
    const c = a.clip;
    if (c.kind !== 'video' && c.kind !== 'image') continue;
    const m = p.media.find((x) => x.id === c.mediaId);
    if (!m?.width || !m?.height) continue;
    // The scale at which this source covers the frame pixel-for-pixel.
    k = Math.max(k, Math.min(m.width / aw, m.height / ah));
  }
  k = Math.min(k, 5760 / Math.min(aw, ah));
  return [Math.round((aw * k) / 2) * 2, Math.round((ah * k) / 2) * 2];
}

/** Render the current preview frame at full project resolution as a PNG blob. */
export async function snapshotFrame(width, height) {
  const t = engine.t;
  await engine.beginOffline(width, height);
  try {
    await engine.renderAt(t);
    return await new Promise((res, rej) => engine.canvas.toBlob((b) => (b ? res(b) : rej(new Error('Snapshot failed'))), 'image/png'));
  } finally {
    engine.endOffline();
  }
}

export { clipEnd };
