import { GLOW_TITLES } from './engine/glowtitles.js';
/*
 * FLARE EDIT Originals — the expanded Transitions, Effects and Titles libraries.
 * Pure data: every item is a spec drawn by engine/flarepack.js (transitions + effects) and
 * engine/flaretitles.js (titles). No third-party artwork or footage — everything is generated
 * by the renderer, and the library previews use the bundled Unsplash-licensed photos in /public/fx-demo.
 * Grouped by category; each category holds 30 items.
 */

/** Library preview photos: 640px copies in /public/fx-demo (Unsplash License — see fx-demo/CREDITS.txt). */
const P = (n) => `/fx-demo/${n}.jpg`;
export const DEMO_POOL = [
  'people-fashion', 'lake-shore', 'moto-01', 'portrait-pink', 'golden-cliff', 'studio-neon-set', 'people-street', 'forest-river',
  'cinematographer', 'moto-04', 'people-smile', 'coast-aerial', 'hero-portrait', 'clapperboard', 'mountain-mist', 'moto-07',
  'blossom-branch', 'classic-car', 'portrait-leather', 'film-crew', 'people-skate', 'moto-02', 'editing-desk', 'portrait-blazer',
  'moto-09', 'people-friends', 'cinema-camera', 'moto-05', 'filmmaker', 'moto-11', 'film-crew-soundstage', 'moto-03',
  'moto-06', 'moto-08', 'moto-10',
].map(P);
const DEMO = DEMO_POOL;

/* ================================================================== */
/* Transitions                                                         */
/* ================================================================== */
const DIRS = [
  ['Left', 180],
  ['Right', 0],
  ['Up', 270],
  ['Down', 90],
];
const TONES = [
  ['Ember', '#ff4b2b'],
  ['Saffron', '#ffb21a'],
  ['Midnight', '#0b1030'],
  ['Ivory', '#fff6e6'],
  ['Rose', '#ff5c8a'],
  ['Lagoon', '#14b8b0'],
  ['Violet', '#7a4bff'],
  ['Gold', '#e8b64c'],
  ['Smoke', '#5d6168'],
  ['Ink', '#000000'],
];

const tr = [];
const addT = (cat, id, name, spec) => tr.push({ id: `fl-t-${id}`, name, cat, ...spec });

// 1 · Smooth Blends — colour dips, blend-mode melts and organic dissolves
TONES.forEach(([n, col]) => addT('Smooth Blends', `dip-${n.toLowerCase()}`, `${n} Dip`, { kind: 'dip', color: col }));
[
  ['Light Melt', 'lighten'],
  ['Shadow Melt', 'darken'],
  ['Screen Glow Blend', 'screen'],
  ['Deep Multiply Blend', 'multiply'],
  ['Overlay Blend', 'overlay'],
  ['Hard Light Blend', 'hard-light'],
  ['Dodge Blend', 'color-dodge'],
  ['Burn Blend', 'color-burn'],
  ['Difference Blend', 'difference'],
  ['Luminous Blend', 'luminosity'],
].forEach(([name, op]) => addT('Smooth Blends', `melt-${op}`, name, { kind: 'melt', op }));
[
  ['Grain Dissolve', 'noise', { cells: 90 }],
  ['Pixel Dissolve', 'noise', { cells: 34, hard: true }],
  ['Cloud Dissolve', 'fbm', { scale: 3 }],
  ['Mist Dissolve', 'fbm', { scale: 1.5, soft: 0.2 }],
  ['Streak Dissolve', 'streak', {}],
  ['Rain Dissolve', 'rain', {}],
  ['Bloom Dissolve', 'bloomfbm', {}],
  ['Swirl Dissolve', 'swirlfbm', {}],
  ['Cell Dissolve', 'cells', { n: 18 }],
  ['Crystal Dissolve', 'cells', { n: 60, hard: true }],
].forEach(([name, field, o]) => addT('Smooth Blends', `dis-${name.split(' ')[0].toLowerCase()}`, name, { kind: 'field', field, soft: o.soft ?? 0.08, ...o }));

// 2 · Glide & Push — directional moves
DIRS.forEach(([d, a]) => addT('Glide & Push', `push-${d.toLowerCase()}`, `Push ${d}`, { kind: 'move', mode: 'push', ang: a }));
DIRS.forEach(([d, a]) => addT('Glide & Push', `cover-${d.toLowerCase()}`, `Glide Over ${d}`, { kind: 'move', mode: 'cover', ang: a }));
DIRS.forEach(([d, a]) => addT('Glide & Push', `uncover-${d.toLowerCase()}`, `Glide Away ${d}`, { kind: 'move', mode: 'uncover', ang: a }));
DIRS.forEach(([d, a]) => addT('Glide & Push', `card-${d.toLowerCase()}`, `Card Shuffle ${d}`, { kind: 'move', mode: 'card', ang: a }));
DIRS.forEach(([d, a]) => addT('Glide & Push', `whip-${d.toLowerCase()}`, `Whip Pan ${d}`, { kind: 'move', mode: 'push', ang: a, blur: 1 }));
DIRS.forEach(([d, a]) => addT('Glide & Push', `bounce-${d.toLowerCase()}`, `Bounce In ${d}`, { kind: 'move', mode: 'cover', ang: a, bounce: 1 }));
[
  ['Up Left', 225],
  ['Down Right', 45],
  ['Up Right', 315],
  ['Down Left', 135],
].forEach(([d, a]) => addT('Glide & Push', `diag-${d.replace(' ', '').toLowerCase()}`, `Diagonal Push ${d}`, { kind: 'move', mode: 'push', ang: a }));
addT('Glide & Push', 'split-h', 'Split Glide Horizontal', { kind: 'move', mode: 'split', axis: 'h' });
addT('Glide & Push', 'split-v', 'Split Glide Vertical', { kind: 'move', mode: 'split', axis: 'v' });

// 3 · Reveal Wipes — linear and edged wipes
[0, 45, 90, 135, 180, 225, 270, 315].forEach((a) => addT('Reveal Wipes', `wipe-${a}`, `Soft Wipe ${a}°`, { kind: 'field', field: 'linear', ang: a, soft: 0.06, smooth: true }));
DIRS.forEach(([d, a]) => addT('Reveal Wipes', `hard-${d.toLowerCase()}`, `Clean Cut ${d}`, { kind: 'field', field: 'linear', ang: a, soft: 0.004 }));
DIRS.forEach(([d, a]) => addT('Reveal Wipes', `ember-${d.toLowerCase()}`, `Ember Edge ${d}`, { kind: 'field', field: 'linear', ang: a, soft: 0.02, glow: '#ff6a1a' }));
addT('Reveal Wipes', 'barn-h', 'Doors Open Horizontal', { kind: 'field', field: 'barn', axis: 'h', soft: 0.01 });
addT('Reveal Wipes', 'barn-v', 'Doors Open Vertical', { kind: 'field', field: 'barn', axis: 'v', soft: 0.01 });
addT('Reveal Wipes', 'close-h', 'Doors Close Horizontal', { kind: 'field', field: 'barn', axis: 'h', inv: true, soft: 0.01 });
addT('Reveal Wipes', 'close-v', 'Doors Close Vertical', { kind: 'field', field: 'barn', axis: 'v', inv: true, soft: 0.01 });
addT('Reveal Wipes', 'wave-r', 'Wave Wipe Right', { kind: 'field', field: 'wave', ang: 0, soft: 0.02 });
addT('Reveal Wipes', 'wave-d', 'Wave Wipe Down', { kind: 'field', field: 'wave', ang: 90, soft: 0.02 });
addT('Reveal Wipes', 'zig-r', 'Zigzag Wipe Right', { kind: 'field', field: 'zigzag', ang: 0, soft: 0.006 });
addT('Reveal Wipes', 'zig-u', 'Zigzag Wipe Up', { kind: 'field', field: 'zigzag', ang: 270, soft: 0.006 });
addT('Reveal Wipes', 'feather-r', 'Feather Wipe Right', { kind: 'field', field: 'linear', ang: 0, soft: 0.3, smooth: true });
addT('Reveal Wipes', 'feather-l', 'Feather Wipe Left', { kind: 'field', field: 'linear', ang: 180, soft: 0.3, smooth: true });
addT('Reveal Wipes', 'brush-r', 'Brush Wipe Right', { kind: 'field', field: 'brush', ang: 0, soft: 0.015 });
addT('Reveal Wipes', 'brush-l', 'Brush Wipe Left', { kind: 'field', field: 'brush', ang: 180, soft: 0.015 });
addT('Reveal Wipes', 'gold-diag', 'Gold Edge Diagonal', { kind: 'field', field: 'linear', ang: 45, soft: 0.02, glow: '#ffc94a' });
addT('Reveal Wipes', 'barn-soft', 'Soft Doors Open', { kind: 'field', field: 'barn', axis: 'h', soft: 0.15 });

// 4 · Shape Cuts — shaped irises and radial sweeps
[
  ['Circle Open', 'circle', {}],
  ['Circle Close', 'circle', { inv: true }],
  ['Oval Open', 'oval', {}],
  ['Diamond Open', 'diamond', {}],
  ['Diamond Close', 'diamond', { inv: true }],
  ['Square Open', 'square', {}],
  ['Square Close', 'square', { inv: true }],
  ['Rounded Box Open', 'squircle', {}],
  ['Hexagon Open', 'hex', {}],
  ['Triangle Rise', 'triangle', {}],
  ['Star Open', 'star', {}],
  ['Star Close', 'star', { inv: true }],
  ['Heart Open', 'heart', {}],
  ['Plus Open', 'plus', {}],
  ['Cross Open', 'xcross', {}],
  ['Ring Burst', 'ring', {}],
  ['Clock Sweep', 'clock', {}],
  ['Clock Sweep Reverse', 'clock', { rev: true }],
  ['Twin Fan', 'fan', { n: 2 }],
  ['Quad Fan', 'fan', { n: 4 }],
  ['Sunburst 8', 'rays', { n: 8 }],
  ['Sunburst 16', 'rays', { n: 16 }],
  ['Spiral Reveal', 'spiral', {}],
  ['Echo Rings', 'rings', { n: 4 }],
  ['Dot Grid Bloom', 'dots', { n: 12 }],
  ['Diamond Grid Bloom', 'diadots', { n: 10 }],
  ['Corner Iris Top Left', 'corner', { cx: 0, cy: 0 }],
  ['Corner Iris Bottom Right', 'corner', { cx: 1, cy: 1 }],
  ['Keyhole Open', 'keyhole', {}],
  ['Glow Circle Open', 'circle', { glow: '#ffb21a' }],
].forEach(([name, field, o]) => addT('Shape Cuts', `shape-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, name, { kind: 'field', field, soft: 0.012, smooth: true, ...o }));

// 5 · Zoom & Spin
[
  ['Zoom Through', { za: 3, zb: 0.4, fade: 1 }],
  ['Zoom Back', { za: 0.4, zb: 3, fade: 1 }],
  ['Punch Zoom', { za: 1.6, zb: 1.6, flash: 1 }],
  ['Warp Zoom', { za: 2.4, zb: 0.6, radial: 1 }],
  ['Spin Right', { za: 1.4, zb: 1.4, rot: 180 }],
  ['Spin Left', { za: 1.4, zb: 1.4, rot: -180 }],
  ['Full Spin', { za: 2, zb: 0.5, rot: 360 }],
  ['Roll Right', { za: 1, zb: 1, rot: 90, fade: 1 }],
  ['Roll Left', { za: 1, zb: 1, rot: -90, fade: 1 }],
  ['Twist Zoom', { za: 2.2, zb: 0.5, rot: 45, radial: 1 }],
  ['Dolly In', { za: 1.35, zb: 0.85, fade: 1 }],
  ['Dolly Out', { za: 0.85, zb: 1.35, fade: 1 }],
  ['Rocket Zoom', { za: 5, zb: 0.2, radial: 1, flash: 1 }],
  ['Tumble', { za: 0.3, zb: 0.3, rot: 540 }],
  ['Spin Blur Right', { za: 1.2, zb: 1.2, rot: 120, spinblur: 1 }],
  ['Spin Blur Left', { za: 1.2, zb: 1.2, rot: -120, spinblur: 1 }],
  ['Zoom Flash Ember', { za: 2, zb: 0.6, flash: 1, tint: '#ff6a1a' }],
  ['Zoom Flash Gold', { za: 2, zb: 0.6, flash: 1, tint: '#ffcf5a' }],
  ['Shrink Away', { za: 0, zb: 1, keepB: 1 }],
  ['Grow In', { za: 1, zb: 0, overB: 1 }],
  ['Tilt Shake', { za: 1.15, zb: 1.15, shake: 1 }],
  ['Pulse Zoom', { za: 1.25, zb: 1.25, pulse: 1 }],
  ['Orbit Right', { za: 0.7, zb: 0.7, rot: 30, orbit: 1 }],
  ['Orbit Left', { za: 0.7, zb: 0.7, rot: -30, orbit: -1 }],
  ['Lens Zoom', { za: 1.8, zb: 0.7, radial: 1, blurfade: 1 }],
  ['Focus Pull Zoom', { za: 1.3, zb: 0.9, blurfade: 1 }],
  ['Spiral Zoom', { za: 3, zb: 0.3, rot: 270, radial: 1 }],
  ['Snap Zoom', { za: 1.9, zb: 1.9, snap: 1 }],
  ['Drift Up Zoom', { za: 1.5, zb: 0.8, dy: -0.2, fade: 1 }],
  ['Drift Down Zoom', { za: 1.5, zb: 0.8, dy: 0.2, fade: 1 }],
].forEach(([name, o]) => addT('Zoom & Spin', `zoom-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, name, { kind: 'zoom', ...o }));

