/**
 * FLARE EDIT Filters — colour looks applied to a whole clip (clip.filter = { id, amount }).
 *
 * Each look is: a CSS filter part (brightness / contrast / saturate / hue / sepia / grayscale / invert)
 * plus canvas blend passes (temperature, faded blacks, split-tone, duotone, gradient tints, vignette,
 * grain). The same `filterCss` + `paintFilter` run in the live preview, the panel thumbnails and the
 * export, so what you see is what you get. `amount` (0–1) fades every part toward "no change".
 */

const P = (name) => `/fx-demo/${name}.jpg`;

/** Categories, in panel order, with the preview photos each one cycles through (all reviewed, family-friendly). */
export const FILTER_CATS = [
  ['Enhance', ['coast-aerial', 'lake-shore', 'golden-cliff', 'classic-car']],
  ['Trending', ['hero-portrait', 'forest-river', 'people-smile', 'snow-cabin', 'wedding-hill', 'coast-aerial']],
  ['Black & White', ['editing-desk', 'cinema-camera', 'portrait-blazer', 'classic-car']],
  ['Cinematic', ['film-crew', 'neon-crossing', 'desert-road', 'mountain-mist', 'surf-city', 'snow-road']],
  ['Portrait', ['portrait-blazer', 'portrait-leather', 'portrait-pink', 'people-smile', 'hero-portrait']],
  ['Creative', ['neon-moto', 'stadium-night', 'studio-neon-set', 'concert-blue', 'people-fashion', 'mountain-mist']],
];

