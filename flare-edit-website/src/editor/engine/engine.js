import { drawKineticText, drawMograph, softBlur } from './motion.js';
import { getProject, getUI, subscribe, clipDuration, clipEnd, projectDuration, ASPECTS, setUI, toast } from '../store.js';
import { SEG, segRanges, segSigs, audioSig } from './rendercache.js';
import { timeStore, FPS } from '../timeStore.js';
import { createChain, loadPitchWorklet, volumeAt, panAt } from './audiofx.js';
import { duckGainAt } from '../v2/analysis.js';
import { stabAt } from '../v2/stabilize.js';
import { renderProject, splitById, polyLabel, polyBox, slotMotion } from '../splits.js';
import { effectById, lutById, getMasks, transitionById } from '../library.js';
import { composeEffect, renderTransition } from './fxpack.js';
import './fxpack2.js'; // registers the extended transitions / effects
import './fxpack3.js'; // photo templates
import './fxpack4.js';
import './fxpack5.js'; // split / strobe, warp / spin transitions // romantic / anime / light transitions, frames & overlays
import './flarepack.js'; // FLARE EDIT Originals: the expanded transitions / effects
import './artpack.js'; // themed art transitions (festive, sports, manga, VFX, paper, credits …)
import { gradeFilter, colorValues } from './colorgrade.js';
import { drawDesignTitle } from './titledesigns.js';
import { drawTextFx, hasTextFx } from './textfx.js';
import { filterById, filterCss, paintFilter } from './filters.js';
import { hasGrade, applyGrade } from './gradegl.js';
import { hasSrcFx, processSource } from './srcfx.js';
import { renderVfx, isVfx, vfxName, vfxCards, loadVfxCards, prepareVfx } from './vfx/index.js';
import { drawGenerated } from './generators.js';

/** Hooks filled in by the ULTRA AI runtime once its models are loaded. */
export const aiHooks = { cutout: null, reframeCenter: null };

/* ------------------------------------------------------------------ */
/* Device-aware preview quality                                        */
/* ------------------------------------------------------------------ */
export const PREVIEW_KEY = 'fe.previewLong';
/** GPU class from the WebGL renderer string: 'low' (software / basic), 'high' (discrete-class), else 'mid'. */
export function gpuInfo() {
  try {
    const gl = document.createElement('canvas').getContext('webgl');
    const ext = gl?.getExtension('WEBGL_debug_renderer_info');
    const name = (ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) || '';
    const tier = !gl || /swiftshader|llvmpipe|software|basic render|microsoft basic/i.test(name) ? 'low' : /nvidia|geforce|rtx|quadro|radeon\s*(rx|pro)|arc\s*a|apple m\d\s*(pro|max|ultra)/i.test(name) ? 'high' : 'mid';
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return { name, tier };
  } catch {
    return { name: '', tier: 'mid' };
  }
}
/** The user's saved preview quality, otherwise one picked for this device's CPU, RAM, GPU and screen. */
export function previewDefault() {
  try {
    const saved = Number(localStorage.getItem(PREVIEW_KEY));
    if ([1280, 1920, 2560, 3840].includes(saved)) return saved;
  } catch {
    /* storage unavailable */
  }
  if (typeof navigator === 'undefined') return 1920;
  const cores = navigator.hardwareConcurrency || 4;
  const mem = navigator.deviceMemory || 4; // GB (browsers report at most 8)
  const gpu = gpuInfo().tier;
  const screenLong = Math.max(screen.width, screen.height) * (window.devicePixelRatio || 1);
  if (gpu === 'low' || cores <= 2 || mem <= 2) return 1280;
  if (gpu === 'high' && cores >= 8 && mem >= 8 && screenLong >= 2560) return 2560;
  return 1920;
}