// 6 · Light Bursts — 6 light styles × 5 tones
const LIGHTS = [
  ['Ember', '#ff5a1f'],
  ['Gold', '#ffc94a'],
  ['Rose', '#ff6fa0'],
  ['Azure', '#4fb7ff'],
  ['Pearl', '#fff4e2'],
];
['Flash', 'Leak', 'Streak', 'Bloom', 'Bokeh', 'Burn'].forEach((style) =>
  LIGHTS.forEach(([n, col]) => addT('Light Bursts', `light-${style.toLowerCase()}-${n.toLowerCase()}`, `${n} ${style}`, { kind: 'light', style: style.toLowerCase(), color: col, sfx: undefined })),
);

// 7 · Glitch Lab — 15 glitch styles, soft and hard
['RGB Shift', 'Slice Shift', 'Column Shift', 'Block Noise', 'Scan Jitter', 'Pixel Melt', 'Tape Roll', 'Signal Tear', 'Chroma Wave', 'Static Burst', 'Interlace', 'Frame Stutter', 'Colour Crush', 'Mirror Glitch', 'Invert Pop'].forEach((style) =>
  [
    ['Soft', 0.5],
    ['Hard', 1],
  ].forEach(([lvl, k]) => addT('Glitch Lab', `glitch-${style.toLowerCase().replace(/[^a-z]+/g, '-')}-${lvl.toLowerCase()}`, `${style} ${lvl}`, { kind: 'glitch', style: style.toLowerCase().replace(/[^a-z]+/g, ''), k })),
);

// 8 · Panels & Tiles
[
  ['Blinds Horizontal 6', 'blinds', { axis: 'h', n: 6 }],
  ['Blinds Horizontal 12', 'blinds', { axis: 'h', n: 12 }],
  ['Blinds Vertical 6', 'blinds', { axis: 'v', n: 6 }],
  ['Blinds Vertical 12', 'blinds', { axis: 'v', n: 12 }],
  ['Cascade Blinds', 'cblinds', { n: 8 }],
  ['Checkerboard', 'checker', { n: 8 }],
  ['Checkerboard Large', 'checker', { n: 4 }],
  ['Random Tiles', 'rtiles', { n: 10 }],
  ['Random Tiles Fine', 'rtiles', { n: 22 }],
  ['Diagonal Tiles', 'dtiles', { n: 10 }],
  ['Center Tiles', 'ctiles', { n: 10 }],
  ['Spiral Tiles', 'stiles', { n: 8 }],
  ['Snake Tiles', 'snake', { n: 6 }],
  ['Row Cascade', 'rows', { n: 6 }],
  ['Column Cascade', 'cols', { n: 8 }],
  ['Zip Rows', 'zip', { n: 8 }],
  ['Zip Columns', 'zipc', { n: 10 }],
  ['Staircase', 'stairs', { n: 8 }],
  ['Random Bars', 'rbars', { n: 24 }],
  ['Random Strips', 'rstrips', { n: 18 }],
  ['Diagonal Stripes', 'dstripes', { n: 10 }],
  ['Growing Squares', 'gsquares', { n: 9 }],
  ['Growing Circles', 'gcircles', { n: 9 }],
  ['Brick Tiles', 'bricks', { n: 8 }],
  ['Comb Horizontal', 'comb', { axis: 'h', n: 10 }],
  ['Comb Vertical', 'comb', { axis: 'v', n: 14 }],
  ['Quarter Panels', 'quarters', {}],
  ['Thirds Reveal', 'thirds', {}],
  ['Mosaic Sweep', 'msweep', { n: 16 }],
  ['Pixel Rain', 'prain', { n: 40 }],
].forEach(([name, field, o]) => addT('Panels & Tiles', `tile-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, name, { kind: 'field', field, soft: 0.03, ...o }));

/* ---- Themed "art" transitions (engine/artpack.js) ---------------- */
// Library still frame per style: the moment that shows the look best (not a white flash / full cover).
const ART_THUMB = { energy: 0.3, speedlines: 0.3, rec: 0.3, stripes: 0.36, pitch: 0.36, celfire: 0.36, smoke: 0.36, wrap: 0.38, clash: 0.3, rays: 0.74, rangoli: 0.74, letterbox: 0.25, leak: 0.35, shutter: 0.22, ball: 0.25, powder: 0.3, star: 0.42 };
const ART = (cat, list) =>
  list.forEach(([name, style, { id, ...o } = {}]) => addT(cat, id || `art-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, name, { kind: 'art', style, thumbP: ART_THUMB[style] ?? 0.5, ...o })); // `id` keeps a renamed item's original id