// p: b brightness · c contrast · s saturate (multipliers, 1 = none) · h hue° · sep sepia · g grayscale · inv invert (0–1)
//    temp −1…1 (cool…warm) · fade 0–1 (lifted blacks) · sh / hi: [colour, strength] split tone
//    duo: [dark, light] duotone · tint: [colour | [c1, c2], blend, alpha, dir?] · vig 0–1 · grain 0–1
const RAW = {
  Enhance: [
    ['Auto Vivid', { c: 1.1, s: 1.25, b: 1.03 }],
    ['Neutral White', { temp: -0.25, c: 1.04, s: 1.05 }],
    ['Deep Detail', { c: 1.25, s: 1.1, vig: 0.15 }],
    ['Sunbright', { b: 1.08, s: 1.2, temp: 0.35 }],
    ['Shoreline Pop', { c: 1.12, s: 1.18, sh: ['#00808a', 0.12], hi: ['#ffb070', 0.08] }],
    ['Lift Light', { b: 1.18, c: 0.98 }],
    ['Colour Boost', { s: 1.55 }],
    ['Punch', { c: 1.35 }],
    ['Airy Punch', { c: 1.2, b: 1.04, fade: 0.08 }],
    ['Crisp Light', { b: 1.1, c: 1.12, s: 1.08 }],
    ['Clean Glow', { b: 1.06, c: 1.08, s: 1.15, temp: 0.12 }],
    ['Rich Colour', { s: 1.4, c: 1.1, b: 0.95 }],
    ['Cold Detail', { temp: -0.4, c: 1.15, s: 1.1 }],
    ['Spark Detail', { b: 1.05, c: 1.18, s: 1.12, vig: 0.12 }],
    ['Wide Range', { c: 1.08, b: 1.02, fade: 0.06, s: 1.12 }],
    ['True Tone', { s: 1.12, c: 1.05, temp: 0.08 }],
    ['Sharp Eye', { c: 1.22, s: 1.05, b: 1.02 }],
    ['Studio Light', { b: 1.12, c: 1.1, s: 1.05, temp: -0.08 }],
    ['Gentle Detail', { c: 1.06, fade: 0.12, s: 1.1 }],
    ['Blue Sky Pop', { s: 1.3, temp: -0.18, c: 1.08 }],
    ['Gold Detail', { s: 1.15, temp: 0.3, c: 1.1 }],
    ['Hue Nudge', { h: 8, s: 1.2, c: 1.05 }],
    ['Sea Glass', { tint: ['#3fd0c9', 'soft-light', 0.35], b: 1.06 }],
    ['Low Amber', { b: 0.9, temp: 0.3, c: 1.08 }],
  ],
  Trending: [
    ['Sunkissed', { temp: 0.45, s: 1.1, c: 1.05, hi: ['#ffc58a', 0.1] }],
    ['Peach Soft', { b: 1.05, c: 0.95, s: 0.95, temp: 0.15, fade: 0.08 }],
    ['Reel One', { c: 1.1, s: 0.85, fade: 0.15, sh: ['#1b4a5a', 0.15], grain: 0.25 }],
    ['Beach Day', { b: 1.08, s: 1.25, temp: 0.25, hi: ['#ffe2a8', 0.1] }],
    ['Leaf Light', { s: 1.15, temp: 0.18, c: 1.04 }],
    ['Fairground', { c: 1.25, s: 0.7, temp: -0.3, vig: 0.4, grain: 0.3 }],
    ['Blue Hour', { temp: -0.6, c: 1.15, b: 0.88, sh: ['#0a2a6a', 0.25] }],
    ['Green Nap', { h: -10, s: 1.2, tint: ['#6fbf4a', 'soft-light', 0.3] }],
    ['Candy Floss', { b: 1.1, c: 0.92, fade: 0.18, tint: ['#ffd6e2', 'soft-light', 0.35] }],
    ['Big Sunset', { c: 1.2, s: 1.2, tint: [['#2b3a7a', '#ff9440'], 'soft-light', 0.55, 'v'] }],
    ['Vanilla', { b: 1.04, c: 0.94, temp: 0.25, fade: 0.12 }],
    ['Amber Drip', { temp: 0.5, s: 1.08, hi: ['#ffd28a', 0.12] }],
    ['Old Hollywood', { g: 1, c: 1.3, vig: 0.3 }],
    ['Clean Pop', { c: 1.15, s: 1.2 }],
    ['Cloud Soft', { b: 1.08, c: 0.88, s: 0.9, fade: 0.2 }],
    ['Autumn Gold', { temp: 0.55, s: 1.25, c: 1.08 }],
    ['First Light', { tint: [['#1a3a8a', '#ff8a6a'], 'soft-light', 0.6, 'v'], c: 1.1 }],
    ['Lagoon', { s: 1.25, tint: ['#22d3c5', 'soft-light', 0.35], b: 1.04 }],
    ['Slate Blue', { temp: -0.5, s: 0.9, c: 1.1, sh: ['#0f3550', 0.2] }],
    ['Mocha Bean', { temp: 0.35, b: 0.94, c: 1.12, s: 0.9, hi: ['#c8875a', 0.1] }],
    ['Travel Card', { s: 1.2, c: 1.1, fade: 0.06, temp: 0.12 }],
    ['Drizzle', { s: 0.75, temp: -0.25, c: 1.05, fade: 0.1 }],
    ['Metro Dusk', { temp: -0.35, c: 1.2, s: 0.85, tint: ['#2a6cff', 'soft-light', 0.2] }],
    ['Olive Drab', { s: 0.6, c: 1.15, tint: ['#6b7a3a', 'soft-light', 0.35], fade: 0.1 }],
    ['Arcade', { c: 1.25, s: 1.3, tint: [['#00d4c8', '#ff2da0'], 'soft-light', 0.45, 'd'] }],
  ],
  'Black & White': [
    ['Mono', { g: 1, c: 1.15 }],
    ['Silver', { g: 1, c: 1.05, b: 1.08 }],
    ['Ash', { g: 1, c: 0.9, fade: 0.12 }],
    ['Shadow Box', { g: 1, c: 1.2, vig: 0.55 }],
    ['Soft Smoke', { g: 1, c: 0.85, fade: 0.22, b: 1.05 }],
    ['Graphite', { g: 1, c: 1.6 }],
    ['Charcoal', { g: 1, c: 1.25, b: 0.85 }],
    ['Moonless', { g: 1, c: 1.1, b: 0.9, vig: 0.4, fade: 0.08 }],
    ['Rose Quartz', { duo: ['#2a2226', '#f4d6dc'] }],
    ['Parchment', { g: 1, sep: 0.55, c: 1.05, grain: 0.2 }],
    ['Brass', { duo: ['#1a1408', '#f1dfa0'], c: 1.1 }],
    ['Steel', { g: 1, c: 1.3, b: 1.02, grain: 0.15 }],
    ['Onyx', { g: 1, c: 1.45, b: 0.92 }],
    ['Press Print', { duo: ['#3a2f2a', '#d8c6bd'], fade: 0.1, grain: 0.35 }],
    ['Ruby Tone', { duo: ['#1a0405', '#e2483c'] }],
    ['Mint Tone', { duo: ['#102a2a', '#9fe3d6'] }],
    ['Lime Tone', { duo: ['#14200a', '#b9d65a'] }],
    ['Lavender Tone', { duo: ['#1c1530', '#b7a6e6'] }],
    ['Orchid Tone', { duo: ['#2a0a3a', '#e08ae6'] }],
    ['Rust Tone', { duo: ['#1c0a0a', '#c47a5a'] }],
    ['Jade Tone', { duo: ['#0c1f18', '#7fbfa0'] }],
    ['Saffron Tone', { duo: ['#3a2a10', '#f2c46a'] }],
    ['Denim Tone', { duo: ['#121a3a', '#c6cdf2'] }],
    ['Thunder', { duo: ['#14141c', '#d6d2e6'], c: 1.1 }],
    ['Wine Tone', { duo: ['#1e0610', '#c2416a'] }],
    ['Petal Tone', { duo: ['#2a121c', '#f2a6c6'] }],
    ['Pearl', { g: 1, c: 1.08, b: 1.02, vig: 0.15 }],
    ['Bleached', { g: 1, b: 1.2, c: 0.92 }],
    ['Grain Mono', { g: 1, c: 1.2, grain: 0.45, vig: 0.2 }],
    ['Velvet Mono', { g: 1, c: 1.12, fade: 0.06 }],
  ],
  Cinematic: [
    ['Lantern Woods', { temp: 0.3, s: 0.8, c: 1.2, vig: 0.45, sh: ['#1e3a1a', 0.2] }],
    ['Outbreak', { temp: -0.2, s: 0.7, c: 1.3, tint: ['#e09a3a', 'soft-light', 0.25], vig: 0.4 }],
    ['Manor', { s: 0.75, c: 1.15, temp: 0.2, sh: ['#3a2216', 0.2], vig: 0.35 }],
    ['Night Market', { c: 1.25, s: 1.15, tint: [['#ff2d6a', '#2d8cff'], 'soft-light', 0.4, 'd'] }],
    ['Whisper Blue', { temp: -0.35, s: 0.8, c: 1.15, sh: ['#0a2a3a', 0.25] }],
    ['Dust Bowl', { s: 0.65, temp: 0.25, c: 1.2, fade: 0.1 }],
    ['Underworld', { c: 1.3, s: 0.85, b: 0.9, temp: 0.2, vig: 0.4 }],
    ['Quest', { s: 1.35, c: 1.1, b: 1.05 }],
    ['Red Room', { c: 1.2, s: 0.9, tint: ['#8a1020', 'soft-light', 0.4], vig: 0.35 }],
    ['Jade Shore', { s: 1.15, tint: ['#14a88a', 'soft-light', 0.3], temp: 0.15 }],
    ['Green Corridor', { s: 0.7, tint: ['#1f6a4a', 'soft-light', 0.45], c: 1.2, vig: 0.4 }],
    ['Skyline Hero', { c: 1.2, temp: -0.45, s: 1.1, hi: ['#ffd9a0', 0.08] }],
    ['Firestorm', { c: 1.25, s: 1.2, tint: [['#ff5a1a', '#5a0a0a'], 'soft-light', 0.5, 'v'] }],
    ['Route 70', { s: 0.9, tint: ['#e0b23a', 'soft-light', 0.4], fade: 0.12 }],
    ['Fog Lane', { s: 0.6, c: 0.9, fade: 0.2, temp: -0.1 }],
    ['Old Cabin', { s: 0.6, temp: 0.3, c: 1.3, b: 0.85, vig: 0.5 }],
    ['Deep Water', { tint: ['#18c0d0', 'soft-light', 0.35], c: 1.1, s: 0.95 }],
    ['Harbour Reel', { s: 0.9, fade: 0.12, sh: ['#0f5a6a', 0.15], hi: ['#ffd9b0', 0.1], grain: 0.2 }],
    ['Haze', { s: 0.6, fade: 0.15, temp: -0.15 }],
    ['Summer Reel', { s: 1.1, temp: 0.3, fade: 0.1, grain: 0.2 }],
    ['Field Day', { s: 1.2, h: -6, temp: 0.2, c: 1.05 }],
    ['Night Watch', { temp: -0.55, c: 1.2, b: 0.9, s: 0.85 }],
    ['Thriller', { c: 1.3, s: 0.8, b: 0.88, vig: 0.35 }],
    ['Cold Case', { temp: -0.3, s: 0.9, fade: 0.08, c: 1.08 }],
    ['Feature', { c: 1.15, sh: ['#004a5a', 0.2], hi: ['#ff9a5a', 0.12] }],
    ['Spellbook', { temp: 0.35, s: 0.85, c: 1.2, sh: ['#1a2a3a', 0.2], vig: 0.35 }],
    ['Last Stand', { tint: [['#1a2a6a', '#ff8a3a'], 'soft-light', 0.55, 'v'], c: 1.2 }],
    ['Cartoon', { s: 1.5, c: 1.15, b: 1.05 }],
    ['Fright', { s: 0.5, c: 1.35, temp: -0.3, vig: 0.55 }],
    ['Rain Tram', { s: 0.8, c: 1.15, tint: ['#c0402a', 'soft-light', 0.25], vig: 0.3 }],
  ],
  Portrait: [
    ['Glow 10', { temp: 0.4, s: 1.05, c: 1.08, hi: ['#ffcf90', 0.12] }],
    ['Glow 09', { temp: 0.3, b: 1.06, s: 1.0, fade: 0.06 }],
    ['Glow 08', { temp: 0.45, s: 0.9, c: 1.05, sh: ['#4a2616', 0.12] }],
    ['Glow 06', { temp: 0.25, b: 1.04, c: 1.12 }],
    ['Glow 02', { temp: 0.35, s: 1.1, b: 0.98, vig: 0.15 }],
    ['Glow 07', { temp: 0.5, b: 1.08, fade: 0.1 }],
    ['Glow 05', { temp: 0.6, s: 1.15, c: 0.98 }],
    ['Glow 04', { temp: 0.3, s: 0.85, fade: 0.14 }],
    ['Glow 03', { temp: 0.4, b: 1.1, c: 0.95, s: 0.95 }],
    ['Glow 01', { temp: 0.55, s: 1.1, fade: 0.08, hi: ['#ffe0b0', 0.1] }],
    ['Fresh Cool', { temp: -0.2, s: 1.15, c: 1.08 }],
    ['Studio Blue', { temp: -0.4, s: 1.2, c: 1.1, sh: ['#0a2a7a', 0.15] }],
    ['Gold Matte', { temp: 0.4, fade: 0.15, s: 0.95 }],
    ['Bright Skin', { b: 1.08, s: 1.08, temp: 0.12, c: 0.98 }],
    ['Satin', { b: 1.06, c: 0.92, fade: 0.1, temp: 0.1 }],
    ['Warm Satin', { temp: 0.3, b: 1.05, c: 0.95, s: 1.04 }],
    ['Retro Sun', { temp: 0.45, sep: 0.15, fade: 0.12, s: 0.95 }],
    ['Retro Soft', { sep: 0.2, b: 1.06, fade: 0.15, temp: 0.2 }],
    ['Golden Hour Skin', { temp: 0.5, b: 1.08, s: 1.1 }],
    ['Clean Skin', { b: 1.1, c: 1.02, s: 1.05, temp: 0.08 }],
    ['Morning Light', { temp: 0.35, b: 1.06, fade: 0.08 }],
    ['Bronze', { temp: 0.6, s: 1.12, c: 1.08, hi: ['#ffb36a', 0.1] }],
    ['Face Detail', { c: 1.15, s: 1.05, b: 1.02 }],
    ['Face Punch', { c: 1.28, s: 0.98, vig: 0.15 }],
    ['Riverbank', { temp: -0.15, s: 0.9, c: 1.1, sh: ['#143a3a', 0.15] }],
    ['Powder', { b: 1.12, c: 0.88, s: 0.85, fade: 0.18, temp: 0.05 }],
    ['Lively', { s: 1.2, c: 1.12, temp: 0.12 }],
    ['Real Tone', { s: 1.05, temp: 0.15, c: 1.03 }],
    ['Caramel', { temp: 0.3, b: 0.95, c: 1.1, s: 0.92 }],
    ['Butter', { b: 1.04, c: 0.94, temp: 0.22, fade: 0.12 }],
  ],
  Creative: [
    ['Tone Print 01', { duo: ['#073a3a', '#9ff2e6'], c: 1.05 }],
    ['Tone Print 02', { duo: ['#13245a', '#bcd4ff'] }],
    ['Tone Print 03', { duo: ['#1a2030', '#c9c4d6'] }],
    ['Tone Print 04', { duo: ['#5a1a10', '#ffd2b0'], b: 1.05 }],
    ['Tone Print 05', { duo: ['#2a2a2a', '#e6e6e6'], fade: 0.1 }],
    ['Tone Print 06', { duo: ['#0a3a4a', '#a6f0f0'], c: 1.1 }],
    ['Tone Print 07', { duo: ['#5a1040', '#f2a8d0'] }],
    ['Tone Print 08', { duo: ['#1a2a3a', '#9fb6c8'], fade: 0.08 }],
    ['Photocopy', { g: 1, c: 2.2, b: 1.1 }],
    ['Tone Print 09', { duo: ['#103040', '#bfe8f2'], grain: 0.2 }],
    ['Red Poster', { duo: ['#3a0a14', '#ff6a7a'] }],
    ['Purple Poster', { duo: ['#22105a', '#f2d6ff'] }],
    ['Blaze Orange', { temp: 0.7, s: 1.4, c: 1.1 }],
    ['Red Alert', { tint: ['#e01020', 'color', 0.75], c: 1.25, b: 0.95 }],
    ['Blue Gate', { tint: ['#1a5aff', 'color', 0.7], c: 1.15 }],
    ['Tower Green', { duo: ['#0a1a10', '#9aa88a'], c: 1.1 }],
    ['Static TV', { g: 1, c: 1.15, grain: 0.35, vig: 0.4 }],
    ['Red Signal', { tint: ['#ff2a1a', 'color', 0.8], c: 1.2, vig: 0.4 }],
    ['Lava', { duo: ['#3a0505', '#ff5a4a'], c: 1.1 }],
    ['Night Fright 01', { tint: [['#ff2d8a', '#3a1aa0'], 'color', 0.75, 'v'], c: 1.15 }],
    ['Night Fright 02', { g: 1, c: 1.25, fade: 0.15, vig: 0.35 }],
    ['Night Fright 03', { tint: ['#3a1a8a', 'color', 0.7], b: 0.75, c: 1.2 }],
    ['Night Fright 04', { tint: ['#1a2aff', 'color', 0.85], b: 0.8 }],
    ['Night Fright 05', { tint: ['#ff7a10', 'color', 0.8], b: 0.85, c: 1.2 }],
    ['Toy Camera', { s: 1.5, c: 1.3, vig: 0.5, tint: ['#40e0ff', 'soft-light', 0.25] }],
    ['X-Ray', { inv: 1, h: 180, s: 1.4, c: 1.1 }],
    ['Negative Blue', { inv: 1, tint: ['#1a6aff', 'color', 0.6] }],
    ['Synthwave', { tint: [['#ff2db4', '#3a1ab4'], 'color', 0.8, 'v'], c: 1.1 }],
    ['Rainbow Map', { tint: [['#ff2a8a', '#2aff6a'], 'color', 0.85, 'd'], s: 1.4 }],
    ['Magenta Wash', { tint: ['#e02ac8', 'color', 0.75], b: 1.05 }],
  ],
};

