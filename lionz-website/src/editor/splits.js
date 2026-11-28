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

export const SPLIT_TEMPLATES = T.map((t) => ({ id: `split-${t.n}`, name: `Split Screen ${t.n}`, n: t.n, slots: t.slots }));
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
      slotFixed: true, // the slot shape stays put; position / scale move the picture inside it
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
