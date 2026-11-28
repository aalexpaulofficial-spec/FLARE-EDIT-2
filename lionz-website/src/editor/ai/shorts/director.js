/*
 * FLARE 1.0 — the director.
 *
 * Styles describe *intent* (a look, a typographic voice, a motion language).
 * The director decides how to apply that intent to *this* video:
 *
 *   · Transitions per cut — chosen from how different the two shots are, the
 *     beat and the pacing, rotated so the same move is never repeated twice in a row.
 *   · Adaptive grade per shot — measures each shot's exposure, saturation and
 *     white balance and steers it toward the style's target (a dark shot is lifted,
 *     an already-vivid shot isn't pushed further).
 *   · Palette — accent colours for light sweeps / washes / beams are derived from
 *     the footage's own colour.
 *   · Typography placement & contrast — the headline goes in the calmest third of
 *     the frame; captions and titles get a scrim or plate only when the picture
 *     behind them is too bright or busy to read.
 *   · Accents — mid-edit emphasis graphics on the words that matter (from the
 *     transcript), or on visual / audio peaks when nobody is talking.
 *   · Variation — a seed from the clip itself varies grid density, angles and
 *     orderings, so two videos in the same style never come out identical.
 */
import { statsBetween } from './analyze.js';
import { canAI } from './tiers.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function seedFrom(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return () => {
    h ^= h << 13;
    h ^= h >>> 17;
    h ^= h << 5;
    return ((h >>> 0) % 100000) / 100000;
  };
}

/** Per-style direction rules. */
export const DIRECTION = {
  'motion-grid': {
    // signature graphics the director chooses from (weight, and what the footage must allow)
    ambient: [
      { spec: { type: 'ribbons', colors: ['#ff6a00', '#ffb347'], blend: 'screen', alpha: 0.9 }, w: 1, beat: true },
      { spec: { type: 'perspective-grid', color: '255,128,30', horizon: 0.7, alpha: 0.55, blend: 'screen' }, w: 0.85, need: 'calmBottom', beat: true },
      { spec: { type: 'light-sweep', colors: ['rgba(255,106,26,0.7)', 'rgba(255,196,120,0.85)'], alpha: 0.3, width: 0.16, blend: 'screen' }, w: 0.5 },
    ],
    pick: 2,
    accents: ['grid-word', 'callout'],
    target: { bright: 0.45, sat: 0.32, warm: 0.06 },
    strong: ['zoom', 'blur', 'dissolve'],
    soft: ['cut', 'dissolve'],
    strongAt: 0.3,
    accent: 'grid-word',
  },
  'cinematic-glass': {
    ambient: [
      { spec: { type: 'glass-panes', tint: '110,225,230' }, w: 1, need: 'calmEdges' },
      { spec: { type: 'beam', blend: 'screen' }, w: 0.8 },
      { spec: { type: 'shards', count: 4 }, w: 0.6 },
    ],
    pick: 2,
    accents: ['glass-word', 'callout'],
    target: { bright: 0.36, sat: 0.18, warm: -0.05 },
    strong: ['dissolve', 'blur', 'dip-white'],
    soft: ['dissolve'],
    strongAt: 0.35,
    accent: 'glass-word',
  },
  'bright-glow': {
    ambient: [
      { spec: { type: 'fluid', colors: ['#7aa8ff', '#c9a4ff', '#ffc4ec'], blend: 'screen', alpha: 0.6 }, w: 1, beat: true },
      { spec: { type: 'wash', colors: ['#eef0ff', '#d6dbff'], alpha: 0.22 }, w: 0.6, need: 'dark' },
      { spec: { type: 'chart-line', color: '#7f9dff', alpha: 0.45, inLen: 2.6 }, w: 0.45 },
    ],
    pick: 2,
    accents: ['neon-word', 'callout'],
    target: { bright: 0.6, sat: 0.24, warm: -0.02 },
    strong: ['slide-up', 'dip-white', 'wipe-left'],
    soft: ['cut', 'dissolve'],
    strongAt: 0.3,
    accent: 'neon-word',
  },
  minimal: {
    ambient: [{ spec: { type: 'silver-curves', alpha: 0.5 }, w: 1, need: 'calmEdges' }],
    pick: 1,
    accents: ['underline-word', 'callout'],
    target: { bright: 0.48, sat: 0.28, warm: 0.0 },
    strong: ['dissolve'],
    soft: ['cut'],
    strongAt: 0.4,
    accent: 'underline-word',
  },
  lightning: {
    ambient: [
      { spec: { type: 'streaks', colors: ['#9b6bff', '#f0e4ff'], blend: 'lighter' }, w: 1, beat: true },
      { spec: { type: 'ribbons', colors: ['#7b4dff', '#d08bff'], blend: 'screen', alpha: 0.8, width: 0.8 }, w: 0.8, beat: true },
      { spec: { type: 'light-sweep', colors: ['rgba(61,139,255,0.8)', 'rgba(255,95,200,0.8)'], alpha: 0.26, width: 0.14, blend: 'screen' }, w: 0.5 },
    ],
    pick: 2,
    accents: ['slam-word', 'callout'],
    target: { bright: 0.42, sat: 0.45, warm: -0.03 },
    strong: ['flash', 'zoom', 'spin'],
    soft: ['cut', 'flash'],
    strongAt: 0.22,
    accent: 'slam-word',
  },
};