const slug = (s) => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export const FILTERS = [];
for (const [cat, photos] of FILTER_CATS) {
  RAW[cat].forEach(([name, p], i) => {
    // Consecutive items share a photo (groups of 5), like a contact sheet of the same shot graded differently.
    FILTERS.push({ id: `flt-${slug(cat)}-${slug(name)}`, name, cat, p, photo: P(photos[Math.floor(i / 5) % photos.length]) });
  });
}
export const filterById = (id) => FILTERS.find((f) => f.id === id) || null;
export const filtersIn = (cat) => FILTERS.filter((f) => f.cat === cat);

const mix = (v, k, base = 1) => base + (v - base) * k;

/** CSS filter part for a look at strength k (0–1); '' when nothing to do. */
export function filterCss(f, k = 1) {
  if (!f || k <= 0) return '';
  const p = f.p;
  const out = [];
  if (p.duo || p.g) out.push(`grayscale(${(p.duo ? 1 : p.g) * k})`);
  if (p.sep) out.push(`sepia(${p.sep * k})`);
  if (p.inv) out.push(`invert(${p.inv * k})`);
  if (p.b) out.push(`brightness(${mix(p.b, k).toFixed(3)})`);
  if (p.c) out.push(`contrast(${mix(p.c, k).toFixed(3)})`);
  if (p.s) out.push(`saturate(${mix(p.s, k).toFixed(3)})`);
  if (p.h) out.push(`hue-rotate(${(p.h * k).toFixed(1)}deg)`);
  return out.join(' ');
}