const ease = (p) => (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** An SVG unsharp kernel (strength a) usable as a canvas filter: `url(#id)`. Created once per strength. */
function sharpenFilter(a) {
  const id = `fe-sharpen-${Math.round(a * 100)}`;
  if (document.getElementById(id)) return id;
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('width', '0');
  svg.setAttribute('height', '0');
  svg.setAttribute('aria-hidden', 'true');
  svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none';
  const filter = document.createElementNS(NS, 'filter');
  filter.id = id;
  filter.setAttribute('color-interpolation-filters', 'sRGB');
  const m = document.createElementNS(NS, 'feConvolveMatrix');
  m.setAttribute('order', '3');
  m.setAttribute('kernelMatrix', `0 ${-a} 0 ${-a} ${1 + 4 * a} ${-a} 0 ${-a} 0`);
  m.setAttribute('edgeMode', 'duplicate');
  m.setAttribute('preserveAlpha', 'true');
  filter.appendChild(m);
  svg.appendChild(filter);
  document.body.appendChild(svg);
  return id;
}

export { kfValue } from './keyframes.js';
import { kfValue } from './keyframes.js';

let noiseCanvas;
function noise() {
  if (noiseCanvas) return noiseCanvas;
  noiseCanvas = document.createElement('canvas');
  noiseCanvas.width = noiseCanvas.height = 256;
  const ctx = noiseCanvas.getContext('2d');
  const img = ctx.createImageData(256, 256);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.random() * 255;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return noiseCanvas;
}

class Engine {
  constructor() {
    this.canvas = null;
    this.ctx = null;
    this.W = 1280;
    this.H = 720;
    this.els = new Map(); // clipId -> HTMLMediaElement
    this.images = new Map(); // mediaId -> HTMLImageElement
    this.frames = new Map(); // clipId -> last good video frame (canvas)
    this.srcMap = new Map(); // clipId -> where the source picture lands on the canvas (AI-tool overlays)
    this.nodes = new WeakMap(); // element -> audio nodes
    this.layers = [];
    this.playing = false;
    this.t = 0;
    this.raf = 0;
    this.drawQueued = false;
    this.exportState = null;
    this.previewLong = previewDefault(); // preview quality: the user's choice, else picked for this device (export is separate)
    this.previewFps = 30; // preview frame-rate cap while playing (24 / 30 / 60)
    this.lastDraw = 0;
    // Render Preview cache, per timeline section: index -> { sig, key, url, video } (see rendercache.js)
    this.segs = new Map();
    this.segKey = '';
    this.segStatus = '';
    this.renderingSeg = -1;
    this.mix = null; // pre-mixed soundtrack for rendered playback: { sig, buf }
    this.cachePlay = null; // set while playing from the section cache
    this.mixSrc = null;
    this.lagFrames = 0;
    this.lagHinted = false;
    this.host = document.createElement('div');
    this.host.style.cssText = 'position:fixed;left:-9999px;top:0;width:2px;height:2px;overflow:hidden;opacity:0;pointer-events:none';
    document.body.appendChild(this.host);
    subscribe(() => {
      this.syncSize();
      this.gc();
      // Project went empty (everything deleted / cleared): fully reset the preview.
      const empty = getProject().clips.length === 0;
      if (empty && !this.wasEmpty) this.resetEmpty();
      this.wasEmpty = empty;
      // An edit only invalidates the rendered sections it touches (never affects export).
      if (!this.offline && (getProject() !== this.segProj || this.segKey !== this.segKeyNow())) {
        this.segProj = getProject();
        this.checkSegs();
      }
      this.sync();
      this.requestDraw();
    });
  }

  /* ---------------- canvas ---------------- */
  attach(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.syncSize(true);
    this.requestDraw();
  }

  syncSize(force) {
    if (!this.canvas || this.exportState || this.offline) return;
    const [aw, ah] = ASPECTS[getProject().aspect] || ASPECTS['16:9'];
    const k = this.previewLong / Math.max(aw, ah);
    const W = Math.round(aw * k);
    const H = Math.round(ah * k);
    if (force || W !== this.W || H !== this.H) this.setSize(W, H);
  }

  setSize(W, H) {
    this.W = W;
    this.H = H;
    if (this.canvas) {
      this.canvas.width = W;
      this.canvas.height = H;
    }
    this.layers.forEach((l) => {
      l.width = W;
      l.height = H;
    });
  }

  layer(i) {
    while (this.layers.length <= i) {
      const c = document.createElement('canvas');
      c.width = this.W;
      c.height = this.H;
      this.layers.push(c);
    }
    return this.layers[i];
  }

  /* ---------------- media elements ---------------- */
  elementFor(clip, media) {
    let el = this.els.get(clip.id);
    if (el && el.dataset.media === media.id) return el;
    if (el) this.disposeEl(clip.id);
    el = document.createElement(clip.kind === 'audio' ? 'audio' : 'video');
    el.dataset.media = media.id;
    el.preload = 'auto';
    el.playsInline = true;
    el.src = media.url;
    el.preservesPitch = true;
    el.addEventListener('seeked', () => {
      this.snapshot(clip.id, el);
      this.requestDraw();
    });
    el.addEventListener('loadeddata', () => {
      this.sync();
      this.requestDraw();
    });
    this.host.appendChild(el);
    this.els.set(clip.id, el);
    this.connectAudio(el);
    return el;
  }

  imageFor(media) {
    let img = this.images.get(media.id);
    if (!img) {
      img = new Image();
      img.src = media.url;
      img.onload = () => this.requestDraw();
      this.images.set(media.id, img);
    }
    return img;
  }

  disposeEl(id) {
    const el = this.els.get(id);
    if (!el) return;
    el.pause();
    el.removeAttribute('src');
    el.load();
    el.remove();
    this.els.delete(id);
    this.frames.delete(id);
  }

  gc() {
    const p = getProject();
    const ids = new Set(renderProject(p).clips.map((c) => c.id));
    for (const id of [...this.els.keys()]) if (!ids.has(id)) this.disposeEl(id);
    for (const id of [...this.frames.keys()]) if (!ids.has(id)) this.frames.delete(id);
    // Decoded stills of media that's no longer in the project.
    const mediaIds = new Set(p.media.map((m) => m.id));
    for (const id of [...this.images.keys()]) if (!mediaIds.has(id)) this.images.delete(id);
  }

  /** Empty project: stop, playhead to 0, drop every cached element / frame / layer and clear the canvas. */
  resetEmpty() {
    if (this.offline) return;
    this.playing = false;
    cancelAnimationFrame(this.raf);
    for (const id of [...this.els.keys()]) this.disposeEl(id);
    this.frames.clear();
    this.layers.forEach((l) => l.getContext('2d').clearRect(0, 0, l.width, l.height));
    this.t = 0;
    timeStore.set({ t: 0, playing: false });
    if (this.ctx) {
      this.ctx.save();
      this.ctx.setTransform(1, 0, 0, 1, 0, 0);
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      this.ctx.restore();
    }
  }

  /* ---------------- audio graph ---------------- */
  ensureAudio() {
    if (!this.ac) {
      this.ac = new (window.AudioContext || window.webkitAudioContext)();
      this.master = this.ac.createGain();
      this.master.connect(this.ac.destination);
      this.recDest = this.ac.createMediaStreamDestination();
      this.master.connect(this.recDest);
      // Live media → liveBus → master. Muted while rendered playback plays the pre-mixed soundtrack.
      this.liveBus = this.ac.createGain();
      this.liveBus.connect(this.master);
      // Level meter taps: master → splitter → one analyser per channel (L, R).
      const split = this.ac.createChannelSplitter(2);
      this.master.connect(split);
      this.meterTaps = [0, 1].map((ch) => {
        const a = this.ac.createAnalyser();
        a.fftSize = 1024;
        split.connect(a, ch);
        return a;
      });
      this.meterBuf = new Float32Array(1024);
      this.els.forEach((el) => this.connectAudio(el));
      loadPitchWorklet(this.ac); // ready before anyone touches Pitch
    }
    if (this.ac.state === 'suspended') this.ac.resume();
  }

  connectAudio(el) {
    if (!this.ac || this.nodes.has(el)) return;
    const src = this.ac.createMediaElementSource(el);
    // Same processing chain as export: channels → pitch → 10-band EQ → balance → gain.
    const chain = createChain(this.ac);
    src.connect(chain.input);
    chain.output.connect(this.liveBus || this.master);
    this.nodes.set(el, chain);
  }

  /** Current peak level per channel in dB ([L, R]); -Infinity when silent or audio isn't running. */
  meterLevels() {
    if (!this.meterTaps || this.ac?.state !== 'running') return [-Infinity, -Infinity];
    return this.meterTaps.map((a) => {
      const b = this.meterBuf;
      a.getFloatTimeDomainData(b);
      let pk = 0;
      for (let i = 0; i < b.length; i++) {
        const v = Math.abs(b[i]);
        if (v > pk) pk = v;
      }
      return pk > 0 ? 20 * Math.log10(pk) : -Infinity;
    });
  }

  setVolume(v) {
    this.ensureAudio();
    this.master.gain.value = v;
  }

  /* ---------------- timeline queries ---------------- */
  duration() {
    return projectDuration(getProject());
  }

  /** Visible clips at time t, bottom layer first, with dissolve "hold" frames. */
  activeAt(t) {
    const p = renderProject(getProject());
    const out = [];
    const visualTracks = p.tracks.filter((tr) => tr.kind === 'video').reverse();
    const textTracks = p.tracks.filter((tr) => tr.kind === 'text').reverse();
    for (const tr of [...visualTracks, ...textTracks]) {
      if (tr.hidden) continue;
      // By start time: where two clips overlap on a track (snapping off), the later one draws on top.
      const onTrack = p.clips.filter((c) => c.trackId === tr.id && !c.parentId).sort((a, b) => a.start - b.start);
      const titles = [];
      const win = (c) => {
        // A transition's window: [cut + offset, cut + offset + duration] (offset ≤ 0 starts it before the cut).
        const ti = c.transitionIn;
        if (!ti) return null;
        const a = c.start + Math.min(0, ti.offset || 0);
        return [a, a + ti.duration];
      };
      for (const c of onTrack) {
        if (t >= c.start && t < clipEnd(c)) {
          // After the cut: the incoming clip over the outgoing clip's last frame.
          const w = win(c);
          if (w && t < w[1]) {
            const prev = onTrack.find((o) => o.id !== c.id && Math.abs(clipEnd(o) - c.start) < 0.06);
            if (prev) out.push({ clip: prev, hold: true, next: c });
          }
          // Before the cut (transition moved earlier): outgoing clip live, incoming clip on its first frame.
          const nxt = onTrack.find((o) => o.id !== c.id && Math.abs(o.start - clipEnd(c)) < 0.06);
          const nw = nxt && win(nxt);
          if (nw && t >= nw[0] && t < nxt.start) {
            out.push({ clip: c, hold: false, next: nxt });
            out.push({ clip: nxt, hold: false, preroll: true });
            continue;
          }
          out.push({ clip: c, hold: false });
        }
      }
      // Titles attached to clips on this track draw on top of that track's footage.
      for (const ch of p.clips) {
        if (ch.parentId && ch.trackId === tr.id && t >= ch.start && t < clipEnd(ch)) titles.push({ clip: ch, hold: false });
      }
      out.push(...titles);
    }
    return out;
  }

  /**
   * On-canvas bounding box of a visual clip at the current time, after its
   * slot, fit, keyframed position / scale / rotation. Canvas pixels; x/y = centre.
   */
  clipBox(clip) {
    const W = this.W;
    const H = this.H;
    const local = this.t - clip.start;
    const kf = clip.keyframes || {};
    const tr = clip.transform;
    const scale = kfValue(kf.scale, local, tr.scale);
    const ox = kfValue(kf.x, local, tr.x);
    const oy = kfValue(kf.y, local, tr.y);
    const rot = kfValue(kf.rotation, local, tr.rotation);
    const R = clip.rect ? { x: clip.rect.x * W, y: clip.rect.y * H, w: clip.rect.w * W, h: clip.rect.h * H } : { x: 0, y: 0, w: W, h: H };
    const cx = R.x + R.w / 2;
    const cy = R.y + R.h / 2;
    let w = R.w;
    let h = R.h;
    let px = cx;
    let py = cy;
    if (clip.kind === 'text' && clip.text && this.ctx) {
      const tx = clip.text;
      const fs = tx.size * (H / 1080);
      const ctx = this.ctx;
      ctx.save();
      ctx.font = `${tx.italic ? 'italic ' : ''}${tx.weight} ${fs}px "${tx.font}", Inter, sans-serif`;
      if ('letterSpacing' in ctx) ctx.letterSpacing = `${(tx.letter || 0) * (H / 1080)}px`;
      const lines = tx.content.split('\n');
      w = Math.max(...lines.map((ln) => ctx.measureText(ln).width), fs * 0.6) + fs * 0.5;
      ctx.restore();
      h = lines.length * fs * 1.15 + fs * 0.3;
      const x0 = R.x + tx.x * R.w;
      px = tx.align === 'left' ? x0 + w / 2 - fs * 0.25 : tx.align === 'right' ? x0 - w / 2 + fs * 0.25 : x0;
      py = R.y + tx.y * R.h;
    } else if (clip.fit === 'contain') {
      const m = getProject().media.find((x) => x.id === clip.mediaId);
      const sa = m?.width ? m.width / m.height : W / H;
      if (sa > R.w / R.h) h = R.w / sa;
      else w = R.h * sa;
    }
    const a = (rot * Math.PI) / 180;
    const dx = (px - cx) * scale;
    const dy = (py - cy) * scale;
    return {
      x: cx + ox * W + dx * Math.cos(a) - dy * Math.sin(a),
      y: cy + oy * H + dx * Math.sin(a) + dy * Math.cos(a),
      w: w * scale * Math.abs(clip.off?.transform ? 1 : tr.sx ?? 1),
      h: h * scale * Math.abs(clip.off?.transform ? 1 : tr.sy ?? 1),
      rot,
    };
  }

  /** Top-most visible clip under a canvas point. */
  hitTest(x, y) {
    const list = this.activeAt(this.t).filter((a) => !a.hold && !a.clip.splitOf && a.clip.kind !== 'audio' && a.clip.kind !== 'effect' && a.clip.kind !== 'mograph').reverse();
    for (const { clip } of list) {
      const b = this.clipBox(clip);
      const a = (-b.rot * Math.PI) / 180;
      const dx = x - b.x;
      const dy = y - b.y;
      const lx = dx * Math.cos(a) - dy * Math.sin(a);
      const ly = dx * Math.sin(a) + dy * Math.cos(a);
      if (Math.abs(lx) <= b.w / 2 && Math.abs(ly) <= b.h / 2) return clip;
    }
    return null;
  }

  /* ---------------- transport ---------------- */
  play() {
    if (this.offline) return;
    this.ensureAudio();
    if (this.playing) return;
    const end = this.duration();
    if (end <= 0) return;
    if (this.t >= end - 0.02) this.t = 0;
    this.playing = true;
    this.last = performance.now();
    this.lastDraw = 0;
    this.lagFrames = 0;
    timeStore.set({ playing: true, t: this.t });
    // Rendered sections play from the cache with the pre-mixed soundtrack; other sections draw live.
    if (!this.exportState && this.segs.size && this.mix && this.mix.sig === audioSig(getProject())) this.startCachePlay();
    else this.sync();
    cancelAnimationFrame(this.raf);
    this.raf = requestAnimationFrame(this.tick);
  }

  pause() {
    this.playing = false;
    cancelAnimationFrame(this.raf);
    if (this.cachePlay) this.stopCachePlay();
    this.els.forEach((el) => el.pause());
    // Lock the playhead to the frame the video is actually showing, so pausing
    // doesn't trigger a re-seek (which would blank the frame while it decodes).
    const top = this.activeAt(this.t).filter((a) => !a.hold && a.clip.kind === 'video').pop();
    const el = top && this.els.get(top.clip.id);
    if (el && el.readyState >= 2 && !el.seeking) {
      const t = top.clip.start + (el.currentTime - top.clip.in) / (top.clip.speed || 1);
      if (Math.abs(t - this.t) < 0.3) this.t = clamp(t, 0, this.duration());
    }
    timeStore.set({ playing: false, t: this.t });
    this.sync();
    this.requestDraw();
  }

  toggle() {
    if (this.playing) this.pause();
    else this.play();
  }

  seek(t) {
    if (this.offline) return;
    this.t = clamp(t, 0, Math.max(0, this.duration()));
    timeStore.set({ t: this.t });
    if (this.cachePlay) {
      this.startMix();
      this.cachePlay.seg = -1;
    }
    this.sync();
    this.requestDraw();
  }

  step(frames) {
    this.pause();
    this.seek(Math.round((this.t + frames / FPS) * FPS) / FPS);
  }

  tick = (now) => {
    if (!this.playing) return;
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    const cp = this.cachePlay;
    // Rendered playback: the pre-mixed soundtrack is the clock (frames follow it, so A/V stay in sync).
    if (cp && this.mixSrc) this.t = Math.min(this.ac.currentTime - this.mixT0, this.duration());
    else this.t += dt;
    const end = this.duration();
    if (this.t >= end) {
      if (this.loop && !this.exportState && end > 0) {
        // Loop playback: jump back to the start and keep playing.
        this.t = 0;
        if (cp) {
          this.startMix();
          cp.seg = -1;
        }
        this.sync();
        this.raf = requestAnimationFrame(this.tick);
        return;
      }
      this.t = end;
      this.draw();
      if (this.exportState) {
        this.exportState.finish();
        return;
      }
      this.pause();
      return;
    }
    // Cap preview drawing at the preview frame rate (default 30 fps); audio / video elements keep running.
    if (cp) this.stepCache();
    else this.sync();
    if (now - this.lastDraw >= 1000 / this.previewFps - 2) {
      const t0 = performance.now();
      this.draw();
      this.lastDraw = now;
      if (!cp || cp.live) this.watchLag(performance.now() - t0);
    }
    timeStore.set({ t: this.t });
    this.exportState?.progress(this.t / end);
    this.raf = requestAnimationFrame(this.tick);
  };

  /** Keep every media element aligned with the timeline. */
  sync() {
    if (this.offline) return;
    const p = renderProject(getProject());
    const t = this.t;
    const holds = new Set(this.activeAt(t).filter((a) => a.hold).map((a) => a.clip.id));
    for (const c of p.clips) {
      if (c.kind === 'image') {
        // Preload stills so they're decoded before the playhead reaches them.
        const m = p.media.find((x) => x.id === c.mediaId);
        if (m) this.imageFor(m);
        continue;
      }
      if (c.kind !== 'video' && c.kind !== 'audio') continue;
      const media = p.media.find((m) => m.id === c.mediaId);
      if (!media) continue;
      const el = this.elementFor(c, media);
      const track = p.tracks.find((tr) => tr.id === c.trackId);
      const inRange = t >= c.start && t < clipEnd(c);
      const hold = holds.has(c.id);
      const nodes = this.nodes.get(el);
      if (!(inRange || hold) || !track) {
        if (!el.paused) el.pause();
        if (nodes) nodes.gain.gain.value = 0;
        // Pre-roll: park the next clip's video on its first frame ahead of the cut,
        // so playback switches instantly instead of freezing while it seeks.
        const ahead = c.start - t;
        if (track && ahead > 0 && ahead < 2.5 && el.readyState >= 1 && !el.seeking && Math.abs(el.currentTime - c.in) > 0.04) {
          this.seekEl(c.id, el, c.in);
        }
        continue;
      }
      const speed = clamp(c.speed || 1, 0.0625, 16);
      const target = hold ? Math.max(c.in, c.out - 0.05) : c.in + (t - c.start) * speed;
      if (el.readyState >= 1) {
        if (Math.abs(el.playbackRate - speed) > 1e-3) el.playbackRate = speed;
        if (this.playing && !hold) {
          if (el.paused) {
            // Resume in place when already on the right frame — no seek, no blank frame.
            if (Math.abs(el.currentTime - target) > 0.15) this.seekEl(c.id, el, target);
            el.play().catch(() => {});
          } else if (Math.abs(el.currentTime - target) > 0.3) {
            this.seekEl(c.id, el, target);
          }
        } else {
          if (!el.paused) el.pause();
          if (!el.seeking && Math.abs(el.currentTime - target) > 0.5 / FPS) this.seekEl(c.id, el, target);
        }
      }
      // Volume with fades, mute and track level
      const local = t - c.start;
      const dur = clipDuration(c);
      let v = c.muted || c.audioDetached || track.muted || hold ? 0 : volumeAt(c, local) * (track.volume ?? 1);
      if (c.fadeIn > 0) v *= clamp(local / c.fadeIn, 0, 1);
      if (c.fadeOut > 0) v *= clamp((dur - local) / c.fadeOut, 0, 1);
      if (c.duck?.on && v > 0) v *= duckGainAt(p, c, t); // Auto-ducking: music dips while someone speaks
      if (nodes) {
        nodes.gain.gain.value = v;
        nodes.pan.pan.value = clamp(panAt(c, local) / 100, -1, 1);
        nodes.apply(c);
        el.volume = 1;
      } else {
        el.volume = clamp(v, 0, 1);
      }
    }
  }

  requestDraw() {
    if (this.drawQueued || !this.ctx || this.offline) return;
    this.drawQueued = true;
    requestAnimationFrame(() => {
      this.drawQueued = false;
      this.draw();
    });
  }

  /* ---------------- Render Preview (section cache for smooth playback) ---------------- */
  segKeyNow() {
    return `${this.W}x${this.H}@${this.previewFps}`;
  }
  /** Drop only the sections whose content changed (all of them if preview size / fps changed), then publish the status bar. */
  checkSegs() {
    if (this.segKey !== this.segKeyNow()) {
      if (this.segs.size) this.dropRendered();
      this.segKey = this.segKeyNow();
    }
    const sigs = segSigs(getProject());
    for (const [i, sg] of [...this.segs]) if (sigs[i] !== sg.sig) this.dropSeg(i);
    this.publishSegs(sigs);
  }
  dropSeg(i) {
    const sg = this.segs.get(i);
    if (!sg) return;
    this.segs.delete(i);
    sg.video.pause();
    sg.video.removeAttribute('src');
    sg.video.load();
    sg.video.remove();
    URL.revokeObjectURL(sg.url);
  }
  /** ui.renderSegs: 'done' (rendered, up to date) | 'busy' (rendering now) | 'todo' per section. */
  publishSegs(sigs = segSigs(getProject())) {
    const states = sigs.map((sig, i) => (i === this.renderingSeg ? 'busy' : this.segs.get(i)?.sig === sig ? 'done' : 'todo'));
    const key = states.join(',');
    if (key === this.segStatus) return;
    this.segStatus = key;
    const cur = getUI().previewRender || {};
    const all = states.length > 0 && states.every((x) => x === 'done');
    setUI({ renderSegs: states, previewRender: cur.state === 'rendering' ? cur : { state: all ? 'ready' : 'none' } });
  }
  /** Rendered section at time t (null if not rendered / out of date / still loading). */
  segAt(t) {
    const sg = this.segs.get(Math.floor(t / SEG));
    return sg && sg.key === this.segKeyNow() && sg.video.readyState >= 2 ? sg : null;
  }
  dropRendered() {
    [...this.segs.keys()].forEach((i) => this.dropSeg(i));
    this.mix = null;
    this.segStatus = '';
    if (!this.offline) this.publishSegs();
  }
  startMix() {
    if (this.mixSrc) {
      try {
        this.mixSrc.stop();
      } catch {
        /* already stopped */
      }
      this.mixSrc.disconnect();
      this.mixSrc = null;
    }
    const buf = this.mix?.buf;
    if (!buf || !this.ac) return;
    const src = this.ac.createBufferSource();
    src.buffer = buf;
    src.connect(this.master);
    const at = clamp(this.t, 0, buf.duration);
    src.start(0, at);
    this.mixSrc = src;
    this.mixT0 = this.ac.currentTime - at;
  }
  startCachePlay() {
    this.cachePlay = { seg: -1, live: false };
    if (this.liveBus) this.liveBus.gain.value = 0;
    this.startMix();
    this.stepCache();
  }
  stopCachePlay() {
    const cp = this.cachePlay;
    this.cachePlay = null;
    if (this.mixSrc) {
      try {
        this.mixSrc.stop();
      } catch {
        /* already stopped */
      }
      this.mixSrc.disconnect();
      this.mixSrc = null;
    }
    const sg = cp && this.segs.get(cp.seg);
    if (sg) sg.video.pause();
    if (this.liveBus) this.liveBus.gain.value = 1;
  }
  /** While playing from the cache: rendered section → its video; unrendered section → live media (silent, the mix plays). */
  stepCache() {
    const cp = this.cachePlay;
    const i = Math.floor(this.t / SEG);
    const sg = this.segAt(this.t);
    if (cp.seg !== i) {
      const prev = this.segs.get(cp.seg);
      if (prev) {
        prev.video.pause();
        prev.video.currentTime = 0; // parked on its first frame for next time
      }
      cp.seg = i;
    }
    cp.live = !sg;
    if (!sg) return this.sync();
    this.els.forEach((el) => !el.paused && el.pause());
    const want = this.t - i * SEG;
    if (Math.abs(sg.video.currentTime - want) > 0.15) sg.video.currentTime = want;
    if (sg.video.paused) sg.video.play().catch(() => {});
  }
  /** Notice sustained slow frames and suggest Render Preview once per session. */
  watchLag(ms) {
    this.lagFrames = ms > 1000 / this.previewFps ? this.lagFrames + 1 : Math.max(0, this.lagFrames - 1);
    if (this.lagFrames > 20 && !this.lagHinted) {
      this.lagHinted = true;
      toast('Playback is lagging', 'Click Render in the preview bar for smooth playback. Export quality is not affected.');
    }
  }
  /**
   * Render Preview: render only the sections that are missing or out of date (same frame-accurate
   * renderer as export, at preview size / fps) and play them back. Rendered sections are kept;
   * the original media and the final export are untouched.
   */
  async renderPreview() {
    if (this.renderJob) return;
    if (!getProject().clips.length) return toast('Nothing to render', 'Add clips to the timeline first.');
    const { exportProject, canExportOffline, mixAudio } = await import('./exporter.js');
    if (!canExportOffline()) return toast('Render preview is not supported here', 'Use a recent Chrome or Edge, or the FLARE EDIT desktop app.', 'error');
    this.pause();
    this.checkSegs();
    const key = this.segKeyNow();
    const w = this.W;
    const h = this.H;
    const fps = this.previewFps;
    const ranges = segRanges(getProject());
    const sigs0 = segSigs(getProject());
    const todo = ranges.map((_, i) => i).filter((i) => this.segs.get(i)?.sig !== sigs0[i]);
    const aSig = audioSig(getProject());
    const mixOk = this.mix?.sig === aSig;
    if (!todo.length && mixOk) {
      this.segStatus = '';
      this.publishSegs();
      return toast('Already rendered', 'Every section is up to date — nothing needs rendering again.', 'success');
    }
    const framesOf = (i) => Math.max(1, Math.round(ranges[i][1] * fps) - Math.round(ranges[i][0] * fps));
    const total = todo.reduce((n, i) => n + framesOf(i), 0) || 1;
    let done = 0;
    let made = 0;
    let discarded = 0;
    const job = (this.renderJob = { cancelled: false });
    // Progress = frames actually encoded / frames this pass has to render.
    const prog = (x) => setUI({ previewRender: { state: 'rendering', progress: Math.max(0, Math.min(1, x)) } });
    prog(0);
    try {
      if (!mixOk) this.mix = { sig: aSig, buf: await mixAudio(projectDuration(getProject())) };
      for (const i of todo) {
        if (job.cancelled) throw new Error('cancelled');
        if (this.segKeyNow() !== key) throw new Error('changed');
        const now = segRanges(getProject());
        const sig = segSigs(getProject())[i];
        if (sig === undefined || !now[i]) continue; // the timeline got shorter
        if (this.segs.get(i)?.sig === sig) {
          done += framesOf(i);
          continue;
        }
        this.renderingSeg = i;
        this.publishSegs();
        const [a, b] = now[i];
        const out = await exportProject({ width: w, height: h, fps, container: 'mp4', quality: 'high', from: a, to: b, audio: false }, (p) => prog((done + p * framesOf(i)) / total), job);
        done += framesOf(i);
        // Edited while this section rendered: discard it (stays red) instead of showing stale frames.
        if (segSigs(getProject())[i] !== sig || this.segKeyNow() !== key) {
          discarded++;
          continue;
        }
        const url = URL.createObjectURL(out.blob);
        const video = document.createElement('video');
        video.muted = true;
        video.preload = 'auto';
        video.playsInline = true;
        video.src = url;
        this.host.appendChild(video);
        await new Promise((res) => {
          if (video.readyState >= 2) return res();
          video.addEventListener('loadeddata', res, { once: true });
          video.addEventListener('error', res, { once: true });
        });
        this.dropSeg(i);
        this.segs.set(i, { sig, key, url, video });
        made++;
        this.renderingSeg = -1;
        this.publishSegs();
        prog(done / total);
      }
      const skipped = ranges.length - todo.length;
      toast(
        'Preview rendered',
        `${made} section${made === 1 ? '' : 's'} rendered${skipped ? ` · ${skipped} already up to date (not rendered again)` : ''}${discarded ? ` · ${discarded} changed while rendering — render again` : ''}.`,
        'success',
      );
    } catch (e) {
      if (e.message === 'changed') toast('Render stopped', 'The preview size or frame rate changed. Render again when you are ready.');
      else if (e.message === 'cancelled') toast('Render cancelled', 'Sections already rendered are kept (green).');
      else toast('Render failed', e.message || 'Please try again.', 'error');
    } finally {
      this.renderJob = null;
      this.renderingSeg = -1;
      setUI({ previewRender: { state: 'none' } });
      this.segStatus = '';
      this.publishSegs();
    }
  }
  cancelRender() {
    if (this.renderJob) this.renderJob.cancelled = true;
  }

  /* ---------------- compositing ---------------- */
  draw() {
    const ctx = this.ctx;
    if (!ctx) return;
    const sg = !this.offline && this.playing && this.cachePlay ? this.segAt(this.t) : null;
    const rv = sg && sg.video;
    if (rv) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      ctx.filter = 'none';
      ctx.drawImage(rv, 0, 0, this.W, this.H);
      ctx.restore();
      return;
    }
    const p = renderProject(getProject());
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.filter = 'none';
    ctx.fillStyle = p.background || '#000';
    ctx.fillRect(0, 0, this.W, this.H);
    ctx.restore();
    // Resizing a canvas resets its state: keep high-quality scaling on every frame.
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    this.activeAt(this.t).forEach((a, i) => {
      try {
        this.drawClip(a.clip, a.hold, i, p, a.next, a.preroll);
      } catch (e) {
        console.warn('draw failed', e);
      }
    });
  }

  /** Keep a copy of the frame on screen so a seek never shows black. */
  snapshot(clipId, el) {
    if (el.tagName !== 'VIDEO' || el.readyState < 2 || el.seeking || !el.videoWidth) return;
    let c = this.frames.get(clipId);
    if (!c) {
      c = document.createElement('canvas');
      this.frames.set(clipId, c);
    }
    // Full resolution while exporting (a 2K/4K render must never fall back to a 1080p copy).
    const k = this.offline ? 1 : Math.min(1, Math.max(1920, this.previewLong) / Math.max(el.videoWidth, el.videoHeight));
    const w = Math.round(el.videoWidth * k);
    const h = Math.round(el.videoHeight * k);
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    }
    c.getContext('2d').drawImage(el, 0, 0, w, h);
  }

  seekEl(clipId, el, time) {
    this.snapshot(clipId, el);
    el.currentTime = time;
  }

  /**
   * Export upscaler: when a source is drawn k× larger than its own pixels (k ≥ 1.5), return a
   * 2× (or k×, if smaller) copy made with high-quality smoothing plus an unsharp kernel, so edges
   * stay crisp in 4K–10K exports of lower-resolution footage. Null when no enlargement is needed.
   */
  upscaled(src, k) {
    if (!(k >= 1.5) || typeof document === 'undefined') return null;
    const w0 = src.videoWidth || src.naturalWidth || src.width;
    const h0 = src.videoHeight || src.naturalHeight || src.height;
    if (!w0 || !h0 || w0 * h0 > 4096 * 2304) return null;
    // One sharpened 2× step; a second one for big enlargements (≥ 6×, e.g. 540p → 8K / 10K),
    // never beyond 4096 px wide so it stays fast.
    const steps = k >= 6 && w0 * 4 <= 4096 * 1.05 ? 2 : 1;
    let cur = src;
    let cw = w0;
    let ch = h0;
    for (let i = 0; i < steps; i++) {
      const f = i === 0 && steps === 1 ? Math.min(2, k) : 2;
      const w = Math.round(cw * f);
      const h = Math.round(ch * f);
      const key = i ? 'upCanvas2' : 'upCanvas';
      const c = this[key] || (this[key] = document.createElement('canvas'));
      if (c.width !== w || c.height !== h) {
        c.width = w;
        c.height = h;
      }
      const g = c.getContext('2d');
      g.imageSmoothingEnabled = true;
      g.imageSmoothingQuality = 'high';
      g.clearRect(0, 0, w, h);
      g.filter = `url(#${sharpenFilter(steps === 2 ? 0.4 : k >= 2.5 ? 0.42 : 0.3)})`;
      g.drawImage(cur, 0, 0, w, h);
      g.filter = 'none';
      cur = c;
      cw = w;
      ch = h;
    }
    return { c: cur, f: cw / w0 };
  }

  sourceFor(clip, p, local) {
    if (clip.kind === 'video') {
      const el = this.els.get(clip.id);
      if (el && el.readyState >= 2 && !el.seeking && el.videoWidth) return { src: el, sw: el.videoWidth, sh: el.videoHeight };
      const snap = this.frames.get(clip.id);
      return snap ? { src: snap, sw: snap.width, sh: snap.height } : null;
    }
    if (clip.kind === 'image') {
      const media = p.media.find((m) => m.id === clip.mediaId);
      if (!media) return null;
      const img = this.imageFor(media);
      if (!img.complete || !img.naturalWidth) return null;
      return { src: img, sw: img.naturalWidth, sh: img.naturalHeight };
    }
    if (clip.kind === 'generated') {
      const c = this.genCanvas || (this.genCanvas = document.createElement('canvas'));
      if (c.width !== this.W || c.height !== this.H) {
        c.width = this.W;
        c.height = this.H;
      }
      const g = c.getContext('2d');
      g.clearRect(0, 0, this.W, this.H);
      drawGenerated(g, this.W, this.H, clip.gen, local + clip.in);
      return { src: c, sw: this.W, sh: this.H };
    }
    if (clip.kind === 'color') return { color: clip.gen?.color || '#000', sw: this.W, sh: this.H };
    return null;
  }

  drawClip(clip, hold, index, p, next, preroll = false) {
    const W = this.W;
    const H = this.H;
    const dur = clipDuration(clip);
    const local = hold ? dur - 0.001 : preroll ? 0 : this.t - clip.start;
    if (clip.kind === 'effect') {
      this.drawEffectLayer(clip, local, dur, index);
      return;
    }
    if (clip.kind === 'mograph') {
      this.drawMographLayer(clip, local, dur, index);
      return;
    }
    if (clip.kind === 'split') {
      this.drawSplitFrame(clip, local, dur);
      return;
    }
    // Effects can cover only part of a clip (start/dur are clip-local seconds).
    if (clip.effects?.some((fx) => fx.start != null)) {
      clip = { ...clip, effects: clip.effects.filter((fx) => fx.start == null || (local >= fx.start && local < fx.start + (fx.dur ?? Infinity))) };
    }
    const kf = clip.keyframes || {};
    const tr = clip.transform;
    // Inspector section switches: a section that is switched off has no effect.
    const off = clip.off || {};
    const xf = !off.transform;
    const opacity = off.composite ? 1 : kfValue(kf.opacity, local, tr.opacity);
    const scale = xf ? kfValue(kf.scale, local, tr.scale) : 1;
    const ox = xf ? kfValue(kf.x, local, tr.x) : 0;
    const oy = xf ? kfValue(kf.y, local, tr.y) : 0;
    const rot = xf ? kfValue(kf.rotation, local, tr.rotation) : 0;
    const sxk = xf ? (tr.sx ?? 1) * (tr.flipX ? -1 : 1) : 1;
    const syk = xf ? (tr.sy ?? 1) * (tr.flipY ? -1 : 1) : 1;

    const R = clip.rect ? { x: clip.rect.x * W, y: clip.rect.y * H, w: clip.rect.w * W, h: clip.rect.h * H } : { x: 0, y: 0, w: W, h: H };
    const cx = R.x + R.w / 2;
    const cy = R.y + R.h / 2;

    // Transition progress (eased)
    // Transition-in progress along its (movable) window around the cut.
    const tiRaw = !hold && clip.transitionIn ? (this.t - (clip.start + Math.min(0, clip.transitionIn.offset || 0))) / clip.transitionIn.duration : 1;
    const tin = tiRaw >= 0 && tiRaw < 1 ? ease(clamp(tiRaw, 0, 1)) : 1;
    const tout = !hold && clip.transitionOut && dur - local < clip.transitionOut.duration ? ease(clamp((dur - local) / clip.transitionOut.duration, 0, 1)) : 1;

    const L = this.layer(index % 6);
    const l = L.getContext('2d');
    l.setTransform(1, 0, 0, 1, 0, 0);
    l.globalCompositeOperation = 'source-over';
    l.globalAlpha = 1;
    l.filter = 'none';
    // Scale footage with high-quality filtering: the browser default ('low') aliases and softens
    // when e.g. 4K footage is drawn at 1080p or 1080p footage at 4K.
    l.imageSmoothingEnabled = true;
    l.imageSmoothingQuality = 'high';
    l.clearRect(0, 0, W, H);
    l.save();

    // Split Screen clip slot: the slot shape is fixed; position / scale move the picture inside it.
    if (clip.slotFixed && clip.poly?.length > 2) {
      l.beginPath();
      clip.poly.forEach(([px, py], i) => (i ? l.lineTo(px * W, py * H) : l.moveTo(px * W, py * H)));
      l.closePath();
      l.clip();
    }
    // Layer transform around the slot centre
    l.translate(cx + ox * W, cy + oy * H);
    l.rotate((rot * Math.PI) / 180);
    l.scale(scale * sxk, scale * syk);
    l.translate(-cx, -cy);

    // Split-screen slot clipping (masks are applied afterwards as a soft alpha layer).
    if (clip.rect && !clip.slotFixed) {
      l.beginPath();
      if (clip.poly?.length > 2) {
        // Template slot: any polygon (diagonals, curves, chevrons…)
        clip.poly.forEach(([px, py], i) => (i ? l.lineTo(px * W, py * H) : l.moveTo(px * W, py * H)));
        l.closePath();
      } else l.rect(R.x, R.y, R.w, R.h);
      l.clip();
    }
    // V2 Stabilization: shift the picture along the smoothed camera path (zoomed to hide the edges).
    if (clip.kind === 'video' && clip.stab?.on) {
      const st = stabAt(clip, (clip.in || 0) + Math.max(0, local) * (clip.speed || 1));
      if (st) {
        l.translate(cx, cy);
        l.scale(st.zoom, st.zoom);
        l.translate(-cx + st.dx * R.w, -cy + st.dy * R.h);
      }
    }
    const mv = this.maskValues(clip);

    if (clip.kind === 'text') {
      this.drawText(l, clip, local, dur, R);
    } else {
      const s = this.sourceFor(clip, p, local);
      if (!s) {
        l.restore();
        return;
      }
      // Filters: effects + colour + LUT
      const filters = [];
      for (const fx of clip.effects) {
        const def = effectById(fx.type);
        if (def?.filter) filters.push(def.filter(fx.amount ?? 1));
      }
      const col = off.color ? {} : clip.color || {};
      // Color + Light sections (white balance, vibrance, tone curve) — keyframable, same in export.
      const grade = gradeFilter(colorValues(clip, local));
      if (grade) filters.push(grade);
      if (col.hue) filters.push(`hue-rotate(${col.hue}deg)`);
      const lut = !off.color && clip.lut && lutById(clip.lut);
      if (lut?.filter) filters.push(lut.filter);
      // Filter look (Filters panel): CSS part here, blend passes after drawing.
      const flt = this.filterFor(clip);
      if (flt) filters.push(filterCss(flt.def, flt.k));

      if (s.color) {
        l.fillStyle = s.color;
        l.fillRect(R.x, R.y, R.w, R.h);
      } else {
        // Source crop (cover / contain, optional AI reframe centre)
        const sa = s.sw / s.sh;
        const ra = R.w / R.h;
        let sx = 0;
        let sy = 0;
        let sw = s.sw;
        let sh = s.sh;
        let dx = R.x;
        let dy = R.y;
        let dw = R.w;
        let dh = R.h;
        if (clip.fit === 'contain') {
          if (sa > ra) {
            dh = R.w / sa;
            dy = R.y + (R.h - dh) / 2;
          } else {
            dw = R.h * sa;
            dx = R.x + (R.w - dw) / 2;
          }
        } else {
          const focus = (clip.ai?.reframe && aiHooks.reframeCenter?.(clip, s.src)) || { x: 0.5, y: 0.5 };
          if (sa > ra) {
            sw = s.sh * ra;
            sx = clamp(focus.x * s.sw - sw / 2, 0, s.sw - sw);
          } else {
            sh = s.sw / ra;
            sy = clamp(focus.y * s.sh - sh / 2, 0, s.sh - sh);
          }
        }

        const cr = !off.crop && clip.crop;
        if (cr && (cr.l || cr.r || cr.t || cr.b)) {
          const cl = clamp(cr.l || 0, 0, 0.45);
          const crr = clamp(cr.r || 0, 0, 0.45);
          const ct = clamp(cr.t || 0, 0, 0.45);
          const cb = clamp(cr.b || 0, 0, 0.45);
          sx += sw * cl;
          sy += sh * ct;
          sw = Math.max(1, sw * (1 - cl - crr));
          sh = Math.max(1, sh * (1 - ct - cb));
          if (cr.type !== 'fill') {
            dx += dw * cl;
            dy += dh * ct;
            dw *= 1 - cl - crr;
            dh *= 1 - ct - cb;
          }
        }

        let src = s.src;
        const pre = clip.effects.map((e) => effectById(e.type)?.pre).filter(Boolean);
        if (pre.includes('mirror')) {
          // Destination rect is centred on cx, so flipping about cx keeps it in place.
          l.translate(cx * 2, 0);
          l.scale(-1, 1);
        }

        // AI tools on the source picture: Lens Correction · Object Remover · Relight · Face Mosaic · Chroma Key · Portrait Cutout
        if (hasSrcFx(clip)) {
          const mt = s.src instanceof HTMLVideoElement ? s.src.currentTime : local;
          const P = processSource(clip, s.src, s.sw, s.sh, mt, local, this.offline);
          if (P) {
            const k = P.width / s.sw;
            sx *= k;
            sy *= k;
            sw *= k;
            sh *= k;
            src = P;
          }
        }
        // Where the source lands on the canvas (the preview's AI-tool overlays map pointer → source with this).
        this.srcMap.set(clip.id, { ar: s.sw / s.sh, m: l.getTransform(), u0: sx / (src.width || src.videoWidth || src.naturalWidth || s.sw), v0: sy / (src.height || src.videoHeight || src.naturalHeight || s.sh), u1: (sx + sw) / (src.width || src.videoWidth || src.naturalWidth || s.sw), v1: (sy + sh) / (src.height || src.videoHeight || src.naturalHeight || s.sh), dx, dy, dw, dh });

        // AI background removal (ULTRA)
        if (clip.ai?.bg && aiHooks.cutout) {
          const cut = aiHooks.cutout(clip, src, src === s.src ? undefined : `p${src.width}:${s.src.currentTime ?? local}`);
          if (cut) {
            if (clip.ai.bg === 'blur') {
              l.filter = [...filters, 'blur(18px)'].join(' ') || 'none';
              l.drawImage(src, sx, sy, sw, sh, dx, dy, dw, dh);
            } else if (clip.ai.bg === 'color') {
              l.fillStyle = clip.ai.bgColor || '#00C853';
              l.fillRect(dx, dy, dw, dh);
            } else if (clip.ai.bg === 'gradient') {
              // Studio backdrop behind the cut-out subject (soft vertical gradient + glow).
              const cols = clip.ai.bgColors || ['#ffffff', '#ffd9d9', '#ff8f8f'];
              const g = l.createLinearGradient(0, R.y, 0, R.y + R.h);
              cols.forEach((c, i) => g.addColorStop(i / (cols.length - 1), c));
              l.fillStyle = g;
              l.fillRect(R.x, R.y, R.w, R.h);
              const rg = l.createRadialGradient(R.x + R.w / 2, R.y + R.h * 0.42, 0, R.x + R.w / 2, R.y + R.h * 0.42, R.h * 0.6);
              rg.addColorStop(0, 'rgba(255,255,255,0.55)');
              rg.addColorStop(1, 'rgba(255,255,255,0)');
              l.fillStyle = rg;
              l.fillRect(R.x, R.y, R.w, R.h);
            }
            src = cut;
          }
        }

        l.filter = filters.join(' ') || 'none';
        if (pre.includes('pixelate')) {
          const amt = clip.effects.find((e) => e.type === 'pixelate')?.amount ?? 1;
          const px = Math.max(4, Math.round(6 + amt * 26));
          const tmp = this.tmp || (this.tmp = document.createElement('canvas'));
          tmp.width = Math.max(1, Math.round(dw / px));
          tmp.height = Math.max(1, Math.round(dh / px));
          tmp.getContext('2d').drawImage(src, sx, sy, sw, sh, 0, 0, tmp.width, tmp.height);
          l.imageSmoothingEnabled = false;
          l.drawImage(tmp, dx, dy, dw, dh);
          l.imageSmoothingEnabled = true;
        } else {
          // Export only: footage enlarged ≥ 1.5× (e.g. 1080p in a 4K / 8K / 10K export) is first
          // upscaled 2× with a light sharpen, so a bigger export comes out crisper, never softer.
          const up = this.offline && !clip.ai?.bg ? this.upscaled(src, Math.abs(dw * scale) / sw) : null;
          if (up) l.drawImage(up.c, sx * up.f, sy * up.f, sw * up.f, sh * up.f, dx, dy, dw, dh);
          else l.drawImage(src, sx, sy, sw, sh, dx, dy, dw, dh);
        }
        l.filter = 'none';

        // Viral video effects (claude-video-effects): need your person mask in layer space.
        const vfx = clip.effects.filter((e) => isVfx(e.type));
        if (vfx.length) {
          let M = null;
          const pm = aiHooks.personMask?.(clip, s.src);
          if (pm) {
            M = this.vfxMask || (this.vfxMask = document.createElement('canvas'));
            if (M.width !== W || M.height !== H) {
              M.width = W;
              M.height = H;
            }
            const mg = M.getContext('2d');
            mg.setTransform(1, 0, 0, 1, 0, 0);
            mg.clearRect(0, 0, W, H);
            mg.setTransform(l.getTransform());
            const kx = pm.width / s.sw;
            const ky = pm.height / s.sh;
            mg.drawImage(pm, sx * kx, sy * ky, sw * kx, sh * ky, dx, dy, dw, dh);
            mg.setTransform(1, 0, 0, 1, 0, 0);
          }
          const media = p.media.find((m) => m.id === clip.mediaId);
          const cards = vfxCards(media);
          if (!cards && media) loadVfxCards(media).then(() => this.requestDraw());
          renderVfx({
            clipId: clip.id,
            list: vfx.map((e) => ({ id: e.span ? `${e.type}@${e.span.total}:${JSON.stringify(e.o || {})}` : e.id, name: vfxName(e.type), o: e.o || {}, lt: local - (e.start ?? 0) + (e.span?.off || 0), d: e.span?.total ?? e.dur ?? dur })),
            L,
            mask: M,
            W,
            H,
            t: local,
            cards,
          });
        }
      }

      // Template effects (Emotion Pick, Gallery View…) rebuild the whole picture from this frame.
      if (!s.color) {
        const comp = clip.effects.find((e) => effectById(e.type)?.compose);
        if (comp) composeEffect(effectById(comp.type).compose, l, L, W, H, local - (comp.start ?? 0), comp.amount ?? 1);
      }
      // Post passes — only affect drawn pixels
      this.post(l, L, clip, lut, R, local);
      if (flt) paintFilter(l, L, flt.def, flt.k, R, Math.floor(local * 24));
      // Color › HSL · Curves · Color Wheels · HDR (GPU pass on this clip's layer).
      if (!off.color && hasGrade(clip.grade)) applyGrade(L, clip.grade);
    }
    l.restore();
    if (mv) this.applyMask(l, mv, R, cx, cy, ox, oy, rot, scale);

    // Template transitions (fxpack) need both shots: keep the outgoing frame, then draw them together.
    const isFx = (tr) => tr && transitionById(tr.type)?.fx;
    if (next && isFx(next.transitionIn)) {
      const Hc = this.fxHold || (this.fxHold = document.createElement('canvas'));
      if (Hc.width !== W || Hc.height !== H) {
        Hc.width = W;
        Hc.height = H;
      }
      const hg = Hc.getContext('2d');
      hg.clearRect(0, 0, W, H);
      hg.drawImage(L, 0, 0);
      this.fxHoldFor = next.id;
      return;
    }
    const fxIn = !hold && isFx(clip.transitionIn) && tiRaw >= 0 && tiRaw < 1;
    const fxOut = !hold && !fxIn && isFx(clip.transitionOut) && dur - local < clip.transitionOut.duration;
    if (fxIn || fxOut) {
      const ctx = this.ctx;
      ctx.save();
      ctx.globalCompositeOperation = off.composite ? 'source-over' : clip.blend || 'source-over';
      ctx.globalAlpha = clamp(opacity, 0, 1);
      if (fxIn) {
        const A = this.fxHoldFor === clip.id ? this.fxHold : null;
        this.fxHoldFor = null;
        renderTransition(ctx, clip.transitionIn.type, A, L, tiRaw, W, H, this.t);
      } else {
        renderTransition(ctx, clip.transitionOut.type, L, null, 1 - (dur - local) / clip.transitionOut.duration, W, H, this.t);
      }
      ctx.restore();
      return;
    }

    // Composite layer onto the frame with transitions
    const ctx = this.ctx;
    ctx.save();
    ctx.globalCompositeOperation = off.composite ? 'source-over' : clip.blend || 'source-over';
    let alpha = clamp(opacity, 0, 1);
    let whiteFlash = 0;
    let blurT = 0;
    const applyT = (type, pr) => {
      if (pr >= 1) return;
      switch (type) {
        case 'fade':
        case 'dissolve':
          alpha *= pr;
          break;
        case 'dip-white':
          alpha *= pr;
          whiteFlash = Math.max(whiteFlash, 1 - pr);
          break;
        case 'wipe-left':
          ctx.beginPath();
          ctx.rect(R.x + R.w * (1 - pr), R.y, R.w * pr, R.h);
          ctx.clip();
          break;
        case 'wipe-right':
          ctx.beginPath();
          ctx.rect(R.x, R.y, R.w * pr, R.h);
          ctx.clip();
          break;
        case 'slide-left':
          ctx.translate((1 - pr) * R.w, 0);
          break;
        case 'slide-up':
          ctx.translate(0, (1 - pr) * R.h);
          break;
        case 'zoom': {
          const z = 1 + (1 - pr) * 0.6;
          ctx.translate(cx, cy);
          ctx.scale(z, z);
          ctx.translate(-cx, -cy);
          alpha *= pr;
          break;
        }
        case 'blur':
          blurT = Math.max(blurT, 1 - pr);
          alpha *= pr;
          break;
        case 'iris':
          ctx.beginPath();
          ctx.arc(cx, cy, Math.hypot(R.w, R.h) * 0.5 * pr + 0.1, 0, Math.PI * 2);
          ctx.clip();
          break;
        case 'spin':
          ctx.translate(cx, cy);
          ctx.rotate((1 - pr) * Math.PI);
          ctx.scale(Math.max(0.01, pr), Math.max(0.01, pr));
          ctx.translate(-cx, -cy);
          break;
        case 'flash':
          alpha *= pr;
          whiteFlash = Math.max(whiteFlash, (1 - pr) * 0.9);
          break;
        default:
      }
    };
    if (clip.transitionIn) applyT(clip.transitionIn.type, tin);
    if (clip.transitionOut) applyT(clip.transitionOut.type, tout);
    ctx.globalAlpha = alpha;
    if (blurT > 0.05) {
      const sb = softBlur(L, W, H, blurT > 0.6 ? 16 : blurT > 0.3 ? 8 : 4, 'tblur');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(sb.canvas, 0, 0, sb.sw, sb.sh, 0, 0, W, H);
    } else ctx.drawImage(L, 0, 0);
    ctx.restore();
    if (whiteFlash > 0) {
      ctx.save();
      ctx.globalAlpha = whiteFlash;
      ctx.fillStyle = clip.transitionIn?.type === 'flash' || clip.transitionOut?.type === 'flash' ? '#FFE0C8' : '#fff';
      ctx.fillRect(R.x, R.y, R.w, R.h);
      ctx.restore();
    }
  }

  /** The clip's mask layers, or null when it has none. */
  maskValues(clip) {
    const list = getMasks(clip);
    return list.length ? list : null;
  }

  /** Trace a mask shape in mask-local coordinates (origin = mask centre). */
  maskPath(c, shape, w, h, radius) {
    c.beginPath();
    if (shape === 'ellipse') c.ellipse(0, 0, Math.max(0.5, w / 2), Math.max(0.5, h / 2), 0, 0, Math.PI * 2);
    else c.roundRect(-w / 2, -h / 2, Math.max(0.5, w), Math.max(0.5, h), Math.max(0, Math.min(Math.abs(w), Math.abs(h)) / 2) * clamp(radius, 0, 1));
  }

  /** Render one mask layer's alpha (shape → blur → invert → opacity) into canvas `M`. */
  renderMaskLayer(M, mv, R, cx, cy, ox, oy, rot, scale) {
    const W = this.W;
    const H = this.H;
    const m = M.getContext('2d');
    m.setTransform(1, 0, 0, 1, 0, 0);
    m.globalCompositeOperation = 'source-over';
    m.globalAlpha = 1;
    m.filter = 'none';
    m.clearRect(0, 0, W, H);
    // The mask follows the clip's own transform, then its own position / rotation.
    m.translate(cx + ox * W, cy + oy * H);
    m.rotate((rot * Math.PI) / 180);
    m.scale(scale, scale);
    m.translate(-cx, -cy);
    m.translate(cx + (mv.x * R.w) / 2, cy + (mv.y * R.h) / 2);
    m.rotate((mv.rotation * Math.PI) / 180);
    const w = R.w * mv.width * mv.scale;
    const h = R.h * mv.height * mv.scale;
    const blurPx = (clamp(mv.blur, 0, 100) / 100) * Math.min(R.w, R.h) * 0.2 * scale;
    m.filter = blurPx > 0.3 ? `blur(${blurPx.toFixed(1)}px)` : 'none';
    m.fillStyle = '#fff';
    this.maskPath(m, mv.shape, w, h, mv.radius);
    m.fill();
    m.setTransform(1, 0, 0, 1, 0, 0);
    m.filter = 'none';
    if (mv.invert) {
      m.globalCompositeOperation = 'source-out'; // 1 − shape
      m.fillRect(0, 0, W, H);
    }
    const keep = 1 - clamp(mv.opacity, 0, 1); // how visible the masked-out area stays
    if (keep > 0.001) {
      m.globalCompositeOperation = 'destination-over';
      m.fillStyle = `rgba(255,255,255,${keep})`;
      m.fillRect(0, 0, W, H);
    }
    m.globalCompositeOperation = 'source-over';
  }

  /** Apply all mask layers (their visible areas are combined) to the clip's layer `l`. */
  applyMask(l, masks, R, cx, cy, ox, oy, rot, scale) {
    const W = this.W;
    const H = this.H;
    const mk = (key) => {
      const c = this[key] || (this[key] = document.createElement('canvas'));
      if (c.width !== W || c.height !== H) {
        c.width = W;
        c.height = H;
      }
      return c;
    };
    const M = mk('maskCanvas');
    if (masks.length === 1) this.renderMaskLayer(M, masks[0], R, cx, cy, ox, oy, rot, scale);
    else {
      const one = mk('maskLayerCanvas');
      const m = M.getContext('2d');
      m.setTransform(1, 0, 0, 1, 0, 0);
      m.clearRect(0, 0, W, H);
      for (const mv of masks) {
        this.renderMaskLayer(one, mv, R, cx, cy, ox, oy, rot, scale);
        m.globalCompositeOperation = 'source-over'; // union of the layers
        m.drawImage(one, 0, 0);
      }
    }
    l.save();
    l.setTransform(1, 0, 0, 1, 0, 0);
    l.globalCompositeOperation = 'destination-in';
    l.drawImage(M, 0, 0);
    l.restore();
  }

  /** One mask layer's outline in canvas pixels (for the on-preview handles). */
  maskBox(clip, maskId) {
    const local = this.t - clip.start;
    const list = getMasks(clip);
    const mv = list.find((m) => m.id === maskId) || list[0];
    if (!mv) return null;
    const W = this.W;
    const H = this.H;
    const kf = clip.keyframes || {};
    const tr = clip.transform;
    const scale = kfValue(kf.scale, local, tr.scale);
    const ox = kfValue(kf.x, local, tr.x);
    const oy = kfValue(kf.y, local, tr.y);
    const rot = kfValue(kf.rotation, local, tr.rotation);
    const R = clip.rect ? { x: clip.rect.x * W, y: clip.rect.y * H, w: clip.rect.w * W, h: clip.rect.h * H } : { x: 0, y: 0, w: W, h: H };
    const a = (rot * Math.PI) / 180;
    const dx = ((mv.x * R.w) / 2) * scale;
    const dy = ((mv.y * R.h) / 2) * scale;
    return {
      ...mv,
      cx: R.x + R.w / 2 + ox * W + dx * Math.cos(a) - dy * Math.sin(a),
      cy: R.y + R.h / 2 + oy * H + dx * Math.sin(a) + dy * Math.cos(a),
      w: R.w * mv.width * mv.scale * scale,
      h: R.h * mv.height * mv.scale * scale,
      angle: rot + mv.rotation,
      clipRot: rot,
      clipScale: scale,
      R,
    };
  }

  /** Effect layer: re-renders everything already composited below it through the effect. */
  /** Animated motion-graphics layer (grid builds, light sweeps, bolts…). */
  /** Split Screen clip frame: numbered placeholders for empty slots (preview only) and slot borders. */
  drawSplitFrame(clip, local = 0, dur = 1) {
    const tpl = splitById(clip.split?.tpl);
    if (!tpl) return;
    const W = this.W;
    const H = this.H;
    const ctx = this.ctx;
    // Slideshow presets: placeholders and borders follow each frame's motion.
    const moving = tpl.anim && !tpl.anim.inside;
    const path = (poly) => {
      let pts = poly;
      if (moving) {
        const i = tpl.slots.indexOf(poly);
        const m = slotMotion(tpl, i, local, dur, clip.split.speed);
        const b = polyBox(poly);
        const cx = b.x + b.w / 2;
        const cy = b.y + b.h / 2;
        const r = (m.rotation * Math.PI) / 180;
        pts = poly.map(([px, py]) => {
          const dx = (px - cx) * W * m.scale;
          const dy = (py - cy) * H * m.scale;
          return [(cx * W + m.x * W + dx * Math.cos(r) - dy * Math.sin(r)) / W, (cy * H + m.y * H + dx * Math.sin(r) + dy * Math.cos(r)) / H];
        });
      }
      ctx.beginPath();
      pts.forEach(([px, py], i) => (i ? ctx.lineTo(px * W, py * H) : ctx.moveTo(px * W, py * H)));
      ctx.closePath();
      return pts;
    };
    const media = getProject().media;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.filter = 'none';
    tpl.slots.forEach((poly, i) => {
      const sl = clip.split.slots?.[i];
      const filled = sl?.mediaId && media.some((m) => m.id === sl.mediaId);
      if (filled || this.offline) return; // empty slots export as background
      const moved = path(poly);
      ctx.fillStyle = '#2a2d35';
      ctx.fill();
      const [lx, ly] = polyLabel(moved);
      const r = Math.max(14, Math.min(W, H) * 0.045);
      ctx.fillStyle = 'rgba(134, 104, 233, 0.9)';
      ctx.beginPath();
      ctx.arc(lx * W, ly * H, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = `600 ${Math.round(r * 1.05)}px Inter, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(i + 1), lx * W, ly * H + 1);
    });
    const bw = (clip.split.border ?? 0) * (Math.min(W, H) / 1080);
    const preview = !this.offline;
    if (bw > 0 || preview) {
      ctx.lineJoin = 'round';
      ctx.strokeStyle = bw > 0 ? clip.split.borderColor || '#ffffff' : 'rgba(255,255,255,0.35)';
      ctx.lineWidth = bw > 0 ? bw : 1;
      tpl.slots.forEach((poly) => {
        path(poly);
        ctx.stroke();
      });
    }
    ctx.restore();
  }

  drawMographLayer(clip, local, dur, index) {
    if (!clip.mg) return;
    const W = this.W;
    const H = this.H;
    const L = this.layer(index % 6);
    const l = L.getContext('2d');
    l.setTransform(1, 0, 0, 1, 0, 0);
    l.globalAlpha = 1;
    l.globalCompositeOperation = 'source-over';
    l.filter = 'none';
    l.clearRect(0, 0, W, H);
    drawMograph(l, clip.mg, local, dur, W, H, this.canvas);
    const ctx = this.ctx;
    ctx.save();
    ctx.globalCompositeOperation = clip.blend || 'source-over';
    ctx.globalAlpha = clamp(kfValue(clip.keyframes?.opacity, local, clip.transform?.opacity ?? 1), 0, 1);
    ctx.drawImage(L, 0, 0);
    ctx.restore();
  }

  /** The clip's filter look ({ def, k }), or the one being hovered in the Filters panel (preview only, never exported). */
  filterFor(clip) {
    const pv = !this.offline && this.filterPreview;
    if (pv && pv.clipId === clip.id) {
      const def = filterById(pv.id);
      if (def) return { def, k: pv.amount ?? clip.filter?.amount ?? 1 };
    }
    if (!clip.filter || clip.off?.filter) return null;
    const def = filterById(clip.filter.id);
    const k = clip.filter.amount ?? 1;
    return def && k > 0 ? { def, k } : null;
  }

  /** Filter clip on the timeline: the filter look applied to everything drawn below it. */
  drawFilterLayer(clip, local, dur, index) {
    const def = clip.off?.filter ? null : filterById(clip.filter?.id);
    const k = clip.filter?.amount ?? 1;
    if (!def || k <= 0) return;
    const W = this.W;
    const H = this.H;
    const L = this.layer(index % 6);
    const l = L.getContext('2d');
    l.setTransform(1, 0, 0, 1, 0, 0);
    l.globalAlpha = 1;
    l.globalCompositeOperation = 'source-over';
    l.clearRect(0, 0, W, H);
    l.filter = filterCss(def, k);
    l.drawImage(this.canvas, 0, 0);
    l.filter = 'none';
    paintFilter(l, L, def, k, { x: 0, y: 0, w: W, h: H }, Math.floor(local * 24));
    let alpha = clamp(kfValue(clip.keyframes?.opacity, local, clip.transform?.opacity ?? 1), 0, 1);
    if (clip.transitionIn && local < clip.transitionIn.duration) alpha *= ease(clamp(local / clip.transitionIn.duration, 0, 1));
    if (clip.transitionOut && dur - local < clip.transitionOut.duration) alpha *= ease(clamp((dur - local) / clip.transitionOut.duration, 0, 1));
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.drawImage(L, 0, 0);
    ctx.restore();
  }

  drawEffectLayer(clip, local, dur, index) {
    if (clip.fx?.type === 'filter') return this.drawFilterLayer(clip, local, dur, index);
    const def = effectById(clip.fx?.type);
    if (!def) return;
    const W = this.W;
    const H = this.H;
    const amt = clip.fx.amount ?? 1;
    const L = this.layer(index % 6);
    const l = L.getContext('2d');
    l.setTransform(1, 0, 0, 1, 0, 0);
    l.globalAlpha = 1;
    l.globalCompositeOperation = 'source-over';
    l.filter = 'none';
    l.clearRect(0, 0, W, H);
    l.save();
    if (def.pre === 'mirror') {
      l.translate(W, 0);
      l.scale(-1, 1);
    }
    if (def.pre === 'pixelate') {
      const px = Math.max(4, Math.round(6 + amt * 26));
      const tmp = this.tmp || (this.tmp = document.createElement('canvas'));
      tmp.width = Math.max(1, Math.round(W / px));
      tmp.height = Math.max(1, Math.round(H / px));
      tmp.getContext('2d').drawImage(this.canvas, 0, 0, tmp.width, tmp.height);
      l.imageSmoothingEnabled = false;
      l.drawImage(tmp, 0, 0, W, H);
      l.imageSmoothingEnabled = true;
    } else {
      l.filter = def.filter ? def.filter(amt) : 'none';
      l.drawImage(this.canvas, 0, 0);
      l.filter = 'none';
    }
    l.restore();
    if (def.compose) composeEffect(def.compose, l, L, W, H, local, amt);
    this.post(l, L, { effects: [{ type: def.id, amount: amt }], color: {} }, null, { x: 0, y: 0, w: W, h: H }, local);
    // Fade the layer in/out with its transitions (any type acts as a fade on an effect layer).
    let alpha = clamp(kfValue(clip.keyframes?.opacity, local, clip.transform?.opacity ?? 1), 0, 1);
    if (clip.transitionIn && local < clip.transitionIn.duration) alpha *= ease(clamp(local / clip.transitionIn.duration, 0, 1));
    if (clip.transitionOut && dur - local < clip.transitionOut.duration) alpha *= ease(clamp((dur - local) / clip.transitionOut.duration, 0, 1));
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.drawImage(L, 0, 0);
    ctx.restore();
  }

  post(l, L, clip, lut, R, local) {
    const W = this.W;
    const H = this.H;
    const col = clip.off?.color ? {} : clip.color || {};
    const posts = new Set(clip.effects.map((e) => effectById(e.type)?.post).filter(Boolean));
    const amt = (id) => clip.effects.find((e) => effectById(e.type)?.post === id)?.amount ?? 1;
    l.save();
    l.setTransform(1, 0, 0, 1, 0, 0);

    const atop = (fill, alpha = 1, op = 'source-atop') => {
      l.globalCompositeOperation = op;
      l.globalAlpha = alpha;
      l.fillStyle = fill;
      l.fillRect(R.x, R.y, R.w, R.h);
      l.globalAlpha = 1;
      l.globalCompositeOperation = 'source-over';
    };

    if (lut?.overlay) {
      const g = l.createLinearGradient(R.x, R.y, R.x + R.w, R.y + R.h);
      g.addColorStop(0, lut.overlay[0]);
      g.addColorStop(1, lut.overlay[1]);
      atop(g, lut.alpha * 0.6);
    }
    if (posts.has('duotone')) {
      const g = l.createLinearGradient(R.x, R.y + R.h, R.x + R.w, R.y);
      g.addColorStop(0, '#2f2a8f');
      g.addColorStop(1, '#ff7fc8');
      atop(g, 0.55 * amt('duotone'));
    }
    const copy = () => {
      const c = this.copyCanvas || (this.copyCanvas = document.createElement('canvas'));
      if (c.width !== W || c.height !== H) {
        c.width = W;
        c.height = H;
      }
      const g = c.getContext('2d');
      g.clearRect(0, 0, W, H);
      g.drawImage(L, 0, 0);
      return c;
    };
    if (posts.has('glow') || posts.has('halation')) {
      const c = copy();
      l.globalCompositeOperation = 'screen';
      // Down-sampled blur (GPU bilinear) instead of a full-frame `filter: blur()`,
      // which cost ~60 ms a frame and made playback stutter.
      l.imageSmoothingEnabled = true;
      l.imageSmoothingQuality = 'high';
      if (posts.has('glow')) {
        const sb = softBlur(c, W, H, H > 900 ? 32 : 16, 'glow');
        l.globalAlpha = 0.55 * amt('glow');
        l.filter = 'brightness(1.15)';
        l.drawImage(sb.canvas, 0, 0, sb.sw, sb.sh, 0, 0, W, H);
      }
      if (posts.has('halation')) {
        const sb = softBlur(c, W, H, H > 900 ? 16 : 8, 'halation');
        l.globalAlpha = 0.5 * amt('halation');
        l.filter = 'sepia(1) saturate(5) hue-rotate(-30deg) brightness(0.9)';
        l.drawImage(sb.canvas, 0, 0, sb.sw, sb.sh, 0, 0, W, H);
      }
      l.filter = 'none';
      l.globalAlpha = 1;
      l.globalCompositeOperation = 'source-over';
    }
    if (posts.has('rgbsplit')) {
      const c = copy();
      const d = Math.round((H / 160) * amt('rgbsplit'));
      l.globalCompositeOperation = 'screen';
      l.globalAlpha = 0.5;
      l.filter = 'sepia(1) saturate(8) hue-rotate(-50deg)';
      l.drawImage(c, -d, 0);
      l.filter = 'sepia(1) saturate(8) hue-rotate(150deg)';
      l.drawImage(c, d, 0);
      l.filter = 'none';
      l.globalAlpha = 1;
      l.globalCompositeOperation = 'source-over';
    }
    if (posts.has('grain')) {
      l.globalCompositeOperation = 'source-atop';
      l.globalAlpha = 0.14 * amt('grain');
      const n = noise();
      const pat = l.createPattern(n, 'repeat');
      l.translate(Math.random() * 256, Math.random() * 256);
      l.fillStyle = pat;
      l.fillRect(R.x - 256, R.y - 256, R.w + 512, R.h + 512);
      l.setTransform(1, 0, 0, 1, 0, 0);
      l.globalAlpha = 1;
      l.globalCompositeOperation = 'source-over';
    }
    if (posts.has('grid')) {
      // Motion-graphics grid: dashed guides and dots, strongest around the centre band.
      const a = amt('grid');
      const step = Math.round(Math.min(R.w, R.h) / 7);
      const cx = R.x + R.w / 2;
      const cy = R.y + R.h / 2;
      l.save();
      l.beginPath();
      l.rect(R.x, R.y, R.w, R.h);
      l.clip();
      l.globalCompositeOperation = 'source-atop';
      l.lineWidth = Math.max(1, H / 900);
      l.setLineDash([step / 10, step / 14]);
      const band = R.h * 0.32;
      for (let x = cx - Math.ceil(R.w / 2 / step) * step; x <= R.x + R.w; x += step) {
        const g = l.createLinearGradient(x, cy - band, x, cy + band);
        g.addColorStop(0, 'rgba(255,255,255,0)');
        g.addColorStop(0.5, `rgba(255,255,255,${0.22 * a})`);
        g.addColorStop(1, 'rgba(255,255,255,0)');
        l.strokeStyle = g;
        l.beginPath();
        l.moveTo(x, cy - band);
        l.lineTo(x, cy + band);
        l.stroke();
      }
      for (let y = cy - Math.floor(band / step) * step; y <= cy + band; y += step) {
        const g = l.createLinearGradient(R.x, y, R.x + R.w, y);
        g.addColorStop(0, 'rgba(255,255,255,0)');
        g.addColorStop(0.5, `rgba(255,255,255,${0.22 * a * (1 - Math.abs(y - cy) / band)})`);
        g.addColorStop(1, 'rgba(255,255,255,0)');
        l.strokeStyle = g;
        l.beginPath();
        l.moveTo(R.x, y);
        l.lineTo(R.x + R.w, y);
        l.stroke();
        l.fillStyle = `rgba(255,255,255,${0.3 * a * (1 - Math.abs(y - cy) / band)})`;
        for (let x = cx - Math.ceil(R.w / 2 / step) * step; x <= R.x + R.w; x += step) {
          l.beginPath();
          l.arc(x, y, Math.max(1.2, H / 450), 0, Math.PI * 2);
          l.fill();
        }
      }
      l.restore();
    }
    const vig = Math.max(col.vignette || 0, posts.has('vignette') ? 0.8 * amt('vignette') : 0);
    if (vig > 0) {
      const g = l.createRadialGradient(R.x + R.w / 2, R.y + R.h / 2, Math.min(R.w, R.h) * 0.25, R.x + R.w / 2, R.y + R.h / 2, Math.hypot(R.w, R.h) * 0.6);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(1, `rgba(0,0,0,${Math.min(0.95, vig)})`);
      atop(g);
    }
    if (posts.has('flare')) {
      const y = R.y + R.h * 0.42;
      const g = l.createLinearGradient(R.x, y, R.x + R.w, y);
      g.addColorStop(0, 'rgba(91,224,255,0)');
      g.addColorStop(0.5, `rgba(160,220,255,${0.75 * amt('flare')})`);
      g.addColorStop(1, 'rgba(91,224,255,0)');
      l.globalCompositeOperation = 'lighter';
      l.fillStyle = g;
      l.fillRect(R.x, y - H * 0.004, R.w, H * 0.008);
      const r = l.createRadialGradient(R.x + R.w * 0.62, y, 0, R.x + R.w * 0.62, y, H * 0.12);
      r.addColorStop(0, `rgba(200,235,255,${0.6 * amt('flare')})`);
      r.addColorStop(1, 'rgba(91,124,255,0)');
      l.fillStyle = r;
      l.fillRect(R.x, R.y, R.w, R.h);
      l.globalCompositeOperation = 'source-over';
    }
    if (posts.has('letterbox')) {
      const target = R.w / 2.39;
      const bar = Math.max(0, (R.h - target) / 2);
      l.fillStyle = '#000';
      l.fillRect(R.x, R.y, R.w, bar);
      l.fillRect(R.x, R.y + R.h - bar, R.w, bar);
    }
    l.restore();
  }

  drawText(l, clip, local, dur, R) {
    const tx = clip.text?.upper ? { ...clip.text, content: clip.text.content.toUpperCase(), upper: false } : clip.text;
    if (!tx) return;
    // Title Effects (In / Out / Loop): plain titles animate per letter, designed/kinetic ones as a block.
    if (hasTextFx(tx)) {
      const block = tx.design
        ? (ll) => drawDesignTitle(ll, tx, local, dur, R, this.W, this.H)
        : tx.motion
          ? (ll) => drawKineticText(ll, tx, local, dur, R, this.W, this.H)
          : null;
      drawTextFx(l, tx, local, dur, R, this.W, this.H, block);
      return;
    }
    // Designed templates (Modern Title 11, Gaming Lower Third 1…): plates + text drawn here.
    if (tx.design && drawDesignTitle(l, tx, local, dur, R, this.W, this.H)) return;
    // Kinetic typography (per-character / per-word motion) from FLARE 1.0 styles.
    if (tx.motion || tx.animation === 'focus') {
      drawKineticText(l, tx.motion ? tx : { ...tx, motion: 'words-focus' }, local, dur, R, this.W, this.H);
      return;
    }
    const H = this.H;
    const W = this.W;
    const k = H / 1080;
    const anim = tx.animation || 'none';
    const fs = tx.size * k;
    let alpha = 1;
    let dx = 0;
    let dy = 0;
    let sc = 1;
    let content = tx.upper ? tx.content.toUpperCase() : tx.content;
    // Short titles / captions animate faster, so they stay fully visible for most of their time.
    const inDur = Math.min(0.6, dur * 0.25);
    const outDur = Math.min(0.5, dur * 0.15);
    const inP = clamp(local / inDur, 0, 1);
    const outP = clamp((dur - local) / outDur, 0, 1);
    if (anim === 'fade') alpha = Math.min(ease(inP), ease(outP));
    if (anim === 'slide') {
      dx = (1 - ease(inP)) * -W * 0.12;
      alpha = Math.min(inP, outP);
    }
    if (anim === 'rise') {
      dy = (1 - ease(inP)) * H * 0.06;
      alpha = Math.min(ease(inP), outP);
    }
    if (anim === 'pop') {
      const p = clamp(local / Math.min(0.45, dur * 0.25), 0, 1);
      sc = p < 1 ? 0.3 + 0.7 * (1 + 2.2 * (p - 1) ** 3 + 1.2 * (p - 1) ** 2) : 1;
      alpha = Math.min(1, p * 2, outP);
    }
    if (anim === 'typewriter') {
      const span = Math.max(0.8, Math.min(dur * 0.6, content.length * 0.06));
      content = content.slice(0, Math.ceil(clamp(local / span, 0, 1) * content.length));
    }
    let blurPx = 0;
    if (anim === 'focus') {
      // Apple-style focus pull: soft blur + slight scale settling into sharp text.
      const p = ease(clamp(local / Math.min(0.7, dur * 0.3), 0, 1));
      blurPx = (1 - p) * fs * 0.18;
      sc = 1.08 - 0.08 * p;
      alpha = Math.min(p * 1.4, outP);
    }
    const glow = anim === 'glow' ? 0.5 + 0.5 * Math.sin(local * 4) : 0;

    l.save();
    l.globalAlpha = alpha;
    l.font = `${tx.italic ? 'italic ' : ''}${tx.weight} ${fs}px "${tx.font}", Inter, sans-serif`;
    l.textBaseline = 'middle';
    l.textAlign = tx.align;
    if ('letterSpacing' in l) l.letterSpacing = `${(tx.letter || 0) * k}px`;
    const lines = content.split('\n');
    const lh = fs * 1.15;
    const x0 = R.x + tx.x * R.w + dx;
    const y0 = R.y + tx.y * R.h + dy - ((lines.length - 1) * lh) / 2;
    l.translate(x0, y0 + ((lines.length - 1) * lh) / 2);
    l.scale(sc, sc);
    l.translate(-x0, -(y0 + ((lines.length - 1) * lh) / 2));
    if (tx.bg) {
      const widths = lines.map((ln) => l.measureText(ln).width);
      const bw = Math.max(...widths, 1) + fs * 0.9;
      const bh = lines.length * lh + fs * 0.5;
      const bx = tx.align === 'left' ? x0 - fs * 0.45 : tx.align === 'right' ? x0 - bw + fs * 0.45 : x0 - bw / 2;
      l.fillStyle = tx.bg;
      l.beginPath();
      l.roundRect(bx, y0 - lh / 2 - fs * 0.25, bw, bh, fs * 0.22);
      l.fill();
    }
    if (tx.shadow || glow) {
      l.shadowColor = glow ? tx.color : 'rgba(0,0,0,0.55)';
      l.shadowBlur = glow ? fs * (0.3 + glow * 0.5) : fs * 0.25;
      l.shadowOffsetY = glow ? 0 : fs * 0.04;
    }
    if (blurPx > 0.3) l.filter = `blur(${blurPx.toFixed(1)}px)`;
    if (tx.glowColor) {
      // Neon glow in the text's own colour family (two passes for a dense core).
      l.shadowColor = tx.glowColor;
      l.shadowBlur = fs * 0.55;
      l.shadowOffsetY = 0;
    }
    if (tx.gradient?.length > 1) {
      const widths = lines.map((ln) => l.measureText(ln).width);
      const bw = Math.max(...widths, 1);
      const gx = tx.align === 'left' ? x0 : tx.align === 'right' ? x0 - bw : x0 - bw / 2;
      const g = l.createLinearGradient(gx, y0 - fs / 2, gx + bw, y0 + fs / 2);
      tx.gradient.forEach((c, i) => g.addColorStop(i / (tx.gradient.length - 1), c));
      l.fillStyle = g;
    } else l.fillStyle = tx.color;
    if (tx.stroke) {
      l.save();
      l.shadowColor = 'transparent';
      l.lineJoin = 'round';
      l.lineWidth = Math.max(1, fs * (tx.strokeW ?? 0.06));
      l.strokeStyle = tx.stroke;
      lines.forEach((ln, i) => l.strokeText(ln, x0, y0 + i * lh));
      l.restore();
    }
    lines.forEach((ln, i) => l.fillText(ln, x0, y0 + i * lh));
    if (tx.glowColor) {
      l.shadowBlur = fs * 0.2;
      lines.forEach((ln, i) => l.fillText(ln, x0, y0 + i * lh));
    }
    l.restore();
  }

  /* ---------------- offline (frame-accurate) rendering ---------------- */
  /**
   * Switch the renderer to a private canvas at the export size. The on-screen
   * preview keeps its last frame and nothing is drawn by playback meanwhile.
   */
  async beginOffline(width, height) {
    this.pause();
    const p = renderProject(getProject());
    this.offline = {
      canvas: this.canvas,
      ctx: this.ctx,
      size: [this.W, this.H],
      t: this.t,
    };
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    this.canvas = c;
    this.ctx = c.getContext('2d', { willReadFrequently: false });
    this.setSize(width, height);
    // Make sure every title font is ready, or text would render in a fallback font (or not at all).
    const loads = p.clips
      .filter((cl) => cl.kind === 'text' && cl.text)
      .map((cl) => document.fonts.load(`${cl.text.italic ? 'italic ' : ''}${cl.text.weight} 64px "${cl.text.font}"`, cl.text.content).catch(() => {}));
    await Promise.all(loads);
    await prepareVfx(p); // fonts, person segmentation and reel frames for the viral effects
    await document.fonts.ready;
    // Pre-decode stills.
    await Promise.all(
      p.clips
        .filter((cl) => cl.kind === 'image')
        .map((cl) => p.media.find((m) => m.id === cl.mediaId))
        .filter(Boolean)
        .map((m) => this.imageFor(m).decode?.().catch(() => {})),
    );
  }

  endOffline() {
    const o = this.offline;
    if (!o) return;
    this.offline = null;
    this.canvas = o.canvas;
    this.ctx = o.ctx;
    this.setSize(...o.size);
    this.syncSize(true);
    this.t = o.t;
    timeStore.set({ t: this.t });
    this.sync();
    this.requestDraw();
  }

  /** Seek one element precisely and wait until that frame is decoded. */
  seekExact(el, time) {
    return new Promise((resolve) => {
      let to = 0;
      const done = () => {
        clearTimeout(to);
        el.removeEventListener('seeked', done);
        el.removeEventListener('loadeddata', onData);
        if (el.readyState >= 2) resolve();
        else {
          const ready = () => resolve();
          el.addEventListener('canplay', ready, { once: true });
          setTimeout(ready, 2000);
        }
      };
      const onData = () => {
        if (!el.seeking) done();
      };
      to = setTimeout(done, 4000);
      el.addEventListener('seeked', done);
      const go = () => {
        if (Math.abs(el.currentTime - time) < 1e-4 && el.readyState >= 2 && !el.seeking) done();
        else el.currentTime = time;
      };
      if (el.readyState >= 1) go();
      else el.addEventListener('loadedmetadata', go, { once: true });
    });
  }

  /** Render the exact frame at timeline time t (all videos seeked to their exact source time). */
  async renderAt(t) {
    const p = renderProject(getProject());
    this.t = t;
    const active = this.activeAt(t);
    const waits = [];
    for (const a of active) {
      const c = a.clip;
      if (c.kind !== 'video') continue;
      const media = p.media.find((m) => m.id === c.mediaId);
      if (!media) continue;
      const el = this.elementFor(c, media);
      if (!el.paused) el.pause();
      const speed = clamp(c.speed || 1, 0.0625, 16);
      let target = a.hold ? Math.max(c.in, c.out - 0.05) : a.preroll ? c.in : c.in + (t - c.start) * speed;
      // Land inside the frame, not on its boundary, and never past the end.
      const end = Number.isFinite(el.duration) ? el.duration - 0.001 : c.out;
      target = clamp(target + 0.0005, 0, Math.min(end, c.out));
      waits.push(this.seekExact(el, target));
    }
    await Promise.all(waits);
    this.draw();
  }

  /* ---------------- export (real-time fallback) ---------------- */
  async exportVideo({ width, height, fps = 30, mimeType, bitrate = 12e6 }, onProgress) {
    const end = this.duration();
    if (end <= 0) throw new Error('The timeline is empty.');
    this.pause();
    this.ensureAudio();
    const prev = [this.W, this.H];
    return new Promise((resolve, reject) => {
      this.setSize(width, height);
      const v = this.canvas.captureStream(fps);
      const stream = new MediaStream([...v.getVideoTracks(), ...this.recDest.stream.getAudioTracks()]);
      let rec;
      try {
        rec = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: bitrate, audioBitsPerSecond: 192000 });
      } catch (e) {
        this.setSize(...prev);
        reject(e);
        return;
      }
      const chunks = [];
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      const cleanup = () => {
        this.exportState = null;
        this.setSize(...prev);
        this.syncSize(true);
        this.pause();
        this.seek(0);
      };
      rec.onstop = () => {
        cleanup();
        resolve(new Blob(chunks, { type: mimeType.split(';')[0] }));
      };
      this.exportState = {
        progress: (p) => onProgress?.(p),
        finish: () => {
          onProgress?.(1);
          this.playing = false;
          this.els.forEach((el) => el.pause());
          setTimeout(() => rec.state !== 'inactive' && rec.stop(), 120);
        },
        cancel: () => {
          rec.onstop = () => {
            cleanup();
            reject(new Error('cancelled'));
          };
          this.playing = false;
          rec.stop();
        },
      };
      this.t = 0;
      this.sync();
      // Let every element seek to its first frame before recording starts.
      setTimeout(() => {
        rec.start(250);
        this.play();
      }, 450);
    });
  }

  cancelExport() {
    this.exportState?.cancel();
  }
}

export const engine = new Engine();
if (import.meta.env.DEV) window.__flareEngine = engine;

/** Best supported recording container. */
export function exportFormats() {
  const list = [
    { id: 'mp4', label: 'MP4 (H.264)', mime: 'video/mp4;codecs=avc1.640028,mp4a.40.2', ext: 'mp4' },
    { id: 'mp4b', label: 'MP4', mime: 'video/mp4', ext: 'mp4' },
    { id: 'webm9', label: 'WebM (VP9)', mime: 'video/webm;codecs=vp9,opus', ext: 'webm' },
    { id: 'webm', label: 'WebM (VP8)', mime: 'video/webm;codecs=vp8,opus', ext: 'webm' },
  ];
  const ok = list.filter((f) => window.MediaRecorder && MediaRecorder.isTypeSupported(f.mime));
  const seen = new Set();
  return ok.filter((f) => (seen.has(f.ext) ? false : seen.add(f.ext)));
}
