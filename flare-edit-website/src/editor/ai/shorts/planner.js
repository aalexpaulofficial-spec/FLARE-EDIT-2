/*
 * Edit planner: analysis + intent → a concrete edit (segments, styling, text, audio),
 * then applies it to the FLARE EDIT timeline as ordinary, fully editable clips.
 */
import { update, makeClip, ASPECTS, uid } from '../../store.js';
import { statsBetween, voicedRanges } from './analyze.js';
import { AI_CAPS, CAP_LABEL, canAI, AI_ENGINES } from './tiers.js';
import { layoutHeadline } from './styles.js';
import { captionWords, captionDefaults, rebuildCaptions } from './captions.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const sum = (arr, f) => arr.reduce((s, x) => s + f(x), 0);

const BASIC_TRANSITIONS = new Set(['cut', 'fade', 'dissolve', 'dip-white']);
const LUT_FALLBACK = { noir: 'bw', film: 'faded', bleach: 'faded', golden: 'vivid', 'teal-orange': 'vivid', cyber: 'vivid', aurora: 'vivid' };

function intersect(a, b) {
  const out = [];
  for (const x of a) for (const y of b) {
    const s = Math.max(x.start, y.start);
    const e = Math.min(x.end, y.end);
    if (e - s > 0.35) out.push({ start: s, end: e, scene: x.scene });
  }
  return out;
}

/** Quietest moment in [t0, t1] (for cutting long speech at a breath). */
function quietestPoint(A, t0, t1) {
  if (!A.audio) return (t0 + t1) / 2;
  const { win, rms } = A.audio;
  let best = (t0 + t1) / 2;
  let bv = Infinity;
  for (let i = Math.ceil(t0 / win); i < Math.floor(t1 / win); i++) {
    if (rms[i] < bv) {
      bv = rms[i];
      best = i * win;
    }
  }
  return best;
}

/**
 * @param A        analysis (analyze.js)
 * @param intent   parsed prompt
 * @param tier     2 PLUS · 3 PRO · 4 ULTRA (FLARE 1.0 tiers)
 * @param music    optional { media, analysis }
 */
