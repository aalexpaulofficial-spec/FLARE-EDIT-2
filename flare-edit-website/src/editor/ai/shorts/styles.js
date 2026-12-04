/*
 * FLARE 1.0 editing styles — reference-inspired short-form looks.
 * Each style bundles pacing, transitions, grade, overlays and a typography system.
 * The user's prompt is applied on top of the chosen style (the prompt always wins).
 */

const CAPTION = { font: 'Sora', weight: 800, size: 70, color: '#ffffff', align: 'center', x: 0.5, shadow: true, bg: null, letter: 0, italic: false, animation: 'pop' };

export const STYLES = [
  {
    id: 'motion-grid',
    name: 'Motion Grid',
    tier: 2,
    blurb: 'Glowing light ribbons, 3D grid, gradient kinetic type',
    semantic: 'bold motion graphics promo reel, big gradient headline text over a grid, advert, product launch, announcement, business, marketing, brand',
    preview: { bg: 'radial-gradient(120% 80% at 70% 30%, #ff6a1a 0%, #5a1d08 38%, #120806 70%)', head: 'Global', sub: 'Pool Bonus', grad: ['#f5f0ff', '#ffc39a', '#ffe27a'], grid: true },
    intent: { captions: true, pace: 'fast', transition: 'dissolve' },
    pro: { transition: 'zoom', zoom: true },
    look: { color: { contrast: 0.16, saturation: 0.12, temperature: 0.28, exposure: -0.04 }, effects: [['glow', 0.35], ['vignette', 0.55]] },
    layout: 'split', // 1 word: big · 2 words: small above big · 3+: big then small
    head: { font: 'Sora', weight: 800, size: 168, gradient: ['#f5f0ff', '#ffc39a', '#ffe27a'], color: '#ffffff', shadow: true, letter: -2, animation: 'focus', motion: 'rise-blur', shimmer: true },
    sub: { font: 'Inter', weight: 500, size: 56, color: '#ffffff', shadow: true, letter: 0, animation: 'fade', motion: 'tracking' },
    caption: { ...CAPTION, gradient: ['#ffffff', '#ffd9b0'], motion: 'words-focus' },
    motion: {
      transitionDur: 0.35,
      title: [
        { type: 'grid-build', anchor: 'head', band: 0.3 },
        { type: 'node-arc', anchor: 'below', delay: 0.35 },
      ],
      ambient: [{ type: 'light-sweep', colors: ['rgba(255,106,26,0.7)', 'rgba(255,196,120,0.85)'], alpha: 0.32, width: 0.16, period: 4.2, blend: 'screen' }],
      outro: [{ type: 'grid-build', anchor: 'center', band: 0.22 }],
    },
  },
  {
    id: 'cinematic-glass',
    name: 'Cinematic Glass',
    tier: 2,
    blurb: 'Floating glass panes, teal mood, mask-reveal type',
    semantic: 'dark cinematic moody teal film, elegant luxury premium, mysterious atmosphere, serif typography, storytelling, trailer',
    preview: { bg: 'radial-gradient(90% 70% at 50% 35%, #2c4652 0%, #101c22 55%, #060a0d 100%)', head: 'Comment', sub: '“font”', grad: ['#ffffff', '#b9d2e2'], serif: true },
    intent: { captions: true, pace: 'slow', transition: 'dissolve', mood: 'cinematic' },
    pro: { look: 'film' },
    look: { color: { contrast: 0.22, saturation: -0.28, temperature: -0.32, exposure: -0.08 }, effects: [['vignette', 0.95], ['grain', 0.35], ['glow', 0.22]] },
    layout: 'serif',
    head: { font: 'Sora', weight: 800, size: 132, gradient: ['#ffffff', '#b9d2e2'], color: '#ffffff', shadow: true, letter: -3, animation: 'focus', motion: 'mask-up', shimmer: true },
    sub: { font: 'Instrument Serif', weight: 400, size: 118, italic: true, color: '#dfe9f0', shadow: true, letter: 0, animation: 'fade', motion: 'word-blur' },
    caption: { ...CAPTION, font: 'Inter', weight: 700, size: 58, color: '#e9f2f7', animation: 'fade', motion: 'word-blur' },
    motion: {
      transitionDur: 0.85,
      title: [
        { type: 'rings', anchor: 'block', color: '200,225,255', max: 0.5 },
        { type: 'glass-card', anchor: 'block', needsTitle: true },
      ],
      ambient: [
        { type: 'beam', blend: 'screen' },
        { type: 'shards', count: 4 },
      ],
      outro: [{ type: 'glass-card', anchor: 'center', w: 0.66, h: 0.18 }],
    },
  },
  {
    id: 'bright-glow',
    name: 'Bright Glow',
    tier: 2,
    blurb: 'Pastel fluid waves, neon type, tracking highlights',
    semantic: 'bright clean airy light positive, glowing neon blue text, education, finance, motivation, tips, explainer, success',
    preview: { bg: 'linear-gradient(160deg, #eef0ff 0%, #dfe3ff 55%, #cfd5ff 100%)', head: 'SUCCESS', sub: 'in trading', light: true },
    intent: { captions: true, pace: 'medium', transition: 'dip-white' },
    pro: { transition: 'slide-up' },
    look: { color: { exposure: 0.22, contrast: -0.06, saturation: -0.18, temperature: -0.18, tint: 0.12 }, effects: [['glow', 0.3]] },
    layout: 'stack',
    head: { font: 'Sora', weight: 800, size: 150, color: '#3aa0ff', glowColor: 'rgba(58,160,255,0.95)', shadow: false, letter: 2, animation: 'pop', motion: 'neon' },
    sub: { font: 'Sora', weight: 500, size: 74, color: '#1b1b38', bg: 'rgba(255,255,255,0.62)', shadow: false, letter: 0, animation: 'rise', motion: 'tracking' },
    caption: { ...CAPTION, color: '#16163a', bg: 'rgba(255,255,255,0.72)', shadow: false, size: 58, motion: 'pop-chars', trackBox: 'rgba(122,168,255,0.55)', emphasisColor: '#2d5bff' },
    motion: {
      transitionDur: 0.45,
      title: [{ type: 'rings', anchor: 'head', color: '110,140,255', max: 0.45 }],
      ambient: [
        { type: 'wash', colors: ['#eef0ff', '#d6dbff'], alpha: 0.26 },
        { type: 'chart-line', color: '#7f9dff', alpha: 0.5, inLen: 2.6 },
      ],
      outro: [{ type: 'rings', anchor: 'center', color: '110,140,255' }],
    },
  },
  {
    id: 'minimal',
    name: 'Pure Minimal',
    tier: 2,
    blurb: 'Silver curves, focus-pull type, seamless dissolves',
    semantic: 'minimal clean simple elegant apple style, natural, calm, product, lifestyle, vlog, aesthetic',
    preview: { bg: 'linear-gradient(180deg, #1b1d24 0%, #0b0c10 100%)', head: 'Less, but better.', sub: '', minimal: true },
    intent: { captions: true, pace: 'medium', transition: 'dissolve' },
    pro: {},
    look: { color: { contrast: 0.08, saturation: 0.04 }, effects: [] },
    layout: 'stack',
    head: { font: 'Inter', weight: 600, size: 104, color: '#ffffff', shadow: true, letter: -2, animation: 'focus', motion: 'words-focus' },
    sub: { font: 'Inter', weight: 400, size: 48, color: 'rgba(255,255,255,0.82)', shadow: true, letter: 0, animation: 'fade', motion: 'tracking' },
    caption: { ...CAPTION, font: 'Inter', weight: 600, size: 52, animation: 'fade', motion: 'words-focus' },
    motion: {
      transitionDur: 0.6,
      title: [{ type: 'underline', anchor: 'under', needsTitle: true, w: 0.22, colors: ['rgba(255,255,255,0.2)', '#ffffff', 'rgba(255,255,255,0.2)'] }],
      ambient: [],
      outro: [{ type: 'underline', anchor: 'under', w: 0.18, colors: ['rgba(255,255,255,0.2)', '#ffffff', 'rgba(255,255,255,0.2)'] }],
    },
  },
  {
    id: 'lightning',
    name: 'Lightning Kinetic',
    tier: 3,
    blurb: 'Lightning streaks on the beat, slam type, flash cuts',
    semantic: 'energetic hype fast kinetic edit, gaming, sports, dance, music video, beat synced cuts, flashes, glitch, electric neon',
    preview: { bg: 'radial-gradient(100% 70% at 30% 20%, #2f6bff 0%, #2a0f5c 45%, #07061a 100%)', head: 'UNLEASH', sub: 'the storm', grad: ['#5be0ff', '#7b4dff', '#ff5fc8'], bolt: true },
    intent: { captions: true, pace: 'fast', transition: 'flash', beatSync: true, zoom: true, hook: true },
    pro: {},
    look: { color: { contrast: 0.2, saturation: 0.25 }, lut: 'cyber', effects: [['glow', 0.4], ['rgbsplit', 0.35]] },
    layout: 'split',
    head: { font: 'Sora', weight: 800, size: 160, gradient: ['#5be0ff', '#7b4dff', '#ff5fc8'], glowColor: 'rgba(123,77,255,0.8)', color: '#ffffff', shadow: false, letter: 0, animation: 'pop', motion: 'slam', shimmer: true },
    sub: { font: 'Sora', weight: 600, size: 60, color: '#ffffff', shadow: true, letter: 6, animation: 'rise', motion: 'tracking' },
    caption: { ...CAPTION, gradient: ['#ffffff', '#e7dcff'], motion: 'pop-chars', trackBox: 'rgba(123,77,255,0.88)', emphasisColor: '#ffffff' },
    motion: {
      transitionDur: 0.22,
      title: [{ type: 'speedlines', anchor: 'head', blend: 'lighter' }],
      ambient: [{ type: 'light-sweep', colors: ['rgba(61,139,255,0.8)', 'rgba(255,95,200,0.8)'], alpha: 0.28, width: 0.14, period: 2.6, angle: 20, blend: 'screen' }],
      cuts: { type: 'bolts' },
      outro: [{ type: 'speedlines', anchor: 'center', blend: 'lighter' }],
    },
  },
];