const BASIC = new Set(['cut', 'fade', 'dissolve', 'dip-white']);

/**
 * @param A        analysis
 * @param plan     plan from planEdit (segments in output order)
 * @param style    style object
 * @param tier     2..4
 * @param opts     { keywords: [{word,t}], mediaId }
 */
export function direct(A, plan, style, tier, { keywords = [], mediaId = '' } = {}) {
  const R = DIRECTION[style.id];
  if (!R) return null;
  const rnd = seedFrom(`${mediaId}:${A.duration.toFixed(2)}:${style.id}`);
  const notes = [];
  const segs = plan.segments;
  const stats = segs.map((s) => statsBetween(A, s.in, s.out));

  /* ---------- adaptive grade per shot ---------- */
  const base = style.look?.color || {};
  let lifted = 0;
  let calmed = 0;
  const grades = stats.map((st) => {
    const g = { ...base };
    const dB = clamp((R.target.bright - st.bright) * 0.9, -0.28, 0.32);
    const dS = clamp((R.target.sat - st.sat) * 1.1, -0.3, 0.3);
    const dW = clamp((R.target.warm - st.warm) * 0.8, -0.15, 0.15);
    // dark footage is brightened, but never pushed into a washed-out look
    g.exposure = +clamp((g.exposure || 0) + dB, -0.3, 0.34).toFixed(3);
    g.saturation = +clamp((g.saturation || 0) + dS, -0.6, 0.6).toFixed(3);
    // the style's own warmth and the correction never stack past a natural range
    g.temperature = +clamp((g.temperature || 0) + dW, -0.32, 0.32).toFixed(3);
    if (dB > 0.06) lifted++;
    if (dS < -0.06) calmed++;
    return g;
  });
  if (lifted) notes.push(`Lifted exposure on ${lifted} dark shot${lifted > 1 ? 's' : ''}`);
  if (calmed) notes.push(`Held back colour on ${calmed} already-vivid shot${calmed > 1 ? 's' : ''}`);
  notes.push('Colour matched shot-by-shot to the style’s target look');

  /* ---------- transitions per cut ---------- */
  const can = (t) => BASIC.has(t) || canAI(tier, 'advTransitions');
  const onBeat = (t) => A.audio?.onsets?.some((o) => Math.abs(o - t) < 0.08);
  const trans = [null];
  let last = null;
  const counts = {};
  for (let i = 1; i < segs.length; i++) {
    const a = stats[i - 1];
    const b = stats[i];
    const diff = Math.abs(a.bright - b.bright) * 2 + Math.abs(a.sat - b.sat) * 1.5 + Math.abs(a.warm - b.warm) * 2 + Math.abs(a.motion - b.motion) * 0.5 + (segs[i].scene !== segs[i - 1].scene ? 0.25 : 0);
    let pool = (diff > R.strongAt || (style.id === 'lightning' && onBeat(segs[i].in)) ? R.strong : R.soft).filter(can);
    if (!pool.length) pool = ['dissolve'];
    // rotate: avoid repeating the previous move when there's a choice
    const options = pool.length > 1 ? pool.filter((p) => p !== last) : pool;
    const type = options[Math.floor(rnd() * options.length)];
    last = type;
    const segDur = (segs[i].out - segs[i].in) / segs[i].speed;
    const baseDur = style.motion?.transitionDur ?? 0.4;
    const duration = type === 'cut' ? 0 : +clamp(baseDur * clamp(segDur / 3, 0.6, 1.35), 0.12, Math.min(1, segDur * 0.4)).toFixed(2);
    trans.push(type === 'cut' ? null : { type, duration });
    counts[type] = (counts[type] || 0) + 1;
  }
  if (segs.length > 1) notes.push(`Transitions chosen per cut from shot contrast: ${Object.entries(counts).map(([k, v]) => `${v}× ${k.replace('-', ' ')}`).join(', ')}`);

  /* ---------- palette from the footage ---------- */
  const avg = [0, 1, 2].map((k) => stats.reduce((s, st) => s + st.rgb[k], 0) / stats.length);
  const mx = Math.max(...avg);
  const tint = avg.map((v) => Math.round(80 + (v / Math.max(mx, 1)) * 175));
  const warmFoot = avg[0] > avg[2] + 8;
  const palette = {
    footage: `rgb(${tint.join(',')})`,
    sweep: style.id === 'motion-grid' ? (warmFoot ? ['rgba(255,120,40,0.8)', 'rgba(255,205,140,0.9)'] : ['rgba(120,170,255,0.75)', 'rgba(255,190,150,0.85)']) : null,
    beam: style.id === 'cinematic-glass' ? `${Math.round(160 + tint[0] * 0.25)},${Math.round(190 + tint[1] * 0.15)},${Math.round(215 + tint[2] * 0.15)}` : null,
    wash: style.id === 'bright-glow' ? ['#eef0ff', warmFoot ? '#ffe3f1' : '#d6dbff'] : null,
  };
  if (palette.sweep) notes.push(`Light-sweep colour taken from the footage (${warmFoot ? 'warm amber' : 'cool blue'})`);

  /* ---------- placement & contrast ---------- */
  const first = stats[0];
  const bands = first.bands;
  const calmest = [0, 1, 2].reduce((b, k) => (bands[k].busy < bands[b].busy ? k : b), 1);
  const headBand = bands[1].busy > bands[calmest].busy * 1.5 ? calmest : 1;
  const headY = [0.27, 0.47, 0.66][headBand];
  if (headBand !== 1) notes.push(`Headline placed in the calm ${['top', 'middle', 'bottom'][headBand]} third (busy centre)`);
  const lowBand = stats.map((st) => st.bands[2]);
  const capLum = lowBand.reduce((s, b) => s + b.lum, 0) / lowBand.length;
  const capBusy = lowBand.reduce((s, b) => s + b.busy, 0) / lowBand.length;
  const capPlate = capLum > 0.6 || capBusy > 0.09;
  const headScrim = bands[headBand].lum > 0.6;
  if (capPlate) notes.push('Captions given a soft plate for contrast (bright / busy lower third)');
  if (headScrim) notes.push('Soft scrim behind the headline (bright background)');

  /* ---------- accents ---------- */
  const total = segs.reduce((a, s) => a + (s.out - s.in) / s.speed, 0);
  const titleEnd = Math.min(3.4, total * 0.4) + 0.3;
  const outroStart = plan.outro ? total - Math.min(2.6, total * 0.3) : total;
  let accents = keywords.filter((k) => k.t > titleEnd && k.t < outroStart - 0.8).map((k) => ({ t: k.t, word: k.word, kind: 'word' }));
  if (!accents.length) {
    // nobody talking: accent the strongest visual / audio peaks instead
    let acc = 0;
    const peaks = [];
    segs.forEach((s, i) => {
      const d = (s.out - s.in) / s.speed;
      peaks.push({ t: acc + Math.min(d * 0.3, 0.6), score: stats[i].motion * 0.6 + stats[i].loud * 0.4 });
      acc += d;
    });
    accents = peaks
      .filter((p) => p.t > titleEnd && p.t < outroStart - 0.8)
      .sort((a, b) => b.score - a.score)
      .slice(0, Math.max(1, Math.round(total / 8)))
      .sort((a, b) => a.t - b.t)
      .map((p) => ({ t: p.t, kind: 'peak' }));
  }
  // keep accents apart
  accents = accents.filter((a, i, arr) => i === 0 || a.t - arr[i - 1].t > 2.4).slice(0, Math.max(1, Math.round(total / 5)));
  if (accents.some((a) => a.kind === 'word')) notes.push(`Emphasis graphics on spoken key words: ${accents.filter((a) => a.word).map((a) => a.word).join(', ')}`);
  else if (accents.length) notes.push(`${accents.length} accent${accents.length > 1 ? 's' : ''} on visual / audio peaks`);

  /* ---------- variation ---------- */
  const variation = {
    gridCells: 6 + Math.floor(rnd() * 3),
    sweepAngle: (rnd() > 0.5 ? 1 : -1) * (18 + Math.round(rnd() * 14)),
    sweepPeriod: 3.4 + rnd() * 1.8,
    shardCount: 3 + Math.floor(rnd() * 3),
  };

  /* ---------- beats (output time) for music-synced graphics ---------- */
  const beats = [];
  if (A.audio?.onsets?.length) {
    let acc = 0;
    for (const s of segs) {
      for (const o of A.audio.onsets) if (o >= s.in && o < s.out) beats.push(+(acc + (o - s.in) / s.speed).toFixed(3));
      acc += (s.out - s.in) / s.speed;
    }
  }
  const strongBeats = beats.filter((b, i) => i === 0 || b - beats[i - 1] > 0.3);
  if (strongBeats.length > 3) notes.push(`Graphics pulse on ${strongBeats.length} beats of the soundtrack`);

  /* ---------- signature graphics: a different mix per video ---------- */
  const edges = stats.map((st) => st.bands);
  const calmBottom = edges.reduce((s, b) => s + b[2].busy, 0) / edges.length < 0.07;
  const calmEdges = edges.reduce((s, b) => s + (b[0].busy + b[2].busy) / 2, 0) / edges.length < 0.08;
  const dark = stats.reduce((s, st) => s + st.bright, 0) / stats.length < 0.4;
  const ok = (c) => !c.need || (c.need === 'calmBottom' && calmBottom) || (c.need === 'calmEdges' && calmEdges) || (c.need === 'dark' && dark);
  const pool = (R.ambient || []).filter(ok).map((c) => ({ ...c, key: c.w * (0.6 + rnd() * 0.8) * (c.beat && strongBeats.length > 3 ? 1.25 : 1) }));
  pool.sort((a, b) => b.key - a.key);
  const ambient = pool.slice(0, R.pick || 2).map((c) => ({ ...c.spec, ...(c.beat ? { beats: strongBeats } : {}) }));
  if (ambient.length) notes.push(`Signature graphics for this video: ${ambient.map((a) => a.type.replace('-', ' ')).join(' + ')}`);

  /* ---------- accent treatments vary through the edit ---------- */
  const kinds = R.accents || [];
  let k0 = Math.floor(rnd() * kinds.length);
  accents.forEach((a) => {
    a.treatment = a.word ? kinds[k0++ % kinds.length] : kinds[0];
    a.side = rnd() > 0.5 ? 1 : -1;
  });

  return { grades, trans, palette, headY, capPlate, headScrim, accents, variation, notes, ambient, beats: strongBeats };
}
