/*
 * FLARE 1.0 — keyword understanding for talking-head reels.
 *
 * From the Whisper transcript, every spoken word gets an importance score:
 *   · semantic salience — the on-device MiniLM model embeds each candidate word
 *     and the whole transcript; words that carry the meaning score high;
 *   · proper nouns (places, names, brands), numbers and long content words get a boost;
 *   · filler / function words are never picked.
 * The scores drive caption emphasis (the highlighted word in each caption) and the
 * keyword graphics (bubbles / pills) that pop up when the word is spoken.
 */
import { embed } from './model.js';

const STOP = new Set(
  `today tomorrow yesterday comment comments subscribe follow video videos please a an the and or but so if then than that this these those to of in on at by for with from up down out over under into onto about as is are was were be been being am do does did have has had having i you he she it we they me him her us them my your his its our their mine yours what which who whom whose when where why how all any both each few more most other some such no nor not only own same too very can will just should now also there here because while again once really actually basically literally like gonna wanna kind sort thing things stuff yeah okay ok um uh oh well right lot lots get got go going went make made know think say said see one two`.split(/\s+/),
);

const clean = (w) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
const norm = (w) => clean(w).toLowerCase();

/** Words with approximate source times (spread evenly inside each Whisper chunk). */
export function wordsFromTranscript(transcript) {
  const out = [];
  let prevEndsSentence = true;
  for (const ch of transcript || []) {
    const words = ch.text.split(/\s+/).filter(Boolean);
    const per = (ch.end - ch.start) / Math.max(1, words.length);
    words.forEach((w, i) => {
      // "first" = starts a sentence, so its capital letter says nothing about being a name.
      out.push({ raw: w, word: clean(w), key: norm(w), start: ch.start + i * per, end: ch.start + (i + 1) * per, first: prevEndsSentence });
      prevEndsSentence = /[.!?…]["”']?$/.test(w);
    });
  }
  return out;
}

/**
 * Score every word. Returns { scores: Map(key → 0..1), ranked: [{word, key, start, score}] }.
 * Uses the language model when available, otherwise the lexical signals alone.
 */
export async function scoreWords(transcript) {
  const words = wordsFromTranscript(transcript);
  const cands = new Map();
  for (const w of words) {
    if (!w.key || w.key.length < 3 || STOP.has(w.key)) continue;
    let lex = 0;
    if (/^\p{Lu}/u.test(w.word) && !w.first) lex += 0.35; // proper noun mid-sentence
    if (/\d/.test(w.word)) lex += 0.3; // numbers / prices / years
    if (w.key.length >= 7) lex += 0.12;
    const c = cands.get(w.key) || { word: w.word, key: w.key, lex: 0, count: 0, times: [] };
    c.lex = Math.max(c.lex, lex);
    if (lex >= 0.35) c.word = w.word; // keep the proper-noun spelling
    c.count++;
    c.times.push(w.start);
    cands.set(w.key, c);
  }
  const list = [...cands.values()];
  if (!list.length) return { scores: new Map(), ranked: [] };
  let sem = null;
  try {
    const full = (transcript || []).map((c) => c.text).join(' ');
    const vecs = await embed([full, ...list.map((c) => c.word)]);
    if (vecs) {
      const [doc, ...wv] = vecs;
      sem = wv.map((v) => {
        let s = 0;
        for (let i = 0; i < v.length; i++) s += v[i] * doc[i];
        return s;
      });
    }
  } catch {
    sem = null;
  }
  list.forEach((c, i) => {
    const s = sem ? Math.max(0, (sem[i] - 0.1) / 0.5) : 0.3;
    c.score = Math.min(1, 0.6 * s + c.lex + Math.min(0.1, (c.count - 1) * 0.05));
  });
  list.sort((a, b) => b.score - a.score);
  return { scores: new Map(list.map((c) => [c.key, c.score])), ranked: list, usedModel: !!sem };
}

/** Map a source time to output time through the edit's segments (null if cut out). */
export function toOutputTime(segs, t) {
  let acc = 0;
  for (const s of segs) {
    if (t >= s.in && t < s.out) return acc + (t - s.in) / s.speed;
    acc += (s.out - s.in) / s.speed;
  }
  return null;
}

/**
 * Pick keyword moments for graphics: the strongest words, at least `gap` seconds
 * apart, that survived the edit. Returns [{ word, t }] in output time.
 */
export function pickKeywordMoments(ranked, segs, { max = 6, gap = 2.2, minScore = 0.35 } = {}) {
  const picks = [];
  for (const c of ranked) {
    if (c.score < minScore || picks.length >= max) break;
    for (const st of c.times) {
      const t = toOutputTime(segs, st);
      if (t == null) continue;
      if (picks.some((p) => Math.abs(p.t - t) < gap || p.key === c.key)) continue;
      picks.push({ word: c.word.replace(/^\p{Ll}/u, (x) => x.toUpperCase()), key: c.key, t, score: c.score });
      break;
    }
  }
  return picks.sort((a, b) => a.t - b.t);
}