export function planEdit(A, intent, tier, { music = null, sourceAspect = '16:9', style = null } = {}) {
  const can = (cap) => canAI(tier, cap);
  const locked = new Map();
  const want = (cap) => {
    if (can(cap)) return true;
    locked.set(cap, AI_CAPS[cap]);
    return false;
  };
  const summary = [];
  const D = A.duration;

  /* ---------- range & target ---------- */
  const lo = clamp(intent.trimStart || 0, 0, Math.max(0, D - 2));
  const hi = clamp(D - (intent.trimEnd || 0), Math.min(D, lo + 2), D);
  // Speech-aware editing only when real speech was transcribed (captions are on by default, music isn't speech).
  const speechMode = !!(A.audio && (A.transcript?.length || intent.mood === 'talk' || (intent.trimSilence && !A.transcript)));
  const pace = intent.pace || (intent.aspect === '9:16' ? 'fast' : 'medium');
  let L = { fast: 1.9, medium: 3.4, slow: 5.5 }[pace];
  // Sources are at most 60 s, so default to a tight short and never exceed the footage.
  let target = intent.fullLength ? hi - lo : intent.duration ?? Math.min({ fast: 18, medium: 25, slow: 35 }[pace], (hi - lo) * 0.7);
  target = clamp(target, Math.min(3, hi - lo), hi - lo);

  /* ---------- beat grid ---------- */
  let beat = null;
  if (intent.beatSync && want('beatSync')) {
    const src = music?.analysis || A.audio;
    if (src?.bpm) {
      beat = 60 / src.bpm;
      const k = Math.max(1, Math.round(L / beat));
      L = k * beat;
      summary.push(`Cut every ${k} beat${k > 1 ? 's' : ''} at ${src.bpm} BPM${music ? ' of your music' : ''}`);
    } else summary.push('No steady beat found — cuts follow loudness peaks instead');
  }

  /* ---------- candidate chunks ---------- */
  let ranges = A.scenes
    .map((s, i) => ({ start: Math.max(s.start, lo), end: Math.min(s.end, hi), scene: i }))
    .filter((r) => r.end - r.start > 0.4);
  if (intent.trimSilence && want('trimSilence') && A.audio) {
    const before = sum(ranges, (r) => r.end - r.start);
    ranges = intersect(ranges, voicedRanges(A));
    const removed = before - sum(ranges, (r) => r.end - r.start);
    if (removed > 0.5) summary.push(`Removed ${removed.toFixed(1)}s of silence and dead air`);
  }
  const chunks = [];
  for (const r of ranges) {
    if (speechMode) {
      // Keep sentences whole: split long speech only at its quietest breath.
      const maxLen = Math.max(L * 2, 6);
      let s = r.start;
      while (r.end - s > maxLen) {
        const cut = quietestPoint(A, s + maxLen * 0.6, s + maxLen);
        chunks.push({ start: s, end: cut, scene: r.scene });
        s = cut;
      }
      chunks.push({ start: s, end: r.end, scene: r.scene });
    } else {
      const n = Math.max(1, Math.round((r.end - r.start) / L));
      const len = (r.end - r.start) / n;
      for (let i = 0; i < n; i++) chunks.push({ start: r.start + i * len, end: r.start + (i + 1) * len, scene: r.scene });
    }
  }
  if (!chunks.length) chunks.push({ start: lo, end: hi, scene: 0 });

  /* ---------- scoring ---------- */
  const kws = intent.keywords.map((k) => k.toLowerCase());
  const useTopics = kws.length && want('topics') && A.transcript;
  if (kws.length && can('topics') && !A.transcript) summary.push('No speech found, so topic selection was skipped');
  const w = speechMode ? { m: 0.15, l: 0.3, v: 0.55 } : intent.mood === 'calm' ? { m: 0.15, l: 0.25, v: 0.1 } : { m: 0.5, l: 0.3, v: 0.2 };
  let topicHits = 0;
  for (const c of chunks) {
    const st = statsBetween(A, c.start, c.end);
    c.stats = st;
    let s = w.m * st.motion + w.l * st.loud + w.v * st.voiced + Math.min(0.15, st.sharp * 1.5);
    if (st.bright < 0.07) s -= 0.3; // nearly black
    if (intent.mood === 'calm') s += 0.25 * (1 - st.motion); // calm edits prefer steady shots
    if (useTopics) {
      const said = A.transcript.filter((x) => x.end > c.start && x.start < c.end).map((x) => x.text.toLowerCase()).join(' ');
      const hits = kws.filter((k) => said.includes(k)).length;
      c.topic = hits > 0;
      if (hits) topicHits++;
      s += hits * 1.5;
    }
    c.score = s;
  }
  if (useTopics) summary.push(topicHits ? `Found ${topicHits} moment${topicHits > 1 ? 's' : ''} about “${intent.keywords.join(', ')}”` : `“${intent.keywords.join(', ')}” wasn’t mentioned — picked the strongest moments instead`);

  /* ---------- selection ---------- */
  const total = sum(chunks, (c) => c.end - c.start);
  let picked;
  if (total <= target + 0.5) picked = [...chunks];
  else {
    picked = [];
    const pool = [...chunks];
    const perScene = new Map();
    let got = 0;
    while (got < target && pool.length) {
      let bi = 0;
      let bv = -Infinity;
      pool.forEach((c, i) => {
        const v = c.score - 0.12 * (perScene.get(c.scene) || 0) + (useTopics && c.topic ? 1 : 0);
        if (v > bv) {
          bv = v;
          bi = i;
        }
      });
      const [c] = pool.splice(bi, 1);
      picked.push(c);
      perScene.set(c.scene, (perScene.get(c.scene) || 0) + 1);
      got += c.end - c.start;
    }
    picked.sort((a, b) => a.start - b.start);
    summary.push(`Selected the ${picked.length} strongest moment${picked.length > 1 ? 's' : ''} from ${Math.round(hi - lo)}s of footage`);
  }

  // Join chunks that continue each other (no visible cut) unless we want punch-in jump cuts.
  const zoom = intent.zoom && want('zoom');
  let segs = [];
  for (const c of picked) {
    const last = segs[segs.length - 1];
    if (last && Math.abs(last.out - c.start) < 0.02 && !zoom && !beat) {
      last.out = c.end;
      last.score = Math.max(last.score, c.score);
    } else segs.push({ in: c.start, out: c.end, speed: 1, score: c.score, stats: c.stats, scene: c.scene });
  }

  /* ---------- exact length ---------- */
  const outLen = () => sum(segs, (s) => (s.out - s.in) / s.speed);
  let over = outLen() - target;
  for (let guard = 0; over > 0.05 && guard < 200; guard++) {
    const longest = segs.reduce((a, b) => (b.out - b.in > a.out - a.in ? b : a));
    if (longest.out - longest.in <= 0.9) break;
    const cut = Math.min(over, longest.out - longest.in - 0.9);
    longest.out -= cut;
    over -= cut;
  }

  /* ---------- beat snapping ---------- */
  if (beat && music) {
    segs.forEach((s) => {
      const k = Math.max(1, Math.round((s.out - s.in) / beat));
      s.out = Math.min(D, s.in + k * beat);
    });
  } else if (beat && A.audio?.onsets?.length) {
    const on = A.audio.onsets;
    const snap = (t) => on.reduce((b, x) => (Math.abs(x - t) < Math.abs(b - t) ? x : b), t);
    segs.forEach((s) => {
      const a = snap(s.in);
      const b = snap(s.out);
      if (Math.abs(a - s.in) < 0.2 && b - a > 0.6) s.in = a;
      if (Math.abs(b - s.out) < 0.2 && s.out - s.in > 0.6) s.out = b;
    });
  }

  /* ---------- hook ---------- */
  // never reorder someone's sentences: the hook only reshuffles non-speech footage
  if (intent.hook && want('hook') && segs.length > 2 && !A.transcript?.length) {
    const bi = segs.reduce((b, s, i) => (s.score > segs[b].score ? i : b), 0);
    if (bi > 0) {
      const [best] = segs.splice(bi, 1);
      segs.unshift(best);
      summary.push('Opened with the most gripping moment as a hook');
    }
  }

  /* ---------- speed ---------- */
  if (intent.speed && want('speedRamp')) {
    segs.forEach((s) => (s.speed = intent.speed));
    summary.push(`Playback at ${intent.speed}×`);
  }
  if (intent.speedRamp && want('speedRamp') && segs.length > 3) {
    const sorted = [...segs].sort((a, b) => a.score - b.score);
    const n = Math.max(1, Math.floor(segs.length * 0.3));
    sorted.slice(0, n).forEach((s) => s.out - s.in > 1.6 && (s.speed = 2));
    summary.push(`Speed-ramped ${n} quieter shot${n > 1 ? 's' : ''} to 2×`);
  }
  if (intent.slowmo && want('slowmo')) {
    const action = segs.reduce((b, s) => ((s.stats?.motion ?? 0) > (b.stats?.motion ?? 0) ? s : b), segs[0]);
    action.speed = 0.5;
    action.out = action.in + (action.out - action.in) / 2; // keep its length on the timeline
    action.slowmo = true;
    summary.push('Slow motion on the biggest action moment');
  }

  /* ---------- look ---------- */
  let lut = null;
  let filter = intent.filter;
  if (intent.look) {
    if (want('cinematicLook')) lut = intent.look;
    else filter ||= LUT_FALLBACK[intent.look] || 'vivid';
  }
  if (filter && !can('basicLook')) filter = null;
  const effects = intent.effects.filter(() => want('cinematicLook'));
  if (lut) summary.push(`Colour grade: ${lut.replace('-', ' & ')}`);
  if (filter) summary.push(`Look: ${filter}`);
  if (effects.length) summary.push(`Effects: ${effects.join(', ')}`);
  const enhance = intent.enhance && want('autoEnhance');
  if (enhance) summary.push('Auto-enhanced exposure, contrast & white balance per shot');

  /* ---------- transitions ---------- */
  let tr = intent.transition ?? (speechMode || pace === 'fast' ? 'cut' : 'dissolve');
  if (!BASIC_TRANSITIONS.has(tr) && !want('advTransitions')) tr = 'dissolve';
  if (tr !== 'cut') summary.push(`${tr.replace('-', ' ')} transitions between shots`);
  else summary.push(speechMode ? 'Tight jump cuts between sentences' : 'Hard cuts for energy');

  /* ---------- zoom ---------- */
  if (zoom) summary.push(pace === 'slow' ? 'Slow Ken-Burns push-ins' : 'Punch-in zooms on alternate shots');

  /* ---------- format ---------- */
  const aspect = intent.aspect && want('aspect') ? intent.aspect : sourceAspect;
  const tracking = aspect !== sourceAspect && intent.tracking !== false && can('tracking');
  if (intent.tracking && !can('tracking')) want('tracking');
  if (aspect !== sourceAspect) summary.push(`Reframed to ${aspect}${tracking ? ' with subject tracking' : ' (centre crop)'}`);

  /* ---------- audio ---------- */
  let gain = 1;
  if (intent.normalize && want('normalize') && A.audio) {
    const { win, rms } = A.audio;
    let s2 = 0;
    let n = 0;
    segs.forEach((s) => {
      for (let i = Math.floor(s.in / win); i < Math.ceil(s.out / win) && i < rms.length; i++) {
        s2 += rms[i] * rms[i];
        n++;
      }
    });
    const r = Math.sqrt(s2 / Math.max(1, n));
    gain = r > 0 ? clamp(0.1 / r, 0.6, 3) : 1;
    summary.push(`Loudness normalised (${gain >= 1 ? '+' : ''}${(20 * Math.log10(gain)).toFixed(1)} dB)`);
  }
  const muted = intent.muteOriginal;
  if (muted) summary.push('Original audio muted');
  const speechy = !muted && A.audio && sum(segs, (s) => (s.stats?.voiced ?? 0)) / segs.length > 0.35;

  /* ---------- captions ---------- */
  let captions = [];
  if (intent.captions && want('captions')) {
    if (A.transcript?.length) captions = 'pending';
    else summary.push('No speech detected, so no captions were added');
  }

  if (style) summary.unshift(`Style: ${style.name} — ${style.blurb.toLowerCase()}`);
  return {
    tier,
    engine: AI_ENGINES[tier],
    style,
    aspect,
    tracking,
    segments: segs,
    transition: tr,
    lut,
    filter,
    effects,
    enhance,
    zoom: zoom ? (pace === 'slow' ? 'kenburns' : 'punch') : null,
    pace,
    gain,
    muted,
    speechy,
    audioFades: can('audioFades'),
    captions,
    captionStyle: intent.captionStyle,
    handle: intent.handle || null,
    title: intent.title && want('title') ? intent.title : null,
    outro: intent.outro && want('outro') ? intent.outro : null,
    mood: intent.mood,
    musicLevel: intent.musicLevel,
    summary,
    locked: [...locked].map(([cap, t]) => ({ cap, label: CAP_LABEL[cap], tier: t, engine: AI_ENGINES[t] })),
    duration: outLen(),
  };
}

