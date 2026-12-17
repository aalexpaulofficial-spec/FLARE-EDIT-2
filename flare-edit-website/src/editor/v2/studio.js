/**
 * FLARE EDIT V2 — Brand Kit and Template Library.
 *
 * Brand Kit: your logo, colours, font, name and tagline, saved on this device. One click puts the logo
 * on the whole video as a watermark layer, or adds a title in your brand style. Templates use it too.
 * Template Library: ready-made starters (intro, reel hook, podcast, promo, sale, outro…) built from
 * ordinary timeline clips, so everything stays editable.
 */
import { getProject, update, toast, makeClip, projectDuration, clipEnd, undo } from '../store.js';
import { timeStore } from '../timeStore.js';
import { importFiles } from '../engine/media.js';
import { select, videoLayerFor, requireFeature, requireTier } from '../actions.js';
import { TITLE_TEMPLATES, FONTS } from '../library.js';

/* ------------------------------------------------------------------ */
/* Brand Kit                                                           */
/* ------------------------------------------------------------------ */
const KEY = 'fe-brandkit-v1';
export const BRAND_DEFAULT = { name: '', tagline: '', primary: '#ff5a1f', secondary: '#7b2bff', text: '#ffffff', font: 'Sora', logo: null, logoName: '' };
export const BRAND_FONTS = FONTS;

const subs = new Set();
let brand = (() => {
  try {
    return { ...BRAND_DEFAULT, ...JSON.parse(localStorage.getItem(KEY) || '{}') };
  } catch {
    return { ...BRAND_DEFAULT };
  }
})();
export const getBrand = () => brand;
export const subscribeBrand = (fn) => (subs.add(fn), () => subs.delete(fn));
export function setBrand(patch) {
  brand = { ...brand, ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(brand));
  } catch {
    toast('Brand Kit not saved', 'This device is out of storage space for settings — try a smaller logo.', 'error');
  }
  subs.forEach((f) => f());
}
export const hasBrand = (b = brand) => !!(b.name || b.logo);

/** Read an image file, shrink it to at most 512 px, keep transparency. */
export async function loadLogo(file) {
  if (!file?.type?.startsWith('image/')) throw new Error('Choose a PNG, JPG, SVG or WebP image.');
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = Math.min(1, 512 / Math.max(img.naturalWidth || 512, img.naturalHeight || 512));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round((img.naturalWidth || 512) * k));
    c.height = Math.max(1, Math.round((img.naturalHeight || 512) * k));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    setBrand({ logo: c.toDataURL('image/png'), logoName: file.name.replace(/\.[a-z0-9]+$/i, '') });
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function logoMedia() {
  const p = getProject();
  const name = `${brand.logoName || 'Brand'}_logo.png`;
  const have = p.media.find((m) => m.name === name && m.type === 'image');
  if (have) return have;
  const blob = await (await fetch(brand.logo)).blob();
  const [m] = await importFiles([new File([blob], name, { type: 'image/png' })], { quiet: true });
  return m;
}

export const LOGO_SPOTS = [
  { id: 'tr', name: 'Top right', x: 0.4, y: -0.38 },
  { id: 'tl', name: 'Top left', x: -0.4, y: -0.38 },
  { id: 'br', name: 'Bottom right', x: 0.4, y: 0.38 },
  { id: 'bl', name: 'Bottom left', x: -0.4, y: 0.38 },
];

/** Put the logo over the whole video on its own top layer (a watermark). */
export async function addLogoToVideo(spot = 'tr') {
  if (!requireFeature('brandKit', 'Brand Kit')) return;
  if (!brand.logo) return toast('Add your logo first', 'Upload a logo in the Brand Kit.');
  const m = await logoMedia();
  if (!m) return;
  const s = LOGO_SPOTS.find((x) => x.id === spot) || LOGO_SPOTS[0];
  let id;
  update((p) => {
    const dur = Math.max(3, projectDuration(p));
    const top = p.tracks.find((t) => t.kind === 'video');
    const { track, dur: d } = videoLayerFor(p, top?.id, 0, dur);
    const clip = makeClip('image', { mediaId: m.id, name: 'Brand logo', out: d, trackId: track.id, start: 0, brandLogo: true });
    clip.transform = { ...clip.transform, scale: 0.14, x: s.x, y: s.y, opacity: 0.92 };
    p.clips.push(clip);
    id = clip.id;
  });
  select(id);
  toast('Logo added to your video', 'It runs the whole length on the top layer — drag its ends or change its size in Clip Settings.', 'info', { action: { label: 'Undo', run: undo } });
}

