/*
 * FLARE EDIT — Title Effects: In / Out / Loop text animations.
 *
 * Categories follow the owner's reference (In & Out: Trending, Fade&Blur, Zoom, Typing,
 * Particle Light · Loop: Trending, Motion, VFX); every item name and animation is our own.
 * Everything is drawn procedurally on canvas — no third-party artwork.
 *
 * A preset returns a per-glyph state; plain titles animate letter by letter, designed titles
 * (and kinetic styles) animate as one block. Stored on the clip as
 *   text.fxIn / text.fxOut / text.fxLoop   (preset ids)
 *   text.fxInDur / text.fxOutDur (seconds) · text.fxLoopSpeed (×)
 */

const TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const E = (p) => 1 - (1 - p) ** 3; // ease out cubic
const B = (p) => 1 + 2.7 * (p - 1) ** 3 + 1.7 * (p - 1) ** 2; // ease out back
const EL = (p) => (p <= 0 ? 0 : p >= 1 ? 1 : 2 ** (-10 * p) * Math.sin(((p * 10 - 0.75) * TAU) / 3) + 1);
const BO = (p) => {
  const n = 7.5625;
  const d = 2.75;
  if (p < 1 / d) return n * p * p;
  if (p < 2 / d) return n * (p -= 1.5 / d) * p + 0.75;
  if (p < 2.5 / d) return n * (p -= 2.25 / d) * p + 0.9375;
  return n * (p -= 2.625 / d) * p + 0.984375;
};
const hash = (i, s = 0) => {
  const x = Math.sin(i * 127.1 + s * 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const GLYPHS = 'ABCDEFGHJKLMNPQRSTUVWXYZ0123456789#$%&*+=?';

/* ------------------------------------------------------------------ */
/* Preset tables                                                       */
/* ------------------------------------------------------------------ */
// In presets: f(p, g) with p = 0 (hidden) → 1 (settled). Out presets replay an In preset backwards.
const IN = [];
const inP = (cat, id, name, f, o = {}) => IN.push({ id: `in-${id}`, name, cat, f, st: 0.5, ...o });

// Trending
inP('Trending', 'rise', 'Rise Up', (p, g) => ({ dy: (1 - E(p)) * g.fs * 0.8, a: p }));
inP('Trending', 'drop', 'Drop Down', (p, g) => ({ dy: -(1 - B(p)) * g.fs * 1.1, a: clamp(p * 2) }));
inP('Trending', 'skew', 'Skew Slide', (p, g) => ({ dx: (1 - E(p)) * g.fs * 1.6, skew: (1 - E(p)) * -0.6, a: p }));
inP('Trending', 'rollcw', 'Roll Clockwise', (p) => ({ r: (1 - E(p)) * -Math.PI, s: E(p), a: p }));
inP('Trending', 'leftroll', 'Rolling Left', (p, g) => ({ dx: -(1 - E(p)) * g.fs * 2.5, r: -(1 - E(p)) * TAU, a: p }), { st: 0.35 });
inP('Trending', 'bounce', 'Bounce Drop', (p, g) => ({ dy: -(1 - BO(p)) * g.fs * 1.5, a: clamp(p * 3) }));
inP('Trending', 'wavy', 'Wavy Arrival', (p, g) => ({ dy: Math.sin((1 - p) * 9 + g.i) * g.fs * 0.45 * (1 - p), a: p }), { st: 0.6 });
inP('Trending', 'flip', 'Flip Up', (p) => ({ sy: Math.max(0.01, E(p)), a: p }));
inP('Trending', 'swing', 'Swing Down', (p) => ({ r: (1 - B(p)) * 0.9, anchor: 'top', a: clamp(p * 2) }));
inP('Trending', 'stretchpop', 'Stretch Pop', (p) => ({ sx: 1 + (1 - B(p)) * 1.4, sy: Math.max(0.01, B(p)), a: clamp(p * 2) }));
inP('Trending', 'scatter', 'Scatter Gather', (p, g) => ({ dx: (hash(g.i, 1) - 0.5) * g.fs * 8 * (1 - E(p)), dy: (hash(g.i, 2) - 0.5) * g.fs * 5 * (1 - E(p)), r: (hash(g.i, 3) - 0.5) * 3 * (1 - E(p)), a: p }), { st: 0.2 });
inP('Trending', 'corner', 'Corner Fly', (p, g) => ({ dx: -(1 - E(p)) * g.fs * 4, dy: -(1 - E(p)) * g.fs * 3, a: p }), { st: 0.4 });
inP('Trending', 'spring', 'Spring Up', (p, g) => ({ dy: (1 - EL(p)) * g.fs, a: clamp(p * 3) }));
inP('Trending', 'spinreveal', 'Spin Reveal', (p) => ({ sx: Math.cos((1 - E(p)) * Math.PI), a: p }));
inP('Trending', 'curtain', 'Centre Curtain', (p) => ({ sy: Math.max(0.01, E(p)), a: p }), { order: 'center' });
inP('Trending', 'steps', 'Step Up', (p, g) => ({ dy: Math.round((1 - p) * 4) * g.fs * 0.25, a: p > 0 ? 1 : 0 }));

// Fade&Blur
inP('Fade&Blur', 'softfade', 'Soft Fade', (p) => ({ a: E(p) }), { st: 0.3 });
inP('Fade&Blur', 'blurin', 'Blur In', (p, g) => ({ blur: (1 - p) * g.fs * 0.3, a: E(p) }));
inP('Fade&Blur', 'blurright', 'Blur From Left', (p, g) => ({ dx: -(1 - E(p)) * g.fs * 1.2, blur: (1 - p) * g.fs * 0.25, a: p }));
inP('Fade&Blur', 'blurleft', 'Blur From Right', (p, g) => ({ dx: (1 - E(p)) * g.fs * 1.2, blur: (1 - p) * g.fs * 0.25, a: p }), { order: 'rl' });
inP('Fade&Blur', 'ghost', 'Ghost Letters', (p, g) => ({ s: 1 + (1 - E(p)) * 0.6, blur: (1 - p) * g.fs * 0.35, a: p }), { st: 0.7 });
inP('Fade&Blur', 'focus', 'Focus Pull', (p, g) => ({ s: 1.12 - 0.12 * E(p), blur: (1 - E(p)) * g.fs * 0.28, a: clamp(p * 1.5) }), { block: true });
inP('Fade&Blur', 'mist', 'Mist Rise', (p, g) => ({ dy: (1 - E(p)) * g.fs * 0.5, blur: (1 - p) * g.fs * 0.2, a: p }));
inP('Fade&Blur', 'spread', 'Fade Spread', (p, g) => ({ dx: (g.i - (g.n - 1) / 2) * g.fs * 0.35 * (1 - E(p)), a: p }), { st: 0 });
inP('Fade&Blur', 'blurshrink', 'Blur Shrink', (p, g) => ({ s: 1 + (1 - E(p)) * 1.4, blur: (1 - p) * g.fs * 0.3, a: p }));
inP('Fade&Blur', 'shadowfade', 'Shadow Fade', (p, g) => ({ a: E(p), glow: (1 - p) * 1.2, dy: (1 - E(p)) * g.fs * 0.1 }), { st: 0.4 });

// Zoom
inP('Zoom', 'zoomin', 'Zoom In', (p) => ({ s: Math.max(0.01, E(p)), a: p }), { block: true });
inP('Zoom', 'zoomout', 'Zoom Out', (p) => ({ s: 1 + (1 - E(p)) * 3, a: p }), { block: true });
inP('Zoom', 'letterzoom', 'Letter Zoom', (p) => ({ s: Math.max(0.01, B(p)), a: clamp(p * 2) }));
inP('Zoom', 'zoombounce', 'Zoom Bounce', (p) => ({ s: Math.max(0.01, EL(p)), a: clamp(p * 3) }), { block: true });
inP('Zoom', 'deep', 'Deep Zoom', (p, g) => ({ s: 1 + (1 - E(p)) * 7, blur: (1 - p) * g.fs * 0.15, a: p }), { block: true });
inP('Zoom', 'zoomspin', 'Zoom Spin', (p) => ({ s: Math.max(0.01, E(p)), r: (1 - E(p)) * Math.PI, a: p }), { block: true });
inP('Zoom', 'stretchh', 'Stretch In Wide', (p) => ({ sx: Math.max(0.01, E(p)), a: p }), { block: true });
inP('Zoom', 'stretchv', 'Stretch In Tall', (p) => ({ sy: Math.max(0.01, E(p)), sx: 1 + (1 - E(p)) * 0.5, a: p }));
inP('Zoom', 'popburst', 'Pop Burst', (p) => ({ s: Math.max(0.01, B(p)) * (1 + 0.15 * Math.sin(p * Math.PI)), a: clamp(p * 2) }), { st: 0.6, order: 'random' });
inP('Zoom', 'rush', 'Zoom Rush', (p, g) => ({ s: 1 + (1 - E(p)) * 2, blur: (1 - p) * g.fs * 0.25, dx: (1 - E(p)) * g.fs, a: p }), { block: true });

// Typing (special: letters appear in sequence)
const typ = (id, name, o) => inP('Typing', id, name, (p) => ({ a: p >= 1 ? 1 : 0 }), { type: true, ...o });
typ('typewriter', 'Typewriter', {});
typ('barcursor', 'Type With Bar', { cursor: 'bar' });
typ('underscore', 'Type With Underscore', { cursor: 'under' });
typ('block', 'Block Cursor', { cursor: 'block' });
typ('words', 'Word By Word', { words: true });
typ('random', 'Random Letters', { order: 'random' });
typ('decode', 'Decode', { decode: true });
inP('Typing', 'fadetype', 'Fade Type', (p) => ({ a: p }), { st: 0.85 });
inP('Typing', 'retro', 'Retro Keys', (p, g) => ({ a: p > 0 ? 1 : 0, dy: p < 1 ? -g.fs * 0.12 : 0, r: p < 1 ? (hash(g.i) - 0.5) * 0.2 : 0 }), { st: 0.9 });
typ('terminal', 'Terminal Type', { cursor: 'block', cursorColor: '#39ff88' });

// Particle Light
inP('Particle Light', 'sparkle', 'Sparkle Reveal', (p) => ({ a: E(p) }), { st: 0.5, fx: 'sparkle' });
inP('Particle Light', 'sweep', 'Light Sweep', (p) => ({ a: E(p) }), { st: 0.6, fx: 'sweep' });
inP('Particle Light', 'ember', 'Ember Burst', (p) => ({ s: Math.max(0.01, B(p)), a: clamp(p * 2) }), { block: true, fx: 'burst', fxColor: '#ff7a1a' });
inP('Particle Light', 'golddust', 'Gold Dust', (p, g) => ({ a: E(p), blur: (1 - p) * g.fs * 0.1 }), { st: 0.5, fx: 'dust', fxColor: '#ffd36a' });
inP('Particle Light', 'firework', 'Firework Pop', (p) => ({ s: Math.max(0.01, B(p)), a: clamp(p * 2) }), { block: true, fx: 'firework' });
inP('Particle Light', 'ignite', 'Glow Ignite', (p) => ({ a: E(p), glow: 0.3 + (1 - p) * 1.6 }), { st: 0.3 });
inP('Particle Light', 'neonon', 'Neon Switch On', (p) => ({ a: p >= 1 ? 1 : hash(Math.floor(p * 14)) > 0.45 ? 1 : 0.15, glow: 0.9 }), { block: true });
inP('Particle Light', 'startrail', 'Star Trail', (p, g) => ({ dx: -(1 - E(p)) * g.fs * 3, a: p }), { st: 0.4, fx: 'trail' });
inP('Particle Light', 'blueflame', 'Blue Flame', (p) => ({ a: E(p), glow: 0.8 * (1 - p) }), { st: 0.4, fx: 'flame', fxColor: '#4fb6ff' });
inP('Particle Light', 'zap', 'Electric Zap', (p) => ({ a: p >= 1 ? 1 : hash(Math.floor(p * 20), 4) > 0.35 ? 1 : 0.2, glow: 0.6 }), { block: true, fx: 'zap', fxColor: '#9fd8ff' });

// Out names (same order as IN): each plays its In partner backwards.
const OUT_NAMES = {
  rise: 'Sink Away', drop: 'Lift Off', skew: 'Skew Exit', rollcw: 'Roll Away', leftroll: 'Roll Out Left', bounce: 'Hop Away', wavy: 'Wavy Exit', flip: 'Flip Down', swing: 'Swing Off', stretchpop: 'Stretch Vanish', scatter: 'Scatter Apart', corner: 'Corner Exit', spring: 'Spring Away', spinreveal: 'Spin Hide', curtain: 'Centre Close', steps: 'Step Down',
  softfade: 'Soft Fade Out', blurin: 'Blur Out', blurright: 'Blur To Left', blurleft: 'Blur To Right', ghost: 'Ghost Away', focus: 'Defocus', mist: 'Mist Drift', spread: 'Spread Apart', blurshrink: 'Blur Grow', shadowfade: 'Shadow Out',
  zoomin: 'Zoom Away', zoomout: 'Zoom Past', letterzoom: 'Letter Shrink', zoombounce: 'Bounce Shrink', deep: 'Deep Exit', zoomspin: 'Spin Shrink', stretchh: 'Squeeze Narrow', stretchv: 'Squeeze Flat', popburst: 'Pop Away', rush: 'Rush Out',
  typewriter: 'Backspace', barcursor: 'Delete With Bar', underscore: 'Delete With Underscore', block: 'Block Erase', words: 'Words Away', random: 'Random Erase', decode: 'Encode', fadetype: 'Fade Erase', retro: 'Retro Erase', terminal: 'Terminal Erase',
  sparkle: 'Sparkle Vanish', sweep: 'Light Wipe Out', ember: 'Ember Fade', golddust: 'Turn To Dust', firework: 'Firework Exit', ignite: 'Glow Out', neonon: 'Neon Switch Off', startrail: 'Star Trail Exit', blueflame: 'Burn Away', zap: 'Short Circuit',
};
const OUT = IN.map((p) => ({ ...p, id: p.id.replace(/^in-/, 'out-'), name: OUT_NAMES[p.id.slice(3)] || `${p.name} Out` }));

// Loop presets: f(t, g) with t in seconds (× speed).
const LOOP = [];
const lp = (cat, id, name, f, o = {}) => LOOP.push({ id: `loop-${id}`, name, cat, f, ...o });
const wave = (t, g, k = 1) => Math.sin(t * 4 * k - g.i * 0.6);

// Trending
lp('Trending', 'heartbeat', 'Heartbeat', (t) => { const b = t % 1; return { s: 1 + 0.1 * Math.exp(-((b - 0.1) ** 2) * 200) + 0.06 * Math.exp(-((b - 0.3) ** 2) * 200) }; }, { block: true });
lp('Trending', 'blink', 'Blink', (t) => ({ a: t % 1.2 < 0.9 ? 1 : 0.1 }), { block: true });
lp('Trending', 'glitchjump', 'Glitch Jump', (t, g) => { const k = Math.floor(t * 12); const on = hash(k, 7) > 0.78; return on ? { dx: (hash(k, g.i) - 0.5) * g.fs * 0.3, rgb: g.fs * 0.06 } : {}; });
lp('Trending', 'swing', 'Swing', (t) => ({ r: Math.sin(t * 2.5) * 0.12 }), { block: true });
lp('Trending', 'wordpop', 'Letter Pop', (t, g) => { const k = (t * 1.6) % 1; const d = Math.abs(k - g.ord); return { s: 1 + 0.35 * Math.max(0, 1 - d * 8) }; });
lp('Trending', 'tremble', 'Trembling', (t, g) => ({ dx: (hash(Math.floor(t * 30), g.i) - 0.5) * g.fs * 0.05, dy: (hash(Math.floor(t * 30), g.i + 9) - 0.5) * g.fs * 0.05 }));
lp('Trending', 'echo', 'Shadow Echo', () => ({}), { ghosts: (t, g) => [1, 2, 3].map((j) => ({ dx: Math.sin(t * 2) * g.fs * 0.12 * j, dy: g.fs * 0.06 * j, a: 0.35 / j })) });
lp('Trending', 'ripple', 'Text Ripple', (t, g) => ({ dy: wave(t, g) * g.fs * 0.12 }));
lp('Trending', 'reflect', 'Reflection', () => ({}), { ghosts: (t, g) => [{ dy: g.fs * 1.05, sy: -1, a: 0.28 + 0.05 * Math.sin(t * 2) }] });
lp('Trending', 'sway', 'Sway', (t, g) => ({ skew: Math.sin(t * 2.2) * 0.25, dx: Math.sin(t * 2.2) * g.fs * 0.05 }), { block: true });
lp('Trending', 'spotlight', 'Letter Spotlight', (t, g) => (Math.floor(t * 4) % g.n === g.i ? { col: '#ffd23f', s: 1.12, glow: 0.6 } : {}));
lp('Trending', 'breathe', 'Breathing Glow', (t) => ({ glow: 0.4 + 0.4 * Math.sin(t * 2.5) }), { block: true });
lp('Trending', 'saberglow', 'Saber Glow', (t) => ({ glow: 0.9 + 0.3 * Math.sin(t * 9), glowColor: '#ff3b2f' }), { block: true });
lp('Trending', 'crosswise', 'Crosswise Copies', () => ({}), { ghosts: (t, g) => [-1, 1].map((j) => ({ dy: j * g.fs * (0.9 + 0.1 * Math.sin(t * 3)), a: 0.3 })) });

// Motion
lp('Motion', 'float', 'Float', (t, g) => ({ dy: Math.sin(t * 2) * g.fs * 0.08 }), { block: true });
lp('Motion', 'bounce', 'Bouncing', (t, g) => ({ dy: -Math.abs(Math.sin(t * 3.5 - g.i * 0.5)) * g.fs * 0.25 }));
lp('Motion', 'wave', 'Wave', (t, g) => ({ dy: wave(t, g, 0.8) * g.fs * 0.2, r: Math.cos(t * 3.2 - g.i * 0.6) * 0.15 }));
lp('Motion', 'rock', 'Rock', (t) => ({ r: Math.sin(t * 3) * 0.08 }), { block: true });
lp('Motion', 'drift', 'Side Drift', (t, g) => ({ dx: Math.sin(t * 1.5) * g.fs * 0.25 }), { block: true });
lp('Motion', 'zoompulse', 'Zoom Pulse', (t) => ({ s: 1 + 0.06 * Math.sin(t * 4) }), { block: true });
lp('Motion', 'rollover', 'Roll Over', (t, g) => ({ sx: Math.cos(t * 2 - g.i * 0.4) }));
lp('Motion', 'raindrop', 'Rain Drop', (t, g) => { const k = (t * 0.6 + g.ord * 0.8) % 1; return k < 0.2 ? { dy: (1 - E(k / 0.2)) * -g.fs * 0.8, a: k / 0.2 } : {}; });
lp('Motion', 'wobble', 'Wobble', (t) => ({ sx: 1 + 0.08 * Math.sin(t * 7), sy: 1 - 0.08 * Math.sin(t * 7) }), { block: true });
lp('Motion', 'tilt', 'Tilt Sway', (t, g) => ({ r: Math.sin(t * 2.5 - g.i * 0.5) * 0.25 }));
lp('Motion', 'pendulum', 'Pendulum', (t) => ({ r: Math.sin(t * 2.2) * 0.3, anchor: 'top' }));
lp('Motion', 'jelly', 'Jelly', (t, g) => ({ sy: 1 + 0.18 * Math.sin(t * 6 - g.i), sx: 1 - 0.1 * Math.sin(t * 6 - g.i) }));

// VFX
lp('VFX', 'neontwinkle', 'Neon Twinkle', (t, g) => ({ glow: 0.7, glowColor: '#ff4fd8', a: hash(Math.floor(t * 8), g.i) > 0.1 ? 1 : 0.4 }), { fx: 'twinkle', fxColor: '#ff9df0' });
lp('VFX', 'saberfire', 'Saber Fire', (t) => ({ glow: 1, glowColor: '#4f7bff' }), { fx: 'flame', fxColor: '#6f9bff' });
lp('VFX', 'firenoise', 'Fire Noise', () => ({ glow: 0.8, glowColor: '#ff5a1a' }), { fx: 'flame', fxColor: '#ff7a1a' });
lp('VFX', 'orangeburn', 'Orange Burn', (t) => ({ glow: 0.7 + 0.3 * Math.sin(t * 5), glowColor: '#ff8a1a', col: '#ffd9a8' }), { block: true });
lp('VFX', 'negflash', 'Negative Flash', (t) => (t % 1 < 0.12 ? { col: '#ff2d55', glow: 0.8, glowColor: '#ff2d55' } : {}), { block: true });
lp('VFX', 'rgbshift', 'RGB Shift', (t, g) => ({ rgb: g.fs * (0.03 + 0.03 * Math.sin(t * 5)) }), { block: true });
lp('VFX', 'scanglitch', 'Scanline Glitch', (t, g) => { const k = Math.floor(t * 10); return hash(k, 3) > 0.7 ? { dx: (hash(k, g.i + 1) - 0.5) * g.fs * 0.5, rgb: g.fs * 0.08 } : {}; }, { fx: 'scan' });
lp('VFX', 'aura', 'Electric Aura', () => ({ glow: 0.8, glowColor: '#7fd4ff' }), { block: true, fx: 'zap', fxColor: '#bfe8ff' });
lp('VFX', 'orbit', 'Sparkle Orbit', () => ({ glow: 0.3 }), { block: true, fx: 'orbit', fxColor: '#ffe9a8' });
lp('VFX', 'bubbles', 'Bubble Rise', () => ({}), { block: true, fx: 'bubbles', fxColor: '#9fe8ff' });
lp('VFX', 'chroma', 'Chromatic Pulse', (t, g) => ({ rgb: g.fs * 0.05 * Math.max(0, Math.sin(t * 3)), s: 1 + 0.03 * Math.max(0, Math.sin(t * 3)) }), { block: true });
lp('VFX', 'ghostblur', 'Ghost Blur', (t, g) => ({ blur: g.fs * 0.05 * (1 + Math.sin(t * 3)) }), { ghosts: (t, g) => [{ dx: Math.sin(t * 3) * g.fs * 0.2, a: 0.3 }] });

export const TEXT_FX = {
  in: { cats: ['Trending', 'Fade&Blur', 'Zoom', 'Typing', 'Particle Light'], items: IN },
  out: { cats: ['Trending', 'Fade&Blur', 'Zoom', 'Typing', 'Particle Light'], items: OUT },
  loop: { cats: ['Trending', 'Motion', 'VFX'], items: LOOP },
};
const BY_ID = new Map([...IN, ...OUT, ...LOOP].map((p) => [p.id, p]));
export const textFxById = (id) => BY_ID.get(id);
export const hasTextFx = (tx) => !!(tx && (BY_ID.has(tx.fxIn) || BY_ID.has(tx.fxOut) || BY_ID.has(tx.fxLoop)));

/* ------------------------------------------------------------------ */
/* Timing                                                              */
/* ------------------------------------------------------------------ */
function orderOf(mode, i, n) {
  if (n <= 1) return 0;
  if (mode === 'rl') return 1 - i / (n - 1);
  if (mode === 'center') return Math.abs(i - (n - 1) / 2) / ((n - 1) / 2);
  if (mode === 'random') return hash(i, 11);
  return i / (n - 1);
}
const stag = (P, ord, st) => (st <= 0 ? P : clamp((P * (1 + st) - st * ord) / 1));

function phases(tx, local, dur) {
  const inDur = Math.min(tx.fxInDur || 1, dur * 0.45);
  const outDur = Math.min(tx.fxOutDur || 0.8, dur * 0.45);
  const pin = BY_ID.get(tx.fxIn);
  const pout = BY_ID.get(tx.fxOut);
  const ploop = BY_ID.get(tx.fxLoop);
  return {
    pin,
    pout,
    ploop,
    P: pin ? clamp(local / inDur) : 1,
    Q: pout ? clamp((local - (dur - outDur)) / outDur) : 0,
    T: local * (tx.fxLoopSpeed || 1),
  };
}

/** Merge per-glyph state for one glyph from the active In / Out / Loop presets. */
function glyphState(ph, g, blockOnly) {
  const st = { dx: 0, dy: 0, s: 1, sx: 1, sy: 1, r: 0, a: 1, blur: 0, skew: 0, glow: 0, rgb: 0 };
  const add = (o) => {
    if (!o) return;
    st.dx += o.dx || 0;
    st.dy += o.dy || 0;
    st.s *= o.s ?? 1;
    st.sx *= o.sx ?? 1;
    st.sy *= o.sy ?? 1;
    st.r += o.r || 0;
    st.a *= o.a ?? 1;
    st.blur += o.blur || 0;
    st.skew += o.skew || 0;
    st.glow = Math.max(st.glow, o.glow || 0);
    st.rgb += o.rgb || 0;
    if (o.glowColor) st.glowColor = o.glowColor;
    if (o.col) st.col = o.col;
    if (o.anchor) st.anchor = o.anchor;
  };
  const use = (p) => p && (!blockOnly || p.block || g.n === 1);
  if (ph.ploop && use(ph.ploop)) add(ph.ploop.f(ph.T, g));
  if (ph.pin && !ph.pin.type && use(ph.pin)) {
    const p = stag(ph.P, orderOf(ph.pin.order, g.i, g.n), ph.pin.block ? 0 : ph.pin.st);
    add(ph.pin.f(p, g));
  }
  if (ph.pout && !ph.pout.type && ph.Q > 0 && use(ph.pout)) {
    const q = stag(ph.Q, orderOf(ph.pout.order, g.i, g.n), ph.pout.block ? 0 : ph.pout.st);
    add(ph.pout.f(1 - q, g));
  }
  return st;
}

/** Typing presets: how many glyphs (by order) are visible. */
function typedVisible(ph, n, ords, words) {
  const vis = new Array(n).fill(true);
  const run = (preset, P, erase) => {
    if (!preset?.type) return;
    for (let i = 0; i < n; i++) {
      const o = words ? words[i] : ords[i];
      const shown = erase ? o < 1 - P - 1e-6 : o < P - 1e-6 || P >= 1;
      if (!shown) vis[i] = false;
    }
  };
  run(ph.pin, ph.P, false);
  if (ph.Q > 0) run(ph.pout, ph.Q, true);
  return vis;
}

/* ------------------------------------------------------------------ */
/* Overlays (particles / light), drawn around the text bounds          */
/* ------------------------------------------------------------------ */
function overlay(l, kind, color, box, glyphs, amt, t, fs) {
  if (!kind || amt <= 0.001) return;
  const { x, y, w, h } = box;
  const cx = x + w / 2;
  const cy = y + h / 2;
  l.save();
  l.globalCompositeOperation = 'lighter';
  const dot = (px, py, r, a, c = color) => {
    const g = l.createRadialGradient(px, py, 0, px, py, r);
    g.addColorStop(0, c);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    l.globalAlpha = clamp(a);
    l.fillStyle = g;
    l.fillRect(px - r, py - r, r * 2, r * 2);
  };
  const star = (px, py, r, a) => {
    l.globalAlpha = clamp(a);
    l.strokeStyle = color;
    l.lineWidth = Math.max(1, r * 0.12);
    l.beginPath();
    l.moveTo(px - r, py);
    l.lineTo(px + r, py);
    l.moveTo(px, py - r);
    l.lineTo(px, py + r);
    l.stroke();
    dot(px, py, r * 0.5, a, '#ffffff');
  };
  if (kind === 'sparkle' || kind === 'twinkle') {
    for (let i = 0; i < 26; i++) {
      const px = x + hash(i, 1) * w;
      const py = y - h * 0.3 + hash(i, 2) * h * 1.6;
      const tw = 0.5 + 0.5 * Math.sin(t * 6 + i * 2.3);
      star(px, py, fs * (0.08 + hash(i, 3) * 0.14), amt * tw);
    }
  } else if (kind === 'sweep') {
    const sx = x - w * 0.2 + amt * w * 1.4;
    const g = l.createLinearGradient(sx - fs, 0, sx + fs, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.85)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    l.globalAlpha = Math.sin(amt * Math.PI);
    l.fillStyle = g;
    l.fillRect(sx - fs, y - h * 0.2, fs * 2, h * 1.4);
  } else if (kind === 'burst' || kind === 'firework') {
    const R = Math.max(w, h) * (0.3 + amt * 0.9);
    for (let i = 0; i < 40; i++) {
      const an = hash(i, 5) * TAU;
      const rr = R * (0.6 + hash(i, 6) * 0.5);
      const c = kind === 'firework' ? ['#ff5a5a', '#ffd23f', '#5ad1ff', '#b87bff', '#7dff9a'][i % 5] : color;
      dot(cx + Math.cos(an) * rr, cy + Math.sin(an) * rr * 0.7, fs * 0.12, (1 - amt) * 1.4, c);
    }
  } else if (kind === 'dust') {
    for (let i = 0; i < 40; i++) {
      const px = x + hash(i, 1) * w;
      const py = y + h * 0.5 + (hash(i, 2) - 0.5) * h * 1.4 + amt * fs * 0.6 * hash(i, 4);
      dot(px, py, fs * (0.03 + hash(i, 3) * 0.05), (1 - amt * 0.85) * 0.9);
    }
  } else if (kind === 'trail') {
    glyphs.forEach((gl, i) => {
      for (let j = 1; j < 6; j++) dot(gl.x - j * fs * 0.35 * (1 - amt), gl.y + Math.sin(i + j) * fs * 0.1, fs * 0.08, (1 - amt) * (1 - j / 6));
    });
  } else if (kind === 'flame') {
    for (let i = 0; i < 46; i++) {
      const life = (t * (0.8 + hash(i, 2) * 0.6) + hash(i, 1)) % 1;
      const px = x + hash(i, 3) * w + Math.sin(life * 6 + i) * fs * 0.06;
      const py = y + h * 0.35 - life * fs * 0.9;
      dot(px, py, fs * (0.12 * (1 - life) + 0.03), amt * (1 - life) * 0.9);
    }
  } else if (kind === 'zap') {
    l.strokeStyle = color;
    l.lineWidth = Math.max(1, fs * 0.025);
    const k = Math.floor(t * 14);
    for (let j = 0; j < 4; j++) {
      if (hash(k, j) < 0.45) continue;
      l.globalAlpha = amt;
      l.beginPath();
      let px = x + hash(k, j + 10) * w;
      let py = y - h * 0.2;
      l.moveTo(px, py);
      for (let s = 0; s < 6; s++) {
        px += (hash(k * 7 + s, j) - 0.5) * fs * 0.5;
        py += h * 0.25;
        l.lineTo(px, py);
      }
      l.stroke();
    }
  } else if (kind === 'orbit') {
    for (let i = 0; i < 10; i++) {
      const an = t * 1.6 + (i / 10) * TAU;
      const px = cx + Math.cos(an) * (w / 2 + fs * 0.4);
      const py = cy + Math.sin(an) * (h / 2 + fs * 0.25);
      star(px, py, fs * (0.06 + 0.06 * (Math.sin(an) * 0.5 + 0.5)), amt * (0.4 + 0.6 * (Math.sin(an) * 0.5 + 0.5)));
    }
  } else if (kind === 'bubbles') {
    l.globalCompositeOperation = 'source-over';
    l.strokeStyle = color;
    l.lineWidth = Math.max(1, fs * 0.02);
    for (let i = 0; i < 18; i++) {
      const life = (t * 0.35 + hash(i, 1)) % 1;
      l.globalAlpha = amt * (1 - life) * 0.8;
      l.beginPath();
      l.arc(x + hash(i, 2) * w, y + h - life * h * 2, fs * (0.05 + hash(i, 3) * 0.1), 0, TAU);
      l.stroke();
    }
  } else if (kind === 'scan') {
    l.globalCompositeOperation = 'source-over';
    const sy = y + ((t * 0.8) % 1) * h;
    l.globalAlpha = 0.35 * amt;
    l.fillStyle = '#ffffff';
    l.fillRect(x - fs * 0.2, sy, w + fs * 0.4, Math.max(1, fs * 0.03));
  }
  l.restore();
}

function overlayAmount(ph, preset, phase) {
  if (phase === 'loop') return 1;
  if (phase === 'in') return preset.fx === 'sweep' || preset.fx === 'burst' || preset.fx === 'firework' || preset.fx === 'dust' || preset.fx === 'trail' ? ph.P : 1 - ph.P;
  return ph.Q;
}

function drawOverlays(l, ph, box, glyphs, fs) {
  const list = [
    [ph.pin, 'in'],
    [ph.pout, 'out'],
    [ph.ploop, 'loop'],
  ];
  for (const [p, phase] of list) {
    if (!p?.fx) continue;
    if (phase === 'in' && ph.P >= 1 && p.fx !== 'flame') continue;
    if (phase === 'out' && ph.Q <= 0) continue;
    let amt = overlayAmount(ph, p, phase);
    if (phase === 'in' && ['sweep', 'burst', 'firework', 'dust', 'trail'].includes(p.fx)) amt = ph.P;
    if (phase === 'in' && ['sparkle', 'flame', 'zap'].includes(p.fx)) amt = Math.sin(ph.P * Math.PI) + (ph.P < 1 ? 0.2 : 0);
    if (phase === 'out') amt = ['burst', 'firework', 'dust', 'trail', 'sweep'].includes(p.fx) ? 1 - ph.Q : Math.sin(ph.Q * Math.PI);
    overlay(l, p.fx, p.fxColor || '#ffffff', box, glyphs, amt, ph.T, fs);
  }
}

/* ------------------------------------------------------------------ */
/* Drawing                                                             */
/* ------------------------------------------------------------------ */
function applyState(l, st, ax, ay, ah) {
  l.translate(ax + st.dx, ay + st.dy);
  if (st.anchor === 'top') l.translate(0, -ah / 2);
  if (st.r) l.rotate(st.r);
  if (st.skew) l.transform(1, 0, st.skew, 1, 0, 0);
  l.scale(st.s * st.sx || 0.0001, st.s * st.sy || 0.0001);
  if (st.anchor === 'top') l.translate(0, ah / 2);
}

/**
 * Draw a title with In / Out / Loop text effects.
 * drawBlock(l) — optional: draws the title normally (designed/kinetic titles), animated as one block.
 */
export function drawTextFx(l, tx, local, dur, R, W, H, drawBlock) {
  const ph = phases(tx, local, dur);
  const k = H / 1080;
  const fs = (tx.size || 96) * k;
  const ax = R.x + (tx.x ?? 0.5) * R.w;
  const ay = R.y + (tx.y ?? 0.5) * R.h;

  if (drawBlock) {
    const st = glyphState(ph, { i: 0, n: 1, ord: 0, fs }, false);
    const typing = (ph.pin?.type && ph.P < 1) || (ph.pout?.type && ph.Q > 0);
    if (st.a <= 0.001) return;
    const box = { x: ax - R.w * 0.3, y: ay - fs * 0.6, w: R.w * 0.6, h: fs * 1.2 };
    l.save();
    l.globalAlpha *= clamp(st.a);
    if (st.blur > 0.3) l.filter = `blur(${st.blur.toFixed(1)}px)`;
    if (typing) {
      const frac = ph.pin?.type && ph.P < 1 ? ph.P : 1 - ph.Q;
      l.beginPath();
      l.rect(R.x, R.y, (box.x - R.x) + box.w * frac, R.h);
      l.clip();
    }
    l.translate(ax, ay);
    applyState(l, { ...st, dx: st.dx, dy: st.dy }, 0, 0, fs);
    l.translate(-ax, -ay);
    drawBlock(l);
    l.restore();
    drawOverlays(l, ph, box, [{ x: ax, y: ay }], fs);
    return;
  }

  // Plain title: lay out glyphs.
  const content = String(tx.content ?? '');
  const lines = content.split('\n');
  l.save();
  l.font = `${tx.italic ? 'italic ' : ''}${tx.weight || 700} ${fs}px "${tx.font || 'Inter'}", Inter, sans-serif`;
  l.textBaseline = 'middle';
  l.textAlign = 'center';
  if ('letterSpacing' in l) l.letterSpacing = '0px';
  const ls = (tx.letter || 0) * k;
  const lh = fs * 1.15;
  const glyphs = [];
  const y0 = ay - ((lines.length - 1) * lh) / 2;
  let wordIdx = 0;
  lines.forEach((ln, li) => {
    const chars = [...ln];
    const ws = chars.map((c) => l.measureText(c).width + ls);
    const lw = ws.reduce((a, b) => a + b, 0) - (chars.length ? ls : 0);
    let x = tx.align === 'left' ? ax : tx.align === 'right' ? ax - lw : ax - lw / 2;
    chars.forEach((c, ci) => {
      if (c === ' ') wordIdx++;
      glyphs.push({ ch: c, x: x + (ws[ci] - ls) / 2, y: y0 + li * lh, w: ws[ci] - ls, word: wordIdx });
      x += ws[ci];
    });
    wordIdx++;
  });
  const n = glyphs.length;
  const minX = Math.min(...glyphs.map((g) => g.x - g.w / 2), ax);
  const maxX = Math.max(...glyphs.map((g) => g.x + g.w / 2), ax);
  const box = { x: minX, y: y0 - fs / 2, w: maxX - minX, h: lines.length * lh };

  const typer = ph.pin?.type ? ph.pin : ph.pout?.type ? ph.pout : null;
  const ords = glyphs.map((_, i) => orderOf(typer?.order, i, n));
  const nWords = wordIdx || 1;
  const wordOrd = typer?.words ? glyphs.map((g) => g.word / Math.max(1, nWords - 1)) : null;
  const vis = typedVisible(ph, n, ords, wordOrd);

  if (tx.bg) {
    l.fillStyle = tx.bg;
    l.beginPath();
    l.roundRect(box.x - fs * 0.45, box.y - fs * 0.25, box.w + fs * 0.9, box.h + fs * 0.5, fs * 0.22);
    l.fill();
  }

  const loopGhosts = ph.ploop?.ghosts;
  const drawGlyph = (gl, st, extra) => {
    const s2 = extra ? { ...st, dx: st.dx + (extra.dx || 0), dy: st.dy + (extra.dy || 0), sy: st.sy * (extra.sy ?? 1), a: st.a * (extra.a ?? 1) } : st;
    if (s2.a <= 0.001) return;
    l.save();
    l.globalAlpha = clamp(s2.a);
    applyState(l, s2, gl.x, gl.y, fs);
    if (s2.blur > 0.3) l.filter = `blur(${s2.blur.toFixed(1)}px)`;
    const col = s2.col || tx.color || '#ffffff';
    if (s2.rgb > 0.5 && !extra) {
      l.globalCompositeOperation = 'lighter';
      l.fillStyle = '#ff2a4a';
      l.fillText(gl.ch, -s2.rgb, 0);
      l.fillStyle = '#2ad4ff';
      l.fillText(gl.ch, s2.rgb, 0);
      l.globalCompositeOperation = 'source-over';
    }
    if (tx.shadow && !s2.glow) {
      l.shadowColor = 'rgba(0,0,0,0.55)';
      l.shadowBlur = fs * 0.25;
      l.shadowOffsetY = fs * 0.04;
    }
    if (s2.glow || tx.glowColor) {
      l.shadowColor = s2.glowColor || tx.glowColor || col;
      l.shadowBlur = fs * (0.25 + 0.6 * (s2.glow || 0.5));
      l.shadowOffsetY = 0;
    }
    if (tx.stroke) {
      l.lineJoin = 'round';
      l.lineWidth = Math.max(1, fs * (tx.strokeW ?? 0.06));
      l.strokeStyle = tx.stroke;
      l.strokeText(gl.ch, 0, 0);
    }
    l.fillStyle = col;
    l.fillText(gl.ch, 0, 0);
    l.restore();
  };

  glyphs.forEach((gl, i) => {
    if (gl.ch === ' ' || !vis[i]) return;
    const g = { i, n, ord: orderOf('lr', i, n), fs, w: gl.w };
    const st = glyphState(ph, g, false);
    let glyph = gl;
    const decoding = (ph.pin?.decode && ph.P < 1) || (ph.pout?.decode && ph.Q > 0);
    if (decoding) {
      const P = ph.pin?.decode && ph.P < 1 ? ph.P : 1 - ph.Q;
      const settled = ords[i] < P * 0.85;
      if (!settled) glyph = { ...gl, ch: GLYPHS[Math.floor(hash(i, Math.floor(local * 20)) * GLYPHS.length)] };
    }
    if (loopGhosts) loopGhosts(ph.T, g).forEach((gh) => drawGlyph(glyph, st, gh));
    drawGlyph(glyph, st);
  });

  // typing cursor
  if (typer?.cursor) {
    const typing = (ph.pin === typer && ph.P < 1) || (ph.pout === typer && ph.Q > 0);
    if (typing || Math.floor(local * 2) % 2 === 0) {
      let last = -1;
      vis.forEach((v, i) => v && (last = i));
      const gl = last >= 0 ? glyphs[last] : { x: box.x, y: y0, w: 0 };
      const cx = gl.x + gl.w / 2 + fs * 0.08;
      l.fillStyle = typer.cursorColor || tx.color || '#ffffff';
      if (typer.cursor === 'bar') l.fillRect(cx, gl.y - fs * 0.45, Math.max(2, fs * 0.07), fs * 0.9);
      else if (typer.cursor === 'under') l.fillRect(cx, gl.y + fs * 0.32, fs * 0.5, Math.max(2, fs * 0.08));
      else {
        l.globalAlpha = 0.85;
        l.fillRect(cx, gl.y - fs * 0.42, fs * 0.5, fs * 0.84);
      }
    }
  }
  l.restore();
  drawOverlays(l, ph, box, glyphs, fs);
}

/* ------------------------------------------------------------------ */
/* Library previews                                                    */
/* ------------------------------------------------------------------ */
/** Paint a square preview tile for a preset ("ABCD" on black), at animation time t (seconds). */
export function paintTextFxTile(ctx, W, H, phase, id, t, still = false) {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#05060a';
  ctx.fillRect(0, 0, W, H);
  if (id === 'none') {
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = Math.max(1.5, W / 40);
    ctx.beginPath();
    ctx.arc(W / 2, H / 2, W * 0.2, 0, TAU);
    ctx.moveTo(W / 2 - W * 0.14, H / 2 + W * 0.14);
    ctx.lineTo(W / 2 + W * 0.14, H / 2 - W * 0.14);
    ctx.stroke();
    ctx.restore();
    return;
  }
  const R = { x: 0, y: 0, w: W, h: H };
  const tx = { content: 'ABCD', font: 'Inter', weight: 700, size: (H / 1080) * 0 + 1080 * 0.26, color: '#ffffff', align: 'center', x: 0.5, y: 0.5 };
  const dur = 3;
  let local;
  if (phase === 'in') {
    tx.fxIn = id;
    tx.fxInDur = 1.1;
    local = still ? 0.62 : t % 2;
  } else if (phase === 'out') {
    tx.fxOut = id;
    tx.fxOutDur = 1.1;
    local = still ? dur - 0.45 : dur - 1.4 + (t % 2) * 0.75;
  } else {
    tx.fxLoop = id;
    local = still ? 0.7 : t;
  }
  drawTextFx(ctx, tx, Math.min(local, dur), dur, R, W, H);
  ctx.restore();
}