/** Blend passes for a look (each { c, m, a, dir }). */
function passes(p) {
  const o = [];
  if (p.temp) o.push({ c: p.temp > 0 ? '#ff9a3c' : '#3c8cff', m: 'soft-light', a: Math.abs(p.temp) * 0.7 });
  if (p.duo) o.push({ c: p.duo[0], m: 'screen', a: 1 }, { c: p.duo[1], m: 'multiply', a: 1 });
  if (p.sh) o.push({ c: p.sh[0], m: 'screen', a: p.sh[1] * 2 });
  if (p.hi) o.push({ c: p.hi[0], m: 'multiply', a: p.hi[1] * 2.5 });
  if (p.tint) o.push({ c: p.tint[0], m: p.tint[1], a: p.tint[2], dir: p.tint[3] });
  if (p.fade) o.push({ c: '#4a4a4a', m: 'lighten', a: p.fade * 2.2 });
  return o;
}

let noise = null;
function noiseTile() {
  if (noise) return noise;
  noise = document.createElement('canvas');
  noise.width = noise.height = 192;
  const g = noise.getContext('2d');
  const d = g.createImageData(192, 192);
  for (let i = 0; i < d.data.length; i += 4) {
    const v = 128 + (Math.random() - 0.5) * 200;
    d.data[i] = d.data[i + 1] = d.data[i + 2] = v;
    d.data[i + 3] = 255;
  }
  g.putImageData(d, 0, 0);
  return noise;
}

