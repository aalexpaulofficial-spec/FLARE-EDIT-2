/*
 * FLARE 1.0 — word-synchronised captions.
 *
 * Whisper gives every spoken word its own start/end time. Words are mapped through
 * the edit (cuts, speed) to output time, then grouped into readable captions:
 * a new caption starts at sentence ends, after commas, at pauses, or when the line
 * would get too long. Each caption keeps the exact time of every word, so word-by-word
 * animations (pop, reveal, karaoke) land on the syllable.
 *
 * The words and settings live in the project (`project.captions`), so captions can be
 * restyled, regrouped or re-timed later without transcribing again.
 */
import { makeClip, uid, ASPECTS, update, getProject } from '../../store.js';

export const CAPTION_FONTS = ['Inter', 'Sora', 'Instrument Serif', 'JetBrains Mono', 'Georgia', 'Impact'];
export const CAPTION_MOTIONS = [
  { id: 'pop-chars', name: 'Pop (per word)' },
  { id: 'rise-blur', name: 'Rise + blur' },
  { id: 'words-focus', name: 'Focus pull' },
  { id: 'word-blur', name: 'Soft blur-in' },
  { id: 'karaoke', name: 'Karaoke highlight' },
  { id: 'slam', name: 'Slam' },
  { id: 'mask-up', name: 'Mask reveal' },
  { id: 'none', name: 'None (static)' },
];

/** Map transcript words to output time through the edit. */
export function captionWords(transcript, segs) {
  const src = [];
  for (const ch of transcript || []) {
    if (ch.words?.length) ch.words.forEach((w) => src.push(w));
    else {
      // sentence-level fallback: spread words by character length
      const ws = ch.text.split(/\s+/).filter(Boolean);
      const total = ws.reduce((a, w) => a + w.length + 1, 0);
      let acc = 0;
      ws.forEach((w) => {
        const a = ch.start + ((ch.end - ch.start) * acc) / total;
        acc += w.length + 1;
        src.push({ w, start: a, end: ch.start + ((ch.end - ch.start) * acc) / total });
      });
    }
  }
  const out = [];
  let t0 = 0;
  for (const s of segs) {
    for (const w of src) {
      const mid = (w.start + w.end) / 2;
      if (mid < s.in || mid >= s.out) continue;
      const a = Math.max(s.in, w.start);
      const b = Math.min(s.out, w.end);
      out.push({ w: w.w, t: +(t0 + (a - s.in) / s.speed).toFixed(3), e: +(t0 + (Math.max(b, a + 0.06) - s.in) / s.speed).toFixed(3) });
    }
    t0 += (s.out - s.in) / s.speed;
  }
  return out.sort((x, y) => x.t - y.t);
}

const applyCase = (t, mode) => (mode === 'lower' ? t.toLowerCase() : mode === 'upper' ? t.toUpperCase() : t);

