/*
 * The 5 viral video effects kept from claude-video-effects (by @vibha.in.progress,
 * © 2026 Vibha Ramprakash, MIT) — registry, face tracking and render entry point.
 * Names, descriptions and options are kept exactly as in the original pack.
 */
import { PACK } from './pack.js';
import { scratch, ctx2d, clamp, ensureFxFonts, canvas } from './core.js';

/** [name, what it does, option fields shown in the UI (key: default)] — the 5 effects kept from the pack (original numbers). */
const LIST = [
  [4, 'orbit', 'Your reels circle your head, behind you at the top', { count: '6' }],
  [5, 'lean-in', 'A quick punch-in on one word', { zoom: '1.45' }],
  [6, 'backdrop-word', 'A giant word drops in behind you', { text: 'CLAUDE', color: '' }],
  [7, 'spotlight', 'Kill the lights, keep you lit', { text: '', color: '' }],
  [23, 'glass-widgets', 'Frosted glass widgets and mini artifacts float around your head', { text: '38', name: 'Vibha', handle: '@vibha.in.progress' }],
];

export const VFX = LIST.map(([n, name, desc, opts]) => ({ n, name, desc, opts }));
export const VFX_LOOKS = [];
export const ALIASES = { glass: 'glass-widgets', widgets: 'glass-widgets', backdrop: 'backdrop-word', 'lean in': 'lean-in', 'punch-in': 'lean-in' };
/** Effects that move the camera run first when they overlap others (repo rule). */
export const CAMERA_FX = new Set(['lean-in', 'spotlight']);
/** Effects that use your reels (frames sampled from the clip). */
export const CARD_FX = new Set(['orbit']);

const FNS = PACK;
export const vfxType = (name) => `vfx:${name}`;
export const isVfx = (type) => typeof type === 'string' && type.startsWith('vfx:');
export const vfxName = (type) => (isVfx(type) ? type.slice(4) : null);
export const vfxByName = (name) => VFX.find((v) => v.name === (ALIASES[name] || name));

/* ---------------- face tracking from the person mask ---------------- */
const faces = new Map(); // clipId -> { fx, fy, fw, t }
function faceFromMask(M, W, H) {
  if (!M) return null;
  const sw = 72;
  const sh = Math.max(8, Math.round((sw * H) / W));
  const S = scratch('vfx:faceS', sw, sh);
  const g = ctx2d(S);
  g.drawImage(M, 0, 0, sw, sh);
  const a = g.getImageData(0, 0, sw, sh).data;
  const on = (x, y) => a[(y * sw + x) * 4 + 3] > 127;
  let top = -1;
  for (let y = 0; y < sh && top < 0; y++) {
    let n = 0;
    for (let x = 0; x < sw; x++) if (on(x, y)) n++;
    if (n > sw * 0.01 + 0.5) top = y;
  }
  if (top < 0) return null;
  const band = Math.max(2, Math.round(sh * 0.06));
  let mn = sw;
  let mx = -1;
  let sum = 0;
  let cnt = 0;
  for (let y = top; y < Math.min(sh, top + band); y++) {
    for (let x = 0; x < sw; x++) {
      if (!on(x, y)) continue;
      mn = Math.min(mn, x);
      mx = Math.max(mx, x);
      sum += x;
      cnt++;
    }
  }
  if (!cnt) return null;
  const k = W / sw;
  const fw = Math.max(8 / k, (mx - mn) * 0.8);
  return [(sum / cnt + 0.5) * k, (top + fw * 0.7) * k, fw * k];
}
function trackFace(clipId, M, W, H, t) {
  const raw = faceFromMask(M, W, H) || [W / 2, H * 0.33, W * 0.15];
  const prev = faces.get(clipId);
  let f = raw;
  if (prev && Math.abs(t - prev.t) < 0.3 && prev.W === W) {
    const a = 1 - Math.exp(-Math.max(0.001, Math.abs(t - prev.t)) / 0.18);
    f = prev.f.map((v, i) => v + (raw[i] - v) * a);
  }
  faces.set(clipId, { f, t, W });
  return [f[0], f[1], Math.max(f[2], W * 0.05)];
}