const RANGOLI = {
  classic: ['#c2185b', '#ff9800', '#ffeb3b', '#00a8a8', '#7b1fa2'],
  marigold: ['#e65100', '#ffb300', '#fff176', '#d84315', '#6d4c41'],
  peacock: ['#0d47a1', '#00897b', '#76ff03', '#1de9b6', '#311b92'],
  lotus: ['#ad1457', '#f48fb1', '#fff3e0', '#ff7043', '#4a148c'],
};
ART('Winter Wonder', [
  ['Snowfall Veil', 'snow'],
  ['Snow Burst', 'snow', { mode: 'burst' }],
  ['Flurry Rush', 'snow', { mode: 'fly' }],
  ['Snow Sweep', 'snow', { mode: 'wipe' }],
  ['Frost Bloom', 'frost'],
  ['Gold Star Flight', 'star'],
  ['Star Shower', 'star', { mode: 'shower' }],
  ['Glitter Swoosh', 'glitter', { shape: 'swoosh', color: '#ffcf4a', dark: true }],
  ['Tinsel Ring', 'glitter', { shape: 'ring', color: '#ffd56b', dark: true }],
  ['Ornament Glow Rain', 'glitter', { shape: 'rain', color: '#ff4a5a', dark: true }],
  ['Silver Sparkle Heart', 'glitter', { shape: 'heart', color: '#dfe8ff', dark: true }],
  ['Plaid Gift Wrap', 'wrap', { pat: 'plaid', ribbon: '#e8b64c' }],
  ['Candy Stripe Wrap', 'wrap', { pat: 'candy' }],
  ['Snowflake Paper', 'wrap', { pat: 'flakes', ribbon: '#dfe8ff' }],
  ['Knit Sweater Wipe', 'wrap', { pat: 'knit', ang: 90 }],
  ['Fireside Bokeh', 'bokeh'],
]);
ART('Countdown Night', [
  ['Midnight Fireworks', 'fireworks'],
  ['Grand Finale', 'fireworks', { big: true, n: 8, colors: ['#ff5a7a', '#5ad1ff', '#ffd36b', '#9a7bff'] }],
  ['Neon Fireworks', 'fireworks', { colors: ['#ff3df0', '#2de2ff', '#a8ff3d'] }],
  ['Confetti Rain', 'confetti'],
  ['Confetti Cannon', 'confetti', { mode: 'pop' }],
  ['Gold Confetti', 'confetti', { colors: ['#ffcf4a', '#fff3c4', '#e8b64c', '#ffffff'] }],
  ['Three Two One', 'digits', { thumbP: 0.2 }],
  ['Silver Countdown', 'digits', { color: '#dfe8ff', thumbP: 0.52 }],
  ['Gold Starburst', 'star', { mode: 'burst' }],
  ['Champagne Columns', 'glitter', { shape: 'columns', color: '#ffe08a', dark: true }],
  ['Sparkler Spiral', 'glitter', { shape: 'spiral', color: '#ffd36b', dark: true }],
  ['Glitter Frame', 'glitter', { shape: 'border', color: '#ffcf4a', dark: true }],
  ['Gold Star Paper', 'wrap', { pat: 'gold' }],
]);
ART('Colour Burst', [
  ['Kaleido Bloom', 'rangoli', { pal: RANGOLI.classic, id: 'art-rangoli-bloom' }],
  ['Amber Kaleido Bloom', 'rangoli', { pal: RANGOLI.marigold, id: 'art-diya-rangoli' }],
  ['Peacock Kaleido', 'rangoli', { pal: RANGOLI.peacock, id: 'art-peacock-rangoli' }],
  ['Lotus Kaleido', 'rangoli', { pal: RANGOLI.lotus, spin: -2, id: 'art-lotus-rangoli' }],
  ['Prism Kaleidoscope', 'rangoli', { pal: RANGOLI.classic, mode: 'kaleido', id: 'art-rangoli-kaleidoscope' }],
  ['Colour Powder Burst', 'powder'],
  ['Powder Splash', 'powder', { mode: 'center' }],
  ['Pink Powder Cloud', 'powderfield', { color: '#ff2d8a', id: 'art-pink-gulal-cloud' }],
  ['Orange Powder Cloud', 'powderfield', { color: '#ff8a00', cx: 0.3, cy: 0.6, id: 'art-saffron-powder' }],
  ['Green Powder Wave', 'powderfield', { color: '#18c964', cx: 0.75, cy: 0.4 }],
  ['Orange Petal Rain', 'flora', { sprite: 'petal', colors: ['#ff9800', '#ffc107', '#ff5722'], id: 'art-marigold-petal-rain' }],
  ['Party Sparklers', 'fireworks', { colors: ['#ffd36b', '#ff8a2a', '#fff3c4'], id: 'art-festival-sparklers' }],
  ['Warm Light Bokeh', 'bokeh', { colors: ['#ffb347', '#ffcf4a', '#ff7a1a'], id: 'art-lamp-light-bokeh' }],
  ['Party Confetti', 'confetti', { id: 'art-festival-confetti', colors: ['#ff2d8a', '#ffd400', '#18c964', '#2f7bff', '#ff7a00'] }],
]);
ART('Game Day', [
  ['Ball Fly-Through', 'ball'],
  ['Ball Rush', 'ball', { mode: 'swarm' }],
  ['Pitch Sweep', 'pitch'],
  ['Pitch Sweep Up', 'pitch', { ang: 270 }],
  ['Team Stripes Red Blue', 'stripes'],
  ['Team Stripes Green Gold', 'stripes', { pal: ['#0f8a3c', '#ffcf2e', '#0f8a3c'] }],
  ['Team Stripes Orange Black', 'stripes', { pal: ['#ff6a00', '#111111', '#ffffff'], ang: 18 }],
  ['Victory Stripes Up', 'stripes', { pal: ['#ffcf2e', '#ffffff', '#111111'], ang: 270 }],
  ['Hex Arena Wipe', 'hexwipe', { thumbP: 0.4 }],
  ['Hex Gold Wipe', 'hexwipe', { pal: ['#ffcf2e', '#111111'], thumbP: 0.4 }],
  ['Sprint Lines', 'speedlines', { mode: 'dir' }],
  ['Broadcast Slice', 'beam', { color: '#ffcf2e' }],
  ['Stadium Flash', 'energy', { color: '#ffffff' }],
]);
ART('Manga Action', [
  ['Speed Line Burst', 'speedlines', { flash: true }],
  ['Speed Line Spin', 'speedlines', { mode: 'rotate' }],
  ['Speed Line Dash', 'speedlines', { mode: 'dir' }],
  ['Dark Speed Lines', 'speedlines', { color: '#000000' }],
  ['Power Burst Gold', 'energy'],
  ['Spirit Burst Blue', 'energy', { color: '#4ab8ff' }],
  ['Cel Fire Rush', 'celfire'],
  ['Ice Blade Rush', 'celfire', { pal: ['#1d5bd8', '#5ab8ff', '#dff4ff'], outline: '#06204a' }],
  ['Thunder Aura Rush', 'celfire', { pal: ['#5a1fd1', '#a56bff', '#fff27a'], outline: '#1a0640', ang: 180 }],
  ['Smoke Puff Rush', 'smoke'],
  ['Dark Smoke Rush', 'smoke', { color: '#4a4f5a', shade: '#2a2d35', outline: '#0a0a0e', ang: 180 }],
  ['Lightning Strike', 'lightning'],
  ['Manga Panels', 'panels', { thumbP: 0.4 }],
  ['Red Blue Clash', 'clash'],
  ['Impact Rays', 'rays'],
  ['Hero Rays Gold', 'rays', { pal: ['#ffcf2e', '#ff8a00', '#fff3c4'] }],
  ['Halftone Pop', 'halftone', { from: 'center' }],
]);
ART('Blockbuster FX', [
  ['Energy Blade', 'beam', { thumbP: 0.55 }],
  ['Crimson Blade', 'beam', { color: '#ff3048', ang: 24, thumbP: 0.55 }],
  ['Laser Scan', 'laser'],
  ['Grid Scanner', 'laser', { grid: true, color: '#3dff9a' }],
  ['Red Laser Sweep', 'laser', { color: '#ff3048', ang: 90 }],
  ['Glass Shatter', 'shatter', { thumbP: 0.45 }],
  ['Ice Shatter', 'shatter', { color: '#9ad8ff', thumbP: 0.45 }],
  ['Shockwave Ring', 'ring'],
  ['Portal Ring', 'ring', { portal: true, color: '#b07bff' }],
  ['Fire Portal', 'ring', { portal: true, color: '#ff8a2a' }],
  ['Plasma Storm', 'lightning', { colors: ['#b07bff', '#4ab8ff'], n: 6 }],
  ['Nova Burst', 'energy', { color: '#bfe6ff' }],
  ['Flame Rush', 'celfire', { ang: 270 }],
  ['Burn Away', 'burn'],
  ['Chroma Drift', 'drift'],
]);
ART('Paper Craft', [
  ['Paper Tear Right', 'tear'],
  ['Paper Tear Down', 'tear', { ang: 90 }],
  ['Kraft Paper Tear', 'tear', { paper: '#cfa874', ang: 180 }],
  ['Newsprint Tear', 'tear', { paper: '#e8e4d8', ang: 270 }],
  ['Torn Hole', 'tearhole'],
  ['Cardboard Hole', 'tearhole', { paper: '#b98d58' }],
  ['Page Peel', 'peel'],
  ['Page Peel Top Left', 'peel', { corner: 'tl' }],
  ['Notebook Peel', 'peel', { corner: 'tr', paper: '#f4f0c8' }],
  ['Halftone Dots', 'halftone'],
  ['Halftone Burst', 'halftone', { from: 'center', cell: 56 }],
]);
ART('Street Spray', [
  ['Spray Burst Pink', 'spray'],
  ['Neon Spray Glow', 'spray', { color: '#2de2ff', glow: true }],
  ['Drip Wall Yellow', 'drips'],
  ['Drip Wall Red', 'drips', { color: '#ff2f4a' }],
  ['Marker Strokes', 'paint', { ang: -15 }],
  ['Neon Tag Strokes', 'paint', { color: '#ff3df0', glow: true, ang: 12 }],
  ['Paint Roller', 'paint', { n: 1, color: '#ffffff' }],
  ['Ink Splat', 'ink', { color: '#ff2f6a', n: 3, seed: 4 }],
  ['Chalk Swipe', 'paint', { field: 'chalk', color: '#f4f4f4' }],
]);
ART("Painter's Stroke", [
  ['Ink Brush Sweep', 'paint', { n: 5 }],
  ['Gold Brush Sweep', 'paint', { color: '#ffcf4a', glow: true, n: 3 }],
  ['White Brush Sweep', 'paint', { color: '#ffffff', ang: 180 }],
  ['Ink Blot Classic', 'ink'],
  ['Watercolour Blot', 'ink', { color: '#3a6bd8', n: 6, seed: 2, rim: 0.09 }],
]);
ART('Four Seasons', [
  ['Sakura Drift', 'flora', { sprite: 'petal', colors: ['#ffb7d2', '#ffd1e3', '#ff9cc2'], mode: 'drift' }],
  ['Sakura Sweep', 'flora', { sprite: 'petal', colors: ['#ffb7d2', '#ffd1e3', '#ff9cc2'], mode: 'sweep', n: 220, size: 0.1 }],
  ['Petal Swirl', 'flora', { sprite: 'petal', colors: ['#ff7aa8', '#ffd1e3'], mode: 'swirl' }],
  ['Autumn Maple Rain', 'flora', { sprite: 'maple', colors: ['#e8501c', '#f39c12', '#c0392b'], n: 70 }],
  ['Maple Sweep', 'flora', { sprite: 'maple', colors: ['#e8501c', '#f39c12', '#c0392b'], mode: 'sweep' }],
  ['Leaf Pile Rise', 'flora', { sprite: 'maple', colors: ['#d35400', '#f1c40f', '#a04000'], mode: 'pile', n: 70 }],
  ['Tropical Palm Sweep', 'flora', { sprite: 'palm', colors: ['#2e8b3a', '#4caf50'], mode: 'sweep', n: 30 }],
  ['Monstera Sweep', 'flora', { sprite: 'monstera', colors: ['#1f7a35', '#2e9e48'], mode: 'sweep', n: 34, ang: 180 }],
  ['Butterfly Flight', 'flora', { sprite: 'butterfly', colors: ['#5ab8ff', '#ffb347', '#ff7ad1'], mode: 'drift', n: 26 }],
  ['Spring Bokeh', 'bokeh', { colors: ['#b8f27a', '#ffe08a', '#ffb7d2'] }],
  ['Summer Light Leak', 'leak'],
  ['Winter Frost', 'frost'],
]);
ART('Heartline', [
  ['Glitter Heart', 'glitter', { shape: 'heart', color: '#ff7aa8', dark: true }],
  ['Rose Petal Drift', 'flora', { sprite: 'petal', colors: ['#e0143c', '#ff4d6d', '#b0102e'], mode: 'drift' }],
  ['Love Light Leak', 'leak', { colors: ['#ff4d6d', '#ff9cc2', '#ffd1e3'] }],
]);
ART('Stardust', [
  ['Gold Dust Field', 'glitter', { color: '#ffcf4a' }],
  ['Silver Dust Wave', 'glitter', { shape: 'wave', color: '#dfe8ff', dark: true }],
  ['Blue Dust Spiral', 'glitter', { shape: 'spiral', color: '#6bc8ff', dark: true }],
  ['Pink Sparkle Ring', 'glitter', { shape: 'ring', color: '#ff7ad1', dark: true }],
  ['Magic Swoosh Blue', 'glitter', { shape: 'swoosh', color: '#7fd8ff', dark: true }],
]);
ART('Camera Roll', [
  ['REC Viewfinder', 'rec'],
  ['Shutter Iris', 'shutter'],
  ['Photo Freeze', 'photo', { thumbP: 0.4 }],
  ['Photo Spread', 'photo', { mode: 'spread', thumbP: 0.4 }],
  ['Film Leader Countdown', 'countdown', { thumbP: 0.3 }],
]);
ART('Opening Credits', [
  ['Letterbox Reveal', 'letterbox'],
  ['Golden Light Line', 'letterbox', { color: '#ffcf4a' }],
  ['Curtain Rise', 'slide', { dir: 'up', push: 0.25 }],
  ['Opening Countdown', 'countdown', { thumbP: 0.3 }],
  ['Warm Light Leak Open', 'leak', { colors: ['#ffb347', '#ffd98a', '#ff7a59'] }],
  ['Iris Open', 'shutter', { thumbP: 0.75 }],
  ['Title Flash Open', 'energy', { color: '#fff3c4' }],
]);
ART('End Credits', [
  ['Credits Roll Up', 'filmroll', { thumbP: 0.4 }],
  ['Film Strip Roll', 'filmroll', { bg: '#1a120a', thumbP: 0.55 }],
  ['Letterbox Close', 'letterbox', { color: '#dfe8ff' }],
  ['Fade Out Rise', 'slide', { dir: 'up', fadeOut: true, zoomOut: true }],
  ['Card Float Up', 'slide', { dir: 'up', card: true }],
  ['Final Frame Freeze', 'photo', { thumbP: 0.55 }],
]);
ART('Slideshow Moves', [
  ['Slide Up', 'slide', { dir: 'up' }],
  ['Slide Up Card', 'slide', { dir: 'up', card: true }],
  ['Parallax Rise', 'slide', { dir: 'up', push: 0.35 }],
  ['Rise & Settle', 'slide', { dir: 'up', zoomOut: true, push: 0.6 }],
  ['Slide Down Card', 'slide', { dir: 'down', card: true }],
  ['Slide Left Card', 'slide', { dir: 'left', card: true }],
  ['Slide Right Card', 'slide', { dir: 'right', card: true }],
  ['Photo Print Rise', 'photo', { mode: 'rise', thumbP: 0.45 }],
  ['Photo Fan Spread', 'photo', { mode: 'spread', thumbP: 0.45 }],
  ['Snapshot Freeze', 'photo', { thumbP: 0.6 }],
  ['Float Up Fade', 'slide', { dir: 'up', fadeOut: true, push: 0.3 }],
  ['Slide Down', 'slide', { dir: 'down' }],
  ['Slide Left', 'slide', { dir: 'left' }],
  ['Slide Right', 'slide', { dir: 'right' }],
  ['Zoom In Slide', 'slide', { dir: 'up', zoomOut: true, push: 1, fadeOut: true, card: true }],
]);
ART('Sound Hits', [
  ['Whoosh Dash', 'speedlines', { mode: 'dir', sfx: 'whoosh' }],
  ['Shutter Snap', 'shutter', { sfx: 'shutter' }],
  ['REC Snap', 'rec', { sfx: 'shutter' }],
  ['Impact Boom', 'energy', { sfx: 'boom' }],
  ['Thunder Crack', 'lightning', { sfx: 'thunder' }],
  ['Glass Smash', 'shatter', { sfx: 'impact', thumbP: 0.45 }],
  ['Page Flip', 'peel', { sfx: 'pageflip' }],
  ['Laser Zap', 'laser', { sfx: 'zap' }],
  ['Party Popper', 'confetti', { mode: 'pop', sfx: 'pop' }],
  ['Magic Chime', 'glitter', { shape: 'swoosh', color: '#ffe08a', dark: true, sfx: 'chime' }],
  ['Glitch Burst', 'drift', { sfx: 'glitch', amount: 90 }],
  ['Smoke Swish', 'smoke', { sfx: 'swish' }],
  ['Countdown Beep', 'countdown', { sfx: 'beep', thumbP: 0.3 }],
  ['Fire Crackle', 'celfire', { sfx: 'crackle' }],
]);

