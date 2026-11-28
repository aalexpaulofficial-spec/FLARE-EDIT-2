/*
 * Colour grading for the Inspector's Color + Light sections (Filmora-style controls).
 *
 * Every adjustment becomes one SVG filter that the 2D canvas applies while drawing the clip
 * (ctx.filter = 'url(#…)'), so the live preview and the frame-accurate export are identical:
 *   · Light  → a per-channel tone curve (feComponentTransfer): exposure, brightness,
 *              contrast, highlight, shadow, white, black
 *   · Color  → white balance matrix (temperature, tint) + saturation + vibrance
 * Values are stored −1…1 (shown as −100…100 in the Inspector) and are keyframable
 * as `color.<key>` keyframes on the clip.
 */
import { kfValue } from './engine.js';

export const COLOR_KEYS = ['temperature', 'tint', 'vibrance', 'saturation'];
export const LIGHT_KEYS = ['exposure', 'brightness', 'contrast', 'highlight', 'shadow', 'white', 'black'];

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** The clip's colour values at clip-local time t (keyframes win over the static value). */
export function colorValues(clip, t) {
  const off = clip.off || {};
  const col = clip.color || {};
  const kf = clip.keyframes || {};
  const v = {};
  if (!off.color) for (const k of COLOR_KEYS) v[k] = kfValue(kf[`color.${k}`], t, col[k] ?? 0);
  if (!off.light) for (const k of LIGHT_KEYS) v[k] = kfValue(kf[`color.${k}`], t, col[k] ?? 0);
  return v;
}

/** Tone curve y = f(x) for the Light controls (all 0 → identity). */
function curve(v, x) {
  let y = x * 2 ** ((v.exposure || 0) * 1.6);
  if (v.brightness) y = clamp(y) ** 2 ** (-(v.brightness || 0) * 1.1);
  if (v.contrast) y = (y - 0.5) * (1 + v.contrast * (v.contrast > 0 ? 0.9 : 0.75)) + 0.5;
  if (v.highlight) y += v.highlight * 0.32 * smooth(0.4, 1, x) * (1.15 - x);
  if (v.shadow) y += v.shadow * 0.32 * smooth(0.6, 0, x) * (x + 0.15);
  if (v.white) y += v.white * 0.22 * x ** 3;
  if (v.black) y += v.black * 0.16 * (1 - x) ** 3;
  return clamp(y);
}

let svg = null;
const made = new Map(); // key -> id
let seq = 0;
function host() {
  if (svg) return svg;
  svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('width', '0');
  svg.setAttribute('height', '0');
  svg.setAttribute('aria-hidden', 'true');
  svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
  document.body.appendChild(svg);
  return svg;
}

/** CSS filter string for these values ('' when everything is neutral). */
export function gradeFilter(v) {
  const keys = [...COLOR_KEYS, ...LIGHT_KEYS];
  const q = keys.map((k) => Math.round((v[k] || 0) * 200) / 200);
  if (q.every((x) => x === 0)) return '';
  const key = q.join(',');
  let id = made.get(key);
  if (!id) {
    const V = Object.fromEntries(keys.map((k, i) => [k, q[i]]));
    id = `lzcg${++seq}`;
    const NS = 'http://www.w3.org/2000/svg';
    const f = document.createElementNS(NS, 'filter');
    f.setAttribute('id', id);
    f.setAttribute('color-interpolation-filters', 'sRGB');
    // 1 · Light: tone curve
    if (LIGHT_KEYS.some((k) => V[k])) {
      const table = Array.from({ length: 33 }, (_, i) => curve(V, i / 32).toFixed(4)).join(' ');
      const ct = document.createElementNS(NS, 'feComponentTransfer');
      for (const ch of ['R', 'G', 'B']) {
        const fn = document.createElementNS(NS, `feFunc${ch}`);
        fn.setAttribute('type', 'table');
        fn.setAttribute('tableValues', table);
        ct.appendChild(fn);
      }
      f.appendChild(ct);
    }
    // 2 · white balance (temperature: blue ↔ orange, tint: green ↔ magenta)
    if (V.temperature || V.tint) {
      const t = V.temperature;
      const m = V.tint;
      const r = 1 + 0.16 * t + 0.05 * m;
      const g = 1 + 0.02 * t - 0.12 * m;
      const b = 1 - 0.18 * t + 0.05 * m;
      const cm = document.createElementNS(NS, 'feColorMatrix');
      cm.setAttribute('type', 'matrix');
      cm.setAttribute('values', `${r} 0 0 0 0  0 ${g} 0 0 0  0 0 ${b} 0 0  0 0 0 1 0`);
      f.appendChild(cm);
    }
    // 3 · saturation, then vibrance (a gentler saturation that protects already-vivid colour)
    const sat = (1 + V.saturation) * (1 + V.vibrance * 0.55);
    if (Math.abs(sat - 1) > 0.001) {
      const cm = document.createElementNS(NS, 'feColorMatrix');
      cm.setAttribute('type', 'saturate');
      cm.setAttribute('values', String(Math.max(0, sat)));
      f.appendChild(cm);
    }
    host().appendChild(f);
    made.set(key, id);
    if (made.size > 240) {
      const [oldKey, oldId] = made.entries().next().value;
      made.delete(oldKey);
      svg.querySelector(`#${oldId}`)?.remove();
    }
  }
  return `url(#${id})`;
}

/** Temperature / tint that neutralise a colour that should be grey (white-balance). */
export function balanceFor(r, g, b) {
  const rb = (r + b) / 2 || 1;
  return {
    temperature: clamp(((b - r) / rb) * 2.6, -1, 1),
    tint: clamp(((g - rb) / (g || 1)) * 3.2, -1, 1),
  };
}