/** Restyle a title's text in the brand look. */
function brandText(text, { content, role, keepFont } = {}) {
  const t = { ...text };
  if (content != null) t.content = content;
  if (!keepFont && !t.design) t.font = brand.font || t.font;
  if (role === 'accent') t.color = brand.primary;
  else if (!t.design) t.color = brand.text || '#ffffff';
  if (t.bg && role === 'lower') t.bg = hexA(brand.primary, 0.85);
  if (t.accent) t.accent = brand.primary;
  return t;
}
const hexA = (hex, a) => {
  const h = (hex || '#000000').replace('#', '');
  const n = parseInt(h.length === 3 ? h.replace(/./g, '$&$&') : h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};

/** Add a title at the playhead in the brand style. kind: 'title' | 'lower' */
export function addBrandTitle(kind = 'title') {
  if (!requireFeature('brandKit', 'Brand Kit')) return;
  const tpl = TITLE_TEMPLATES.find((t) => t.id === (kind === 'lower' ? 'lower' : 'default'));
  const at = timeStore.get().t;
  const content = kind === 'lower' ? `${brand.name || 'Your Name'}\n${brand.tagline || 'Your tagline'}` : brand.name || 'YOUR BRAND';
  let id;
  update((p) => {
    const { track, dur } = videoLayerFor(p, null, at, 4);
    const clip = makeClip('text', { name: kind === 'lower' ? 'Brand lower third' : 'Brand title', out: dur, trackId: track.id, start: at, text: brandText(structuredClone(tpl.text), { content, role: kind }) });
    p.clips.push(clip);
    id = clip.id;
  });
  select(id);
  toast('Brand title added', 'Double-click it in the viewer to change the words.');
}

/* ------------------------------------------------------------------ */
/* Template Library                                                    */
/* ------------------------------------------------------------------ */
/** Each template: aspect for empty projects, length, background, and title layers. `{brand}` / `{tagline}` fill from the Brand Kit. */
export const STARTER_TEMPLATES = [
  {
    id: 'yt-intro', photo: '/landing/cinematographer.jpg', thumb: '/fx-demo/cinematographer.jpg', name: 'YouTube Intro', cat: 'YouTube', aspect: '16:9', tier: 1, dur: 5, bg: 'secondary',
    layers: [
      { tpl: 'default', content: '{brand}', y: 0.44, size: 132 },
      { tpl: 'subtitle', content: '{tagline}', y: 0.62, size: 52, start: 0.6, bg: null },
    ],
  },
  {
    id: 'tutorial', photo: '/auth/editing-desk.jpg', thumb: '/fx-demo/editing-desk.jpg', name: 'Tutorial Chapter', cat: 'YouTube', aspect: '16:9', tier: 1, dur: 4, bg: '#111318',
    layers: [
      { tpl: 'default', content: 'STEP 1', y: 0.4, size: 90, role: 'accent' },
      { tpl: 'subtitle', content: 'What you will learn in this part', y: 0.58, size: 56, bg: null },
    ],
  },
  {
    id: 'outro', photo: '/auth/studio-neon-set.jpg', thumb: '/fx-demo/studio-neon-set.jpg', name: 'Subscribe Outro', cat: 'YouTube', aspect: '16:9', tier: 1, dur: 6, bg: '#0b0b0f',
    layers: [{ tpl: 'outro-youtube-title-06', content: '{brand}\nSUBSCRIBE' }],
  },
  {
    id: 'reel-hook', photo: '/stock/people-skate.jpg', thumb: '/fx-demo/people-skate.jpg', name: 'Reel Hook', cat: 'Shorts & Reels', aspect: '9:16', tier: 2, dur: 3, bg: 'primary',
    layers: [
      { tpl: 'bold', content: 'WAIT FOR\nTHE END', y: 0.42, size: 150 },
      { tpl: 'subtitle', content: 'Follow {brand} for more', y: 0.78, size: 54, start: 0.5 },
    ],
  },
  {
    id: 'podcast', photo: '/stock/people-smile.jpg', thumb: '/fx-demo/people-smile.jpg', name: 'Podcast Clip', cat: 'Shorts & Reels', aspect: '1:1', tier: 2, dur: 8, bg: '#14121c',
    layers: [
      { tpl: 'lower', content: '{brand}\nEpisode 12', role: 'lower' },
      { tpl: 'default', content: 'THE BEST ADVICE\nI EVER GOT', y: 0.3, size: 86 },
    ],
  },
  {
    id: 'promo', photo: '/stock/classic-car.jpg', thumb: '/fx-demo/classic-car.jpg', name: 'Product Promo', cat: 'Business', aspect: '16:9', tier: 2, dur: 5, bg: 'primary',
    layers: [
      { tpl: 'default', content: 'NEW LAUNCH', y: 0.4, size: 150 },
      { tpl: 'subtitle', content: 'Shop now at {brand}', y: 0.62, size: 58, start: 0.7 },
    ],
  },
  {
    id: 'sale', photo: '/stock/people-fashion.jpg', thumb: '/fx-demo/people-fashion.jpg', name: 'Sale Announcement', cat: 'Business', aspect: '4:5', tier: 2, dur: 4, bg: '#0d0d10',
    layers: [
      { tpl: 'pop', content: 'BIG SALE', y: 0.38, size: 190, role: 'accent' },
      { tpl: 'subtitle', content: 'Up to 50% off · Limited time', y: 0.6, size: 56, start: 0.5 },
    ],
  },
  {
    id: 'event', photo: '/stock/people-friends.jpg', thumb: '/fx-demo/people-friends.jpg', name: 'Event Invite', cat: 'Business', aspect: '9:16', tier: 2, dur: 5, bg: 'secondary',
    layers: [
      { tpl: 'serif', content: "You're invited", y: 0.36, size: 130, keepFont: true },
      { tpl: 'subtitle', content: 'Saturday · 7 PM · {brand}', y: 0.56, size: 54, start: 0.6, bg: null },
    ],
  },
];
export const TEMPLATE_CATS = ['All', ...new Set(STARTER_TEMPLATES.map((t) => t.cat))];

const fill = (s) => s.replaceAll('{brand}', brand.name || 'YOUR BRAND').replaceAll('{tagline}', brand.tagline || 'Your tagline goes here');
export const bgColor = (tpl) => (tpl.bg === 'primary' ? brand.primary : tpl.bg === 'secondary' ? brand.secondary : tpl.bg);

/** Add a template at the playhead (on an empty project it also sets the frame shape). */
/** Bring a template's sample photo into the project once (re-used after that). */
async function templatePhoto(tpl) {
  if (!tpl.photo) return null;
  const name = `Template_${tpl.photo.split('/').pop()}`;
  const have = getProject().media.find((m) => m.name === name);
  if (have) return have;
  try {
    const res = await fetch(tpl.photo);
    if (!res.ok) return null;
    const blob = await res.blob();
    const [m] = await importFiles([new File([blob], name, { type: blob.type || 'image/jpeg' })], { quiet: true });
    return m || null;
  } catch {
    return null;
  }
}

export async function applyStarterTemplate(id) {
  const tpl = STARTER_TEMPLATES.find((t) => t.id === id);
  if (!tpl) return;
  if (tpl.tier > 1 && !requireTier(tpl.tier, `${tpl.name} template`)) return;
  const photoMedia = await templatePhoto(tpl);
  const empty = !getProject().clips.length;
  const at = empty ? 0 : timeStore.get().t;
  let first;
  update((p) => {
    if (empty) p.aspect = tpl.aspect;
    const base = p.tracks.filter((t) => t.kind === 'video').slice(-1)[0];
    const { track, dur } = videoLayerFor(p, base?.id, at, tpl.dur);
    let below = track.id;
    if (photoMedia) {
      // licensed sample photo (Unsplash) as the background — swap it for your own clip any time
      const ph = makeClip('image', { mediaId: photoMedia.id, name: `${tpl.name} · photo`, out: dur, trackId: track.id, start: at, fit: 'cover' });
      p.clips.push(ph);
      first = ph.id;
      const tl = videoLayerFor(p, track.id, at, dur).track;
      const tint = makeClip('color', { name: `${tpl.name} · brand tint`, out: dur, gen: { color: bgColor(tpl) }, trackId: tl.id, start: at });
      tint.transform = { ...tint.transform, opacity: 0.5 };
      p.clips.push(tint);
      below = tl.id;
    } else {
      const bg = makeClip('color', { name: `${tpl.name} · background`, out: dur, gen: { color: bgColor(tpl) }, trackId: track.id, start: at });
      p.clips.push(bg);
      first = bg.id;
    }
    for (const L of tpl.layers) {
      const t0 = TITLE_TEMPLATES.find((x) => x.id === L.tpl) || TITLE_TEMPLATES.find((x) => x.id === 'default');
      const s = at + (L.start || 0);
      const { track: tt, dur: d } = videoLayerFor(p, below, s, Math.max(0.5, dur - (L.start || 0)));
      const text = brandText(structuredClone(t0.text), { content: fill(L.content), role: L.role, keepFont: L.keepFont });
      if (L.y != null) text.y = L.y;
      if (L.size) text.size = L.size;
      if ('bg' in L) text.bg = L.bg;
      p.clips.push(makeClip('text', { name: `${tpl.name} · ${t0.name}`, out: d, trackId: tt.id, start: s, text }));
      below = tt.id;
    }
  });
  select(first);
  toast(`“${tpl.name}” added`, empty ? `Frame set to ${tpl.aspect}. Every layer is editable — double-click text to change it.` : 'Every layer is editable — double-click text to change it.', 'info', { action: { label: 'Undo', run: undo } });
}
export { clipEnd };
