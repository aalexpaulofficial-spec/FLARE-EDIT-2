import { kfValue } from './engine/keyframes.js';
/*
 * Split-screen templates. Every slot is a polygon in 0…1 frame space
 * ([x, y] points, clockwise). The engine clips each clip to its polygon and
 * fills the polygon's bounding box with the picture (cover), so diagonal,
 * curved and chevron splits render exactly like the thumbnails.
 */

const R = (x, y, w, h) => [
  [x, y],
  [x + w, y],
  [x + w, y + h],
  [x, y + h],
];

/** Sample a curve x = f(y) from y0 to y1 (n steps). */
const curve = (f, y0, y1, n = 24) => Array.from({ length: n + 1 }, (_, i) => {
  const y = y0 + ((y1 - y0) * i) / n;
  return [f(y), y];
});

const circle = (cx, cy, rx, ry, n = 48) => Array.from({ length: n }, (_, i) => {
  const a = (i / n) * Math.PI * 2;
  return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry];
});

const grid = (cols, rows) => {
  const out = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) out.push(R(c / cols, r / rows, 1 / cols, 1 / rows));
  return out;
};

/* Split Screen 25: the right slot bulges left with a round edge. */
const bulge = (y) => 0.43 + 0.13 * (2 * y - 1) ** 2;
/* Split Screen 26: two slanted dividers. */
const s26a = (y) => 0.31 - 0.12 * y;
const s26b = (y) => 0.79 - 0.12 * y;

