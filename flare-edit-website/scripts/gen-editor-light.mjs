/**
 * Generates the editor's light (landing-page) theme from its dark stylesheets.
 *
 *   node scripts/gen-editor-light.mjs
 *
 * Reads the editor CSS in load order and writes, for every rule that sets a colour, the same
 * selector again with the colours mapped to the landing palette (white panels, #212529 ink,
 * #E9ECEF lines). The output files load after the originals, so each light rule overrides its own
 * dark twin with the same specificity and the original cascade order is kept.
 *   src/editor/editor-light.css      ← editor.css, editor-ref.css, editor-theme.css, editor-maxs.css
 *   src/editor/ai-editor-light.css   ← ai-editor.css
 * Hand-tuned light rules live in src/editor/editor-light-fixes.css (not generated).
 * Brand accents (purple/blue/pink), pure black, image overlays and text on gradient buttons stay.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import postcss from 'postcss';

const DIR = new URL('../src/editor/', import.meta.url);
const read = (f) => readFileSync(new URL(f, DIR), 'utf8');

const COLOR_PROPS = /^(color|background|background-color|background-image|border(-top|-right|-bottom|-left)?(-color)?|border-color|outline(-color)?|box-shadow|fill|stroke|caret-color|accent-color|scrollbar-color|column-rule|text-decoration-color|--.*)$/;
const COLOR_RE = /#[0-9a-fA-F]{8}\b|#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3,4}\b|rgba?\(\s*[\d.]+\s*,\s*[\d.]+\s*,\s*[\d.]+\s*(?:,\s*[\d.%]+\s*)?\)|\b(white|black)\b/g;

function parse(tok) {
  if (tok === 'white') return [255, 255, 255, 1];
  if (tok === 'black') return [0, 0, 0, 1];
  if (tok[0] === '#') {
    let h = tok.slice(1);
    if (h.length <= 4) h = [...h].map((c) => c + c).join('');
    const n = (i) => parseInt(h.slice(i, i + 2), 16);
    return [n(0), n(2), n(4), h.length === 8 ? n(6) / 255 : 1];
  }
  const p = tok.match(/[\d.]+%?/g).map((v) => (v.endsWith('%') ? parseFloat(v) / 100 : parseFloat(v)));
  return [p[0], p[1], p[2], p[3] ?? 1];
}
const rgb = (v, a) => {
  const r = Math.round(v), g = Math.round(v + 2), b = Math.round(v + 6);
  return a >= 1 ? `rgb(${r}, ${g}, ${Math.min(255, b)})` : `rgba(${r}, ${g}, ${Math.min(255, b)}, ${+a.toFixed(3)})`;
};

/** Neutral greys flip; brand colours, pure black and near-pure colours stay. */
function mapColor(tok, ctx) {
  const [r, g, b, a] = parse(tok);
  const sat = Math.max(r, g, b) - Math.min(r, g, b);
  if (sat > 28) {
    // pale tinted text (made for a dark background) → deeper shade that reads on white
    const lt = (r + g + b) / 765;
    if (ctx.text && !ctx.keepLight && lt > 0.6) {
      const k = 0.62 / lt;
      const c = [r, g, b].map((v) => Math.round(v * k));
      return a < 1 ? `rgba(${c.join(', ')}, ${+a.toFixed(3)})` : `rgb(${c.join(', ')})`;
    }
    return tok; // a real colour (accent, status, marker)
  }
  const l = (r + g + b) / 765;
  if (a < 1) {
    if (l > 0.85) return ctx.keepLight ? tok : `rgba(33, 37, 41, ${+a.toFixed(3)})`; // white hairlines / hovers → ink tints
    if (l < 0.1) {
      if (ctx.prop === 'box-shadow' || ctx.prop.startsWith('--')) return `rgba(33, 37, 41, ${+(a * 0.35).toFixed(3)})`;
      if (ctx.prop.startsWith('border')) return `rgba(33, 37, 41, ${+(a * 0.5).toFixed(3)})`;
      return tok; // dark scrims over images / video stay
    }
    return tok;
  }
  if (r + g + b === 0 && !ctx.prop.startsWith('--')) return tok; // pure black: video / canvas stage
  if (ctx.keepLight && l > 0.6) return tok;
  if (l <= 0.36) return rgb(255 * (1 - 0.55 * l) - 6, 1); // dark surfaces → white / light greys
  if (l < 0.66) return rgb(255 * (1 - l) * 0.95, 1); // mid-grey text → readable grey
  return rgb(255 * (0.13 + (1 - l) * 1.15), 1); // light text → ink
}

/** Rules whose text sits on a gradient / accent / dark scrim keep their white text. */
function keepsLightText(rule) {
  let keep = false;
  rule.walkDecls(/^background/, (d) => {
    const v = d.value;
    if (/rgba\(\s*\d{1,2},\s*\d{1,2},\s*\d{1,2},\s*0?\.[3-9]/.test(v)) keep = true; // dark scrim over a picture
    if (/gradient\([^)]*(#c054ff|#006adc|#ff387b|#9b5cff|var\(--fe-)|var\(--fe-(grad|acc)|var\(--rf-purple|#c054ff|#006adc|#ff387b|#9b5cff|#d68bff|rgba\(192,\s*84,\s*255,\s*0?\.[5-9]|rgba\(0,\s*0,\s*0,\s*0?\.[3-9]|#000\b|#000000\b|\bblack\b/i.test(v)) keep = true;
  });
  return keep;
}

function build(files) {
  const out = postcss.root();
  for (const f of files) {
    const root = postcss.parse(read(f), { from: f });
    root.walkRules((rule) => {
      if (rule.parent?.type === 'atrule' && /keyframes/i.test(rule.parent.name)) return;
      const keepLight = keepsLightText(rule);
      const decls = [];
      rule.each((d) => {
        if (d.type !== 'decl' || !COLOR_PROPS.test(d.prop)) return;
        const isText = /^(color|fill|stroke|caret-color|text-decoration-color)$/.test(d.prop) || d.prop.startsWith('--');
        const text = /^(color|fill|stroke|caret-color|text-decoration-color)$/.test(d.prop);
        const v = d.value.replace(COLOR_RE, (t) => mapColor(t, { prop: d.prop, text, keepLight: keepLight && isText }));
        if (v !== d.value) decls.push(d.clone({ value: v }));
      });
      if (!decls.length) return;
      let node = postcss.rule({ selector: rule.selector });
      decls.forEach((d) => node.append(d));
      // keep @media / @supports wrappers
      for (let p = rule.parent; p && p.type === 'atrule'; p = p.parent) {
        const at = postcss.atRule({ name: p.name, params: p.params });
        at.append(node);
        node = at;
      }
      out.append(node);
    });
  }
  return out.toString();
}

const HEAD = (src) =>
  `/* GENERATED by scripts/gen-editor-light.mjs from ${src} — do not edit by hand.\n   Light (landing-page) theme for the editor; hand-tuned rules: editor-light-fixes.css. */\n`;
writeFileSync(new URL('editor-light.css', DIR), HEAD('editor.css, editor-ref.css, editor-theme.css, editor-maxs.css') + build(['editor.css', 'editor-ref.css', 'editor-theme.css', 'editor-maxs.css']));
writeFileSync(new URL('ai-editor-light.css', DIR), HEAD('ai-editor.css') + build(['ai-editor.css']));
console.log('editor light theme generated');