tr.forEach((t, i) => (t.demo = [DEMO_POOL[(i * 3) % DEMO_POOL.length], DEMO_POOL[(i * 3 + 13) % DEMO_POOL.length]]));
export const FLARE_TRANSITIONS = tr;
export const FLARE_TRANSITION_CATS = ['Smooth Blends', 'Glide & Push', 'Reveal Wipes', 'Shape Cuts', 'Zoom & Spin', 'Light Bursts', 'Glitch Lab', 'Panels & Tiles'];

/* ================================================================== */
/* Effects — each is a stack of drawing ops                            */
/* ================================================================== */
const fx = [];
const addE = (cat, name, ops, extra = {}) => fx.push({ id: `fl-e-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, name, cat, ops, ...extra });
/** Themed backdrops for the title thumbnails, per category. */
const TITLE_BG = {
  Cinematic: ['lake-shore', 'mountain-mist', 'golden-cliff', 'coast-aerial', 'film-crew', 'forest-river', 'cinematographer', 'moto-03'],
  'Lower Thirds': ['hero-portrait', 'portrait-blazer', 'people-smile', 'filmmaker', 'portrait-leather', 'people-street', 'editing-desk', 'people-friends'],
  Minimal: ['mountain-mist', 'lake-shore', 'coast-aerial', 'blossom-lake', 'golden-cliff', 'forest-river'],
  'Bold Impact': ['moto-01', 'moto-04', 'moto-07', 'people-skate', 'moto-09', 'moto-02', 'moto-11', 'moto-05'],
  Elegant: ['wedding-vineyard', 'people-fashion', 'portrait-pink', 'golden-cliff', 'portrait-leather', 'lake-shore'],
  'Neon & Tech': ['studio-neon-set', 'cinema-camera', 'editing-desk', 'classic-car', 'clapperboard', 'people-street', 'film-crew-soundstage', 'moto-10'],
};

// 1 · Colour Moods
[
  ['Ember Grade', 'saturate(1.15) contrast(1.08)', ['#2a0a00', '#ff7a1a'], 'soft-light', 0.5],
  ['Teal Night', 'saturate(1.1) contrast(1.12) brightness(0.92)', ['#002b36', '#18a7b5'], 'soft-light', 0.55],
  ['Desert Warm', 'sepia(0.25) saturate(1.2)', ['#5a2a00', '#ffcf7a'], 'soft-light', 0.45],
  ['Arctic Cool', 'saturate(0.85) brightness(1.05)', ['#0a2a5a', '#cfe8ff'], 'soft-light', 0.5],
  ['Rose Haze', 'saturate(1.05) brightness(1.04)', ['#4a0a2a', '#ffb3cf'], 'soft-light', 0.5],
  ['Forest Moss', 'saturate(1.1) contrast(1.05)', ['#0a2a10', '#a8d88a'], 'soft-light', 0.45],
  ['Violet Dream', 'saturate(1.2)', ['#1a0a4a', '#c79bff'], 'soft-light', 0.5],
  ['Golden Hour Glow', 'saturate(1.25) contrast(1.05) brightness(1.03)', ['#ff6a00', '#ffe08a'], 'soft-light', 0.5],
  ['Muted Matte', 'contrast(0.85) saturate(0.7) brightness(1.08)', null],
  ['Crisp Pop', 'contrast(1.22) saturate(1.4)', null],
  ['Silver Mono', 'grayscale(1) contrast(1.15) brightness(1.05)', null],
  ['Ink Noir', 'grayscale(1) contrast(1.5) brightness(0.9)', null],
  ['Warm Mono', 'grayscale(1) sepia(0.45) contrast(1.1)', null],
  ['Cyan Mono', 'grayscale(1) contrast(1.1)', ['#002a3a', '#7ae6ff'], 'color', 0.7],
  ['Duotone Sunset', 'grayscale(1) contrast(1.2)', ['#3a0a6a', '#ff8a3d'], 'color', 0.9],
  ['Duotone Ocean', 'grayscale(1) contrast(1.2)', ['#04245a', '#3ee6c8'], 'color', 0.9],
  ['Duotone Candy', 'grayscale(1) contrast(1.15)', ['#ff3d8a', '#ffd23f'], 'color', 0.85],
  ['Duotone Lime Night', 'grayscale(1) contrast(1.2)', ['#0a1a2a', '#a8ff3d'], 'color', 0.85],
  ['Bleach Steel', 'saturate(0.45) contrast(1.35) brightness(1.03)', null],
  ['Cross Process', 'saturate(1.3) contrast(1.15) hue-rotate(-12deg)', ['#00ffaa', '#ffee00'], 'overlay', 0.25],
  ['Faded Pastel', 'contrast(0.82) saturate(0.85) brightness(1.12)', ['#ffd1e8', '#c8f1ff'], 'soft-light', 0.5],
  ['Deep Contrast', 'contrast(1.45) saturate(1.1) brightness(0.95)', null],
  ['Moonlight Blue', 'saturate(0.6) brightness(0.88) contrast(1.1)', ['#001040', '#6a8cff'], 'soft-light', 0.6],
  ['Infra Pink', 'hue-rotate(160deg) saturate(1.4)', null],
  ['Amber Lights', 'saturate(1.2) contrast(1.1)', ['#3a1400', '#ffa23d'], 'overlay', 0.35],
  ['Neon City', 'saturate(1.6) contrast(1.2)', ['#ff2dd4', '#2d6bff'], 'overlay', 0.35],
  ['Autumn Spice', 'sepia(0.3) saturate(1.3) hue-rotate(-8deg)', null],
  ['Spring Fresh', 'saturate(1.2) brightness(1.06) hue-rotate(6deg)', ['#d8ff9a', '#9adfff'], 'soft-light', 0.35],
  ['Cold Steel', 'saturate(0.5) contrast(1.2) hue-rotate(190deg) sepia(0.1)', null],
  ['Sunburnt', 'saturate(1.5) contrast(1.15) sepia(0.2)', ['#ff3d00', '#ffd000'], 'soft-light', 0.4],
].forEach(([name, filter, grad, blend, alpha], i) => addE('Colour Moods', name, [{ op: 'base', filter }, ...(grad ? [{ op: 'grad', colors: grad, blend, alpha }] : [])], { demo: DEMO[i % DEMO.length] }));

// 2 · Retro Film
[
  ['Super 8 Memory', [{ op: 'base', filter: 'sepia(0.35) saturate(1.1) contrast(1.05)' }, { op: 'weave', k: 1.5 }, { op: 'grain', k: 0.35 }, { op: 'flicker', k: 0.06 }, { op: 'vignette', k: 0.6 }]],
  ['Old Reel', [{ op: 'base', filter: 'grayscale(1) contrast(1.2)' }, { op: 'grain', k: 0.5 }, { op: 'scratch', n: 5 }, { op: 'dust', n: 30 }, { op: 'flicker', k: 0.12 }, { op: 'vignette', k: 0.8 }]],
  ['Faded Print', [{ op: 'base', filter: 'contrast(0.82) saturate(0.7) sepia(0.2) brightness(1.08)' }, { op: 'grain', k: 0.2 }]],
  ['VHS Home Tape', [{ op: 'base', filter: 'saturate(1.25) contrast(1.05)' }, { op: 'chroma', px: 4 }, { op: 'scan', k: 0.18 }, { op: 'tapeband' }, { op: 'grain', k: 0.25 }, { op: 'stamp', text: 'PLAY ▶' }]],
  ['VHS Rewind', [{ op: 'base', filter: 'saturate(1.3)' }, { op: 'chroma', px: 6 }, { op: 'scan', k: 0.22 }, { op: 'tapeband', fast: 1 }, { op: 'jitter', k: 6 }, { op: 'stamp', text: '◀◀ REW' }]],
  ['CRT Screen', [{ op: 'base', filter: 'saturate(1.2) contrast(1.1)' }, { op: 'scan', k: 0.35 }, { op: 'chroma', px: 2 }, { op: 'vignette', k: 0.9 }, { op: 'bloom', k: 0.25 }]],
  ['Arcade Monitor', [{ op: 'base', filter: 'saturate(1.5) contrast(1.25)' }, { op: 'pixelate', n: 160 }, { op: 'scan', k: 0.4 }, { op: 'vignette', k: 0.7 }]],
  ['Film Strip', [{ op: 'base', filter: 'sepia(0.2) contrast(1.05)' }, { op: 'frame', style: 'film' }, { op: 'grain', k: 0.25 }]],
  ['Instant Photo', [{ op: 'base', filter: 'contrast(0.9) saturate(1.1) brightness(1.06) sepia(0.15)' }, { op: 'frame', style: 'instant' }]],
  ['Sepia Diary', [{ op: 'base', filter: 'sepia(0.9) contrast(1.05)' }, { op: 'grain', k: 0.3 }, { op: 'vignette', k: 0.7 }]],
  ['Silent Movie', [{ op: 'base', filter: 'grayscale(1) contrast(1.35) brightness(1.05)' }, { op: 'weave', k: 2.5 }, { op: 'flicker', k: 0.18 }, { op: 'scratch', n: 3 }, { op: 'frame', style: 'iris' }]],
  ['Light Leak Reel', [{ op: 'base', filter: 'saturate(1.1) contrast(1.05)' }, { op: 'leak', color: '#ff6a1a', x: 0.1 }, { op: 'grain', k: 0.25 }]],
  ['Cine Gate', [{ op: 'base', filter: 'contrast(1.1)' }, { op: 'letterbox', k: 0.12 }, { op: 'grain', k: 0.2 }, { op: 'weave', k: 0.8 }]],
  ['Seventies Warmth', [{ op: 'base', filter: 'sepia(0.3) saturate(1.35) contrast(0.95) hue-rotate(-10deg)' }, { op: 'grad', colors: ['#6a2a00', '#ffcc66'], blend: 'soft-light', alpha: 0.4 }, { op: 'grain', k: 0.25 }]],
  ['Eighties Neon Tape', [{ op: 'base', filter: 'saturate(1.6) contrast(1.1)' }, { op: 'grad', colors: ['#ff2dd4', '#2d6bff'], blend: 'overlay', alpha: 0.3 }, { op: 'scan', k: 0.2 }, { op: 'chroma', px: 3 }]],
  ['Nineties Camcorder', [{ op: 'base', filter: 'saturate(1.15) contrast(1.05) brightness(1.04)' }, { op: 'chroma', px: 2 }, { op: 'stamp', text: 'REC ●', date: 1 }, { op: 'grain', k: 0.15 }]],
  ['Daguerreotype', [{ op: 'base', filter: 'grayscale(1) sepia(0.55) contrast(1.3) brightness(0.95)' }, { op: 'vignette', k: 1 }, { op: 'dust', n: 50 }]],
  ['Bleached Reel', [{ op: 'base', filter: 'saturate(0.4) contrast(1.4) brightness(1.08)' }, { op: 'grain', k: 0.35 }, { op: 'flicker', k: 0.05 }]],
  ['Dusty Archive', [{ op: 'base', filter: 'sepia(0.5) contrast(1.1)' }, { op: 'dust', n: 80 }, { op: 'scratch', n: 2 }, { op: 'vignette', k: 0.6 }]],
  ['Burned Edges', [{ op: 'base', filter: 'saturate(1.2) contrast(1.1)' }, { op: 'burn', color: '#ff5a1f' }, { op: 'grain', k: 0.2 }]],
  ['Projector Flicker', [{ op: 'base', filter: 'contrast(1.1) brightness(1.05)' }, { op: 'flicker', k: 0.22 }, { op: 'beam' }, { op: 'grain', k: 0.25 }]],
  ['Tape Glitch', [{ op: 'base', filter: 'saturate(1.2)' }, { op: 'tapeband', fast: 1 }, { op: 'slices', k: 0.6 }, { op: 'scan', k: 0.2 }]],
  ['Lo-Fi Webcam', [{ op: 'base', filter: 'saturate(0.9) contrast(1.15)' }, { op: 'pixelate', n: 220 }, { op: 'grain', k: 0.3 }]],
  ['Halftone Print', [{ op: 'base', filter: 'contrast(1.2)' }, { op: 'halftone', size: 7, color: '#1a1206' }, { op: 'paper' }]],
  ['Newsprint', [{ op: 'base', filter: 'grayscale(1) contrast(1.4)' }, { op: 'halftone', size: 6, color: '#111' }, { op: 'paper', tint: '#efe6cf' }]],
  ['Postcard', [{ op: 'base', filter: 'saturate(1.3) contrast(1.05)' }, { op: 'frame', style: 'postcard' }]],
  ['Kodachrome Feel', [{ op: 'base', filter: 'saturate(1.45) contrast(1.15) brightness(0.98)' }, { op: 'grad', colors: ['#1a2a6a', '#ffb04a'], blend: 'soft-light', alpha: 0.3 }, { op: 'grain', k: 0.15 }]],
  ['Expired Film', [{ op: 'base', filter: 'saturate(1.2) hue-rotate(20deg) contrast(0.9) brightness(1.1)' }, { op: 'grad', colors: ['#00ffb0', '#ff00a0'], blend: 'overlay', alpha: 0.2 }, { op: 'grain', k: 0.3 }]],
  ['Gate Weave Mono', [{ op: 'base', filter: 'grayscale(1) contrast(1.2)' }, { op: 'weave', k: 3 }, { op: 'grain', k: 0.3 }]],
  ['Retro Scan Lines', [{ op: 'base', filter: 'saturate(1.1)' }, { op: 'scan', k: 0.5 }]],
].forEach(([name, ops], i) => addE('Retro Film', name, ops, { demo: DEMO[(i + 3) % DEMO.length] }));

// 3 · Glow & Light
[
  ['Soft Bloom', [{ op: 'base' }, { op: 'bloom', k: 0.45 }]],
  ['Heavy Bloom', [{ op: 'base', filter: 'brightness(1.05)' }, { op: 'bloom', k: 0.85 }]],
  ['Dream Haze', [{ op: 'base', filter: 'brightness(1.08) contrast(0.92)' }, { op: 'bloom', k: 0.6, blur: 24 }, { op: 'grad', colors: ['#ffd1f0', '#c8e0ff'], blend: 'soft-light', alpha: 0.35 }]],
  ['Ember Leak', [{ op: 'base' }, { op: 'leak', color: '#ff5a1f', x: 0.05 }]],
  ['Gold Leak', [{ op: 'base' }, { op: 'leak', color: '#ffc94a', x: 0.9 }]],
  ['Rose Leak', [{ op: 'base' }, { op: 'leak', color: '#ff5c9a', x: 0.2, y: 0.9 }]],
  ['Azure Leak', [{ op: 'base' }, { op: 'leak', color: '#4fb7ff', x: 0.85, y: 0.1 }]],
  ['Twin Leaks', [{ op: 'base' }, { op: 'leak', color: '#ff6a1a', x: 0 }, { op: 'leak', color: '#ffd04a', x: 1, y: 1, phase: 2 }]],
  ['Lens Flare Sweep', [{ op: 'base' }, { op: 'flare', color: '#ffb04a' }]],
  ['Blue Lens Flare', [{ op: 'base' }, { op: 'flare', color: '#5ab8ff' }]],
  ['Sun Rays', [{ op: 'base' }, { op: 'rays', color: '#ffe2a0' }]],
  ['Godlight', [{ op: 'base', filter: 'contrast(1.1)' }, { op: 'rays', color: '#fff4d6', n: 22 }, { op: 'bloom', k: 0.3 }]],
  ['Golden Bokeh', [{ op: 'base' }, { op: 'bokeh', color: '#ffc94a', n: 26 }]],
  ['Rose Bokeh', [{ op: 'base' }, { op: 'bokeh', color: '#ff7ab0', n: 26 }]],
  ['City Bokeh', [{ op: 'base' }, { op: 'bokeh', color: '#ff8a3d', n: 18 }, { op: 'bokeh', color: '#5ab8ff', n: 14, seed: 9 }]],
  ['Sparkle Dust', [{ op: 'base' }, { op: 'sparkle', color: '#fff2c8', n: 40 }]],
  ['Ember Sparks', [{ op: 'base' }, { op: 'embers', color: '#ff6a1a', n: 60 }]],
  ['Firefly Night', [{ op: 'base', filter: 'brightness(0.8) saturate(0.9)' }, { op: 'embers', color: '#d8ff6a', n: 40, slow: 1 }]],
  ['Snow Glow', [{ op: 'base', filter: 'brightness(1.04) saturate(0.9)' }, { op: 'snow', n: 120 }]],
  ['Prism Edge', [{ op: 'base' }, { op: 'chroma', px: 5, radial: 1 }, { op: 'bloom', k: 0.2 }]],
  ['Halo Vignette', [{ op: 'base' }, { op: 'vignette', k: 0.8, color: '#ffffff' }]],
  ['Spotlight', [{ op: 'base' }, { op: 'spot', k: 0.85 }]],
  ['Moving Spotlight', [{ op: 'base' }, { op: 'spot', k: 0.85, move: 1 }]],
  ['Neon Outline Glow', [{ op: 'base', filter: 'brightness(0.7)' }, { op: 'edges', color: '#ff3df0', glow: 1 }]],
  ['Shimmer Sweep', [{ op: 'base' }, { op: 'shimmer' }]],
  ['Glow Pulse', [{ op: 'base' }, { op: 'bloom', k: 0.6, pulse: 1 }]],
  ['Sunset Glow', [{ op: 'base', filter: 'saturate(1.2)' }, { op: 'grad', colors: ['#ff4b2b', '#ffc94a'], blend: 'screen', alpha: 0.25, dir: 'v' }, { op: 'bloom', k: 0.3 }]],
  ['Aurora Wash', [{ op: 'base' }, { op: 'aurora' }]],
  ['Starfield Glow', [{ op: 'base', filter: 'brightness(0.85)' }, { op: 'sparkle', color: '#cfe6ff', n: 70, twinkle: 1 }]],
  ['Light Rain', [{ op: 'base', filter: 'brightness(0.92) saturate(0.9)' }, { op: 'rain', n: 140 }]],
].forEach(([name, ops], i) => addE('Glow & Light', name, ops, { demo: DEMO[(i + 5) % DEMO.length] }));

// 4 · Lens & Focus — focus, blur and camera motion
[
  ['Tilt Shift', [{ op: 'tiltshift', k: 1 }]],
  ['Tilt Shift Vertical', [{ op: 'tiltshift', k: 1, axis: 'v' }]],
  ['Focus Center', [{ op: 'focus', k: 1 }]],
  ['Soft Focus Edges', [{ op: 'focus', k: 0.6 }]],
  ['Zoom Blur', [{ op: 'zoomblur', k: 1 }]],
  ['Motion Blur Horizontal', [{ op: 'motionblur', k: 1 }]],
  ['Motion Blur Vertical', [{ op: 'motionblur', k: 1, axis: 'v' }]],
  ['Defocus Pulse', [{ op: 'defocus', pulse: 1 }]],
  ['Rack Focus', [{ op: 'defocus', rack: 1 }]],
  ['Dreamy Soft', [{ op: 'base' }, { op: 'bloom', k: 0.5, blur: 10, mode: 'lighten' }]],
  ['Slow Push In', [{ op: 'ken', z0: 1, z1: 1.25 }]],
  ['Slow Pull Out', [{ op: 'ken', z0: 1.25, z1: 1 }]],
  ['Pan Left', [{ op: 'ken', z0: 1.2, z1: 1.2, x0: 0.6, x1: 0.4 }]],
  ['Pan Right', [{ op: 'ken', z0: 1.2, z1: 1.2, x0: 0.4, x1: 0.6 }]],
  ['Tilt Up', [{ op: 'ken', z0: 1.2, z1: 1.2, y0: 0.6, y1: 0.4 }]],
  ['Tilt Down', [{ op: 'ken', z0: 1.2, z1: 1.2, y0: 0.4, y1: 0.6 }]],
  ['Handheld Camera', [{ op: 'shake', k: 0.6 }]],
  ['Earthquake', [{ op: 'shake', k: 2.2, fast: 1 }]],
  ['Beat Punch', [{ op: 'punch', k: 0.12 }]],
  ['Drift Rotate', [{ op: 'ken', z0: 1.15, z1: 1.2, r0: -2, r1: 2 }]],
  ['Dutch Angle', [{ op: 'ken', z0: 1.25, z1: 1.25, r0: -8, r1: -8 }]],
  ['Vignette Classic', [{ op: 'base' }, { op: 'vignette', k: 0.9 }]],
  ['Vignette Soft Ember', [{ op: 'base' }, { op: 'vignette', k: 0.7, color: '#3a0e00' }]],
  ['Letterbox Cinema', [{ op: 'base', filter: 'contrast(1.08)' }, { op: 'letterbox', k: 0.12 }]],
  ['Letterbox Ultra Wide', [{ op: 'base', filter: 'contrast(1.08)' }, { op: 'letterbox', k: 0.2 }]],
  ['Fisheye Bulge', [{ op: 'bulge', k: 0.35 }]],
  ['Pinch Lens', [{ op: 'bulge', k: -0.3 }]],
  ['Lens Breathing', [{ op: 'ken', breathe: 1, z0: 1.04, z1: 1.04 }]],
  ['Peek Blur Bars', [{ op: 'blurbars' }]],
  ['Background Blur Fill', [{ op: 'blurfill' }]],
].forEach(([name, ops], i) => addE('Lens & Focus', name, ops, { demo: DEMO[(i + 7) % DEMO.length] }));

// 5 · Distort & Glitch
[
  ['RGB Split', [{ op: 'base' }, { op: 'chroma', px: 8 }]],
  ['RGB Split Pulse', [{ op: 'base' }, { op: 'chroma', px: 12, pulse: 1 }]],
  ['Slice Glitch', [{ op: 'base' }, { op: 'slices', k: 1 }]],
  ['Digital Noise', [{ op: 'base' }, { op: 'blocks', k: 1 }]],
  ['Wave Warp', [{ op: 'wave', k: 1 }]],
  ['Heat Ripple', [{ op: 'wave', k: 0.35, fast: 1 }]],
  ['Water Ripple', [{ op: 'ripple', k: 1 }]],
  ['Pixelate', [{ op: 'pixelate', n: 48 }]],
  ['Pixel Pulse', [{ op: 'pixelate', n: 40, pulse: 1 }]],
  ['Mirror Left', [{ op: 'mirror', mode: 'l' }]],
  ['Mirror Top', [{ op: 'mirror', mode: 't' }]],
  ['Quad Mirror', [{ op: 'mirror', mode: 'quad' }]],
  ['Kaleido 6', [{ op: 'kaleido', n: 6 }]],
  ['Kaleido 8 Spin', [{ op: 'kaleido', n: 8, spin: 1 }]],
  ['Stretch Wide', [{ op: 'stretch', sx: 1.5, sy: 1 }]],
  ['Squash Bounce', [{ op: 'stretch', bounce: 1 }]],
  ['Scan Glitch', [{ op: 'base' }, { op: 'scanglitch' }]],
  ['Posterize', [{ op: 'base', filter: 'contrast(2.2) saturate(1.4)' }]],
  ['Shake Glitch', [{ op: 'base' }, { op: 'jitter', k: 10 }, { op: 'chroma', px: 6 }]],
  ['Datamosh Smear', [{ op: 'smear' }]],
  ['Twirl', [{ op: 'twirl', k: 1 }]],
  ['Tunnel Echo', [{ op: 'echo', n: 6 }]],
  ['Trail Echo', [{ op: 'trail', n: 5 }]],
  ['Split Panes 3', [{ op: 'panes', n: 3 }]],
  ['Split Panes 9', [{ op: 'panes', n: 9 }]],
  ['Invert Flash', [{ op: 'base' }, { op: 'invertflash' }]],
  ['Strobe', [{ op: 'base' }, { op: 'strobe' }]],
  ['Interlace Lines', [{ op: 'base' }, { op: 'interlace' }]],
  ['Static TV', [{ op: 'base' }, { op: 'static', k: 0.45 }]],
  ['Glitch Frame Freeze', [{ op: 'freeze' }, { op: 'chroma', px: 5 }]],
].forEach(([name, ops], i) => addE('Distort & Glitch', name, ops, { demo: DEMO[(i + 1) % DEMO.length] }));

// 6 · Art & Stylise
[
  ['Pencil Sketch', [{ op: 'sketch' }]],
  ['Charcoal Sketch', [{ op: 'sketch', dark: 1 }]],
  ['Ink Outline', [{ op: 'edges', color: '#111111', paper: 1 }]],
  ['Neon Edges', [{ op: 'edges', color: '#2de2ff', glow: 1, black: 1 }]],
  ['Ember Edges', [{ op: 'edges', color: '#ff6a1a', glow: 1, black: 1 }]],
  ['Comic Dots', [{ op: 'base', filter: 'saturate(1.6) contrast(1.3)' }, { op: 'halftone', size: 8, color: '#000', blend: 'multiply', alpha: 0.45 }]],
  ['Pop Art Grid', [{ op: 'popgrid' }]],
  ['Poster Two Tone', [{ op: 'base', filter: 'grayscale(1) contrast(3)' }, { op: 'grad', colors: ['#1a0a3a', '#ff5a1f'], blend: 'color', alpha: 1 }]],
  ['Threshold Ink', [{ op: 'base', filter: 'grayscale(1) contrast(6)' }]],
  ['Watercolour', [{ op: 'base', filter: 'blur(2px) saturate(1.35) contrast(1.05)' }, { op: 'paper', tint: '#fffaf0', alpha: 0.3 }, { op: 'edges', color: '#3a2a1a', alpha: 0.25 }]],
  ['Oil Paint', [{ op: 'base', filter: 'blur(1.5px) saturate(1.5) contrast(1.2)' }, { op: 'emboss', k: 0.25 }]],
  ['Emboss', [{ op: 'emboss', k: 1 }]],
  ['Relief Metal', [{ op: 'emboss', k: 1, tint: '#c0c4cc' }]],
  ['Cross Hatch', [{ op: 'base', filter: 'grayscale(1) contrast(1.3) brightness(1.1)' }, { op: 'hatch' }]],
  ['Risograph', [{ op: 'riso', colors: ['#ff4b8a', '#1a6bff'] }]],
  ['Riso Ember', [{ op: 'riso', colors: ['#ff6a1a', '#1a1a6a'] }]],
  ['Cyanotype', [{ op: 'base', filter: 'grayscale(1) contrast(1.2)' }, { op: 'grad', colors: ['#002050', '#cfe8ff'], blend: 'color', alpha: 1 }, { op: 'paper', alpha: 0.2 }]],
  ['Infrared', [{ op: 'base', filter: 'hue-rotate(180deg) saturate(1.8) contrast(1.1)' }]],
  ['Thermal Vision', [{ op: 'base', filter: 'grayscale(1) contrast(1.3)' }, { op: 'thermal' }]],
  ['Night Vision', [{ op: 'base', filter: 'grayscale(1) brightness(1.3) contrast(1.2)' }, { op: 'grad', colors: ['#002a00', '#6aff6a'], blend: 'color', alpha: 1 }, { op: 'grain', k: 0.35 }, { op: 'scan', k: 0.15 }, { op: 'vignette', k: 0.9 }]],
  ['Mosaic Tiles', [{ op: 'pixelate', n: 64 }, { op: 'tilegrid', n: 64 }]],
  ['Stained Glass', [{ op: 'pixelate', n: 26, smooth: 1 }, { op: 'base', filter: 'saturate(1.6)', alpha: 0.4 }, { op: 'tilegrid', n: 26, lead: 1 }]],
  ['Paper Cutout', [{ op: 'base', filter: 'contrast(2.5) saturate(1.6) blur(1px)' }, { op: 'paper', alpha: 0.25 }]],
  ['Chalkboard', [{ op: 'sketch', invert: 1 }]],
  ['Blueprint', [{ op: 'edges', color: '#dbe8ff', bg: '#0a3a8a', grid: 1 }]],
  ['Gold Foil', [{ op: 'base', filter: 'grayscale(1) contrast(1.4)' }, { op: 'grad', colors: ['#5a3a00', '#ffe08a'], blend: 'color', alpha: 1 }, { op: 'shimmer' }]],
  ['Pastel Dream', [{ op: 'base', filter: 'saturate(0.7) brightness(1.15) contrast(0.85)' }, { op: 'grad', colors: ['#ffc8e8', '#c8f0ff'], blend: 'soft-light', alpha: 0.7 }]],
  ['Glitch Art Poster', [{ op: 'riso', colors: ['#ff2d55', '#00e5ff'] }, { op: 'slices', k: 0.5 }]],
  ['Vector Flat', [{ op: 'pixelate', n: 90, smooth: 1 }, { op: 'base', filter: 'contrast(1.8) saturate(1.5)', alpha: 0.5 }]],
  ['Mono Print Red', [{ op: 'base', filter: 'grayscale(1) contrast(1.6)' }, { op: 'grad', colors: ['#2a0000', '#ff3a2a'], blend: 'color', alpha: 1 }, { op: 'paper', alpha: 0.2 }]],
].forEach(([name, ops], i) => addE('Art & Stylise', name, ops, { demo: DEMO[(i + 9) % DEMO.length] }));

export const FLARE_EFFECTS = fx;
export const FLARE_EFFECT_CATS = ['Colour Moods', 'Retro Film', 'Glow & Light', 'Lens & Focus', 'Distort & Glitch', 'Art & Stylise'];

/* ================================================================== */
/* Titles — parametric designs (line 1 = title, line 2 = subtitle)     */
/* ================================================================== */
const ti = [];
const addTi = (cat, name, s) => ti.push({ id: `fl-ti-${cat.split(' ')[0].toLowerCase()}-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, name, cat, style: s });