const T = [
  // ---- from the reference ----
  {
    n: 26,
    slots: [
      [[0, 0], [s26a(0), 0], [s26a(0.5), 0.5], [0, 0.5]],
      [[0, 0.5], [s26a(0.5), 0.5], [s26a(1), 1], [0, 1]],
      [[s26a(0), 0], [s26b(0), 0], [s26b(1), 1], [s26a(1), 1]],
      [[s26b(0), 0], [1, 0], [1, 0.5], [s26b(0.5), 0.5]],
      [[s26b(0.5), 0.5], [1, 0.5], [1, 1], [s26b(1), 1]],
    ],
  },
  {
    n: 25,
    slots: [
      [[0, 0], ...curve(bulge, 0, 0.5), [0, 0.5]],
      [[bulge(0), 0], [1, 0], [1, 1], ...curve(bulge, 1, 0)],
      [[0, 0.5], ...curve(bulge, 0.5, 1), [0, 1]],
    ],
  },
  {
    n: 24,
    slots: [
      [[0, 0], [1 / 3, 0], [1 / 3, 0.36], [0, 0.6]],
      [[0, 0.6], [1 / 3, 0.36], [1 / 3, 1], [0, 1]],
      R(1 / 3, 0, 1 / 3, 0.46),
      R(1 / 3, 0.46, 1 / 3, 0.54),
      [[2 / 3, 0], [1, 0], [1, 0.4], [2 / 3, 0.62]],
      [[2 / 3, 0.62], [1, 0.4], [1, 1], [2 / 3, 1]],
    ],
  },
  {
    n: 23,
    slots: [
      [[0, 0], [1, 0], [1, 0.3], [0.5, 0.66], [0, 0.3]],
      [[0, 0.3], [0.5, 0.66], [0.5, 1], [0, 1]],
      [[0.5, 0.66], [1, 0.3], [1, 1], [0.5, 1]],
    ],
  },
  {
    n: 22,
    slots: [
      [[0, 0], [1, 0], [1, 0.42], [0, 0.74]],
      [[0, 0.74], [1, 0.42], [1, 1], [0, 1]],
    ],
  },
  {
    n: 21,
    slots: [
      [[0, 0], [0.42, 0], [0.56, 0.5], [0.42, 1], [0, 1]],
      [[0.42, 0], [1, 0], [1, 1 / 3], [0.512, 1 / 3]],
      [[0.512, 1 / 3], [1, 1 / 3], [1, 2 / 3], [0.512, 2 / 3]],
      [[0.512, 2 / 3], [1, 2 / 3], [1, 1], [0.42, 1]],
    ],
  },
  { n: 20, slots: grid(3, 2) },
  // ---- more layouts ----
  { n: 19, slots: [[[0, 0], [0.55, 0], [0.45, 0.25], [0.55, 0.5], [0.45, 0.75], [0.55, 1], [0, 1]], [[0.55, 0], [1, 0], [1, 1], [0.55, 1], [0.45, 0.75], [0.55, 0.5], [0.45, 0.25]]] },
  { n: 18, slots: [R(0, 0, 1 / 3, 0.5), R(1 / 3, 0, 1 / 3, 0.5), R(2 / 3, 0, 1 / 3, 0.5), R(0, 0.5, 0.5, 0.5), R(0.5, 0.5, 0.5, 0.5)] },
  { n: 17, slots: [R(0, 0, 1, 1), circle(0.5, 0.5, 0.2, 0.2 * (16 / 9))] },
  {
    n: 16,
    slots: [
      [[0, 0], [1, 0], [0.5, 0.5]],
      [[1, 0], [1, 1], [0.5, 0.5]],
      [[1, 1], [0, 1], [0.5, 0.5]],
      [[0, 1], [0, 0], [0.5, 0.5]],
    ],
  },
  { n: 15, slots: [R(0, 0, 2 / 3, 1), R(2 / 3, 0, 1 / 3, 1 / 3), R(2 / 3, 1 / 3, 1 / 3, 1 / 3), R(2 / 3, 2 / 3, 1 / 3, 1 / 3)] },
  { n: 14, slots: grid(3, 3) },
  { n: 13, slots: [R(0, 0, 1, 1), R(0.62, 0.07, 0.32, 0.32)] },
  {
    n: 12,
    slots: [
      [[0, 0], [0.4, 0], [0.27, 1], [0, 1]],
      [[0.4, 0], [0.73, 0], [0.6, 1], [0.27, 1]],
      [[0.73, 0], [1, 0], [1, 1], [0.6, 1]],
    ],
  },
  { n: 11, slots: [[[0, 0], [0.6, 0], [0.4, 1], [0, 1]], [[0.6, 0], [1, 0], [1, 1], [0.4, 1]]] },
  { n: 10, slots: grid(4, 1) },
  { n: 9, slots: [R(0, 0, 0.5, 0.5), R(0.5, 0, 0.5, 0.5), R(0, 0.5, 1, 0.5)] },
  { n: 8, slots: [R(0, 0, 1, 0.5), R(0, 0.5, 0.5, 0.5), R(0.5, 0.5, 0.5, 0.5)] },
  { n: 7, slots: [R(0, 0, 0.5, 0.5), R(0, 0.5, 0.5, 0.5), R(0.5, 0, 0.5, 1)] },
  { n: 6, slots: [R(0, 0, 0.5, 1), R(0.5, 0, 0.5, 0.5), R(0.5, 0.5, 0.5, 0.5)] },
  { n: 5, slots: grid(2, 2) },
  { n: 4, slots: grid(1, 3) },
  { n: 3, slots: grid(3, 1) },
  { n: 2, slots: grid(1, 2) },
  { n: 1, slots: grid(2, 1) },
];

/* ------------------------------------------------------------------ */
/* Photo slideshow presets — animated layouts                          */
/* ------------------------------------------------------------------ */
/*
 * Same clip type as split screens (one photo or video per frame), plus `anim`:
 *   inside  — the frame stays put and the picture moves inside it (Ken Burns, pans)
 *   enter / exit — direction per frame ('up' = moves upward, i.e. comes in from the bottom)
 *   stagger — seconds between frames, inDur — length of each entrance / exit
 *   seq     — frames play one after another (a slideshow) instead of together
 *   drift   — slow move while on screen: { scale: [a, b], x: [a, b], y: [a, b], rotation: [a, b] }
 * Motion timing scales with the clip's "Motion speed" (split.speed) and its length.
 */
