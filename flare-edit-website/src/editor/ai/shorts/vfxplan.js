/*
 * FLARE 1.0 × claude-video-effects — decides WHICH of the 5 effects to use and
 * WHEN, from the user's prompt, their picks and the uploaded video itself.
 *
 *  · Effects named in the prompt (or any alias from the pack) are picked up:
 *      "orbit from 3 to 6 seconds", "spotlight when I say 'kill the lights'",
 *      "reject-stamp on 'no'", "backdrop-word with the word CLAUDE".
 *  · With "let FLARE EDIT pick", the on-device language model (MiniLM) ranks the 5
 *    effect descriptions against the prompt, and the footage is checked for a person
 *    (MediaPipe segmentation) — face/behind-you effects only go on shots with a speaker.
 *  · Timing: explicit seconds → spoken trigger words (Whisper word times, mapped through
 *    the edit) → the key-word moments FLARE 1.0 found → evenly spread, no overlaps.
 *    Windows are 1.5–4 s, as the pack recommends; camera effects are shorter.
 *  · Text options come from quotes in the prompt, then the headline, then the key word.
 */
import { VFX, ALIASES, CAMERA_FX, vfxByName } from '../../engine/vfx/index.js';
import { embed } from './model.js';
import { captionWords } from './captions.js';

const NEEDS_PERSON = new Set(['orbit', 'lean-in', 'backdrop-word', 'glass-widgets']);
const UPPER = new Set(['backdrop-word']);
const LEN = { 'lean-in': 1.2, spotlight: 3, orbit: 3, 'backdrop-word': 2.4, 'glass-widgets': 3.2 };

const NUM = String.raw`(\d+(?:\.\d+)?)`;
const names = () => [...VFX.map((v) => v.name), ...Object.keys(ALIASES), 'glitter-spotlight', 'glitter'];

