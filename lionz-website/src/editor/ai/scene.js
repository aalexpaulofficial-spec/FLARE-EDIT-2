/*
 * AI Tools — prompt-driven scene generation and prompt-driven colour grading.
 *
 * Generation runs the on-device procedural generator (engine/generators.js): the
 * prompt is interpreted into a scene recipe (style · palette · motion · length) and
 * the preview frames are rendered for real, one per animation frame, so the progress
 * the UI shows is the actual rendering work.
 */
import { interpretPrompt, LUTS } from '../library.js';
import { drawGenerated } from '../engine/generators.js';
import { getProject, getUI, setUI, uid } from '../store.js';
import { addGenerated, setClip } from '../actions.js';

const FRAMES = 8;
const TW = 320;
const TH = 180;
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));

/**
 * Generate a scene from a prompt.
 * @param {string} prompt
 * @param {{duration?: number, style?: string, palette?: string}} settings  'auto' / empty = from the prompt
 * @param {(s: {step: number, pct: number, recipe?: object}) => void} onProgress
 */
export async function generateScene(prompt, settings = {}, onProgress = () => {}) {
  const text = prompt.trim();
  if (!text) throw new Error('Describe the scene you want first.');
  onProgress({ step: 0, pct: 0.04 });
  await nextFrame();
  const g = interpretPrompt(text);
  const recipe = {
    style: settings.style && settings.style !== 'auto' ? settings.style : g.style,
    palette: settings.palette && settings.palette !== 'auto' ? settings.palette : g.palette,
    speed: g.speed,
    duration: Number(settings.duration) > 0 ? Number(settings.duration) : g.duration,
  };
  onProgress({ step: 1, pct: 0.12, recipe });
  await nextFrame();
  const gen = { palette: recipe.palette, style: recipe.style, speed: recipe.speed, prompt: text };
  onProgress({ step: 2, pct: 0.18, recipe });

  const c = document.createElement('canvas');
  c.width = TW;
  c.height = TH;
  const ctx = c.getContext('2d');
  const frames = [];
  for (let i = 0; i < FRAMES; i++) {
    await nextFrame();
    ctx.clearRect(0, 0, TW, TH);
    drawGenerated(ctx, TW, TH, gen, (i / (FRAMES - 1)) * recipe.duration);
    frames.push(c.toDataURL('image/jpeg', 0.82));
    onProgress({ step: 2, pct: 0.18 + 0.78 * ((i + 1) / FRAMES), recipe, frame: i + 1, frames: FRAMES });
  }
  const result = {
    id: uid('ai'),
    prompt: text,
    gen,
    duration: recipe.duration,
    recipe,
    thumb: frames[Math.floor(FRAMES / 3)],
    frames,
    createdAt: Date.now(),
  };
  setUI({ aiResults: [result, ...(getUI().aiResults || [])] });
  onProgress({ step: 3, pct: 1, recipe });
  return result;
}

export const aiResultById = (id) => (getUI().aiResults || []).find((r) => r.id === id);

/** Put a generated scene on the timeline (at the playhead unless a track/start is given). */
export function addSceneToTimeline(result, opts = {}) {
  if (!result) return null;
  return addGenerated({ ...result.gen }, { name: `✦ ${result.prompt.slice(0, 28)}`, duration: result.duration, ...opts });
}

export function removeScene(id) {
  setUI({ aiResults: (getUI().aiResults || []).filter((r) => r.id !== id) });
}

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