const FULL = R(0, 0, 1, 1);
const many = (n) => Array.from({ length: n }, () => R(0, 0, 1, 1)); // distinct arrays: frames are found by identity
const SHOW = [
  // ---- 1 photo ----
  ['Ken Burns Zoom In', 1, [FULL], { inside: true, drift: { scale: [1, 1.25], x: [0, -0.03] } }],
  ['Ken Burns Zoom Out', 1, [FULL], { inside: true, drift: { scale: [1.28, 1], x: [0.02, 0] } }],
  ['Pan Left to Right', 1, [FULL], { inside: true, drift: { scale: [1.22, 1.22], x: [-0.08, 0.08] } }],
  ['Pan Right to Left', 1, [FULL], { inside: true, drift: { scale: [1.22, 1.22], x: [0.08, -0.08] } }],
  ['Tilt Bottom to Top', 1, [FULL], { inside: true, drift: { scale: [1.22, 1.22], y: [0.08, -0.08] } }],
  ['Tilt Top to Bottom', 1, [FULL], { inside: true, drift: { scale: [1.22, 1.22], y: [-0.08, 0.08] } }],
  ['Slow Rotate Zoom', 1, [FULL], { inside: true, drift: { scale: [1.15, 1.32], rotation: [-3, 3] } }],
  ['Parallax Drift', 1, [FULL], { inside: true, drift: { scale: [1.16, 1.2], x: [0.05, -0.05], y: [0.02, -0.02] } }],
  ['Push In Fast', 1, [FULL], { inside: true, drift: { scale: [1, 1.5] }, ease: 'in' }],
  ['Photo Rise In', 1, [FULL], { enter: 'up', exit: 'up', drift: { scale: [1, 1.06] } }],
  ['Photo Drop In', 1, [FULL], { enter: 'down', exit: 'down', drift: { scale: [1, 1.06] } }],
  ['Slide In From Left', 1, [FULL], { enter: 'right', exit: 'right' }],
  ['Slide In From Right', 1, [FULL], { enter: 'left', exit: 'left' }],
  ['Zoom In Reveal', 1, [FULL], { enter: 'zoom', exit: 'zoom', drift: { scale: [1, 1.05] } }],
  ['Zoom Out Reveal', 1, [FULL], { enter: 'zoomout', exit: 'zoomout' }],
  // ---- 2 photos ----
  ['Split Rise', 2, grid(2, 1), { enter: 'up', exit: 'up', stagger: 0.2 }],
  ['Split Opposites', 2, grid(2, 1), { enter: ['down', 'up'], exit: ['up', 'down'] }],
  ['Side Slide In', 2, grid(2, 1), { enter: ['right', 'left'], exit: ['right', 'left'], stagger: 0.12 }],
  ['Stacked Drop', 2, grid(1, 2), { enter: 'down', exit: 'down', stagger: 0.18 }],
  ['Stacked Slide', 2, grid(1, 2), { enter: ['right', 'left'], exit: ['left', 'right'] }],
  ['Overlap Cards', 2, [R(0.05, 0.08, 0.52, 0.62), R(0.43, 0.3, 0.52, 0.62)], { enter: 'pop', exit: 'fade', stagger: 0.25, drift: { x: [0, 0.01] } }],
  ['Diagonal Split Reveal', 2, [[[0, 0], [0.62, 0], [0.38, 1], [0, 1]], [[0.62, 0], [1, 0], [1, 1], [0.38, 1]]], { enter: ['down', 'up'], exit: ['up', 'down'] }],
  ['Photo Swap Left', 2, many(2), { seq: true, enter: 'left', exit: 'left' }],
  ['Photo Swap Up', 2, many(2), { seq: true, enter: 'up', exit: 'up' }],
  // ---- 3 photos ----
  ['Triple Rise', 3, grid(3, 1), { enter: 'up', exit: 'up', stagger: 0.15 }],
  ['Triple Drop', 3, grid(3, 1), { enter: 'down', exit: 'down', stagger: 0.15 }],
  ['Triple Wave', 3, grid(3, 1), { enter: ['up', 'down', 'up'], exit: ['down', 'up', 'down'], stagger: 0.1 }],
  ['Triple Slide', 3, grid(3, 1), { enter: 'left', exit: 'left', stagger: 0.14 }],
  ['Feature & Two', 3, [R(0, 0, 0.6, 1), R(0.6, 0, 0.4, 0.5), R(0.6, 0.5, 0.4, 0.5)], { enter: ['right', 'left', 'left'], exit: ['left', 'right', 'right'], stagger: 0.16 }],
  ['Triple Pop', 3, grid(3, 1), { enter: 'pop', exit: 'fade', stagger: 0.2 }],
  ['Triple Stack Rise', 3, grid(1, 3), { enter: 'left', exit: 'right', stagger: 0.12 }],
  // ---- 4 photos ----
  ['Quad Grid Pop', 4, grid(2, 2), { enter: 'pop', exit: 'fade', stagger: 0.12 }],
  ['Quad Corners', 4, grid(2, 2), { enter: ['tl', 'tr', 'bl', 'br'], exit: ['tl', 'tr', 'bl', 'br'], stagger: 0.08 }],
  ['Quad Rise', 4, grid(4, 1), { enter: 'up', exit: 'up', stagger: 0.12 }],
  ['Quad Spin In', 4, grid(2, 2), { enter: 'spin', exit: 'fade', stagger: 0.12 }],
  ['Quad Zoom Out', 4, grid(2, 2), { enter: 'zoomout', exit: 'zoom', stagger: 0.1 }],
  ['Collage Cards', 4, [R(0.04, 0.06, 0.44, 0.44), R(0.52, 0.04, 0.44, 0.44), R(0.05, 0.52, 0.44, 0.44), R(0.51, 0.5, 0.44, 0.44)], { enter: 'pop', exit: 'fade', stagger: 0.15, drift: { scale: [1, 1.03] } }],
  // ---- multi-photo slideshows ----
  ['Bottom to Top Slideshow', 5, many(5), { seq: true, enter: 'up', exit: 'up' }],
  ['Top to Bottom Slideshow', 5, many(5), { seq: true, enter: 'down', exit: 'down' }],
  ['Right to Left Slideshow', 5, many(5), { seq: true, enter: 'left', exit: 'left' }],
  ['Left to Right Slideshow', 5, many(5), { seq: true, enter: 'right', exit: 'right' }],
  ['Zoom In Slideshow', 5, many(5), { seq: true, enter: 'zoom', exit: 'fade' }],
  ['Zoom Out Slideshow', 5, many(5), { seq: true, enter: 'zoomout', exit: 'fade' }],
  ['Ken Burns Slideshow', 5, many(5), { seq: true, enter: 'fade', exit: 'fade', drift: { scale: [1.02, 1.14] } }],
  ['Six Grid Wave', 6, grid(3, 2), { enter: 'up', exit: 'up', stagger: 0.09 }],
  ['Nine Mosaic Pop', 9, grid(3, 3), { enter: 'pop', exit: 'fade', stagger: 0.06 }],
];
const SHOW_GROUP = (n) => (n === 1 ? 'Slideshow · 1 Photo' : n <= 4 ? `Slideshow · ${n} Photos` : 'Slideshow · Multi-Photo');
const slug = (s) => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
SHOW.forEach(([name, , slots, anim]) => T.push({ id: `show-${slug(name)}`, name, slots, anim, group: SHOW_GROUP(slots.length) }));