let scratch = null;
/** Does this look need the canvas blend passes (beyond the CSS filter)? */
export const filterHasPasses = (f) => !!f && (passes(f.p).length > 0 || !!f.p.vig || !!f.p.grain);

/**
 * Blend passes on layer canvas L (ctx l) inside rect R. Only touches pixels the clip drew.
 * `seed` moves the grain each frame.
 */
export function paintFilter(l, L, f, k, R, seed = 0) {
  if (!filterHasPasses(f) || k <= 0) return;
  const W = L.width;
  const H = L.height;
  const S = scratch || (scratch = document.createElement('canvas'));
  if (S.width !== W || S.height !== H) {
    S.width = W;
    S.height = H;
  }
  const g = S.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.filter = 'none';
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'copy';
  g.drawImage(L, 0, 0);
  for (const o of passes(f.p)) {
    let fill = o.c;
    if (Array.isArray(o.c)) {
      const gr = o.dir === 'd' ? g.createLinearGradient(R.x, R.y, R.x + R.w, R.y + R.h) : g.createLinearGradient(R.x, R.y, R.x, R.y + R.h);
      gr.addColorStop(0, o.c[0]);
      gr.addColorStop(1, o.c[1]);
      fill = gr;
    }
    g.globalCompositeOperation = o.m;
    g.globalAlpha = Math.min(1, o.a * k);
    g.fillStyle = fill;
    g.fillRect(R.x, R.y, R.w, R.h);
  }
  if (f.p.grain) {
    const pat = g.createPattern(noiseTile(), 'repeat');
    const ox = Math.floor((seed * 7919) % 192);
    const oy = Math.floor((seed * 104729) % 192);
    g.save();
    g.translate(-ox, -oy);
    g.globalCompositeOperation = 'overlay';
    g.globalAlpha = Math.min(1, f.p.grain * 0.5 * k);
    g.fillStyle = pat;
    g.fillRect(R.x + ox, R.y + oy, R.w, R.h);
    g.restore();
  }
  if (f.p.vig) {
    const cx = R.x + R.w / 2;
    const cy = R.y + R.h / 2;
    const rad = Math.hypot(R.w, R.h) / 2;
    const gr = g.createRadialGradient(cx, cy, rad * 0.35, cx, cy, rad);
    gr.addColorStop(0, 'rgba(0,0,0,0)');
    gr.addColorStop(1, `rgba(0,0,0,${Math.min(1, f.p.vig * 1.1 * k)})`);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    g.fillStyle = gr;
    g.fillRect(R.x, R.y, R.w, R.h);
  }
  // Keep the clip's own shape / transparency.
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'destination-in';
  g.drawImage(L, 0, 0);
  g.globalCompositeOperation = 'source-over';
  l.save();
  l.setTransform(1, 0, 0, 1, 0, 0);
  l.globalAlpha = 1;
  l.filter = 'none';
  l.globalCompositeOperation = 'copy';
  l.drawImage(S, 0, 0);
  l.restore();
}

/** Draw `img` cover-fitted into a thumbnail canvas with the look applied (same code path as the editor). */
export function paintFilterThumb(c, img, f, k = 1) {
  const g = c.getContext('2d');
  const W = c.width;
  const H = c.height;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = 1;
  g.clearRect(0, 0, W, H);
  const s = Math.max(W / img.naturalWidth, H / img.naturalHeight);
  const w = img.naturalWidth * s;
  const h = img.naturalHeight * s;
  g.filter = (f && filterCss(f, k)) || 'none';
  g.drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
  g.filter = 'none';
  if (f) paintFilter(g, c, f, k, { x: 0, y: 0, w: W, h: H }, 1);
}
