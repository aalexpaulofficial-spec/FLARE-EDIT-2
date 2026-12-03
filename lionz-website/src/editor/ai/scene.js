/*
 * AI Tools — prompt-driven colour grading: plain-language looks ("warm", "pastel",
 * "teal and orange"…) are mapped onto the clip's real colour controls and LUTs.
 */
import { LUTS } from '../library.js';
import { getProject } from '../store.js';
import { setClip } from '../actions.js';

/* ------------------------------------------------------------------ */
/* Prompt → colour grade                                               */
/* ------------------------------------------------------------------ */
const GRADE_WORDS = [
  { words: ['warm', 'golden', 'sunset', 'sunny', 'summer'], label: 'warm', d: { temperature: 0.22 } },
  { words: ['cool', 'cold', 'icy', 'winter', 'blue hour'], label: 'cool', d: { temperature: -0.22 } },
  { words: ['pastel', 'soft', 'airy', 'japanese', 'dreamy', 'gentle'], label: 'soft pastel', d: { saturation: -0.14, contrast: -0.1, exposure: 0.07 } },
  { words: ['vivid', 'punchy', 'vibrant', 'saturated', 'colorful', 'colourful'], label: 'vivid', d: { saturation: 0.28, contrast: 0.12 } },
  { words: ['muted', 'desaturated', 'washed'], label: 'muted', d: { saturation: -0.28 } },
  { words: ['dark', 'moody', 'night', 'gloomy'], label: 'moody', d: { exposure: -0.14, contrast: 0.14, vignette: 0.3 } },
  { words: ['bright', 'light', 'daylight', 'clean'], label: 'bright', d: { exposure: 0.1 } },
  { words: ['dramatic', 'high contrast', 'bold', 'epic'], label: 'dramatic', d: { contrast: 0.24, vignette: 0.22 } },
  { words: ['flat', 'low contrast', 'calm'], label: 'low contrast', d: { contrast: -0.14 } },
  { words: ['vintage', 'retro', 'film', 'analog', 'nostalgic'], label: 'vintage film', d: { saturation: -0.12, temperature: 0.1, vignette: 0.2, tint: 0.04 } },
  { words: ['cinematic', 'blockbuster', 'movie'], label: 'cinematic', d: { contrast: 0.12, saturation: 0.06, vignette: 0.16 } },
  { words: ['green', 'matrix'], label: 'green tint', d: { tint: -0.12 } },
  { words: ['pink', 'magenta', 'rose'], label: 'pink tint', d: { tint: 0.12 } },
  { words: ['black and white', 'black & white', 'b&w', 'monochrome', 'grayscale', 'greyscale'], label: 'black & white', d: { saturation: -1 } },
];
const LUT_WORDS = {
  'teal-orange': ['teal and orange', 'teal & orange', 'teal orange', 'orange and teal'],
  noir: ['noir'],
  bleach: ['bleach'],
  golden: ['golden hour'],
  cyber: ['cyberpunk', 'neon'],
  film: ['film print', 'kodak', '2383'],
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/**
 * Apply a colour grade described in plain language to a clip.
 * Returns the list of looks that were recognised (empty → nothing changed).
 */
export function gradeFromPrompt(clipId, prompt) {
  const text = ` ${prompt.toLowerCase()} `;
  const clip = getProject().clips.find((c) => c.id === clipId);
  if (!clip) return { looks: [], lut: null };
  const delta = {};
  const looks = [];
  for (const g of GRADE_WORDS) {
    if (!g.words.some((w) => text.includes(w))) continue;
    looks.push(g.label);
    for (const [k, v] of Object.entries(g.d)) delta[k] = (delta[k] || 0) + v;
  }
  if (/(slight|subtle|a little|touch)/.test(text)) for (const k of Object.keys(delta)) delta[k] *= 0.6;
  let lut = null;
  for (const [id, words] of Object.entries(LUT_WORDS)) if (words.some((w) => text.includes(w))) lut = LUTS.find((l) => l.id === id) || null;
  if (!looks.length && !lut) return { looks: [], lut: null };
  setClip(clipId, (x) => {
    const base = { exposure: 0, contrast: 0, saturation: 0, temperature: 0, tint: 0, hue: 0, vignette: 0, ...(x.color || {}) };
    const next = { ...base };
    for (const [k, v] of Object.entries(delta)) next[k] = +clamp(v, k === 'saturation' ? -1 : -0.6, k === 'vignette' ? 0.8 : 0.6).toFixed(2);
    x.color = next;
    if (lut) x.lut = lut.id;
  });
  return { looks, lut: lut?.name || null };
}