/* Motion maths ------------------------------------------------------ */
const OFF = {
  up: { y: 1.15 },
  down: { y: -1.15 },
  left: { x: 1.15 },
  right: { x: -1.15 },
  tl: { x: -1.1, y: -1.1 },
  tr: { x: 1.1, y: -1.1 },
  bl: { x: -1.1, y: 1.1 },
  br: { x: 1.1, y: 1.1 },
  zoom: { scale: 0.15, opacity: 0 },
  zoomout: { scale: 1.8, opacity: 0 },
  fade: { opacity: 0 },
  pop: { scale: 0.55, opacity: 0 },
  spin: { rotation: -120, scale: 0.2, opacity: 0 },
};
const EXIT_OF = { up: 'down', down: 'up', left: 'right', right: 'left', tl: 'tl', tr: 'tr', bl: 'bl', br: 'br', zoom: 'zoomout', zoomout: 'zoom', fade: 'fade', pop: 'pop', spin: 'spin' };
const PROPS = ['x', 'y', 'scale', 'rotation', 'opacity'];
const BASE = { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 };
const pick = (v, i) => (Array.isArray(v) ? v[i % v.length] : v);

/**
 * Keyframes (clip-local seconds) for frame i of an animated template.
 * Entrances come from OFF[dir]; exits leave towards the direction of travel.
 */