/** Group words into captions. Returns [{ start, end, text, wordTimes }]. */
export function groupCaptions(words, { maxWords = 4, maxChars = 24, caseMode = 'as-is', offset = 0 } = {}) {
  const groups = [];
  let g = null;
  words.forEach((w, i) => {
    const prev = words[i - 1];
    const gap = prev ? w.t - prev.e : 0;
    const chars = g ? g.reduce((a, x) => a + x.w.length + 1, 0) : 0;
    const brk =
      !g ||
      g.length >= maxWords ||
      chars + w.w.length > maxChars ||
      gap > 0.45 ||
      /[.!?]["”']?$/.test(prev?.w || '') ||
      (/[,;:]$/.test(prev?.w || '') && g.length >= 2);
    if (brk) {
      g = [];
      groups.push(g);
    }
    g.push(w);
  });
  const caps = groups.map((gr) => {
    const start = Math.max(0, gr[0].t + offset);
    return {
      start,
      end: gr[gr.length - 1].e + offset + 0.18,
      text: applyCase(gr.map((x) => x.w).join(' '), caseMode),
      wordTimes: gr.map((x) => +Math.max(0, x.t + offset - start).toFixed(3)),
    };
  });
  // no overlaps, minimum readable duration
  for (let i = 0; i < caps.length; i++) {
    const next = caps[i + 1];
    if (next && caps[i].end > next.start) caps[i].end = next.start;
    if (caps[i].end - caps[i].start < 0.35) caps[i].end = Math.min(next ? next.start : caps[i].start + 0.35, caps[i].start + 0.35);
  }
  return caps.filter((c) => c.end - c.start > 0.1);
}

/** Default caption settings for a style + format. */
export function captionDefaults(style, aspect) {
  const [aw, ah] = ASPECTS[aspect] || ASPECTS['16:9'];
  const vertical = aw / ah < 1;
  const c = style?.caption || {};
  return {
    font: c.font || 'Sora',
    weight: c.weight || 800,
    size: c.size || 64,
    color: c.color || '#ffffff',
    emphasisColor: c.emphasisColor || '#ffe27a',
    gradient: c.gradient || null,
    glowColor: c.glowColor || null,
    stroke: c.stroke || null,
    strokeWidth: c.strokeWidth || 0.14,
    bg: c.bg || null,
    shadow: c.shadow !== false,
    motion: c.motion || 'pop-chars',
    highlight: c.highlight || c.emphasisColor || '#ffe27a',
    trackBox: c.trackBox || null,
    y: vertical ? 0.74 : 0.84,
    caseMode: c.caseMode || 'as-is',
    maxWords: c.maxWords || (vertical ? 3 : 5),
    offset: 0,
    emphasis: true,
  };
}

let mctx;
function fitSize(text, st, frameW) {
  mctx ||= document.createElement('canvas').getContext('2d');
  mctx.font = `${st.italic ? 'italic ' : ''}${st.weight} ${st.size}px "${st.font}", Inter, sans-serif`;
  const w = mctx.measureText(text).width + (st.bg ? st.size * 0.8 : 0);
  return w > frameW * 0.88 ? (st.size * frameW * 0.88) / w : st.size;
}

/**
 * (Re)build the caption clips of a project draft from `d.captions`.
 * Called by FLARE 1.0 after an edit, and by the caption controls after any change.
 */
export function rebuildCaptions(d) {
  const cap = d.captions;
  // remove existing caption clips (and their now-empty auto track)
  d.clips = d.clips.filter((c) => c.name !== 'Caption');
  if (!cap?.words?.length || cap.enabled === false) return 0;
  const s = cap.settings;
  const [aw, ah] = ASPECTS[d.aspect] || ASPECTS['16:9'];
  const frameW = (aw / ah) * 1080;
  const vertical = aw / ah < 1;
  const groups = cap.edits?.length
    ? cap.edits
    : groupCaptions(cap.words, { maxWords: s.maxWords, maxChars: vertical ? 18 : 30, caseMode: s.caseMode, offset: s.offset });
  let track = d.tracks.find((t) => t.id === cap.trackId);
  if (!track) {
    track = { id: cap.trackId || uid('v'), kind: 'video', name: 'V', muted: false, hidden: false, locked: false, auto: true };
    cap.trackId = track.id;
    d.tracks.unshift(track); // captions sit on top of everything
  }
  const base = { trackBox: s.trackBox || null, font: s.font, weight: s.weight, color: s.color, gradient: s.gradient, glowColor: s.glowColor, stroke: s.stroke, strokeWidth: s.strokeWidth, bg: s.bg, shadow: s.shadow, highlight: s.highlight, emphasisColor: s.emphasis ? s.emphasisColor : null, align: 'center', x: 0.5, y: s.y, letter: 0, italic: s.font === 'Instrument Serif', animation: 'none' };
  // one consistent size: fit the longest caption
  const longest = groups.reduce((a, g) => (g.text.length > a.length ? g.text : a), '');
  const size = Math.round(fitSize(longest, { ...base, size: s.size }, frameW) * 10) / 10;
  const scores = cap.scores || {};
  groups.forEach((g) => {
    let emphasis = [];
    if (s.emphasis) {
      let best = null;
      let bs = 0.3;
      for (const w of g.text.split(/\s+/)) {
        const sc = scores[w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')] || 0;
        if (sc > bs) {
          bs = sc;
          best = w;
        }
      }
      if (best) emphasis = [best];
    }
    d.clips.push(
      makeClip('text', {
        trackId: track.id,
        name: 'Caption',
        start: +g.start.toFixed(3),
        in: 0,
        out: +Math.max(0.1, g.end - g.start).toFixed(3),
        text: { ...base, size, content: g.text, motion: s.motion === 'none' ? null : s.motion, wordTimes: g.wordTimes, emphasis },
      }),
    );
  });
  return groups.length;
}

/* ------------------------------------------------------------------ */
/* Caption editing actions (used by the caption controls)              */
/* ------------------------------------------------------------------ */

/** The caption list as currently shown (manual edits, or the automatic grouping). */
export function captionGroups(p = getProject()) {
  const cap = p.captions;
  if (!cap?.words?.length) return [];
  if (cap.edits?.length) return cap.edits;
  const [aw, ah] = ASPECTS[p.aspect] || ASPECTS['16:9'];
  const s = cap.settings;
  return groupCaptions(cap.words, { maxWords: s.maxWords, maxChars: aw / ah < 1 ? 18 : 30, caseMode: s.caseMode, offset: s.offset });
}

/** Change caption style settings. `regroup` settings (words per caption, case, offset) reset manual edits. */
export function setCaptionSettings(patch, { live = false } = {}) {
  update(
    (d) => {
      if (!d.captions) return false;
      const regroup = ['maxWords', 'caseMode', 'offset'].some((k) => k in patch);
      d.captions.settings = { ...d.captions.settings, ...patch };
      if (regroup) d.captions.edits = null;
      rebuildCaptions(d);
    },
    { history: !live },
  );
}

export function setCaptionsEnabled(on) {
  update((d) => {
    if (!d.captions) return false;
    d.captions.enabled = on;
    rebuildCaptions(d);
  });
}

/** Edit one caption's text / start / end (switches the list to manual edits). */
export function editCaption(i, patch) {
  update((d) => {
    if (!d.captions) return false;
    const groups = captionGroups(d).map((g) => ({ ...g, wordTimes: [...g.wordTimes] }));
    const g = groups[i];
    if (!g) return false;
    if (patch.text != null && patch.text !== g.text) {
      g.text = patch.text;
      // re-time words evenly when the wording changes
      const n = Math.max(1, g.text.split(/\s+/).filter(Boolean).length);
      const span = Math.max(0.1, g.end - g.start - 0.15);
      g.wordTimes = Array.from({ length: n }, (_, k) => +((span * k) / n).toFixed(3));
    }
    // word times are relative to the caption start, so moving the start moves the words with it
    if (patch.start != null) g.start = Math.max(0, Math.min(patch.start, g.end - 0.1));
    if (patch.end != null) g.end = Math.max(g.start + 0.1, patch.end);
    groups.sort((a, b) => a.start - b.start);
    d.captions.edits = groups;
    rebuildCaptions(d);
  });
}

export function deleteCaption(i) {
  update((d) => {
    if (!d.captions) return false;
    const groups = captionGroups(d);
    groups.splice(i, 1);
    d.captions.edits = groups;
    rebuildCaptions(d);
  });
}

/** Back to FLARE 1.0's automatic, word-synced grouping. */
export function resetCaptionEdits() {
  update((d) => {
    if (!d.captions) return false;
    d.captions.edits = null;
    rebuildCaptions(d);
  });
}