// style: { layout, deco, anim, font, weight, upper, track, italic, color, accent, content, sub, size }
const CINE = [
  ['Horizon', 'lines', 'track', 'Inter', 300, 'THE LAST HORIZON', 'A FILM BY YOU'],
  ['Epic Rise', 'none', 'rise', 'Sora', 700, 'RISE OF LEGENDS', ''],
  ['Silent Night', 'none', 'fade', 'Instrument Serif', 400, 'Silent Night', 'chapter one'],
  ['Wide Frame', 'frame', 'track', 'Inter', 500, 'WIDE FRAME', 'COMING SOON'],
  ['Golden Credit', 'lines', 'fade', 'Instrument Serif', 400, 'Directed by Alex Rivera', ''],
  ['Trailer Slam', 'none', 'slam', 'Impact', 400, 'THIS SUMMER', ''],
  ['Dust Reveal', 'none', 'blur', 'Inter', 200, 'BEYOND THE DUST', ''],
  ['Monolith', 'bar', 'wipe', 'Sora', 800, 'MONOLITH', 'PART II'],
  ['Night Drive', 'underline', 'wipe', 'Inter', 600, 'NIGHT DRIVE', 'A ROAD MOVIE'],
  ['Eclipse', 'ring', 'scale', 'Sora', 600, 'ECLIPSE', ''],
  ['Opening Act', 'brackets', 'track', 'Inter', 400, 'OPENING ACT', ''],
  ['Lost Coast', 'none', 'cascade', 'Sora', 700, 'LOST COAST', ''],
  ['Echoes', 'none', 'echo', 'Inter', 800, 'ECHOES', ''],
  ['Final Chapter', 'lines', 'rise', 'Instrument Serif', 400, 'The Final Chapter', 'MMXXVI'],
  ['Northern Light', 'none', 'glow', 'Inter', 300, 'NORTHERN LIGHT', ''],
  ['Ember Title', 'none', 'fire', 'Sora', 800, 'EMBER', ''],
  ['Steel Gaze', 'outline', 'track', 'Sora', 800, 'STEEL GAZE', ''],
  ['Afterglow', 'gradient', 'fade', 'Sora', 700, 'AFTERGLOW', ''],
  ['Tidal', 'none', 'split', 'Inter', 700, 'TIDAL', 'WAVES OF CHANGE'],
  ['Vantage', 'frame', 'scale', 'Inter', 300, 'VANTAGE POINT', ''],
  ['Undertow', 'bar', 'rise', 'Inter', 700, 'UNDERTOW', 'A STORY OF THE SEA'],
  ['Solstice', 'lines', 'blur', 'Instrument Serif', 400, 'Solstice', ''],
  ['Daybreak', 'none', 'wipe', 'Sora', 300, 'DAYBREAK', ''],
  ['Frontier', 'underline', 'track', 'Sora', 700, 'FRONTIER', 'EST. 2026'],
  ['Requiem', 'none', 'fade', 'Georgia', 400, 'Requiem', 'for a dream'],
  ['Countdown', 'ring', 'slam', 'Sora', 800, '3 DAYS LEFT', ''],
  ['Wildfire', 'none', 'fire', 'Impact', 400, 'WILDFIRE', ''],
  ['Gravity', 'none', 'drop', 'Sora', 800, 'GRAVITY', ''],
  ['Mirage', 'none', 'flicker', 'Inter', 300, 'MIRAGE', ''],
  ['Credits Roll', 'none', 'roll', 'Inter', 400, 'STARRING\nYOUR NAME', ''],
];
CINE.forEach(([n, deco, anim, font, weight, content, sub]) => addTi('Cinematic', n, { layout: 'center', deco, anim, font, weight, upper: content === content.toUpperCase(), track: weight <= 300 ? 0.35 : 0.08, content, sub, color: '#ffffff', accent: '#ff7a1a', size: 100 }));