export function slotKeyframes(tpl, i, dur, speed = 1) {
  const a = tpl.anim;
  if (!a) return null;
  const k = 1 / Math.max(0.25, speed || 1);
  const n = tpl.slots.length;
  const inDur = Math.min((a.inDur ?? 0.7) * k, dur * 0.3);
  const stagger = (a.stagger ?? 0) * k;
  let t0;
  let t1;
  if (a.seq) {
    // one frame after another; neighbours overlap by inDur so there is never a gap
    const win = dur / n;
    t0 = i === 0 ? 0 : i * win - inDur / 2;
    t1 = i === n - 1 ? dur : (i + 1) * win + inDur / 2;
  } else {
    t0 = Math.min(i * stagger, dur * 0.35);
    t1 = Math.max(dur - (n - 1 - i) * stagger, dur * 0.65);
  }
  const enter = pick(a.enter, i);
  const exitDir = pick(a.exit, i);
  const enterOn = !!enter && !(a.seq && i === 0); // a slideshow opens on its first photo
  const exitOn = !!exitDir && !(a.seq && i === n - 1); // … and ends on its last
  const dIn = enterOn ? Math.min(inDur, (t1 - t0) * 0.45) : 0;
  const dOut = exitOn ? Math.min(inDur, (t1 - t0) * 0.45) : 0;
  const d = a.drift || {};
  const kf = {};
  for (const prop of PROPS) {
    const startV = d[prop] ? d[prop][0] : BASE[prop];
    const endV = d[prop] ? d[prop][1] : BASE[prop];
    const offIn = enterOn && OFF[enter][prop] != null ? (prop === 'scale' ? OFF[enter][prop] * startV : OFF[enter][prop]) : null;
    const exitKey = exitOn ? EXIT_OF[exitDir] : null;
    const offOut = exitOn && OFF[exitKey][prop] != null ? (prop === 'scale' ? OFF[exitKey][prop] * endV : OFF[exitKey][prop]) : null;
    if (offIn == null && offOut == null && !d[prop]) continue;
    const f = [];
    if (offIn != null) f.push({ t: t0, v: offIn, ease: 'out' });
    f.push({ t: t0 + dIn, v: startV, ease: a.ease || 'curve' });
    f.push({ t: Math.max(t0 + dIn + 0.001, t1 - dOut), v: endV, ease: 'in' });
    if (offOut != null) f.push({ t: t1, v: offOut, ease: 'linear' });
    kf[prop] = f;
  }
  return kf;
}

/** Bounding box of a polygon → {x, y, w, h}. */
export function polyBox(pts) {
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const x = Math.max(0, Math.min(...xs));
  const y = Math.max(0, Math.min(...ys));
  return { x, y, w: Math.min(1, Math.max(...xs)) - x, h: Math.min(1, Math.max(...ys)) - y };
}

/** Where to print the slot number (centre of the bounding box, nudged into the shape). */
export function polyLabel(pts) {
  let a = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[(i + 1) % pts.length];
    const f = x0 * y1 - x1 * y0;
    a += f;
    cx += (x0 + x1) * f;
    cy += (y0 + y1) * f;
  }
  if (Math.abs(a) < 1e-9) {
    const b = polyBox(pts);
    return [b.x + b.w / 2, b.y + b.h / 2];
  }
  return [cx / (3 * a), cy / (3 * a)];
}

export const SPLIT_TEMPLATES = T.map((t) => ({ id: t.id || `split-${t.n}`, name: t.name || `Split Screen ${t.n}`, n: t.n, slots: t.slots, ...(t.anim ? { anim: t.anim, group: t.group } : {}) }));

/** Motion of frame i at clip-local time t (same keyframes the renderer uses) — for previews and the frame layer. */
export function slotMotion(tpl, i, t, dur, speed = 1) {
  const kf = slotKeyframes(tpl, i, dur, speed) || {};
  const v = (p) => kfValue(kf[p], t, BASE[p]);
  return { x: v('x'), y: v('y'), scale: v('scale'), rotation: v('rotation'), opacity: v('opacity') };
}
export const splitById = (id) => SPLIT_TEMPLATES.find((s) => s.id === id);

/* ------------------------------------------------------------------ */
/* Split Screen clips (Filmora-style)                                  */
/* ------------------------------------------------------------------ */
/**
 * A split-screen template lives on the timeline as its own clip:
 *   { kind: 'split', split: { tpl, slots: [{ mediaId, in, x, y, scale, crop, muted, volume }], border, borderColor } }
 * For rendering / playback / export it is expanded into one ordinary video or image clip per
 * filled slot, clipped to that slot's polygon, plus a 'split' frame layer (borders, empty-slot
 * placeholders). Everything downstream (preview, element sync, audio, export) reuses the normal
 * clip pipeline, so preview and export match.
 */