/* ---------------- your reels: frames sampled from the clip ---------------- */
const cardCache = new Map(); // mediaId -> canvas[] | Promise
export function vfxCards(media) {
  const v = media && cardCache.get(media.id);
  return Array.isArray(v) ? v : null;
}
export function loadVfxCards(media) {
  if (!media) return Promise.resolve(null);
  const have = cardCache.get(media.id);
  if (have) return Promise.resolve(have);
  const p = (async () => {
    const out = [];
    const W = 360;
    if (media.type === 'image') {
      const im = new Image();
      im.src = media.url;
      await im.decode().catch(() => {});
      const c = canvas(W, (W * (im.naturalHeight || 9)) / (im.naturalWidth || 16));
      ctx2d(c).drawImage(im, 0, 0, c.width, c.height);
      out.push(c);
    } else {
      const v = document.createElement('video');
      v.muted = true;
      v.preload = 'auto';
      v.src = media.url;
      await new Promise((r) => {
        v.onloadeddata = r;
        v.onerror = r;
      });
      const dur = media.duration || v.duration || 1;
      for (let j = 0; j < 10; j++) {
        v.currentTime = Math.min(dur - 0.05, (dur * (j + 0.5)) / 10);
        await new Promise((r) => {
          v.onseeked = r;
          setTimeout(r, 1500);
        });
        if (!v.videoWidth) continue;
        const c = canvas(W, (W * v.videoHeight) / v.videoWidth);
        ctx2d(c).drawImage(v, 0, 0, c.width, c.height);
        out.push(c);
      }
      v.removeAttribute('src');
      v.load();
    }
    cardCache.set(media.id, out);
    return out;
  })();
  cardCache.set(media.id, p);
  return p;
}

/* ---------------- render ---------------- */
const states = new Map();
function stateFor(key) {
  let s = states.get(key);
  if (!s) {
    s = {};
    states.set(key, s);
    if (states.size > 80) states.delete(states.keys().next().value);
  }
  return s;
}

/**
 * Run the active viral effects on a rendered layer.
 * @param L      layer canvas holding the clip's frame (W×H) — overwritten with the result
 * @param mask   person mask in layer space (alpha = you) or null
 * @param list   [{ id, name, o, lt, d }]
 */
export function renderVfx({ clipId, list, L, mask, W, H, t, cards }) {
  const img = scratch('vfx:frame', W, H);
  const g = ctx2d(img);
  g.drawImage(L, 0, 0);
  const m = scratch('vfx:mask', W, H);
  if (mask) {
    // firm up the soft segmentation edge (the repo contrast-boosts its mask the same way)
    const mg = ctx2d(m);
    mg.drawImage(mask, 0, 0);
    mg.drawImage(mask, 0, 0);
    mg.drawImage(mask, 0, 0);
  }
  const [fx, fy, fw] = trackFace(clipId, mask, W, H, t);
  const c = { W, H, img, g, m, fx, fy, fw, t, u: W / 1080, cards, _guard: null, lt: 0 };
  const ordered = [...list].sort((a, b) => (CAMERA_FX.has(b.name) ? 1 : 0) - (CAMERA_FX.has(a.name) ? 1 : 0));
  for (const fx_ of ordered) {
    const fn = FNS[fx_.name];
    if (!fn) continue;
    c.lt = Math.max(0, fx_.lt);
    c._guard = null;
    const e = { d: Math.max(0.05, fx_.d), o: fx_.o || {}, state: stateFor(`${clipId}:${fx_.id}:${JSON.stringify(fx_.o || {})}:${W}x${H}`) };
    g.save();
    try {
      fn(c, e);
    } catch (err) {
      console.warn(`effect ${fx_.name} failed`, err);
    }
    g.restore();
  }
  const l = ctx2d(L);
  l.save();
  l.setTransform(1, 0, 0, 1, 0, 0);
  l.globalAlpha = 1;
  l.globalCompositeOperation = 'source-over';
  l.filter = 'none';
  l.clearRect(0, 0, W, H);
  l.drawImage(img, 0, 0);
  l.restore();
}

/** Load what the effects need before an export / preview (fonts, segmentation model, reel frames). */
export async function prepareVfx(project) {
  const used = project.clips.filter((c) => c.effects?.some((e) => isVfx(e.type)));
  if (!used.length) return;
  await ensureFxFonts();
  try {
    const rt = await import('../../ai/runtime.js');
    await rt.loadSegmenter();
  } catch (e) {
    console.warn('person segmentation unavailable — effects render in front of you', e);
  }
  await Promise.all(used.map((c) => loadVfxCards(project.media.find((m) => m.id === c.mediaId))));
}
export { clamp };