const LT_STYLES = [
  ['Ember Bar', 'bar', 'slide', '#ff6a1a'],
  ['Clean Plate', 'plate', 'wipe', '#ffffff'],
  ['Glass Card', 'glass', 'rise', '#ffb21a'],
  ['Split Tag', 'tag', 'slide', '#ff3d5a'],
  ['News Strip', 'strip', 'wipe', '#e62e2e'],
  ['Pill Badge', 'pill', 'scale', '#14b8b0'],
  ['Corner Mark', 'frame', 'fade', '#ffc94a'],
  ['Underline Name', 'underline', 'wipe', '#7a4bff'],
  ['Slash Tag', 'slash', 'slide', '#ff7a1a'],
  ['Double Line', 'lines', 'track', '#ffffff'],
  ['Neon Tag', 'neonbox', 'flicker', '#2de2ff'],
  ['Block Stack', 'stack', 'slide', '#ff4b8a'],
  ['Minimal Dot', 'dot', 'fade', '#ff6a1a'],
  ['Gradient Bar', 'gradbar', 'wipe', '#ff7a1a'],
  ['Social Handle', 'handle', 'scale', '#ff3d8a'],
  ['Location Pin', 'pin', 'drop', '#ff5a1f'],
  ['Interview Name', 'plate', 'slide', '#1a1a1a'],
  ['Sports Score Bar', 'strip', 'slide', '#1f6bff'],
  ['Podcast Guest', 'pill', 'rise', '#9b5cff'],
  ['Chapter Marker', 'bar', 'track', '#ffc94a'],
  ['Brackets Tag', 'brackets', 'fade', '#ffffff'],
  ['Outline Box', 'outlinebox', 'wipe', '#ff7a1a'],
  ['Tab Label', 'tag', 'rise', '#14b8b0'],
  ['Ribbon', 'ribbon', 'slide', '#e62e2e'],
  ['Notch Card', 'glass', 'slide', '#ff6a1a'],
  ['Thin Rule', 'underline', 'fade', '#ffffff'],
  ['Heavy Block', 'plate', 'scale', '#ff4b2b'],
  ['Vertical Accent', 'vbar', 'rise', '#ffb21a'],
  ['Tech Bracket', 'brackets', 'type', '#2de2ff'],
  ['Arrow Tag', 'arrow', 'slide', '#ff7a1a'],
];
LT_STYLES.forEach(([n, deco, anim, accent]) =>
  addTi('Lower Thirds', n, { layout: 'lower', deco, anim, font: deco === 'neonbox' || anim === 'type' ? 'JetBrains Mono' : 'Inter', weight: 700, upper: false, track: 0.02, content: 'Alex Rivera', sub: 'Creative Director', color: deco === 'plate' && accent === '#ffffff' ? '#111111' : '#ffffff', accent, size: 100 }),
);