export const styleById = (id) => STYLES.find((s) => s.id === id) || STYLES[0];

/** Base intent for a style at a tier (PRO+ unlocks the style's richer moves). */
export function styleIntent(style, tier) {
  return { ...style.intent, ...(tier >= 3 ? style.pro : {}) };
}

/*
 * Headline from the prompt: a quoted title, otherwise the subject of the request
 * ("a promo for my coffee shop" → "Coffee Shop"). "A | B" sets headline + subline.
 */
const EDIT_WORDS = /\b(video|edit|clip|reel|reels|short|shorts|tiktok|instagram|youtube|vertical|square|landscape|seconds?|secs?|minutes?|fast|slow|cinematic|captions?|subtitles?|transitions?|music|beat|zooms?|style|look|colou?rs?|grade|effects?|it|this|that|with|and|in|on|to|the|a|an|my|our|for)\b/gi;
export function headlineFrom(prompt, { quotedOnly = false } = {}) {
  // Quotes that belong to a CTA / end card ("comment “EDIT”") are not headlines.
  let t = null;
  for (const m of prompt.matchAll(/["“”]([^"“”]{1,48})["“”]/g)) {
    const before = prompt.slice(Math.max(0, m.index - 30), m.index).toLowerCase();
    if (/(comment|end card|outro|ending|cta|call to action|closing)[^"“”]*$/.test(before)) continue;
    t = m[1].trim();
    break;
  }
  if (!t && !quotedOnly) {
    const m = prompt.match(/\b(?:for|about|promoting|promo of|showing|presenting|launching|introducing|announcing)\s+(?:my|our|the|a|an|new)?\s*([a-z0-9][a-z0-9 '&-]{2,40})/i);
    if (m) {
      t = m[1].split(/[,.;!]| with | and | in | on | that | to /i)[0].replace(EDIT_WORDS, ' ').replace(/\s+/g, ' ').trim();
      if (t.split(' ').length > 4) t = t.split(' ').slice(0, 4).join(' ');
      t = t.replace(/\b\w/g, (c) => c.toUpperCase());
    }
  }
  if (!t || t.length < 2) return null;
  const [head, sub] = t.split('|').map((x) => x.trim());
  return { head, sub: sub || null };
}

/** Split a headline into big + small lines following the style's layout. */
export function layoutHeadline(style, h) {
  if (!h) return null;
  if (h.sub) return { big: h.head, small: h.sub, smallFirst: false };
  const words = h.head.split(/\s+/);
  if (style.layout === 'split' || style.layout === 'serif') {
    if (words.length === 1) return { big: h.head, small: null };
    if (words.length === 2) return style.layout === 'serif' ? { big: words[0], small: words[1], smallFirst: false } : { big: words[1], small: words[0], smallFirst: true };
    return { big: words[0], small: words.slice(1).join(' '), smallFirst: false };
  }
  return { big: h.head, small: null };
}