/* ------------------------------------------------------------------ */
/* Apply the plan to the timeline                                      */
/* ------------------------------------------------------------------ */
const enhanceColor = (st) => ({
  exposure: +clamp((0.46 - st.bright) * 1.1, -0.5, 0.5).toFixed(2),
  contrast: +clamp(0.08 + (0.18 - st.sharp) * 0.6, -0.2, 0.35).toFixed(2),
  saturation: +clamp((0.3 - st.sat) * 1.2, -0.25, 0.45).toFixed(2),
  temperature: +clamp(-st.warm * 0.8, -0.35, 0.35).toFixed(2),
  tint: 0,
  hue: 0,
  vignette: 0,
});

function textStyle(kind, aspect, mood, style) {
  const [aw, ah] = ASPECTS[aspect] || ASPECTS['16:9'];
  const k = aw / ah < 1 ? 0.62 : aw / ah === 1 ? 0.8 : 1; // text sizes are relative to height
  const base = { align: 'center', x: 0.5, italic: false, letter: 0, shadow: true, bg: null, color: '#ffffff' };
  if (kind === 'title') {
    if (mood === 'cinematic' || mood === 'dramatic' || mood === 'calm') return { ...base, font: 'Inter', weight: 300, size: 104 * k, letter: 14, y: 0.5, animation: 'fade' };
    return { ...base, font: 'Sora', weight: 700, size: 128 * k, y: 0.42, animation: 'pop' };
  }
  if (kind === 'outro') return { ...base, font: 'Sora', weight: 700, size: 92 * k, y: 0.5, animation: 'rise', bg: 'rgba(123,77,255,0.55)' };
  // captions
  if (style === 'minimal') return { ...base, font: 'Inter', weight: 600, size: 46 * (k < 1 ? 0.95 : 1), y: aw / ah < 1 ? 0.8 : 0.88, bg: 'rgba(5,6,26,0.62)', animation: 'none' };
  return { ...base, font: 'Sora', weight: 700, size: 74 * (k < 1 ? 0.9 : 1), y: aw / ah < 1 ? 0.72 : 0.8, color: '#ffffff', animation: 'pop' };
}