const MIN = [
  ['Whisper', 'none', 'fade', 'Inter', 300],
  ['Clean Sans', 'none', 'rise', 'Inter', 500],
  ['Thin Line', 'underline', 'wipe', 'Inter', 300],
  ['Quiet Serif', 'none', 'blur', 'Instrument Serif', 400],
  ['Spaced Out', 'none', 'track', 'Inter', 400],
  ['Small Caps Label', 'lines', 'fade', 'Inter', 600],
  ['Mono Note', 'none', 'type', 'JetBrains Mono', 400],
  ['Dot Divider', 'dot', 'fade', 'Inter', 500],
  ['Soft Box', 'softbox', 'scale', 'Inter', 500],
  ['Corner Caption', 'frame', 'fade', 'Inter', 400],
  ['Air', 'none', 'cascade', 'Inter', 200],
  ['Index Number', 'index', 'rise', 'Sora', 600],
  ['Paper Label', 'plate', 'fade', 'Inter', 600],
  ['Slim Brackets', 'brackets', 'track', 'Inter', 300],
  ['Line Above', 'lineabove', 'wipe', 'Inter', 500],
  ['Centered Rule', 'lines', 'scale', 'Sora', 400],
  ['Wordmark', 'none', 'scale', 'Sora', 700],
  ['Tag Line', 'pill', 'fade', 'Inter', 500],
  ['Typewriter Note', 'none', 'type', 'JetBrains Mono', 500],
  ['Fade Words', 'none', 'words', 'Inter', 400],
  ['Slide Words', 'none', 'wordslide', 'Inter', 600],
  ['Blur Words', 'none', 'wordblur', 'Inter', 300],
  ['Outline Light', 'outline', 'fade', 'Inter', 600],
  ['Italic Note', 'none', 'rise', 'Georgia', 400],
  ['Minimal Date', 'lines', 'track', 'JetBrains Mono', 400],
  ['Clean Quote', 'quote', 'fade', 'Instrument Serif', 400],
  ['Mask Reveal', 'none', 'mask', 'Sora', 600],
  ['Underscore', 'underscore', 'type', 'JetBrains Mono', 500],
  ['Vertical Line', 'vbar', 'fade', 'Inter', 400],
  ['Simple Box', 'outlinebox', 'scale', 'Inter', 500],
];
MIN.forEach(([n, deco, anim, font, weight]) => addTi('Minimal', n, { layout: 'center', deco, anim, font, weight, upper: false, track: weight <= 300 ? 0.2 : 0.02, content: n === 'Clean Quote' ? '“Make it simple.”' : n === 'Minimal Date' ? '04 · 12 · 2026' : 'Simple and clean', sub: '', color: '#ffffff', accent: '#ff7a1a', size: 90 }));

const BOLD = [
  ['Impact Slam', 'none', 'slam', 'Impact'],
  ['Big Stack', 'stack', 'rise', 'Sora'],
  ['Shout', 'none', 'shake', 'Impact'],
  ['Mega Outline', 'outline', 'scale', 'Sora'],
  ['Highlight Box', 'highlight', 'wipe', 'Sora'],
  ['Sticker Pop', 'sticker', 'pop', 'Sora'],
  ['Comic Burst', 'burst', 'pop', 'Impact'],
  ['Hype Gradient', 'gradient', 'slam', 'Sora'],
  ['Double Shadow', 'dshadow', 'drop', 'Sora'],
  ['Block Letters', 'plate', 'cascade', 'Sora'],
  ['Countdown Number', 'ring', 'pop', 'Sora'],
  ['Sale Banner', 'ribbon', 'slam', 'Impact'],
  ['Breaking Bold', 'strip', 'wipe', 'Sora'],
  ['Zoom Punch', 'none', 'punch', 'Impact'],
  ['Spin In', 'none', 'spin', 'Sora'],
  ['Bounce Drop', 'none', 'drop', 'Sora'],
  ['Wobble', 'none', 'wobble', 'Sora'],
  ['Shake Alert', 'outlinebox', 'shake', 'Impact'],
  ['Stamp', 'stamp', 'slam', 'Impact'],
  ['Thick Underline', 'thickline', 'wipe', 'Sora'],
  ['Split Colour', 'splitcolor', 'split', 'Sora'],
  ['3D Extrude', 'extrude', 'rise', 'Sora'],
  ['Glitch Shout', 'none', 'glitch', 'Impact'],
  ['Tape Label', 'tape', 'slide', 'Sora'],
  ['Arrow Callout', 'arrow', 'slide', 'Sora'],
  ['Pow Box', 'pow', 'pop', 'Impact'],
  ['Hard Shadow', 'hardshadow', 'slam', 'Sora'],
  ['Neon Bold', 'neon', 'flicker', 'Sora'],
  ['Fire Bold', 'none', 'fire', 'Impact'],
  ['Mega Count', 'none', 'cascade', 'Impact'],
];
BOLD.forEach(([n, deco, anim, font]) => addTi('Bold Impact', n, { layout: 'center', deco, anim, font, weight: 800, upper: true, track: 0.02, content: n === 'Countdown Number' ? '10' : n === 'Sale Banner' ? '50% OFF' : n === 'Mega Count' ? '1,000,000' : 'BIG NEWS', sub: '', color: deco === 'highlight' || deco === 'sticker' || deco === 'tape' ? '#111111' : '#ffffff', accent: '#ff5a1f', size: 110 }));

const ELEG = [
  ['Wedding Script', 'lines', 'blur', 'Instrument Serif', true],
  ['Gala', 'frame', 'fade', 'Georgia', false],
  ['Royal Serif', 'lines', 'track', 'Instrument Serif', false],
  ['Champagne', 'gradient', 'fade', 'Instrument Serif', true],
  ['Invitation', 'ornament', 'fade', 'Georgia', true],
  ['Classic Card', 'doubleframe', 'scale', 'Georgia', false],
  ['Gold Monogram', 'ring', 'blur', 'Instrument Serif', false],
  ['Soft Romance', 'none', 'rise', 'Instrument Serif', true],
  ['Velvet', 'none', 'cascade', 'Instrument Serif', false],
  ['Vintage Label', 'plate', 'fade', 'Georgia', false],
  ['Garden Party', 'ornament', 'rise', 'Instrument Serif', true],
  ['Ballroom', 'lines', 'scale', 'Georgia', false],
  ['Pearl', 'none', 'glow', 'Instrument Serif', true],
  ['Lace Frame', 'doubleframe', 'fade', 'Instrument Serif', true],
  ['Engraved', 'outline', 'track', 'Georgia', false],
  ['Silk Ribbon', 'ribbon', 'wipe', 'Instrument Serif', true],
  ['Anniversary', 'ring', 'scale', 'Georgia', true],
  ['Opera', 'brackets', 'fade', 'Instrument Serif', false],
  ['Candlelight', 'none', 'flicker', 'Instrument Serif', true],
  ['Rose Gold', 'gradient', 'rise', 'Georgia', false],
  ['Classic Quote', 'quote', 'blur', 'Georgia', true],
  ['Sunday Brunch', 'underline', 'wipe', 'Instrument Serif', true],
  ['Ivory Tag', 'pill', 'fade', 'Georgia', false],
  ['Grand Opening', 'lines', 'track', 'Instrument Serif', false],
  ['Fine Print', 'none', 'words', 'Georgia', false],
  ['Love Letter', 'none', 'type', 'Instrument Serif', true],
  ['Starlit', 'none', 'sparkle', 'Instrument Serif', true],
  ['Heritage', 'doubleframe', 'track', 'Georgia', false],
  ['Petal', 'ornament', 'blur', 'Instrument Serif', true],
  ['Golden Hour Script', 'none', 'mask', 'Instrument Serif', true],
];
ELEG.forEach(([n, deco, anim, font, italic]) => addTi('Elegant', n, { layout: 'center', deco, anim, font, weight: 400, italic, upper: false, track: 0.04, content: n === 'Gold Monogram' ? 'A & R' : n === 'Wedding Script' ? 'Emma & James' : 'Elegant Evening', sub: deco === 'lines' || deco === 'doubleframe' ? 'SAVE THE DATE' : '', color: '#fff7ea', accent: '#e8b64c', size: 100 }));

const TECH = [
  ['Neon Sign', 'neon', 'flicker', '#ff3df0'],
  ['Cyber Grid', 'grid', 'type', '#2de2ff'],
  ['Hologram', 'none', 'holo', '#5af0ff'],
  ['Glitch Code', 'none', 'glitch', '#ff2d55'],
  ['Terminal', 'terminal', 'type', '#3dff7a'],
  ['HUD Frame', 'hud', 'scale', '#2de2ff'],
  ['Scan Line Title', 'none', 'scan', '#ffffff'],
  ['Laser Wipe', 'none', 'laser', '#ff3d3d'],
  ['Neon Orange', 'neon', 'glow', '#ff7a1a'],
  ['Neon Lime', 'neon', 'flicker', '#a8ff3d'],
  ['Digital Clock', 'none', 'digits', '#ff7a1a'],
  ['Matrix Rain', 'none', 'decode', '#3dff7a'],
  ['Synthwave', 'sunset', 'rise', '#ff3df0'],
  ['Data Panel', 'hud', 'wipe', '#ffb21a'],
  ['RGB Title', 'none', 'rgb', '#ffffff'],
  ['Pixel Font', 'pixel', 'cascade', '#ffd23f'],
  ['Circuit', 'circuit', 'wipe', '#2de2ff'],
  ['Radar', 'ring', 'scan', '#3dff7a'],
  ['Warning Sign', 'hazard', 'flicker', '#ffd000'],
  ['Game Over', 'none', 'pop', '#ff2d55'],
  ['Level Up', 'pill', 'pop', '#a8ff3d'],
  ['Loading Bar', 'loader', 'fade', '#2de2ff'],
  ['Neon Outline', 'outline', 'glow', '#ff3df0'],
  ['Cyber Slash', 'slash', 'glitch', '#ff7a1a'],
  ['Hacker Decode', 'terminal', 'decode', '#3dff7a'],
  ['Hologram Card', 'glass', 'holo', '#5af0ff'],
  ['Electric', 'none', 'electric', '#9ab8ff'],
  ['Retro Arcade', 'pixel', 'pop', '#ff3d8a'],
  ['Tech Brackets', 'brackets', 'decode', '#2de2ff'],
  ['Power On', 'none', 'poweron', '#ffffff'],
];
TECH.forEach(([n, deco, anim, accent]) => addTi('Neon & Tech', n, { layout: 'center', deco, anim, font: ['terminal', 'grid', 'pixel'].includes(deco) || ['decode', 'digits', 'type'].includes(anim) ? 'JetBrains Mono' : 'Sora', weight: 700, upper: true, track: 0.08, content: n === 'Digital Clock' ? '00:59' : n === 'Game Over' ? 'GAME OVER' : n === 'Level Up' ? 'LEVEL UP' : n === 'Loading Bar' ? 'LOADING' : n === 'Warning Sign' ? 'WARNING' : 'SYSTEM ONLINE', sub: '', color: '#ffffff', accent, size: 100 }));

/* ---- Lower thirds: names, presenters, social labels, locations, broadcast straps ---- */
const LT2 = (name, deco, anim, accent, o = {}) =>
  addTi('Lower Thirds', name, { layout: 'lower', deco, anim, font: 'Inter', weight: 700, upper: false, track: 0.02, content: 'Alex Rivera', sub: 'Creative Director', color: '#ffffff', accent, size: 100, ...o });