export const emptySlot = () => ({ mediaId: null, in: 0, x: 0, y: 0, scale: 1, crop: { l: 0, r: 0, t: 0, b: 0 }, muted: false, volume: 1 });

const SLOT_BASE = {
  parentId: null,
  speed: 1,
  fadeIn: 0,
  fadeOut: 0,
  eqBass: 0,
  eqTreble: 0,
  keyframes: {},
  effects: [],
  color: { exposure: 0, contrast: 0, saturation: 0, temperature: 0, tint: 0, hue: 0, vignette: 0 },
  lut: null,
  transitionIn: null,
  transitionOut: null,
  masks: [],
  blend: 'source-over',
  ai: { bg: null, bgColor: '#00C853', reframe: false },
  fit: 'cover',
};

export const slotClipId = (splitId, i) => `${splitId}~s${i}`;

/** Slideshow keyframes for a slot clip, with the frame's own position / zoom adjustments added on. */
function animKeyframes(tpl, i, dur, speed, sl) {
  const kf = slotKeyframes(tpl, i, dur, speed);
  const add = { x: sl.x || 0, y: sl.y || 0 };
  const mul = sl.scale || 1;
  const out = {};
  for (const [p, f] of Object.entries(kf)) out[p] = f.map((fr) => ({ ...fr, v: p === 'scale' ? fr.v * mul : add[p] != null ? fr.v + add[p] : fr.v }));
  return out;
}

/** The ordinary clips a split clip stands for (filled slots only). */
export function slotClips(s, media) {
  const tpl = splitById(s.split?.tpl);
  if (!tpl) return [];
  const dur = (s.out - s.in) / (s.speed || 1);
  const out = [];
  tpl.slots.forEach((poly, i) => {
    const sl = s.split.slots?.[i];
    const m = sl?.mediaId && media.find((x) => x.id === sl.mediaId);
    if (!m || (m.type !== 'video' && m.type !== 'image')) return;
    const inn = m.type === 'video' ? Math.min(sl.in || 0, Math.max(0, (m.duration || 0) - 0.1)) : 0;
    const len = m.type === 'video' ? Math.max(0.05, Math.min(dur, (m.duration || dur) - inn)) : dur;
    out.push({
      ...SLOT_BASE,
      id: slotClipId(s.id, i),
      kind: m.type,
      mediaId: m.id,
      name: m.name,
      trackId: s.trackId,
      start: s.start,
      in: inn,
      out: inn + len,
      volume: sl.volume ?? 1,
      muted: !!(sl.muted || s.muted),
      transform: { x: sl.x || 0, y: sl.y || 0, scale: sl.scale || 1, rotation: 0, opacity: 1 },
      crop: { ...(sl.crop || {}), type: 'fill' },
      rect: polyBox(poly),
      poly,
      slotFixed: !tpl.anim || !!tpl.anim.inside, // fixed: position / scale move the picture inside the slot
      ...(tpl.anim ? { keyframes: animKeyframes(tpl, i, dur, s.split.speed, sl) } : {}),
      splitOf: s.id,
      slotIndex: i,
    });
  });
  return out;
}

const expanded = new WeakMap();
/** Project as the renderer sees it: split clips replaced by their slot clips + a frame layer. */
export function renderProject(p) {
  if (!p.clips.some((c) => c.kind === 'split')) return p;
  let r = expanded.get(p);
  if (r) return r;
  const clips = [];
  for (const c of p.clips) {
    if (c.kind !== 'split') clips.push(c);
    else clips.push(...slotClips(c, p.media), c); // frame layer draws last (borders on top)
  }
  r = { ...p, clips };
  expanded.set(p, r);
  return r;
}

/** Index of the slot under a 0…1 frame point (point-in-polygon), or -1. */
export function slotAt(tpl, x, y) {
  for (let i = tpl.slots.length - 1; i >= 0; i--) {
    const pts = tpl.slots[i];
    let inside = false;
    for (let a = 0, b = pts.length - 1; a < pts.length; b = a++) {
      const [xa, ya] = pts[a];
      const [xb, yb] = pts[b];
      if (ya > y !== yb > y && x < ((xb - xa) * (y - ya)) / (yb - ya || 1e-9) + xa) inside = !inside;
    }
    if (inside) return i;
  }
  return -1;
}