/**
 * Shrink a text style until its widest line fits inside the frame.
 * Text sizes are in 1080-high units, so the frame is `frameW` units wide.
 */
let measureCtx;
function fitText(content, style, frameW) {
  measureCtx ||= document.createElement('canvas').getContext('2d');
  const ctx = measureCtx;
  const pad = style.bg ? style.size * 0.6 : 0;
  const maxW = frameW * 0.88 - pad;
  ctx.font = `${style.italic ? 'italic ' : ''}${style.weight} ${style.size}px "${style.font}", Inter, sans-serif`;
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${style.letter || 0}px`;
  const widest = Math.max(...content.split('\n').map((ln) => ctx.measureText(ln).width + ('letterSpacing' in ctx ? 0 : ln.length * (style.letter || 0))));
  if (widest <= maxW) return style;
  const k = maxW / widest;
  return { ...style, size: Math.round(style.size * k * 10) / 10, letter: Math.round((style.letter || 0) * k * 10) / 10 };
}

function textWidth(content, style) {
  measureCtx ||= document.createElement('canvas').getContext('2d');
  measureCtx.font = `${style.italic ? 'italic ' : ''}${style.weight} ${style.size}px "${style.font}", Inter, sans-serif`;
  if ('letterSpacing' in measureCtx) measureCtx.letterSpacing = `${style.letter || 0}px`;
  return Math.max(...content.split('\n').map((ln) => measureCtx.measureText(ln).width));
}

// Callout card colours per style
const CALLOUT = {
  'motion-grid': { accent: '#ff8a2a', cardA: 'rgba(30,14,4,0.82)', cardB: 'rgba(70,28,6,0.82)', font: 'Sora' },
  'cinematic-glass': { accent: '#7fe3ea', cardA: 'rgba(8,30,34,0.7)', cardB: 'rgba(20,60,66,0.7)', font: 'Sora' },
  'bright-glow': { accent: '#3aa0ff', cardA: 'rgba(255,255,255,0.9)', cardB: 'rgba(226,232,255,0.9)', textColor: '#16163a', color: '#3a5bff', font: 'Sora' },
  minimal: { accent: '#ffffff', cardA: 'rgba(0,0,0,0.6)', cardB: 'rgba(30,30,34,0.6)', font: 'Inter' },
  lightning: { accent: '#9b6bff', cardA: 'rgba(24,10,50,0.85)', cardB: 'rgba(60,20,110,0.85)', font: 'Sora' },
  default: { accent: '#7b4dff' },
};

const MG_NAMES = {
  'grid-build': 'Motion Grid',
  'light-sweep': 'Light Sweep',
  'node-arc': 'Node Arc',
  rings: 'Pulse Rings',
  'glass-card': 'Glass Card',
  shards: 'Floating Shards',
  'chart-line': 'Chart Line',
  bolts: 'Lightning Strikes',
  speedlines: 'Speed Lines',
  underline: 'Underline',
  beam: 'Light Beam',
  wash: 'Colour Wash',
  ribbons: 'Light Ribbons',
  'perspective-grid': '3D Grid',
  'glass-panes': 'Glass Panes',
  fluid: 'Fluid Waves',
  'silver-curves': 'Silver Curves',
  streaks: 'Light Streaks',
  callout: 'Callout',
  scrim: 'Scrim',
};

/** Source-time transcript → output-time caption pieces (split into short readable groups). */
export function buildCaptions(transcript, segs, style, raw = false) {
  const groupSize = style === 'minimal' ? 7 : 3;
  const out = [];
  let t0 = 0;
  for (const s of segs) {
    const segDur = (s.out - s.in) / s.speed;
    for (const ch of transcript) {
      if (ch.end <= s.in || ch.start >= s.out) continue;
      const words = ch.text.split(/\s+/).filter(Boolean);
      const groups = [];
      for (let i = 0; i < words.length; i += groupSize) groups.push(words.slice(i, i + groupSize).join(' '));
      const per = (ch.end - ch.start) / Math.max(1, groups.length);
      groups.forEach((g, gi) => {
        const a = Math.max(s.in, ch.start + gi * per);
        const b = Math.min(s.out, ch.start + (gi + 1) * per);
        if (b - a < 0.15) return;
        out.push({ start: t0 + (a - s.in) / s.speed, end: t0 + (b - s.in) / s.speed, text: raw || style === 'minimal' ? g : g.toUpperCase() });
      });
    }
    t0 += segDur;
  }
  // No overlaps on the caption track
  out.sort((a, b) => a.start - b.start);
  for (let i = 1; i < out.length; i++) if (out[i].start < out[i - 1].end) out[i - 1].end = out[i].start;
  return out.filter((c) => c.end - c.start > 0.12);
}

export function applyPlan(plan, media, { analysis, music = null, projectName } = {}) {
  let made = { clips: 0, captions: 0 };
  update((d) => {
    d.name = projectName || `FLARE 1.0 - ${media.name.replace(/\.[^.]+$/, '')}`;
    d.aspect = plan.aspect;
    d.clips = [];
    d.markers = [];
    d.tracks = [
      { id: 'v1', kind: 'video', name: 'V1', muted: false, hidden: false, locked: false },
      { id: 'a1', kind: 'audio', name: 'A1', muted: false, hidden: false, locked: false, volume: 1 },
    ];
    let t = 0;
    const N = plan.segments.length;
    plan.segments.forEach((s, i) => {
      const dur = (s.out - s.in) / s.speed;
      const effects = [];
      const look = plan.style?.look || {};
      (look.effects || []).forEach(([type, amount]) => effects.push({ id: `fx_${i}_s_${type}`, type, amount }));
      if (plan.filter) effects.push({ id: `fx_${i}_f`, type: plan.filter, amount: plan.filter === 'faded' ? 0.8 : 0.7 });
      plan.effects.filter((e) => !effects.some((x) => x.type === e)).forEach((e) => effects.push({ id: `fx_${i}_${e}`, type: e, amount: e === 'grain' ? 0.5 : 0.75 }));
      const keyframes = {};
      if (plan.zoom === 'kenburns' || plan.style?.reel?.kenburns) keyframes.scale = [{ t: 0, v: 1.02 }, { t: dur, v: 1.1 }];
      else if (plan.zoom === 'punch' && i % 2 === 1) keyframes.scale = [{ t: 0, v: 1.14 }, { t: dur, v: 1.18 }];
      // The style sets how long its transitions breathe (0 = hard cuts).
      const styleTr = plan.style?.motion?.transitionDur;
      const trDur = plan.transition === 'cut' || styleTr === 0 ? 0 : Math.min(styleTr ?? (plan.pace === 'fast' ? 0.3 : 0.6), dur * 0.35);
      const clip = makeClip('video', {
        fit: 'cover', // FLARE 1.0 reframes to the output aspect (centre crop / subject tracking)
        trackId: 'v1',
        mediaId: media.id,
        name: s.slowmo ? `${media.name} · slow-mo` : media.name,
        start: +t.toFixed(4),
        in: +s.in.toFixed(4),
        out: +s.out.toFixed(4),
        speed: s.speed,
        volume: plan.muted || s.slowmo ? 0 : plan.gain,
        fadeIn: plan.audioFades && i === 0 ? 0.3 : 0,
        fadeOut: plan.audioFades && i === N - 1 ? 0.8 : 0,
        effects,
        lut: plan.lut || look.lut || null,
        keyframes,
        transitionIn: i === 0 ? { type: 'fade', duration: Math.min(0.4, dur * 0.3) } : plan.direction ? plan.direction.trans[i] : trDur ? { type: plan.transition, duration: +trDur.toFixed(2) } : null,
        ai: plan.style?.reel?.cutout
          ? { bg: 'gradient', bgColors: plan.style.reel.cutout, bgColor: '#ffffff', reframe: !!plan.tracking }
          : { bg: null, bgColor: '#00C853', reframe: !!plan.tracking },
      });
      // Style grade, plus per-shot auto-enhance on top (ULTRA).
      const base = { ...clip.color, ...(plan.direction?.grades[i] || look.color || {}) };
      if (plan.enhance && s.stats && !plan.direction) {
        const en = enhanceColor(s.stats);
        for (const k of Object.keys(en)) base[k] = +clamp((base[k] || 0) + en[k], -0.8, 0.8).toFixed(2);
      }
      clip.color = base;
      d.clips.push(clip);
      t += dur;
    });
    const total = t;
    made.clips = N;

    /* -------------------------------------------------------------
     * Layers above the footage, top → bottom:
     *   captions · titles · motion graphics · footage (V1)
     * Each group gets its own auto tracks, so overlapping layers stack
     * predictably and stay fully editable in the timeline.
     * ------------------------------------------------------------- */
    const [aw, ah] = ASPECTS[plan.aspect] || ASPECTS['16:9'];
    const frameW = (aw / ah) * 1080;
    const style = plan.style;
    const motion = style?.motion || {};
    const groups = { cap: [], txt: [], mg: [] };
    const endOf = (c) => c.start + (c.out - c.in) / (c.speed || 1);
    const free = (tr, start, dur) => !d.clips.some((c) => c.trackId === tr.id && start < endOf(c) - 1e-6 && start + dur > c.start + 1e-6);
    const trackIn = (group, start, dur) => {
      let tr = groups[group].find((x) => free(x, start, dur));
      if (!tr) {
        tr = { id: uid('v'), kind: 'video', name: 'V', muted: false, hidden: false, locked: false, auto: true };
        groups[group].push(tr);
      }
      return tr;
    };
    const addText = (name, start, dur, text, rawStyle, group = 'txt') => {
      if (dur <= 0.05) return rawStyle;
      const st = fitText(text, rawStyle, frameW);
      d.clips.push(makeClip('text', { trackId: trackIn(group, start, dur).id, name, start: +start.toFixed(4), in: 0, out: +dur.toFixed(4), text: { content: text, ...st } }));
      return st;
    };
    made.motion = 0;
    const D = plan.direction;
    const tune = (spec) => {
      if (!D) return spec;
      const x = { ...spec };
      if (x.type === 'light-sweep') {
        if (D.palette.sweep) x.colors = D.palette.sweep;
        x.angle = D.variation.sweepAngle;
        x.period = D.variation.sweepPeriod;
      }
      if (x.type === 'beam' && D.palette.beam) x.color = D.palette.beam;
      if (x.type === 'wash' && D.palette.wash) x.colors = D.palette.wash;
      if (x.type === 'grid-build') x.cells = D.variation.gridCells;
      if (x.type === 'shards') x.count = D.variation.shardCount;
      if (['ribbons', 'perspective-grid', 'fluid', 'streaks'].includes(x.type) && !x.beats) x.beats = D.beats;
      return x;
    };
    const addMotion = (spec0, start, dur, anchors) => {
      const spec = tune(spec0);
      if (dur <= 0.05 || (spec.needsTitle && !anchors.hasTitle)) return;
      const { blend, anchor, needsTitle, ...mg } = spec;
      const a = anchor ? anchors[anchor] : null;
      if (typeof a === 'number') mg.y = +a.toFixed(4);
      else if (a && typeof a === 'object') Object.assign(mg, a);
      d.clips.push(makeClip('mograph', { trackId: trackIn('mg', start, dur).id, name: MG_NAMES[mg.type] || mg.type, start: +start.toFixed(4), in: 0, out: +dur.toFixed(4), mg, blend: blend || 'source-over' }));
      made.motion++;
    };

    // Ambient motion runs under the whole edit (light sweeps, washes, beams…).
    (D?.ambient || motion.ambient || []).forEach((spec) => addMotion(spec, 0, total, { center: 0.5 }));
    // Cut accents: lightning strikes on every cut (and the very first frame).
    if (motion.cuts) {
      const times = [0.04];
      let acc = 0;
      plan.segments.forEach((s, i) => {
        acc += (s.out - s.in) / s.speed;
        if (i < plan.segments.length - 1) times.push(+acc.toFixed(3));
      });
      addMotion({ ...motion.cuts, times }, 0, total, { center: 0.5 });
    }

    // Intro headline + its motion graphics.
    const td = Math.min(3.4, total * 0.4);
    const capZone = plan.captions === 'pending' && analysis?.transcript?.length ? captionDefaults(style, plan.aspect).y : 1.2;
    if (plan.title && style) {
      const [head, sub] = plan.title.split('|').map((x) => x.trim());
      const lay = layoutHeadline(style, { head, sub: sub || null });
      const big = fitText(lay.big, { align: 'center', x: 0.5, bg: null, italic: false, ...style.head }, frameW);
      const small = lay.small ? fitText(lay.small, { align: 'center', x: 0.5, bg: null, italic: false, ...style.sub }, frameW) : null;
      // Text sizes are in 1080-high units → fractions of the frame height.
      const bigH = big.size / 1080;
      const smallH = small ? small.size / 1080 : 0;
      const gap = 0.012;
      const headShift = D ? D.headY - 0.47 : 0;
      const yBig = (small ? (lay.smallFirst ? 0.48 + smallH / 2 : 0.46 - smallH / 2) : 0.47) + headShift;
      const ySmall = small ? (lay.smallFirst ? yBig - bigH * 0.55 - smallH * 0.55 - gap : yBig + bigH * 0.55 + smallH * 0.6 + gap) : yBig;
      const top = Math.min(yBig - bigH / 2, ySmall - smallH / 2);
      const bottom = Math.max(yBig + bigH / 2, ySmall + smallH / 2);
      const wFrac = Math.max(textWidth(lay.big, big), small ? textWidth(lay.small, small) : 0) / frameW;
      const anchors = {
        hasTitle: true,
        head: yBig,
        center: 0.5,
        under: yBig + bigH * 0.62,
        // graphics under the headline stay clear of the caption line
        below: Math.min(0.9, bottom + 0.14, capZone - 0.11),
        block: { y: (top + bottom) / 2, w: Math.min(0.94, wFrac + 0.14), h: Math.min(0.6, bottom - top + 0.09) },
      };
      if (D?.headScrim) addMotion({ type: 'scrim', anchor: 'block' }, 0, Math.min(total, td + 0.25), anchors);
      (motion.title || []).forEach((spec) => addMotion(spec, 0, Math.min(total, td + 0.25), anchors));
      addText('AI Title', 0, td, lay.big, { ...big, y: +yBig.toFixed(4) });
      if (small) {
        const lag = Math.min(0.2, td / 6);
        addText('AI Subtitle', lag, td - lag, lay.small, { ...small, y: +ySmall.toFixed(4) });
      }
    } else if (plan.title) {
      addText('AI Title', 0, td, plan.title, textStyle('title', plan.aspect, plan.mood));
    } else if (style) {
      // No headline: still open with the style's motion (title-only graphics are skipped).
      (motion.title || []).forEach((spec) => addMotion(spec, 0, Math.min(total, td), { hasTitle: false, head: 0.5, center: 0.5, under: 0.56, below: 0.66, block: { y: 0.5 } }));
    }

    // Captions: word-synchronised, stored in the project (editable later without re-transcribing).
    let captionData = null;
    if (plan.captions === 'pending' && analysis?.transcript) {
      // Every spoken word is captioned (captions sit low; titles and end cards sit higher).
      const words = captionWords(analysis.transcript, plan.segments);
      const settings = captionDefaults(style, plan.aspect);
      if (D?.capPlate && !settings.bg) settings.bg = 'rgba(8,8,16,0.5)';
      if (D && D.headY > 0.6) settings.y = aw / ah < 1 ? 0.86 : 0.9; // headline took the lower third
      const scores = {};
      plan.wordScores?.forEach((v, k) => (scores[k] = +v.toFixed(3)));
      captionData = { words, settings, scores, trackId: null, enabled: true, edits: null };
    }

    // Accents: the director's emphasis moments, voiced in each style's own language.
    if (D && style) {
      const ay = aw / ah < 1 ? 0.3 : 0.26;
      const fsW = (txt, st) => fitText(txt, { align: 'center', x: 0.5, bg: null, italic: false, ...st }, frameW * 0.9);
      D.accents.forEach((a) => {
        const t0 = Math.max(0, a.t - 0.08);
        const dd = Math.min(1.6, total - t0);
        if (dd < 0.4) return;
        const word = a.word ? a.word.replace(/[.,!?;:]+$/, '') : null;
        const hs = style.head;
        if (a.treatment === 'callout' && word) {
          // Dynamic callout: marker on the subject → leader line → label card, in the style's colours.
          const cs = CALLOUT[style.id] || CALLOUT.default;
          addMotion({ type: 'callout', label: word, x: 0.5 + a.side * 0.06, y: 0.48, side: a.side, dx: aw / ah < 1 ? 0.2 : 0.18, dy: 0.14, ...cs, size: aw / ah < 1 ? 0.05 : 0.04 }, t0, Math.min(1.9, total - t0), {});
        } else switch (style.id) {
          case 'motion-grid':
            addMotion({ type: 'grid-build', y: ay, band: 0.13, inLen: 0.5 }, t0, dd, {});
            if (word) addText('AI Accent', t0, dd, word, { ...fsW(word, { ...hs, size: hs.size * 0.6 }), y: ay, motion: 'rise-blur', shimmer: true });
            break;
          case 'cinematic-glass':
            if (word) {
              const st = fsW(word, { ...hs, size: hs.size * 0.5 });
              addMotion({ type: 'glass-card', y: ay, w: Math.min(0.9, textWidth(word, st) / frameW + 0.16), h: (st.size / 1080) * 1.9 }, t0, dd + 0.1, {});
              addText('AI Accent', t0 + 0.12, dd - 0.12, word, { ...st, y: ay, motion: 'mask-up' });
            } else addMotion({ type: 'rings', y: 0.5, color: '200,225,255', max: 0.45 }, t0, dd, {});
            break;
          case 'bright-glow':
            addMotion({ type: 'rings', y: ay, color: '110,140,255', max: 0.3 }, t0, dd, {});
            if (word) addText('AI Accent', t0, dd, word, { ...fsW(word, { ...hs, size: hs.size * 0.55 }), y: ay, motion: 'neon' });
            break;
          case 'minimal':
            if (word) {
              const st = fsW(word, { ...hs, size: hs.size * 0.55 });
              addText('AI Accent', t0, dd, word, { ...st, y: ay, motion: 'words-focus' });
              addMotion({ type: 'underline', y: ay + (st.size / 1080) * 0.62, w: 0.16, delay: 0.25, colors: ['rgba(255,255,255,0.2)', '#ffffff', 'rgba(255,255,255,0.2)'] }, t0, dd, {});
            }
            break;
          case 'lightning':
            addMotion({ type: 'bolts', times: [0.03] }, t0, Math.min(0.5, dd), {});
            addMotion({ type: 'speedlines', y: ay, inLen: 0.5, blend: 'lighter' }, t0, Math.min(1, dd), {});
            if (word) addText('AI Accent', t0, dd, word.toUpperCase(), { ...fsW(word.toUpperCase(), { ...hs, size: hs.size * 0.55 }), y: ay, motion: 'slam', shimmer: true });
            break;
          default:
        }
        // Punch-in on the accent (PRO+), except the restrained Minimal style.
        if (style.id !== 'minimal' && plan.tier >= 3) {
          const c = d.clips.find((x) => x.kind === 'video' && a.t >= x.start && a.t < endOf(x));
          if (c) {
            const cd = endOf(c) - c.start;
            const lt = a.t - c.start;
            c.keyframes = { ...c.keyframes, scale: [{ t: 0, v: 1 }, { t: Math.max(0, lt - 0.001), v: 1 }, { t: Math.min(cd, lt + 0.22), v: 1.08 }, { t: Math.min(cd, lt + 1.4), v: 1.08 }, { t: Math.min(cd, lt + 1.7), v: 1 }] };
          }
        }
      });
    }

    // Keyword graphics timed to the moment each keyword is spoken.
    const moments = plan.keywordMoments || [];
    if (style?.reel?.keywords === 'bubbles') {
      moments.forEach((m, i) => {
        const side = i % 2 ? 0.7 : 0.3;
        const d = Math.min(2.4, total - m.t);
        addMotion({ type: 'bubble', label: m.word, x: side, y: aw / ah < 1 ? 0.3 : 0.26, r: aw / ah < 1 ? 0.17 : 0.11, rim: style.reel.rim }, Math.max(0, m.t - 0.15), d, {});
      });
    } else if (style?.reel?.keywords === 'pills' && moments.length) {
      // Groups of up to three keywords share a row of pills that pop in as they're spoken.
      // Keywords spoken within ~4 s of each other share a row (max 3); others get their own.
      const groupsK = [];
      for (const m of moments) {
        const g = groupsK[groupsK.length - 1];
        if (g && g.length < 3 && m.t - g[0].t < 4) g.push(m);
        else groupsK.push([m]);
      }
      for (const g of groupsK) {
        const t0 = Math.max(0, g[0].t - 0.1);
        const end = Math.min(total, g[g.length - 1].t + 2.2);
        addMotion({ type: 'pills', labels: g.map((m) => m.word), delays: g.map((m) => +(m.t - t0).toFixed(3)), y: 0.17 }, t0, end - t0, {});
      }
    }
    if (style?.reel?.punchOnKeywords && moments.length) {
      // Jump-cut punch-in on every keyword (snap to 115 %, hold, snap back).
      for (const m of moments) {
        const c = d.clips.find((x) => x.kind === 'video' && m.t >= x.start && m.t < endOf(x));
        if (!c) continue;
        const cd = endOf(c) - c.start;
        const lt = m.t - c.start;
        const hold = Math.min(cd, lt + 1.6);
        c.keyframes = { ...c.keyframes, scale: [{ t: 0, v: 1 }, { t: Math.max(0, lt - 0.001), v: 1 }, { t: lt, v: 1.15 }, { t: Math.max(lt, hold - 0.001), v: 1.15 }, { t: hold, v: 1 }] };
      }
    }
    if (plan.handle) {
      addText('Handle', 0, total, plan.handle, { align: 'center', x: 0.5, y: 0.93, font: 'Inter', weight: 500, size: 30, color: 'rgba(255,255,255,0.72)', shadow: true, bg: null, letter: 1, italic: false, animation: 'none' }, 'cap');
    }

    // End card + its motion.
    if (plan.outro) {
      const od = Math.min(2.6, total * 0.3);
      if (style) {
        const os = fitText(plan.outro, { align: 'center', x: 0.5, y: 0.5, bg: null, italic: false, ...style.head, size: style.head.size * 0.6 }, frameW);
        (motion.outro || []).forEach((spec) => addMotion(spec, total - od, od, { hasTitle: true, head: 0.5, center: 0.5, under: 0.5 + (os.size / 1080) * 0.62, below: 0.64, block: { y: 0.5 } }));
        const q = plan.outro.match(/[“"]([^”"]+)[”"]/);
        addText('AI End Card', total - od, od, plan.outro, { ...os, emphasis: q ? [q[0], `“${q[1]}”`, `"${q[1]}"`] : [], emphasisColor: os.emphasisColor || style.caption?.emphasisColor || '#ffe27a' });
      } else addText('AI End Card', total - od, od, plan.outro, textStyle('outro', plan.aspect, plan.mood));
    }

    // Stack: captions on top, then titles, then motion graphics (later layers higher).
    const v1 = d.tracks.find((x) => x.id === 'v1');
    const a1 = d.tracks.find((x) => x.id === 'a1');
    d.tracks = [...groups.cap.reverse(), ...groups.txt.reverse(), ...groups.mg.reverse(), v1, a1];
    d.captions = captionData;
    if (captionData) made.captions = rebuildCaptions(d);

    // Background music, looped to the length of the edit.
    if (music?.media) {
      const md = music.media.duration || 0;
      const vol = plan.musicLevel === 'low' ? 0.25 : plan.musicLevel === 'high' ? 0.95 : plan.speechy ? 0.22 : 0.85;
      let s = 0;
      while (md > 0.5 && s < total - 0.05) {
        const len = Math.min(md, total - s);
        d.clips.push(
          makeClip('audio', {
            trackId: 'a1',
            mediaId: music.media.id,
            name: music.media.name,
            start: +s.toFixed(4),
            in: 0,
            out: +len.toFixed(4),
            volume: vol,
            fadeIn: s === 0 ? 0.5 : 0,
            fadeOut: s + len >= total - 0.05 ? Math.min(1.5, len / 2) : 0,
          }),
        );
        s += len;
      }
    }
  });
  return made;
}