// name & designation
LT2('Executive Card', 'card', 'wipe', '#1f6bff', { color: '#111111' });
LT2('Boardroom Card', 'card', 'slide', '#0f8a6c', { color: '#111111', content: 'Meera Krishnan', sub: 'Chief Financial Officer' });
LT2('Navy Corporate Card', 'card', 'rise', '#c8a24a', { panel: '#0e1a33', content: 'Daniel Joseph', sub: 'Managing Director' });
LT2('Presenter Two-Tone', 'twotone', 'slide', '#ff6a1a');
LT2('Host Two-Tone Blue', 'twotone', 'wipe', '#1f6bff', { content: 'Sara Thomas', sub: 'Show Host' });
LT2('Guest Speaker', 'twotone', 'rise', '#e62e5a', { content: 'Dr. Arjun Menon', sub: 'Keynote Speaker' });
LT2('Cinematic Fade Name', 'fadebar', 'fade', '#e8b64c', { weight: 600 });
LT2('Film Credit Name', 'fadebar', 'track', '#ffffff', { font: 'Instrument Serif', weight: 400, content: 'Elena Cruz', sub: 'Director of Photography' });
LT2('Documentary Name', 'fadebar', 'wipe', '#ff7a1a', { content: 'Ravi Shankar', sub: 'Fisherman, 42 years' });
LT2('Angle Name Red', 'angle', 'slide', '#e62e2e');
LT2('Angle Name Teal', 'angle', 'slide', '#14b8b0', { panel: '#111111' });
LT2('Sport Angle Name', 'angle', 'slam', '#ffcf2e', { color: '#111111', content: 'No. 10  Leo Martins', sub: 'Forward' });
LT2('Interview Card Dark', 'card', 'fade', '#ff6a1a', { panel: '#16161c', content: 'Nisha Paul', sub: 'Founder, Studio Nine' });
LT2('Award Winner Card', 'card', 'rise', '#e8b64c', { panel: '#1a1408', content: 'Best Short Film', sub: 'Winner 2026' });
// social & creator labels (generic icons in each network's colours — type your own handle)
LT2('Video Channel Handle', 'social', 'scale', '#ff2a2a', { icon: 'play', iconBg: '#ff2a2a', cta: 'SUBSCRIBE', content: '@yourchannel', sub: '' });
LT2('Subscribe Bell Bar', 'social', 'slide', '#ff2a2a', { icon: 'bell', iconBg: '#ff2a2a', cta: 'SUBSCRIBE', content: 'Turn on notifications', sub: '' });
LT2('Photo Feed Handle', 'social', 'scale', '#d62976', { icon: 'camera', iconBg: ['#feda75', '#fa7e1e', '#d62976', '#962fbf', '#4f5bd5'], cta: 'FOLLOW', content: '@your.handle', sub: '' });
LT2('Social Page Label', 'social', 'slide', '#1877f2', { icon: 'heart', iconBg: '#1877f2', cta: 'LIKE', content: 'Your Page Name', sub: '' });
LT2('Chat Contact Label', 'social', 'rise', '#25d366', { icon: 'chat', iconBg: '#25d366', cta: 'CHAT', content: '+91 98765 43210', sub: 'Message us anytime' });
LT2('Call Now Label', 'social', 'scale', '#25d366', { icon: 'phone', iconBg: '#25d366', cta: 'CALL', content: '+1 555 010 2026', sub: '' });
LT2('Short Video Handle', 'social', 'pop', '#ff2d55', { icon: 'play', iconBg: ['#25f4ee', '#111111', '#ff2d55'], panel: '#000000', cta: 'FOLLOW', content: '@yourname', sub: '' });
LT2('Podcast Mic Label', 'social', 'rise', '#9b5cff', { icon: 'mic', iconBg: '#9b5cff', cta: 'LISTEN', content: 'The Flare Podcast', sub: 'Episode 12' });
LT2('Website Label', 'social', 'slide', '#14b8b0', { icon: 'globe', iconBg: '#14b8b0', content: 'www.yoursite.com', sub: '' });
LT2('Light Handle Label', 'social', 'scale', '#ff3d8a', { icon: 'at', iconBg: '#ff3d8a', panel: '#ffffff', color: '#111111', content: 'yourhandle', sub: '' });
// locations
LT2('Location Tag', 'locpill', 'drop', '#ff3d3d', { color: '#111111', content: 'Kochi, Kerala', sub: 'India' });
LT2('Travel Location', 'locpill', 'rise', '#14b8b0', { color: '#111111', content: 'Santorini', sub: 'Greece' });
LT2('City Location', 'locpill', 'slide', '#1f6bff', { color: '#111111', content: 'Downtown Dubai', sub: 'United Arab Emirates' });
// broadcast straps
LT2('Breaking News Strap', 'newsbar', 'slide', '#d7141a', { tag: 'BREAKING', content: 'Headline goes here', sub: 'Live coverage continues · more updates soon' });
LT2('Live Report Strap', 'newsbar', 'wipe', '#1f4bd8', { tag: 'LIVE', content: 'City marathon begins', sub: 'Over 20,000 runners expected today' });
LT2('Sports Desk Strap', 'newsbar', 'slide', '#0f8a3c', { tag: 'SCORE', content: 'Kerala 2 – 1 Goa', sub: 'Second half underway' });
LT2('Weather Desk Strap', 'newsbar', 'wipe', '#f39c12', { tag: 'WEATHER', content: 'Sunny, 31°C', sub: 'Light showers expected this evening' });
LT2('Business Desk Strap', 'newsbar', 'slide', '#0e1a33', { tag: 'MARKETS', tagBg: '#c8a24a', content: 'Markets close higher', sub: 'Tech shares lead the gains' });
LT2('Reporter ID', 'twotone', 'slide', '#d7141a', { content: 'Priya Nair', sub: 'Reporting from Mumbai' });

/* ---- Opening titles ---- */
const OPEN = [
  ['Grand Premiere', 'ornament', 'track', 'Sora', 700, 'THE GRAND PREMIERE', 'A FLARE EDIT FILM', '#e8b64c'],
  ['Trailer Slam Open', 'none', 'slam', 'Sora', 800, 'COMING THIS SUMMER', '', '#ff7a1a'],
  ['Golden Hour Open', 'lines', 'blur', 'Instrument Serif', 400, 'Golden Hour', 'a short film', '#e8b64c'],
  ['Studio Presents', 'none', 'fade', 'Inter', 300, 'FLAMESONE STUDIOS', 'PRESENTS', '#ffffff'],
  ['Chapter One', 'index', 'rise', 'Sora', 700, 'Chapter One', 'THE BEGINNING', '#ff6a1a'],
  ['Neon Night Open', 'neon', 'flicker', 'Sora', 700, 'NIGHT CITY', '', '#ff3df0'],
  ['Wedding Story Open', 'ornament', 'fade', 'Instrument Serif', 400, 'Anna & Rahul', 'OUR WEDDING STORY', '#e8b64c'],
  ['Travel Diary Open', 'underline', 'wipe', 'Sora', 700, 'TRAVEL DIARY', 'KERALA · 2026', '#14b8b0'],
  ['Documentary Open', 'bar', 'type', 'JetBrains Mono', 600, 'THE LAST FOREST', 'A DOCUMENTARY', '#3dff7a'],
  ['Vlog Intro Open', 'pill', 'pop', 'Sora', 800, 'WELCOME BACK', 'NEW EPISODE', '#ff3d8a'],
  ['Mystery Open', 'none', 'mask', 'Sora', 800, 'WHO DID IT?', '', '#ff2d2d'],
  ['Cosmic Open', 'none', 'sparkle', 'Inter', 300, 'BEYOND THE STARS', '', '#9ad8ff'],
  ['Corporate Open', 'frame', 'scale', 'Inter', 600, 'ANNUAL REVIEW 2026', 'YOUR COMPANY', '#1f6bff'],
  ['Event Open', 'doubleframe', 'rise', 'Sora', 700, 'SUMMER FEST', 'LIVE · 12 JUNE', '#ffcf2e'],
];
OPEN.forEach(([n, deco, anim, font, weight, content, sub, accent]) => addTi('Opening Titles', n, { layout: 'center', deco, anim, font, weight, upper: content === content.toUpperCase(), italic: font === 'Instrument Serif', track: weight <= 300 ? 0.35 : 0.08, content, sub, color: '#ffffff', accent, size: 100 }));

/* ---- End credits & closing titles ---- */
const ENDC = [
  ['Classic Roll Credits', 'none', 'roll', 'Inter', 400, 'DIRECTED BY', 'YOUR NAME', '#ffffff'],
  ['Cast Card', 'lines', 'fade', 'Inter', 500, 'STARRING', 'Alex Rivera · Meera Krishnan', '#e8b64c'],
  ['The End Serif', 'none', 'blur', 'Instrument Serif', 400, 'The End', '', '#ffffff'],
  ['Thanks For Watching', 'none', 'rise', 'Sora', 800, 'THANKS FOR WATCHING', 'SEE YOU NEXT TIME', '#ff6a1a'],
  ['Produced By', 'underline', 'track', 'Inter', 600, 'PRODUCED BY', 'FLAMESONE STUDIOS', '#ffffff'],
  ['Music Credit', 'dot', 'fade', 'Inter', 500, 'ORIGINAL MUSIC', 'Composed by Your Name', '#14b8b0'],
  ['Special Thanks', 'frame', 'fade', 'Inter', 400, 'SPECIAL THANKS', 'Family · Friends · Crew', '#ffffff'],
  ['Fin', 'none', 'fade', 'Georgia', 400, 'Fin.', '', '#ffffff'],
  ['To Be Continued', 'arrow', 'slide', 'Sora', 800, 'TO BE CONTINUED', '', '#ffcf2e'],
  ['Golden End Card', 'ornament', 'sparkle', 'Sora', 700, 'THE END', '', '#e8b64c'],
  ['Neon Outro', 'neonbox', 'flicker', 'Sora', 700, 'SEE YOU SOON', '', '#2de2ff'],
  ['Subscribe Outro', 'pill', 'pop', 'Sora', 800, 'SUBSCRIBE FOR MORE', 'NEW VIDEOS EVERY WEEK', '#ff2a2a'],
];
ENDC.forEach(([n, deco, anim, font, weight, content, sub, accent]) => addTi('End Credits', n, { layout: 'center', deco, anim, font, weight, upper: content === content.toUpperCase(), italic: font === 'Instrument Serif', track: weight <= 400 ? 0.2 : 0.08, content, sub, color: '#ffffff', accent, size: 100 }));
// Glow & neon titles (engine/glowtitles.js)
GLOW_TITLES.forEach(([n, glow, content, sub, font, weight, italic, color, accent, upper]) => addTi('Glow Titles', n, { layout: 'center', glow, content, sub, font, weight, italic, color, accent, upper, size: 100 }));
TITLE_BG['Glow Titles'] = ['neon-crossing', 'studio-neon-set', 'concert-blue', 'neon-moto', 'fireworks-night', 'concert-stage'];
TITLE_BG['Opening Titles'] = ['mountain-mist', 'concert-stage', 'coast-aerial', 'desert-road', 'golden-cliff', 'neon-crossing', 'wedding-vineyard', 'forest-river'];
TITLE_BG['End Credits'] = ['golden-cliff', 'lake-shore', 'fireworks-night', 'wedding-hill', 'mountain-mist', 'snow-road'];

ti.forEach((t) => {
  const bg = TITLE_BG[t.cat] || [];
  const n = ti.filter((x) => x.cat === t.cat).indexOf(t);
  t.demo = bg.length ? P(bg[n % bg.length]) : DEMO_POOL[n % DEMO_POOL.length];
});
export const FLARE_TITLES = ti;
export const FLARE_TITLE_CATS = ['Cinematic', 'Lower Thirds', 'Minimal', 'Bold Impact', 'Elegant', 'Neon & Tech'];