/** Effects mentioned in the prompt, with any timing / text attached to that mention. */
export function parseVfxPrompt(prompt) {
  const p = ` ${String(prompt || '').toLowerCase()} `;
  const out = [];
  const seen = new Set();
  const all = names().sort((a, b) => b.length - a.length);
  for (const raw of all) {
    const re = new RegExp(`(?:^|[^a-z-])/?(${raw.replace(/[-]/g, '[- ]')})(?![a-z-])`, 'g');
    let m;
    while ((m = re.exec(p))) {
      const name = raw === 'glitter' || raw === 'glitter-spotlight' ? 'spotlight' : ALIASES[raw] || raw;
      const look = raw.startsWith('glitter') ? 'sparkle' : undefined;
      if (seen.has(name)) continue;
      seen.add(name);
      // the clause after the mention (up to the next effect / sentence end)
      const tail = p.slice(m.index + m[0].length, m.index + m[0].length + 90).split(/[.;!?](?=\s|$)|,\s*(?:then|and)\s|\bthen\b/)[0];
      const fx = { name, at: null, end: null, word: null, text: null, look };
      let t = new RegExp(`from ${NUM}\\s*(?:s|sec|seconds)?\\s*(?:to|-|until)\\s*${NUM}`).exec(tail);
      if (t) {
        fx.at = +t[1];
        fx.end = +t[2];
      } else if ((t = new RegExp(`(?:at|@)\\s*${NUM}\\s*(?:s|sec|seconds)\\b`).exec(tail))) fx.at = +t[1];
      else if (/\b(?:at the )?(?:start|beginning|opening)\b/.test(tail)) fx.at = 0;
      else if (/\b(?:at the )?end\b/.test(tail)) fx.at = -1;
      else if (/\bfirst (\d+(?:\.\d+)?) ?s/.test(tail)) {
        fx.at = 0;
        fx.end = +/\bfirst (\d+(?:\.\d+)?)/.exec(tail)[1];
      }
      const w = /(?:when i say|on the word|on|at the word|when i say the word)\s+["“'‘]([^"”'’]+)["”'’]/.exec(tail);
      if (w) fx.word = w[1].trim();
      const q = /(?:with|saying|word|text|typing|reading)\s+(?:the word\s+)?["“'‘]?([^"”'’,]+?)["”'’]?(?:\s+behind|\s*$|,)/.exec(tail.replace(/\s+$/, ''));
      const quoted = [...tail.matchAll(/["“]([^"”]+)["”]/g)].map((x) => x[1]).filter((x) => x !== fx.word);
      if (quoted.length) fx.text = quoted[0];
      else if (q && !w && /with the word|typing|saying/.test(tail)) fx.text = q[1].trim();
      out.push(fx);
    }
  }
  return out;
}

/** Does the video show a person? (MediaPipe selfie segmentation on a few frames.) */
export async function personPresence(media) {
  if (!media) return 0;
  try {
    const rt = await import('../runtime.js');
    await rt.loadSegmenter();
    const { aiHooks } = await import('../../engine/engine.js');
    const v = document.createElement('video');
    v.muted = true;
    v.src = media.url;
    await new Promise((r) => {
      v.onloadeddata = r;
      v.onerror = r;
    });
    const dur = media.duration || v.duration || 1;
    let best = 0;
    for (const f of [0.25, 0.5, 0.75]) {
      v.currentTime = dur * f;
      await new Promise((r) => {
        v.onseeked = r;
        setTimeout(r, 1500);
      });
      const m = aiHooks.personMask?.({ id: `presence:${media.id}` }, v);
      if (!m) continue;
      const g = m.getContext('2d');
      const d = g.getImageData(0, 0, m.width, m.height).data;
      let on = 0;
      for (let i = 3; i < d.length; i += 4) if (d[i] > 127) on++;
      best = Math.max(best, on / (d.length / 4));
    }
    v.removeAttribute('src');
    return best;
  } catch {
    return 0;
  }
}

/** The on-device model ranks the effects for this prompt. */
export async function rankVfx(prompt, pool) {
  const vecs = await embed([prompt, ...pool.map((v) => `${v.name.replace(/-/g, ' ')}: ${v.desc}`)]).catch(() => null);
  if (!vecs) return pool.map((v) => ({ v, score: 0 }));
  const [p, ...rest] = vecs;
  const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
  return pool.map((v, i) => ({ v, score: dot(p, rest[i]) })).sort((a, b) => b.score - a.score);
}

const clean = (w) => String(w || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/**
 * Build the effect plan for an edit.
 * @returns [{ name, start, dur, o, why }] in output time
 */
export async function planVfx({ prompt, picks = [], auto = false, analysis, plan, media, total, title }) {
  const mentioned = parseVfxPrompt(prompt);
  const chosen = new Map(mentioned.map((m) => [m.name, m]));
  for (const n of picks) if (!chosen.has(n)) chosen.set(n, { name: n });
  const notes = [];
  const person = await personPresence(media);
  const hasPerson = person > 0.04;
  if (auto && chosen.size < 3) {
    const want = Math.max(2, Math.min(3, Math.round(total / 7)));
    const pool = VFX.filter((v) => !chosen.has(v.name) && (hasPerson || !NEEDS_PERSON.has(v.name)));
    const ranked = await rankVfx(prompt || 'viral short video edit', pool);
    for (const { v } of ranked) {
      if (chosen.size >= want) break;
      chosen.set(v.name, { name: v.name, auto: true });
    }
    notes.push(`FLARE 1.0 picked ${[...chosen.values()].filter((x) => x.auto).map((x) => x.name).join(', ')} for this video${hasPerson ? ' (a speaker was found, so effects can sit behind you)' : ' (no speaker found, so only scene-wide effects were used)'}`);
  }
  if (!chosen.size) return { items: [], notes };
  if (!hasPerson) {
    const face = [...chosen.keys()].filter((n) => NEEDS_PERSON.has(n));
    if (face.length) notes.push(`No speaker detected — ${face.join(', ')} will use the centre of the frame instead of your face`);
  }
  // Words in output time (Whisper word timings through the edit's cuts and speed).
  const words = analysis?.transcript?.length ? captionWords(analysis.transcript, plan.segments) : [];
  const keyMoments = [...(plan.keywordMoments || []), ...(plan.accentWords || [])].sort((a, b) => a.t - b.t);
  const quoted = [...String(prompt).matchAll(/["“]([^"”]+)["”]/g)].map((m) => m[1]);
  const used = [];
  const free = (s, d) => !used.some((u) => s < u.start + u.dur - 0.05 && s + d > u.start + 0.05);
  const items = [];
  let km = 0;
  // effects with an explicit time / trigger word are placed first; the rest fill the gaps
  const pinned = (m) => (m.at != null || m.word ? 1 : 0);
  const list = [...chosen.values()].sort((a, b) => pinned(b) - pinned(a) || (CAMERA_FX.has(b.name) ? 1 : 0) - (CAMERA_FX.has(a.name) ? 1 : 0));
  list.forEach((m, idx) => {
    const def = vfxByName(m.name);
    if (!def) return;
    let dur = m.end != null && m.at != null && m.at >= 0 ? m.end - m.at : LEN[m.name] || 2.8;
    dur = Math.max(1.2, Math.min(4, dur));
    let start = null;
    let why = '';
    if (m.at != null) {
      start = m.at < 0 ? Math.max(0, total - dur - 0.1) : m.at;
      why = m.at < 0 ? 'at the end' : `at ${start.toFixed(1)}s`;
    } else if (m.word && words.length) {
      const target = clean(m.word.split(/\s+/)[0]);
      const hit = words.find((w) => clean(w.w) === target) || words.find((w) => clean(w.w).startsWith(target));
      if (hit) {
        start = Math.max(0, hit.t - 0.15);
        why = `when you say “${m.word}”`;
      }
    }
    if (start == null) {
      while (km < keyMoments.length && !free(Math.max(0, keyMoments[km].t - 0.2), dur)) km++;
      if (km < keyMoments.length) {
        start = Math.max(0, keyMoments[km].t - 0.2);
        why = `on the key word “${keyMoments[km].word}”`;
        m.key = keyMoments[km].word;
        km++;
      }
    }
    if (start == null) {
      // spread through the edit, skipping the first second
      const slots = Math.max(1, list.length);
      const pref = Math.min(Math.max(0.6, ((total - dur) * (idx + 0.5)) / slots), Math.max(0, total - dur));
      // nearest free window to the preferred spot, searching both ways; overlap only if the edit is full
      start = pref;
      for (let k = 0; k <= 80; k++) {
        const cands = [pref + k * 0.25, pref - k * 0.25].filter((s) => s >= 0 && s <= total - dur);
        const hit = cands.find((s) => free(s, dur));
        if (hit != null) {
          start = hit;
          break;
        }
      }
      why = 'spaced through the edit';
    }
    start = Math.max(0, Math.min(start, Math.max(0, total - 0.6)));
    dur = Math.min(dur, total - start);
    if (dur < 0.6) return;
    used.push({ start, dur });
    // text: the prompt's quote for this effect → any quote → headline → key word → pack default
    const o = {};
    if (m.look) o.look = m.look;
    if ('text' in def.opts) {
      let t = m.text || (m.word && m.name !== 'lean-in' ? m.word : null) || quoted.find((q) => q !== m.word) || title || m.key || null;
      if (t) {
        if (UPPER.has(m.name)) t = t.toUpperCase();
        o.text = t.length > 40 ? t.slice(0, 40) : t;
      }
    }
    items.push({ name: m.name, start: +start.toFixed(3), dur: +dur.toFixed(3), o, why });
  });
  return { items: items.sort((a, b) => a.start - b.start), notes };
}
