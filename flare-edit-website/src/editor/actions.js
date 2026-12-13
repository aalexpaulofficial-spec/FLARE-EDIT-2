import { CHROMA_DEFAULT } from './engine/srcfx.js';
import {
  getProject, getUI, update, setUI, toast, undo, makeClip, uid, clipEnd, clipDuration, freeSlot, overlaps, trackAccepts, VISUAL_KINDS, renumberTracks, checkpoint,
} from './store.js';
import { timeStore } from './timeStore.js';
import { engine } from './engine/engine.js';
import { FEATURE_TIER, FEATURE_LABEL, MAX_VIDEO_TRACKS, trackLimit, editionById, editionByTier, editionSlug, canUse } from './features.js';
import { effectById, transitionById, TITLE_TEMPLATES, SPLIT_LAYOUTS, MASK_DEFAULTS, getMasks } from './library.js';
import { splitById, polyBox, emptySlot } from './splits.js';
import { filterById } from './engine/filters.js';
import './plantiers.js'; // plan tiers for the five creative libraries

/* ------------------------------------------------------------------ */
/* Edition gating                                                     */
/* ------------------------------------------------------------------ */
const formatT = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
export const tier = () => editionById(getUI().version).tier;

/** Returns true when allowed; otherwise opens the free-switch dialog. */
export function requireFeature(feature, label) {
  if (canUse(tier(), feature)) return true;
  const need = editionByTier(FEATURE_TIER[feature]);
  setUI({ modal: { type: 'upgrade', feature, label: label || FEATURE_LABEL[feature] || feature, edition: need.id } });
  return false;
}
/**
 * Room for one more video / audio track on this plan? If not, offer the next plan up
 * (FREE 2 → PLUS 4 → PRO 8 → ULTRA unlimited). Titles tracks are never limited.
 */
function roomForTrack(kind, project) {
  const t = tier();
  const max = trackLimit(kind, t);
  const count = project.tracks.filter((x) => x.kind === kind).length;
  if (count < max) return true;
  const word = kind === 'video' ? 'video' : 'audio';
  requireTier(t + 1, `More than ${max} ${word} tracks — ${editionByTier(t + 1)?.short || 'ULTRA'} gives you ${Number.isFinite(trackLimit(kind, t + 1)) ? trackLimit(kind, t + 1) : 'unlimited'}`);
  return false;
}

export function requireTier(t, label) {
  if (tier() >= t) return true;
  const need = editionByTier(t);
  setUI({ modal: { type: 'upgrade', label, edition: need.id } });
  return false;
}

/** Switch edition — only to one you own; anything higher opens the plan & checkout screen. */
export function setVersion(id) {
  const e = editionById(id);
  if (e.tier > (getUI().owned || 0)) {
    setUI({ modal: { type: 'upgrade', label: e.name, edition: e.id } });
    return false;
  }
  setUI({ version: e.id, modal: null });
  const url = new URL(location.href);
  url.searchParams.set('v', editionSlug(e.id));
  history.replaceState(null, '', url);
  toast(`${e.name} active`, e.tagline);
  return true;
}

/* ------------------------------------------------------------------ */
/* Selection                                                          */
/* ------------------------------------------------------------------ */
// Selecting a clip leaves mask-editing mode (select a mask layer again to edit it on the preview).
/**
 * Select a clip. Picking a different clip opens its own Inspector tab (Filmora): audio clips → Audio,
 * everything visual → Video. Re-clicking the same clip keeps whatever tab you're on (e.g. Color).
 */
export const select = (id) => {
  const ui = getUI();
  const patch = { selectedId: id, maskEdit: false, multiSel: [] };
  if (id && id !== ui.selectedId) {
    const c = getProject().clips.find((x) => x.id === id);
    if (c) patch.inspTab = c.kind === 'audio' ? 'audio' : 'video';
  }
  setUI(patch);
};
export const selectedClip = () => getProject().clips.find((c) => c.id === getUI().selectedId) || null;

/* ------------------------------------------------------------------ */
/* Adding content                                                     */
/* ------------------------------------------------------------------ */
// Visual clips default to the base layer (V1, the bottom-most video track).
const firstTrack = (p, kind) => {
  const ok = p.tracks.filter((t) => trackAccepts(t, kind) && !t.locked);
  return VISUAL_KINDS.has(kind) ? ok[ok.length - 1] : ok[0];
};

function place(p, clip, trackId, start) {
  const track = p.tracks.find((t) => t.id === trackId && trackAccepts(t, clip.kind)) || firstTrack(p, clip.kind);
  clip.trackId = track.id;
  clip.start = freeSlot(p.clips, track.id, start ?? 0, clipDuration(clip));
  p.clips.push(clip);
  return clip;
}

export function addMedia(mediaId, { trackId, start } = {}) {
  const media = getProject().media.find((m) => m.id === mediaId);
  if (!media) return;
  const kind = media.type;
  let id;
  update((p) => {
    const clip = makeClip(kind, { mediaId, name: media.name, out: media.duration || 5 });
    const s = start ?? (trackId ? 0 : p.clips.filter((c) => c.trackId === (firstTrack(p, kind)?.id)).reduce((m, c) => Math.max(m, clipEnd(c)), 0));
    place(p, clip, trackId, s);
    id = clip.id;
  });
  select(id);
  return id;
}

/** Visual clips that can carry titles (top-level only). */
export const canHostTitle = (c) => c && !c.parentId && VISUAL_KINDS.has(c.kind);

/**
 * Decide which track a title goes on (works on a draft project):
 *  1. the track it was dropped on, if that spot is free;
 *  2. otherwise an existing Titles track with room at that time;
 *  3. otherwise a new Titles track, created just above the track it was dropped on.
 */
/**
 * Pick the video layer for a title / effect layer (works on a draft project). Like Filmora:
 *  1. the video track it was dropped on, if that time is free;
 *  2. otherwise the nearest video track ABOVE it with room;
 *  3. otherwise a new video track created right above (removed again automatically when empty).
 */
/** Free time on a track starting at `start` (0 if something is already there). */
export function gapAt(p, trackId, start) {
  const list = p.clips.filter((c) => c.trackId === trackId && !c.parentId);
  if (list.some((c) => start >= c.start - 1e-6 && start < clipEnd(c) - 1e-6)) return 0;
  const next = list.filter((c) => c.start > start).sort((a, b) => a.start - b.start)[0];
  return next ? next.start - start : Infinity;
}

export function videoLayerFor(p, trackId, start, dur) {
  const fits = (t) => t && t.kind === 'video' && !t.locked && !overlaps(p.clips, t.id, start, dur);
  const videos = p.tracks.filter((t) => t.kind === 'video');
  let target = p.tracks.find((t) => t.id === trackId);
  if (!target || target.kind !== 'video') target = videos[videos.length - 1]; // V1 (bottom) by default
  if (!target) {
    const base = { id: uid('v'), kind: 'video', name: 'V1', muted: false, hidden: false, locked: false };
    p.tracks.unshift(base);
    return { track: base, created: true, dur };
  }
  if (fits(target)) return { track: target, created: false, dur };
  // Shorten to fill the gap where it was dropped (at least 1s), instead of jumping to another layer.
  const gap = !target.locked ? gapAt(p, target.id, start) : 0;
  if (gap >= 1) return { track: target, created: false, dur: Math.min(dur, gap) };
  const idx = p.tracks.indexOf(target);
  for (let i = idx - 1; i >= 0; i--) if (fits(p.tracks[i])) return { track: p.tracks[i], created: false, dur };
  const track = { id: uid('v'), kind: 'video', name: 'V', muted: false, hidden: false, locked: false, auto: true };
  p.tracks.splice(idx, 0, track); // directly above the track it was dropped on
  renumberTracks(p); // V1 = bottom layer, numbers go up with the stack
  return { track, created: true, dur };
}
/** Back-compat alias used by AI captions. */
export const titleTrackFor = videoLayerFor;

/** Add a title clip to a video layer at `start` (defaults to the playhead). */
export function addTitle(templateId, { trackId, start } = {}) {
  const tpl = TITLE_TEMPLATES.find((t) => t.id === templateId);
  if (!tpl) return;
  if (tpl.tier > tier() && !requireTier(tpl.tier, `${tpl.name} title`)) return;
  const at = Math.max(0, start ?? timeStore.get().t);
  const dur = 4;
  let id;
  let made = null;
  update((p) => {
    const { track, created, dur: d } = videoLayerFor(p, trackId, at, dur);
    const clip = makeClip('text', { name: tpl.name, out: d, text: structuredClone(tpl.text), trackId: track.id, start: at });
    p.clips.push(clip);
    id = clip.id;
    made = { name: track.name, created };
  });
  select(id);
  toast(`“${tpl.name}” added on ${made.name}`, made.created ? `New video layer ${made.name} created above for it.` : 'Drag to move, drag the ends to trim.');
  return id;
}

/** Drop an effect as its own layer on a video track: it affects every layer below it. */
export function addEffectLayer(effectId, { trackId, start, dur = 4 } = {}) {
  const def = effectById(effectId);
  if (!def) return;
  if (!requireTier(def.tier, def.name)) return;
  const at = Math.max(0, start ?? timeStore.get().t);
  let id;
  let made = null;
  update((p) => {
    const { track, created, dur: d } = videoLayerFor(p, trackId, at, dur);
    const clip = makeClip('effect', { name: def.name, out: d, trackId: track.id, start: at, fx: { type: effectId, amount: 1 } });
    p.clips.push(clip);
    id = clip.id;
    made = { name: track.name, created };
  });
  select(id);
  toast(`${def.name} layer added on ${made.name}`, 'It affects everything below it while it plays — drag to move, drag the ends to trim.');
  return id;
}

/** A filter as its own clip on the timeline (Filmora-style): it colours everything below it while it plays. */
export function addFilterLayer(filterId, { trackId, start, dur = 4 } = {}) {
  const def = filterById(filterId);
  if (!def) return;
  if (!requireTier(def.tier || 1, `${def.name} filter`)) return;
  const at = Math.max(0, start ?? timeStore.get().t);
  let id;
  let made = null;
  update((p) => {
    const { track, created, dur: d } = videoLayerFor(p, trackId, at, dur);
    const clip = makeClip('effect', { name: def.name, out: d, trackId: track.id, start: at, fx: { type: 'filter', amount: 1 }, filter: { id: def.id, amount: 1 } });
    p.clips.push(clip);
    id = clip.id;
    made = { name: track.name, created };
  });
  select(id);
  toast(`${def.name} filter added on ${made.name}`, 'It colours everything below it while it plays — drag to move, drag the ends to trim.');
  return id;
}

/** Keep a clip's titles inside its time range (after trims). */
function clampChildren(p, parent) {
  const s = parent.start;
  const e = clipEnd(parent);
  for (const ch of p.clips.filter((c) => c.parentId === parent.id)) {
    ch.trackId = parent.trackId;
    const d = Math.min(clipDuration(ch), e - s);
    ch.start = Math.min(Math.max(ch.start, s), e - d);
    ch.out = ch.in + Math.max(0.3, d) * (ch.speed || 1);
  }
}
export function clampTitles(parentId) {
  update((p) => {
    const parent = p.clips.find((c) => c.id === parentId);
    if (!parent) return false;
    clampChildren(p, parent);
  }, { history: false });
}

export function addGenerated(gen, { name, duration = 5, trackId, start, kind = 'generated' } = {}) {
  let id;
  update((p) => {
    const clip = makeClip(kind, { name: name || 'Background', out: duration, gen });
    place(p, clip, trackId, start ?? timeStore.get().t);
    id = clip.id;
  });
  select(id);
  return id;
}

/* ------------------------------------------------------------------ */
/* Editing                                                            */
/* ------------------------------------------------------------------ */
export function setClip(id, mutator, opts) {
  update((p) => {
    const c = p.clips.find((x) => x.id === id);
    if (!c) return false;
    return mutator(c, p);
  }, opts);
}

export function splitAt(id, t) {
  const p = getProject();
  const c = p.clips.find((x) => x.id === id);
  if (!c || t <= c.start + 0.05 || t >= clipEnd(c) - 0.05) return false;
  let newId;
  update((d) => {
    const a = d.clips.find((x) => x.id === id);
    const cut = a.in + (t - a.start) * a.speed;
    const b = { ...structuredClone(a), id: uid('clip'), start: t, in: cut, transitionIn: null };
    const lc = t - a.start; // cut point in clip-local time
    a.out = cut;
    a.transitionOut = null;
    b.keyframes = shiftKeyframes(a.keyframes, -lc);
    // Split time-ranged effects between the two pieces.
    a.effects = a.effects.filter((fx) => fx.start == null || fx.start < lc).map((fx) => (fx.start == null ? fx : { ...fx, dur: Math.min(fx.dur ?? Infinity, lc - fx.start) }));
    b.effects = b.effects
      .filter((fx) => fx.start == null || fx.start + (fx.dur ?? Infinity) > lc)
      .map((fx) => (fx.start == null ? { ...fx, id: uid('fx') } : { ...fx, id: uid('fx'), start: Math.max(0, fx.start - lc), dur: fx.dur == null ? null : fx.start + fx.dur - lc - Math.max(0, fx.start - lc) }));
    d.clips.push(b);
    newId = b.id;
    // Titles that start after the cut now belong to the right-hand piece.
    d.clips.forEach((ch) => ch.parentId === a.id && ch.start >= t - 1e-6 && (ch.parentId = b.id));
  });
  return newId;
}

const shiftKeyframes = (kf, dt) =>
  Object.fromEntries(Object.entries(kf || {}).map(([k, arr]) => [k, arr.map((f) => ({ ...f, t: f.t + dt })).filter((f) => f.t >= 0)]));

/** Split the selected clip (or every clip under the playhead) at the playhead. */
export function splitAtPlayhead() {
  const t = timeStore.get().t;
  const sel = selectedClip();
  if (sel && !sel.parentId && t > sel.start + 0.05 && t < clipEnd(sel) - 0.05) {
    splitAt(sel.id, t);
    return;
  }
  const under = getProject().clips.filter((c) => !c.parentId && t > c.start + 0.05 && t < clipEnd(c) - 0.05);
  if (!under.length) return toast('Nothing to split', 'Place the playhead over a clip.');
  under.forEach((c) => splitAt(c.id, t));
}

export function deleteClip(id = getUI().selectedId, ripple = false) {
  if (!id) return;
  const gone = getProject().clips.find((x) => x.id === id);
  update((p) => {
    const c = p.clips.find((x) => x.id === id);
    if (!c) return false;
    const d = clipDuration(c);
    // Deleting a clip also removes the titles on it.
    p.clips = p.clips.filter((x) => x.id !== id && x.parentId !== id);
    if (ripple && !c.parentId) p.clips.forEach((x) => x.trackId === c.trackId && x.start >= clipEnd(c) - 1e-6 && (x.start -= d));
  });
  select(null);
  if (gone) toast(ripple ? 'Clip deleted · gap closed' : 'Clip deleted', `“${clipLabel(gone)}” was removed from the timeline.`, 'info', { action: { label: 'Undo', run: undo } });
}

/** Display name of a clip (file extension dropped). */
export const clipLabel = (c) => (c?.name || c?.kind || 'Clip').replace(/\.[a-z0-9]{2,4}$/i, '');

export function duplicateClip(id = getUI().selectedId) {
  const c = getProject().clips.find((x) => x.id === id);
  if (!c) return;
  let nid;
  update((p) => {
    const copy = { ...structuredClone(c), id: uid('clip') };
    if (c.parentId) {
      // Duplicate a title within the same clip, right after the original if it fits.
      const host = p.clips.find((x) => x.id === c.parentId);
      const he = host ? clipEnd(host) : clipEnd(c) + clipDuration(c);
      copy.start = Math.min(clipEnd(c), Math.max(host?.start ?? 0, he - clipDuration(c)));
    } else {
      copy.start = freeSlot(p.clips, c.trackId, clipEnd(c), clipDuration(c));
      const shift = copy.start - c.start;
      p.clips.filter((x) => x.parentId === c.id).forEach((ch) => p.clips.push({ ...structuredClone(ch), id: uid('clip'), parentId: copy.id, start: ch.start + shift }));
    }
    p.clips.push(copy);
    nid = copy.id;
  });
  select(nid);
}

/** Move a clip; returns false if the destination is occupied. */
export function moveClip(id, trackId, start, opts) {
  const p = getProject();
  const c = p.clips.find((x) => x.id === id);
  const track = p.tracks.find((t) => t.id === trackId);
  if (!c || !track || !trackAccepts(track, c.kind) || track.locked) return false;
  const s = Math.max(0, start);
  if (overlaps(p.clips, trackId, s, clipDuration(c), id)) return false;
  update((p2) => {
    const x = p2.clips.find((y) => y.id === id);
    const dt = s - x.start;
    x.trackId = trackId;
    x.start = s;
    p2.clips.forEach((ch) => ch.parentId === id && ((ch.start += dt), (ch.trackId = trackId)));
  }, opts);
  return true;
}

/**
 * Apply an effect to a video/image clip. Shown as its own bar in the Effects row.
 * `at` (timeline seconds) starts the effect there for `dur` seconds; otherwise it covers the clip.
 */
export function applyEffect(clipId, effectId, { at, dur, o } = {}) {
  const def = effectById(effectId);
  const c = getProject().clips.find((x) => x.id === clipId);
  if (!def) return;
  if (!c) return toast('Select a clip first', 'Click a clip on the timeline, then choose an effect.');
  if (c.kind === 'audio' || c.kind === 'text') return toast('Effects apply to video and image clips', 'Drop the effect onto a clip in the Video section.');
  if (!requireTier(def.tier, def.name)) return;
  const cd = clipDuration(c);
  if (def.vfx) {
    // Viral effects run in a short window (1.5–4 s works best), starting at the playhead / drop point.
    const t = at ?? timeStore.get().t;
    const start = Math.min(Math.max(0, t - c.start), Math.max(0, cd - 0.5));
    const opts = Object.fromEntries(Object.entries({ ...def.opts, ...(o || {}) }).filter(([, v]) => v !== '' && v != null));
    let id;
    setClip(clipId, (x) => {
      const fx = { id: uid('fx'), type: effectId, amount: 1, start: +start.toFixed(3), dur: +Math.max(0.3, Math.min(dur ?? 3, cd - start)).toFixed(3), o: opts };
      id = fx.id;
      x.effects.push(fx);
    });
    import('./ai/runtime.js').then((rt) => rt.loadSegmenter()).catch(() => {});
    import('./engine/vfx/core.js').then((m) => m.ensureFxFonts().then(() => engine.requestDraw()));
    toast(`${def.name} added`, `${(Math.min(dur ?? 3, cd - start)).toFixed(1)}s from ${formatT(c.start + start)} on ${c.name || 'the clip'} — edit its text and timing in the Inspector.`);
    return id;
  }
  setClip(clipId, (x) => {
    if (at != null) {
      // Optional partial range (clip-local seconds).
      const start = Math.min(Math.max(0, at - x.start), Math.max(0, cd - 0.5));
      x.effects.push({ id: uid('fx'), type: effectId, amount: 1, start: +start.toFixed(3), dur: +Math.min(dur ?? 4, cd - start).toFixed(3) });
    } else {
      if (x.effects.some((e) => e.type === effectId && e.start == null)) return false;
      // Template effects rebuild the whole picture, so a clip carries one at a time.
      if (def.compose) x.effects = x.effects.filter((e) => !effectById(e.type)?.compose);
      x.effects.push({ id: uid('fx'), type: effectId, amount: 1 }); // whole clip
    }
  });
  if (def.sfx) addSfx(def.sfx, at ?? c.start); // effects with sound (e.g. Arc Whoosh SFX) bring a real audio clip
  toast(`${def.name} applied to ${c.name || 'clip'}`, def.sfx ? 'Its whoosh sound was added on an audio track. Adjust strength in the Inspector.' : 'Shown on the clip in the timeline — click × on it to remove, or adjust strength in the Inspector.');
}

export function applyTransition(clipId, transitionId, edge = 'in', duration = 0.8) {
  const def = transitionById(transitionId);
  const c = getProject().clips.find((x) => x.id === clipId);
  if (!def) return;
  if (!c) return toast('Select a clip first', 'Then choose a transition.');
  if (c.kind === 'audio') return toast('Transitions apply to visual clips. Use fades for audio.');
  if (!requireTier(def.tier, def.name)) return;
  let d = 0;
  // Like Filmora: a transition on a cut is centred on it (half before, half after), when the clip before allows.
  const prev = edge !== 'out' && getProject().clips.find((o) => o.id !== c.id && o.trackId === c.trackId && !o.parentId && Math.abs(clipEnd(o) - c.start) < 0.06);
  setClip(clipId, (x) => {
    d = Math.min(duration, clipDuration(x) / 2, prev ? clipDuration(prev) : Infinity);
    const offset = prev ? -Math.min(d / 2, clipDuration(prev) / 2) : 0;
    x[edge === 'out' ? 'transitionOut' : 'transitionIn'] = { type: transitionId, duration: d, ...(edge !== 'out' ? { offset: +offset.toFixed(3) } : {}) };
  });
  if (def.sfx) {
    // "SFX" transitions bring their own sound: a real audio clip placed on the cut.
    const cut = edge === 'out' ? clipEnd(c) - d : c.start;
    addSfx(def.sfx, Math.max(0, cut - (def.sfx === 'whoosh' ? Math.max(0, 0.6 - d / 2) : 0.05)));
  }
  toast(`${def.name} added`, def.sfx ? `Its ${{ thunder: 'thunder', whoosh: 'whoosh', shutter: 'camera-shutter', glitch: 'glitch', boom: 'impact boom', impact: 'glass smash', pageflip: 'page flip', zap: 'laser zap', pop: 'party pop', chime: 'magic chime', swish: 'swish', beep: 'countdown beep', crackle: 'fire crackle' }[def.sfx] || 'sound'} sound was added on an audio track.` : edge === 'out' ? 'Applied to the end of the clip.' : 'Applied to the start of the clip.');
}

/** Put a synthesized sound effect on a free audio track at `at` seconds. */
export async function addSfx(kind, at) {
  const { synthSfx, SFX_FILE } = await import('./engine/fxpack.js');
  const { importFiles } = await import('./engine/media.js');
  const name = SFX_FILE[kind] || 'Whoosh SFX.wav';
  let m = getProject().media.find((x) => x.name === name);
  if (!m) [m] = await importFiles([synthSfx(kind)]);
  if (!m) return;
  update((p) => {
    let track = p.tracks.find((t) => t.kind === 'audio' && !t.locked && gapAt(p, t.id, at) >= m.duration);
    if (!track) {
      track = { id: uid('a'), kind: 'audio', name: `A${p.tracks.filter((t) => t.kind === 'audio').length + 1}`, muted: false, hidden: false, locked: false, volume: 1 };
      p.tracks.push(track);
    }
    p.clips.push({ ...makeClip('audio', { mediaId: m.id, name: m.name, out: m.duration }), trackId: track.id, start: at });
  });
}

/** Apply a split-screen layout to the visual clips under the playhead (one per video track). */
export function applySplitLayout(layoutId) {
  const layout = SPLIT_LAYOUTS.find((l) => l.id === layoutId);
  const p = getProject();
  const t = timeStore.get().t;
  const videoTracks = p.tracks.filter((tr) => tr.kind === 'video').reverse(); // V1 first
  // Only footage takes part in split screen (titles / effect layers stay as overlays).
  const picks = videoTracks.map((tr) => p.clips.find((c) => !c.parentId && VISUAL_KINDS.has(c.kind) && c.trackId === tr.id && t >= c.start && t < clipEnd(c))).filter(Boolean);
  if (picks.length < 2) {
    toast('Add clips on more video tracks', `“${layout.name}” needs ${layout.slots.length} clips stacked at the playhead (V1, V2…). Drag media onto V2 above your clip.`);
    return;
  }
  const n = Math.min(layout.slots.length, picks.length);
  update((d) => {
    picks.slice(0, n).forEach((pc, i) => {
      const c = d.clips.find((x) => x.id === pc.id);
      c.rect = { ...layout.slots[i] };
      c.fit = 'cover';
      c.transform = { ...c.transform, x: 0, y: 0, scale: 1, rotation: 0 };
    });
  });
  toast(`${layout.name} applied`, `${n} clip${n > 1 ? 's' : ''} arranged. Drag clips to other tracks to swap slots.`);
}

export function clearSplitLayout() {
  const t = timeStore.get().t;
  update((d) => {
    d.clips.forEach((c) => {
      if (t >= c.start && t < clipEnd(c)) {
        c.rect = null;
        c.poly = null;
        c.layout = null;
      }
    });
  });
}

/**
 * Apply a split-screen template (Filmora-style): the clips under the playhead fill the
 * slots; if there are fewer clips than slots, the next clips in the project are moved
 * onto their own video layers at the same time (trimmed to match) and fill the rest.
 */
export function applySplitTemplate(templateId, at) {
  const tpl = splitById(templateId);
  if (!tpl) return;
  if (!requireTier(tpl.tier || 1, tpl.name)) return;
  const p = getProject();
  const t0 = at ?? timeStore.get().t;
  const N = tpl.slots.length;
  const foot = (c) => !c.parentId && VISUAL_KINDS.has(c.kind) && c.kind !== 'text';
  const bottomUp = p.tracks.filter((tr) => tr.kind === 'video').reverse();
  let picks = bottomUp.map((tr) => p.clips.find((c) => foot(c) && c.trackId === tr.id && t0 >= c.start && t0 < clipEnd(c))).filter(Boolean);
  if (!picks.length) {
    const sel = p.clips.find((c) => c.id === getUI().selectedId && foot(c)) || p.clips.filter(foot).sort((a, b) => a.start - b.start)[0];
    if (!sel) return toast('Add clips first', `${tpl.name} arranges your video and image clips into ${N} frames.`);
    picks = [sel];
  }
  const base = picks[0];
  const start = base.start;
  const dur = clipDuration(base);
  const used = new Set(picks.map((c) => c.id));
  const after = (c) => (c.start >= start ? 0 : 1);
  const extra = p.clips.filter((c) => foot(c) && !used.has(c.id)).sort((a, b) => after(a) - after(b) || a.start - b.start);
  const maxTracks = trackLimit('video', tier());
  let missing = 0;
  update((d) => {
    const busy = (trackId, selfId) => d.clips.some((c) => c.trackId === trackId && !c.parentId && c.id !== selfId && c.start < start + dur - 1e-6 && clipEnd(c) > start + 1e-6);
    const chosen = picks.map((c) => c.id);
    for (const ex of extra) {
      if (chosen.length >= N) break;
      const c = d.clips.find((x) => x.id === ex.id);
      let tr = d.tracks
        .filter((t) => t.kind === 'video' && !t.locked)
        .reverse()
        .find((t) => !busy(t.id, c.id));
      if (!tr) {
        if (d.tracks.filter((t) => t.kind === 'video').length >= maxTracks) break;
        tr = { id: uid('v'), kind: 'video', name: 'V', muted: false, hidden: false, locked: false };
        d.tracks.splice(d.tracks.findIndex((t) => t.kind === 'video'), 0, tr); // new top layer
        renumberTracks(d);
      }
      const dt = start - c.start;
      d.clips.filter((k) => k.parentId === c.id).forEach((k) => {
        k.start += dt;
        k.trackId = tr.id;
      });
      c.trackId = tr.id;
      c.start = start;
      if (clipDuration(c) > dur) c.out = c.in + dur * (c.speed || 1);
      chosen.push(c.id);
    }
    missing = Math.max(0, N - chosen.length);
    // Slot 1 = bottom layer, last slot = top layer (so inset / overlay slots sit above).
    const order = d.tracks.filter((t) => t.kind === 'video').reverse().map((t) => t.id);
    const list = chosen.map((id) => d.clips.find((x) => x.id === id)).sort((a, b) => order.indexOf(a.trackId) - order.indexOf(b.trackId));
    list.forEach((c, i) => {
      const slot = tpl.slots[i];
      c.rect = polyBox(slot);
      c.poly = slot.map((pt) => [...pt]);
      c.layout = tpl.id;
      c.fit = 'cover';
      c.transform = { ...c.transform, x: 0, y: 0, scale: 1, rotation: 0 };
    });
  });
  engine.seek(Math.max(start, Math.min(t0, start + dur - 0.01)));
  toast(`${tpl.name} applied`, missing ? `${N - missing} of ${N} frames filled — add ${missing} more clip${missing > 1 ? 's' : ''} to fill the rest.` : `${N} clips arranged into the layout. Drag clips between layers to swap frames.`);
}

/**
 * Add a video / audio track at the top or bottom of its group (Filmora-style drop above / below).
 * Video tracks stay above audio tracks. Returns the new track id (or null at the track limit).
 */
export function insertTrack(kind, where = 'top') {
  const p = getProject();
  if ((kind === 'video' || kind === 'audio') && !roomForTrack(kind, p)) return null;
  const id = uid(kind === 'audio' ? 'a' : 'v');
  update((d) => {
    const t = { id, kind, name: '', muted: false, hidden: false, locked: false, ...(kind === 'audio' ? { volume: 1 } : {}) };
    const idx = d.tracks.map((x) => x.kind);
    if (kind === 'video') {
      const first = idx.indexOf('video');
      const last = idx.lastIndexOf('video');
      d.tracks.splice(where === 'top' ? Math.max(0, first) : last + 1 || 0, 0, t);
    } else {
      const firstA = idx.indexOf('audio');
      d.tracks.splice(where === 'top' && firstA >= 0 ? firstA : d.tracks.length, 0, t);
    }
    renumberTracks(d);
  });
  return id;
}

/** Rename a track (an empty name goes back to the automatic “Video N / Audio N”). */
export function renameTrack(id, name) {
  const before = getProject().tracks.find((x) => x.id === id)?.name;
  update((d) => {
    const t = d.tracks.find((x) => x.id === id);
    if (!t) return false;
    const n = String(name || '').trim().slice(0, 24);
    t.custom = !!n;
    if (n) t.name = n;
    renumberTracks(d);
  });
  const after = getProject().tracks.find((x) => x.id === id)?.name;
  if (after && after !== before) toast('Track renamed', `“${before}” is now “${after}”.`);
}

/** Delete a track and the clips on it. Video 1 and Audio 1 are permanent. */
export function deleteTrack(id) {
  const t = getProject().tracks.find((x) => x.id === id);
  if (!t) return;
  if (t.base) return toast(`${t.name} can’t be deleted`, 'The first video, text and audio tracks are always kept.');
  const n = getProject().clips.filter((c) => c.trackId === id).length;
  update((d) => {
    const gone = new Set(d.clips.filter((c) => c.trackId === id).map((c) => c.id));
    d.clips = d.clips.filter((c) => !gone.has(c.id) && !gone.has(c.parentId));
    d.tracks = d.tracks.filter((x) => x.id !== id);
    renumberTracks(d);
  });
  if (getUI().selectedId && !getProject().clips.some((c) => c.id === getUI().selectedId)) setUI({ selectedId: null });
  toast(`${t.name} deleted`, n ? `${n} clip${n > 1 ? 's' : ''} removed with it.` : 'The empty track was removed.', 'info', { action: { label: 'Undo', run: undo } });
}

export function addTrack(kind) {
  const p = getProject();
  if ((kind === 'video' || kind === 'audio') && !roomForTrack(kind, p)) return;
  if (kind === 'video') {
    const count = p.tracks.filter((t) => t.kind === 'video').length;
    update((d) => {
      const n = count + 1;
      const idx = d.tracks.findIndex((t) => t.kind === 'video');
      d.tracks.splice(idx, 0, { id: uid('v'), kind: 'video', name: `V${n}`, muted: false, hidden: false, locked: false });
    });
  } else if (kind === 'audio') {
    update((d) => {
      const n = d.tracks.filter((t) => t.kind === 'audio').length + 1;
      d.tracks.push({ id: uid('a'), kind: 'audio', name: `A${n}`, muted: false, hidden: false, locked: false, volume: 1 });
    });
  } else {
    update((d) => {
      const n = d.tracks.filter((t) => t.kind === 'text').length + 1;
      d.tracks.unshift({ id: uid('t'), kind: 'text', name: n > 1 ? `Titles ${n}` : 'Titles', muted: false, hidden: false, locked: false });
    });
  }
}

export function setTrack(id, patch) {
  update((p) => {
    const t = p.tracks.find((x) => x.id === id);
    Object.assign(t, typeof patch === 'function' ? patch(t) : patch);
  });
}

/** Add / remove a keyframe for a transform property at the playhead. */
export function toggleKeyframe(clipId, prop) {
  if (!requireFeature('keyframes')) return;
  const c = getProject().clips.find((x) => x.id === clipId);
  if (!c) return;
  const local = +(timeStore.get().t - c.start).toFixed(3);
  if (local < 0 || local > clipDuration(c)) return toast('Move the playhead over the clip to set keyframes.');
  setClip(clipId, (x) => {
    const arr = (x.keyframes[prop] ||= []);
    const hit = arr.findIndex((f) => Math.abs(f.t - local) < 0.05);
    if (hit >= 0) arr.splice(hit, 1);
    else {
      const v = prop.startsWith('color.')
        ? (x.color?.[prop.slice(6)] ?? 0)
        : prop.startsWith('audio.')
          ? (x[prop.slice(6)] ?? (prop === 'audio.volume' ? 1 : 0))
          : prop.startsWith('chroma.')
            ? (x.chroma?.[prop.slice(7)] ?? CHROMA_DEFAULT[prop.slice(7)] ?? 0)
            : x.transform[prop];
      arr.push({ t: local, v });
      arr.sort((a, b) => a.t - b.t);
    }
  });
}

/** Write an audio value (volume, pan); updates the keyframe at the playhead when it is animated. */
export function setAudioValue(clipId, key, value, opts) {
  setClip(
    clipId,
    (x) => {
      const arr = x.keyframes?.[`audio.${key}`];
      if (arr?.length) {
        const local = timeStore.get().t - x.start;
        const hit = arr.find((f) => Math.abs(f.t - local) < 0.05);
        if (hit) hit.v = value;
        else {
          arr.push({ t: +local.toFixed(3), v: value });
          arr.sort((a, b) => a.t - b.t);
        }
      } else x[key] = value;
    },
    opts,
  );
}

/** Write a Chroma Key value; updates the keyframe at the playhead when that value is animated. */
export function setChromaValue(clipId, key, value, opts) {
  setClip(
    clipId,
    (x) => {
      const arr = x.keyframes?.[`chroma.${key}`];
      if (arr?.length) {
        const local = timeStore.get().t - x.start;
        const hit = arr.find((f) => Math.abs(f.t - local) < 0.05);
        if (hit) hit.v = value;
        else {
          arr.push({ t: +local.toFixed(3), v: value });
          arr.sort((a, b) => a.t - b.t);
        }
      } else x.chroma = { ...(x.chroma || {}), [key]: value };
    },
    opts,
  );
}

/** Merge settings into one of a clip's AI tools (lens, erase, relight, mosaic, chroma, portrait). */
export function setAiTool(clipId, group, patch, opts) {
  setClip(clipId, (x) => void (x[group] = { ...(x[group] || {}), ...(typeof patch === 'function' ? patch(x[group] || {}) : patch) }), opts);
}

/** Reset one AI tool on a clip (and its keyframes). */
export function resetAiTool(clipId, group) {
  setClip(clipId, (x) => {
    x[group] = null;
    for (const k of Object.keys(x.keyframes || {})) if (k.startsWith(`${group}.`)) delete x.keyframes[k];
  });
}

/** Write a colour value (−1…1); updates the keyframe at the playhead when that value is animated. */
export function setColorValue(clipId, key, value, opts) {
  setClip(
    clipId,
    (x) => {
      const arr = x.keyframes?.[`color.${key}`];
      if (arr?.length) {
        const local = timeStore.get().t - x.start;
        const hit = arr.find((f) => Math.abs(f.t - local) < 0.05);
        if (hit) hit.v = value;
        else {
          arr.push({ t: +local.toFixed(3), v: value });
          arr.sort((a, b) => a.t - b.t);
        }
      } else x.color = { ...(x.color || {}), [key]: value };
    },
    opts,
  );
}

/** Write a transform value; updates the keyframe at the playhead when the property is animated. */
export function setTransform(clipId, prop, value, opts) {
  setClip(clipId, (x) => {
    const arr = x.keyframes?.[prop];
    if (arr?.length) {
      const local = timeStore.get().t - x.start;
      const hit = arr.find((f) => Math.abs(f.t - local) < 0.05);
      if (hit) hit.v = value;
      else {
        arr.push({ t: +local.toFixed(3), v: value });
        arr.sort((a, b) => a.t - b.t);
      }
    }
    x.transform[prop] = value;
  }, opts);
}

/* ------------------------------------------------------------------ */
/* Masks — Filmora-style mask layers (Rectangle / Ellipse), no keyframes */
/* ------------------------------------------------------------------ */
/** Make sure the clip uses the mask-layer list (upgrades older single masks). */
function ensureMasks(x) {
  if (!Array.isArray(x.masks)) x.masks = getMasks(x);
  delete x.mask;
  return x.masks;
}
const MASK_VISUAL = new Set(['video', 'image', 'generated', 'color']);

/** Add a mask layer to a video/image clip and select it for editing. */
export function addMask(clipId, shape) {
  if (!requireFeature('masks')) return;
  const c = getProject().clips.find((x) => x.id === clipId);
  if (!c || !MASK_VISUAL.has(c.kind)) return toast('Masks apply to video and image clips', 'Select a clip in the Video track first.');
  const id = uid('mask');
  setClip(clipId, (x) => {
    const list = ensureMasks(x);
    const n = list.filter((m) => m.shape === shape).length + 1;
    list.push({ ...MASK_DEFAULTS, id, shape, name: `${shape === 'rect' ? 'Rectangle' : 'Ellipse'} ${n}`, ...(shape === 'rect' ? { width: 0.6, height: 0.6 } : { width: 0.5, height: 0.7 }) });
  });
  setUI({ maskId: id, maskEdit: true });
  return id;
}

export function deleteMask(clipId, maskId) {
  setClip(clipId, (x) => {
    ensureMasks(x);
    x.masks = x.masks.filter((m) => m.id !== maskId);
  });
  if (getUI().maskId === maskId) setUI({ maskId: getMasks(getProject().clips.find((c) => c.id === clipId))[0]?.id || null });
}

export const selectMask = (maskId) => setUI({ maskId, maskEdit: true });

/** Set one mask setting (no keyframes — the value applies to the whole clip). */
export function setMaskValue(clipId, maskId, prop, value, opts) {
  setClip(clipId, (x) => {
    const m = ensureMasks(x).find((k) => k.id === maskId);
    if (!m) return false;
    m[prop] = value;
  }, opts);
}

export function resetMaskProp(clipId, maskId, prop) {
  setMaskValue(clipId, maskId, prop, MASK_DEFAULTS[prop]);
}

/** Reset every setting of one mask layer (keeps its type and name). */
export function resetMask(clipId, maskId) {
  setClip(clipId, (x) => {
    const list = ensureMasks(x);
    const i = list.findIndex((k) => k.id === maskId);
    if (i < 0) return false;
    list[i] = { ...MASK_DEFAULTS, id: list[i].id, name: list[i].name, shape: list[i].shape };
  });
}

export const seek = (t) => engine.seek(t);

/**
 * Detach Audio (Filmora): the video clip's sound becomes its own audio clip on an audio track,
 * lined up with the picture, and the video clip itself goes silent. The new clip is fully
 * independent — move, trim, fade, mute or delete it on its own. Undo restores the original.
 */
export function detachAudio(clipId = getUI().selectedId) {
  const p0 = getProject();
  const c0 = p0.clips.find((c) => c.id === clipId);
  if (!c0 || c0.kind !== 'video') return null;
  const media = p0.media.find((m) => m.id === c0.mediaId);
  if (!media || media.hasAudio !== true) return toast('This clip has no audio to detach'), null;
  if (c0.audioDetached) return toast('Audio is already detached', 'The sound is on its own clip in an audio track.'), null;
  let newId = null;
  update((p) => {
    const c = p.clips.find((x) => x.id === clipId);
    const dur = clipDuration(c);
    let track = p.tracks.find((t) => t.kind === 'audio' && !t.locked && !overlaps(p.clips, t.id, c.start, dur));
    if (!track) {
      track = { id: uid('a'), kind: 'audio', name: '', muted: false, hidden: false, locked: false, volume: 1 };
      p.tracks.push(track);
      renumberTracks(p);
    }
    const a = makeClip('audio', {
      mediaId: c.mediaId,
      name: c.name || media.name,
      in: c.in,
      out: c.out,
      speed: c.speed || 1,
      volume: c.volume ?? 1,
      fadeIn: c.fadeIn || 0,
      fadeOut: c.fadeOut || 0,
      eqBass: c.eqBass || 0,
      eqTreble: c.eqTreble || 0,
    });
    a.trackId = track.id;
    a.start = c.start;
    a.detachedFrom = c.id;
    p.clips.push(a);
    c.audioDetached = true;
    newId = a.id;
  });
  toast('Audio detached', 'The sound is now its own clip on the audio track. Ctrl+Z to undo.');
  return newId;
}

/* ------------------------------------------------------------------ */
/* Copy / paste (Ctrl+C / Ctrl+V)                                     */
/* ------------------------------------------------------------------ */
let clipboard = null; // { clip, kids: [{ clip, offset }], trackKind }

export const hasClipboard = () => !!clipboard || !!groupClipboard;
let groupClipboard = null; // [{ clip, kids: [{ clip, offset }], trackKind, offset }]

/**
 * Copy a clip with everything on it — effects, transform & keyframes, colour, crop, masks, speed,
 * volume, trims (so the duration) and the titles that sit on it.
 */
export function copyClip(id = getUI().selectedId) {
  const p = getProject();
  const c = p.clips.find((x) => x.id === id);
  if (!c) return false;
  const kids = c.parentId ? [] : p.clips.filter((x) => x.parentId === c.id).map((k) => ({ clip: structuredClone(k), offset: k.start - c.start }));
  clipboard = { clip: structuredClone(c), kids, trackKind: p.tracks.find((t) => t.id === c.trackId)?.kind };
  groupClipboard = null;
  toast('Copied', `${(c.name || c.kind).replace(/\.[a-z0-9]{2,4}$/i, '')} — press Ctrl+V to paste at the playhead.`);
  return true;
}

/** Paste the copied clip at the playhead: its own track if that spot is free, else another free track, else a new one. */
export function pasteClip(at = timeStore.get().t) {
  if (groupClipboard) return pasteGroup(at);
  if (!clipboard) return toast('Nothing to paste', 'Select a clip and press Ctrl+C first.'), null;
  const src = clipboard.clip;
  const dur = clipDuration(src);
  const p = getProject();

  // A title copied off a clip goes onto whichever clip is under the playhead.
  if (src.parentId) {
    const host = p.clips.find((h) => canHostTitle(h) && at >= h.start && at < clipEnd(h));
    if (!host) return toast('Move the playhead over a clip', 'Titles are pasted onto the clip under the playhead.'), null;
    let nid;
    update((d) => {
      const x = { ...structuredClone(src), id: uid('clip'), parentId: host.id, trackId: host.trackId, start: Math.max(host.start, Math.min(at, clipEnd(host) - dur)) };
      d.clips.push(x);
      nid = x.id;
    });
    clampTitles(host.id);
    select(nid);
    return nid;
  }

  const free = (t) => t && !t.locked && trackAccepts(t, src.kind) && !overlaps(p.clips, t.id, at, dur);
  let trackId = free(p.tracks.find((t) => t.id === src.trackId)) ? src.trackId : p.tracks.find(free)?.id;
  if (!trackId) {
    trackId = insertTrack(clipboard.trackKind === 'audio' || src.kind === 'audio' ? 'audio' : 'video', src.kind === 'audio' ? 'bottom' : 'top');
    if (!trackId) return null;
  }
  let nid;
  update((d) => {
    const x = { ...structuredClone(src), id: uid('clip'), trackId, start: at, parentId: null };
    // Transitions belong to the cut a clip sat on, not to the clip — the pasted copy starts clean.
    x.transitionIn = null;
    x.transitionOut = null;
    d.clips.push(x);
    for (const k of clipboard.kids) d.clips.push({ ...structuredClone(k.clip), id: uid('clip'), parentId: x.id, trackId, start: at + k.offset });
    nid = x.id;
  });
  select(nid);
  toast('Pasted', `At ${formatT(at)} on the timeline.`);
  return nid;
}

/* ------------------------------------------------------------------ */
/* Split Screen clips (Filmora)                                        */
/* ------------------------------------------------------------------ */
/**
 * Drop a split-screen template onto the timeline as its own clip (5 s, like Filmora). It never touches
 * existing clips: its numbered slots start empty and are filled from the Inspector (Add Media) or by
 * dropping media onto a slot in the preview.
 */
export function addSplitClip(templateId, { trackId, start } = {}) {
  const tpl = splitById(templateId);
  if (!tpl) return null;
  if (!requireTier(tpl.tier || 1, tpl.name)) return null;
  const at = Math.max(0, start ?? timeStore.get().t);
  let id;
  let made;
  update((p) => {
    // slideshows: about 2.5 s per photo; layouts and single-photo motion: 5–6 s
    const want = tpl.anim?.seq ? tpl.slots.length * 2.5 : tpl.anim && tpl.slots.length > 1 ? 6 : 5;
    const { track, created, dur } = videoLayerFor(p, trackId, at, want);
    const clip = makeClip('split', { name: tpl.name, out: dur, trackId: track.id, start: at });
    clip.split = { tpl: tpl.id, slots: tpl.slots.map(() => emptySlot()), border: 0, borderColor: '#ffffff', ...(tpl.anim ? { speed: 1 } : {}) };
    p.clips.push(clip);
    id = clip.id;
    made = { name: track.name, created };
  });
  setUI({ selectedId: id, inspTab: 'video', splitSlot: 0, maskEdit: false });
  toast(`${tpl.name} added on ${made.name}`, `Select a numbered slot in the Inspector and click Add Media to fill its ${tpl.slots.length} frames.`);
  return id;
}

/** Change one slot of a split clip. */
export function setSlot(clipId, i, patch, opts) {
  setClip(
    clipId,
    (c) => {
      if (!c.split) return;
      const sl = (c.split.slots[i] ||= emptySlot());
      Object.assign(sl, typeof patch === 'function' ? patch(sl) || {} : patch);
    },
    opts,
  );
}

/** Put a video / image into a slot (resets that slot's framing). */
export function fillSlot(clipId, i, mediaId) {
  const m = getProject().media.find((x) => x.id === mediaId);
  if (!m) return;
  if (m.type !== 'video' && m.type !== 'image') return toast('Split-screen slots take videos and images', 'Use the audio track for music.');
  setClip(clipId, (c) => {
    if (!c.split) return;
    c.split.slots[i] = { ...emptySlot(), mediaId };
  });
  setUI({ splitSlot: i });
}

export const clearSlot = (clipId, i) => setSlot(clipId, i, emptySlot());


/* ------------------------------------------------------------------ */
/* Multi-selection (Ctrl+A)                                            */
/* ------------------------------------------------------------------ */
/** Select every clip on the timeline (titles riding on clips come along with their clip). */
/* ---------------------------------------------------- Copy / paste effects and size (clip right-click menu) */
/** What "Copy effects" carries: effects, filter, colour, grade, LUT, chroma key and blend mode. */
const EFFECT_KEYS = ['effects', 'filter', 'color', 'grade', 'lut', 'chroma', 'blend'];
let fxClipboard = null; // { values, from }
let sizeClipboard = null; // { dur, from } — the clip's length on the timeline
export const hasEffectsClipboard = () => !!fxClipboard;
export const hasSizeClipboard = () => !!sizeClipboard;
const shortName = (c) => (c.name || c.kind).replace(/\.[a-z0-9]{2,4}$/i, '');
const canCarryLook = (c) => c && !c.parentId && VISUAL_KINDS.has(c.kind);

/** Clips a paste goes to: every selected clip when the right-clicked one is part of the selection, else just that one. */
function pasteTargets(id) {
  const ui = getUI();
  const ids = ui.multiSel?.length && ui.multiSel.includes(id) ? ui.multiSel : [id];
  const p = getProject();
  return ids.map((x) => p.clips.find((c) => c.id === x)).filter(canCarryLook);
}

export function copyEffects(id = getUI().selectedId) {
  const c = getProject().clips.find((x) => x.id === id);
  if (!canCarryLook(c)) return toast('Nothing to copy', 'Pick a video or image clip.'), false;
  const values = {};
  for (const k of EFFECT_KEYS) if (c[k] !== undefined) values[k] = structuredClone(c[k]);
  fxClipboard = { values, from: shortName(c) };
  const n = (c.effects?.length || 0) + (c.filter ? 1 : 0) + (c.lut ? 1 : 0);
  toast('Effects copied', `${n ? `${n} effect${n === 1 ? '' : 's'} and` : 'The'} colour settings of “${fxClipboard.from}” — right-click another clip › Paste effects.`);
  return true;
}

export function pasteEffects(id = getUI().selectedId) {
  if (!fxClipboard) return toast('Nothing to paste', 'Right-click a clip › Copy effects first.'), false;
  const targets = pasteTargets(id);
  if (!targets.length) return toast('Can’t paste here', 'Effects go on video and image clips.'), false;
  const ids = new Set(targets.map((c) => c.id));
  update((p) => {
    for (const c of p.clips) {
      if (!ids.has(c.id)) continue;
      const dur = clipDuration(c);
      for (const [k, v] of Object.entries(fxClipboard.values)) c[k] = structuredClone(v);
      // Time-ranged effects: keep the ones that start inside this clip, trimmed to its length; fresh ids.
      c.effects = (c.effects || [])
        .filter((fx) => fx.start == null || fx.start < dur)
        .map((fx) => ({ ...fx, id: uid('fx'), ...(fx.start != null && fx.dur != null ? { dur: Math.min(fx.dur, dur - fx.start) } : {}) }));
    }
  });
  toast('Effects pasted', `${ids.size} clip${ids.size === 1 ? '' : 's'} now use the effects of “${fxClipboard.from}”.`, 'info', { action: { label: 'Undo', run: undo } });
  return true;
}

/** Copy size = the clip's length on the timeline (seconds). */
export function copySize(id = getUI().selectedId) {
  const c = getProject().clips.find((x) => x.id === id);
  if (!canCarryLook(c)) return toast('Nothing to copy', 'Pick a video or image clip.'), false;
  sizeClipboard = { dur: clipDuration(c), from: shortName(c) };
  toast('Size copied', `${sizeClipboard.dur.toFixed(1)}s — the length of “${sizeClipboard.from}”. Right-click another clip › Paste size.`);
  return true;
}

/**
 * Paste size: the clip(s) get the copied length on the timeline. A video can't run past the end of its
 * file, so it stops there. Clips after it on the same track move right when it grows, so nothing overlaps.
 */
export function pasteSize(id = getUI().selectedId) {
  if (!sizeClipboard) return toast('Nothing to paste', 'Right-click a clip › Copy size first.'), false;
  const targets = pasteTargets(id);
  if (!targets.length) return toast('Can’t paste here', 'Size goes on video and image clips.'), false;
  const want = sizeClipboard.dur;
  let short = 0;
  update((p) => {
    for (const t of [...targets].sort((x, y) => y.start - x.start)) {
      const c = p.clips.find((x) => x.id === t.id);
      if (!c) continue;
      const sp = c.speed || 1;
      const old = clipDuration(c);
      let out = c.in + want * sp;
      if (c.kind === 'video') {
        const m = p.media.find((x) => x.id === c.mediaId);
        if (m?.duration && out > m.duration) {
          out = m.duration;
          short++;
        }
      }
      c.out = out;
      const delta = clipDuration(c) - old;
      if (delta > 1e-6) {
        // make room: push the later clips on this track (and the titles riding on them) to the right
        const oldEnd = c.start + old;
        const later = p.clips.filter((o) => o.id !== c.id && !o.parentId && o.trackId === c.trackId && o.start >= oldEnd - 1e-6);
        const ids = new Set(later.map((o) => o.id));
        for (const o of p.clips) if (ids.has(o.id) || ids.has(o.parentId)) o.start += delta;
      }
      // titles on this clip stay inside it
      for (const k of p.clips.filter((o) => o.parentId === c.id)) {
        const end = c.start + clipDuration(c);
        if (k.start >= end) k.start = Math.max(c.start, end - clipDuration(k));
        if (k.start + clipDuration(k) > end) k.out = k.in + (end - k.start) * (k.speed || 1);
      }
    }
  });
  const n = targets.length;
  toast('Size pasted', `${n} clip${n === 1 ? '' : 's'} now ${want.toFixed(1)}s long, like “${sizeClipboard.from}”.${short ? ` ${short} video${short === 1 ? ' is' : 's are'} shorter than that, so ${short === 1 ? 'it stops' : 'they stop'} at the end of the file.` : ''}`, 'info', { action: { label: 'Undo', run: undo } });
  return true;
}

export function selectAll() {
  const ids = getProject().clips.filter((c) => !c.parentId).map((c) => c.id);
  if (!ids.length) return toast('Nothing to select', 'The timeline is empty.');
  setUI({ multiSel: ids, selectedId: null, maskEdit: false });
  toast(`${ids.length} clip${ids.length > 1 ? 's' : ''} selected`, 'Delete removes them · Ctrl+C copies them · drag any one to move them together.');
}

export const selectionIds = () => {
  const ui = getUI();
  return ui.multiSel?.length ? ui.multiSel : ui.selectedId ? [ui.selectedId] : [];
};

/** Delete every selected clip (and the titles on them). */
export function deleteSelection() {
  const ids = new Set(getUI().multiSel || []);
  if (!ids.size) return deleteClip();
  let n = 0;
  update((p) => {
    const before = p.clips.length;
    p.clips = p.clips.filter((c) => !ids.has(c.id) && !ids.has(c.parentId));
    n = before - p.clips.length;
    if (!n) return false;
  });
  setUI({ multiSel: [], selectedId: null });
  if (n) toast(`${ids.size} clip${ids.size > 1 ? 's' : ''} deleted`, 'Removed from the timeline.', 'info', { action: { label: 'Undo', run: undo } });
}

/** Copy the whole selection, keeping each clip's track and its timing relative to the first clip. */
export function copySelection() {
  const ids = getUI().multiSel || [];
  if (!ids.length) return copyClip();
  const p = getProject();
  const list = p.clips.filter((c) => ids.includes(c.id));
  const t0 = Math.min(...list.map((c) => c.start));
  groupClipboard = list.map((c) => ({
    clip: structuredClone(c),
    offset: c.start - t0,
    trackKind: p.tracks.find((t) => t.id === c.trackId)?.kind,
    kids: p.clips.filter((k) => k.parentId === c.id).map((k) => ({ clip: structuredClone(k), offset: k.start - c.start })),
  }));
  clipboard = null;
  toast(`Copied ${list.length} clips`, 'Press Ctrl+V to paste them at the playhead.');
  return true;
}

/** Paste a copied group at the playhead. Each source track is reused if the span is free, else a new track is added for it. */
function pasteGroup(at) {
  const p = getProject();
  const byTrack = new Map();
  for (const g of groupClipboard) {
    const k = g.clip.trackId;
    if (!byTrack.has(k)) byTrack.set(k, []);
    byTrack.get(k).push(g);
  }
  const target = new Map();
  for (const [tid, items] of byTrack) {
    const tr = p.tracks.find((t) => t.id === tid);
    const fits = tr && !tr.locked && items.every((g) => !overlaps(p.clips, tid, at + g.offset, clipDuration(g.clip)));
    if (fits) target.set(tid, tid);
    else {
      const kind = items[0].trackKind === 'audio' ? 'audio' : 'video';
      const nt = insertTrack(kind, kind === 'audio' ? 'bottom' : 'top');
      if (!nt) return null;
      target.set(tid, nt);
    }
  }
  const made = [];
  update((d) => {
    for (const g of groupClipboard) {
      const trackId = target.get(g.clip.trackId);
      const x = { ...structuredClone(g.clip), id: uid('clip'), trackId, start: at + g.offset, parentId: null, transitionIn: null, transitionOut: null };
      d.clips.push(x);
      for (const k of g.kids) d.clips.push({ ...structuredClone(k.clip), id: uid('clip'), parentId: x.id, trackId, start: x.start + k.offset });
      made.push(x.id);
    }
  });
  setUI({ multiSel: made, selectedId: null });
  toast(`Pasted ${made.length} clips`, `At ${formatT(at)} on the timeline.`);
  return made[0];
}

/* ------------------------------------------------------------------ */
/* Filters (Filters panel): one colour look per clip                  */
/* ------------------------------------------------------------------ */
const FILTERABLE = new Set(['video', 'image', 'generated', 'color']);

/** Apply a filter look to a clip (replaces its current filter, keeps the intensity). */
export function applyFilter(clipId, filterId, { quiet = false } = {}) {
  const def = filterById(filterId);
  if (!def) return false;
  if ((def.tier || 1) > tier() && (quiet || !requireTier(def.tier, `${def.name} filter`))) return false;
  const c = getProject().clips.find((x) => x.id === clipId);
  if (!c) {
    if (quiet) return false;
    return !!addFilterLayer(filterId); // nothing selected → the filter becomes its own clip at the playhead
  }
  if (c.kind === 'effect' && c.fx?.type === 'filter') {
    // a filter clip is selected → swap its look
    setClip(clipId, (x) => {
      x.filter = { id: def.id, amount: x.filter?.amount ?? 1 };
      x.name = def.name;
    });
    return true;
  }
  if (!FILTERABLE.has(c.kind)) {
    toast('Filters apply to video and image clips', 'Select a clip in a video track, or drop the filter onto one.');
    return false;
  }
  setClip(clipId, (x) => {
    x.filter = { id: def.id, amount: x.filter?.amount ?? 1 };
    if (x.off?.filter) x.off = { ...x.off, filter: false };
  });
  if (!quiet) toast(`Filter “${def.name}” applied`, `On ${c.name || 'the clip'} — adjust its intensity in the Filters panel or the Inspector.`);
  return true;
}

/** Same filter on every video / image clip in the project. */
export function applyFilterToAll(filterId) {
  const def = filterById(filterId);
  if (!def) return;
  if (!requireTier(def.tier || 1, `${def.name} filter`)) return;
  let n = 0;
  update((p) => {
    for (const c of p.clips) {
      if (!FILTERABLE.has(c.kind)) continue;
      c.filter = { id: def.id, amount: c.filter?.amount ?? 1 };
      n++;
    }
    return n > 0;
  });
  toast(n ? `Filter “${def.name}” applied to ${n} clip${n === 1 ? '' : 's'}` : 'No video or image clips yet', n ? 'Undo (Ctrl+Z) puts the previous looks back.' : 'Add media to the timeline first.');
}

export function setFilterAmount(clipId, amount, opts) {
  setClip(clipId, (x) => {
    if (!x.filter) return false;
    x.filter.amount = Math.max(0, Math.min(1, amount));
  }, opts);
}

export function removeFilter(clipId) {
  setClip(clipId, (x) => {
    if (!x.filter) return false;
    x.filter = null;
  });
}

/* ------------------------------------------------------------------ */
/* Keyframes (timeline right-click menu)                              */
/* ------------------------------------------------------------------ */
const KF_EPS = 0.05;
let kfClipboard = null; // { values: { prop: { v, ease } } }

/** Keyframe times on a clip, merged across every animated property. */
export function keyframeTimes(clip) {
  const ts = [];
  for (const arr of Object.values(clip?.keyframes || {})) for (const f of arr || []) if (!ts.some((x) => Math.abs(x - f.t) < KF_EPS)) ts.push(f.t);
  return ts.sort((a, b) => a - b);
}

export function selectAllKeyframes(clipId) {
  const c = getProject().clips.find((x) => x.id === clipId);
  const n = keyframeTimes(c).length;
  select(clipId);
  setUI({ kfSel: { clipId, all: true } });
  toast(`${n} keyframe${n === 1 ? '' : 's'} selected`, 'Right-click any of them to delete them or change their curve together.');
}

/** Delete the keyframe at time t (every property keyed there), or all of them when the clip's keyframes are all selected. */
export function deleteKeyframeAt(clipId, t) {
  setClip(clipId, (x) => {
    let n = 0;
    for (const [k, arr] of Object.entries(x.keyframes || {})) {
      const keep = (arr || []).filter((f) => Math.abs(f.t - t) >= KF_EPS);
      n += (arr || []).length - keep.length;
      if (keep.length) x.keyframes[k] = keep;
      else delete x.keyframes[k];
    }
    return n > 0;
  });
  setUI({ kfSel: null });
}

export function deleteAllKeyframes(clipId) {
  const c = getProject().clips.find((x) => x.id === clipId);
  const n = keyframeTimes(c).length;
  if (!n) return;
  setClip(clipId, (x) => {
    // Each property keeps its first keyframe's value as its fixed value.
    for (const [k, arr] of Object.entries(x.keyframes || {})) {
      if (!arr?.length) continue;
      const v = arr[0].v;
      if (k.startsWith('color.')) x.color[k.slice(6)] = v;
      else if (k.startsWith('audio.')) x[k.slice(6)] = v;
      else if (k.startsWith('chroma.')) x.chroma = { ...(x.chroma || {}), [k.slice(7)]: v };
      else if (k in (x.transform || {})) x.transform[k] = v;
    }
    x.keyframes = {};
  });
  setUI({ kfSel: null });
  toast(`${n} keyframe${n === 1 ? '' : 's'} deleted`, 'Undo (Ctrl+Z) brings them back.');
}

export function copyKeyframeAt(clipId, t) {
  const c = getProject().clips.find((x) => x.id === clipId);
  const values = {};
  for (const [k, arr] of Object.entries(c?.keyframes || {})) {
    const f = (arr || []).find((x) => Math.abs(x.t - t) < KF_EPS);
    if (f) values[k] = { v: f.v, ease: f.ease };
  }
  if (!Object.keys(values).length) return;
  kfClipboard = { values };
  toast('Keyframe copied', `${Object.keys(values).length} propert${Object.keys(values).length === 1 ? 'y' : 'ies'} — move the playhead and choose Paste Keyframe (Ctrl+V on a keyframe menu).`);
}
export const hasKeyframeClipboard = () => !!kfClipboard;

/** Paste the copied keyframe at the playhead on this clip (replaces keyframes already there). */
export function pasteKeyframe(clipId) {
  if (!kfClipboard) return;
  const c = getProject().clips.find((x) => x.id === clipId);
  if (!c) return;
  const t = +(timeStore.get().t - c.start).toFixed(3);
  if (t < 0 || t > clipDuration(c)) return toast('Move the playhead over the clip', 'The keyframe is pasted at the playhead.');
  setClip(clipId, (x) => {
    for (const [k, { v, ease }] of Object.entries(kfClipboard.values)) {
      const arr = (x.keyframes[k] ||= []).filter((f) => Math.abs(f.t - t) >= KF_EPS);
      arr.push(ease ? { t, v, ease } : { t, v });
      arr.sort((a, b) => a.t - b.t);
      x.keyframes[k] = arr;
    }
  });
  toast('Keyframe pasted', `At ${formatT(c.start + t)} on ${c.name || 'the clip'}.`);
}

/** Curve for the keyframe at t (or every keyframe when t is null): linear · curve · smooth · hold · in · out. */
export function setKeyframeCurve(clipId, t, ease) {
  setClip(clipId, (x) => {
    for (const arr of Object.values(x.keyframes || {}))
      for (const f of arr || []) {
        if (t != null && Math.abs(f.t - t) >= KF_EPS) continue;
        if (ease === 'linear') delete f.ease;
        else f.ease = ease;
      }
  });
}

/** Curve of the keyframe at t ('linear' when not set / mixed). */
export function keyframeCurveAt(clip, t) {
  for (const arr of Object.values(clip?.keyframes || {})) {
    const f = (arr || []).find((x) => Math.abs(x.t - t) < KF_EPS);
    if (f) return f.ease || 'linear';
  }
  return 'linear';
}

/** Open inline title editing on the canvas (double-click a title on the canvas or the timeline). */
export function openTextEdit(clip) {
  if (!clip || clip.kind !== 'text' || !clip.text) return false;
  const t = engine.t;
  if (t < clip.start || t >= clipEnd(clip)) engine.seek(clip.start + Math.min(1, clipDuration(clip) / 2)); // show the title while typing
  engine.pause?.();
  select(clip.id);
  setUI({ textEdit: clip.id, side: 'props', inspTab: 'video' });
  return true;
}

/**
 * Arrow keys with a clip selected: Left / Right move it one frame earlier / later (Shift = 10 frames),
 * Up / Down move it to the track above / below that accepts it. Titles attached to a clip move with it.
 * Returns false when nothing is selected (the arrows then move the playhead instead).
 */
export function nudgeSelection(frames, tracks) {
  const ui = getUI();
  const p = getProject();
  const ids = ui.multiSel?.length ? ui.multiSel : ui.selectedId ? [ui.selectedId] : [];
  const sel = p.clips.filter((c) => ids.includes(c.id));
  if (!sel.length) return false;
  const isLocked = (c) => p.tracks.find((t) => t.id === c.trackId)?.locked;
  if (sel.some(isLocked)) {
    toast('This track is locked', 'Unlock the track to move its clips.');
    return true;
  }
  const set = new Set(sel.map((c) => c.id));
  const moving = p.clips.filter((c) => set.has(c.id) || set.has(c.parentId));
  const movingIds = new Set(moving.map((c) => c.id));
  const clash = (trackId, start, dur, ignore) =>
    p.clips.some((o) => !movingIds.has(o.id) && o.id !== ignore && !o.parentId && o.trackId === trackId && start < clipEnd(o) - 1e-6 && start + dur > o.start + 1e-6);

  if (frames) {
    const fps = p.fps || 30;
    let dt = frames / fps;
    // never before 0; an attached title stays inside its clip
    for (const c of sel) {
      if (c.parentId) {
        const par = p.clips.find((x) => x.id === c.parentId);
        if (par && !set.has(par.id)) dt = Math.max(par.start - c.start, Math.min(clipEnd(par) - clipEnd(c), dt));
      } else dt = Math.max(-c.start, dt);
    }
    if (Math.abs(dt) < 1e-6) return true;
    const blocked = sel.some((c) => !c.parentId && clash(c.trackId, c.start + dt, clipDuration(c)));
    if (blocked) {
      toast('Another clip is in the way', 'Clips can’t overlap on the same track — move the neighbouring clip or use another track.');
      return true;
    }
    update((d) => {
      for (const c of d.clips) if (movingIds.has(c.id)) c.start = Math.max(0, +(c.start + dt).toFixed(6));
    });
    return true;
  }

  if (tracks) {
    const c = sel.find((x) => !x.parentId);
    if (!c || sel.length > 1) return true;
    const i = p.tracks.findIndex((t) => t.id === c.trackId);
    let busy = null;
    for (let j = i + tracks; j >= 0 && j < p.tracks.length; j += tracks) {
      const tr = p.tracks[j];
      if (!trackAccepts(tr, c.kind) || tr.locked) continue;
      if (clash(tr.id, c.start, clipDuration(c), c.id)) {
        busy ||= tr; // try the next one in that direction
        continue;
      }
      update((d) => {
        for (const x of d.clips) if (movingIds.has(x.id)) x.trackId = tr.id;
      });
      return true;
    }
    if (busy) toast(`${busy.name || 'That track'} is busy here`, 'Another clip already sits at this time on that track.');
    return true; // no free track in that direction — stay put
  }
  return true;
}

/** Up / Down with nothing selected: jump the playhead to the previous / next cut or clip edge. */
export function jumpToEdit(dir) {
  const t = timeStore.get().t;
  const pts = [...new Set(getProject().clips.filter((c) => !c.parentId).flatMap((c) => [c.start, clipEnd(c)]))].sort((a, b) => a - b);
  const next = dir > 0 ? pts.find((x) => x > t + 1e-3) : [...pts].reverse().find((x) => x < t - 1e-3);
  if (next != null) engine.seek(next);
}


/* ------------------------------------------------------------------ */
/* Arrow keys on the canvas: move the selected picture / title on screen */
/* ------------------------------------------------------------------ */
let lastNudge = 0;
/** Move the selected visual clip on the canvas by (dx, dy) frame pixels. Returns false when there is nothing to move. */
export function nudgeCanvas(dx, dy) {
  const id = getUI().selectedId;
  const clip = id && getProject().clips.find((c) => c.id === id);
  if (!clip || !(VISUAL_KINDS.has(clip.kind) || clip.kind === 'text')) return false; // pictures, videos and titles
  const track = getProject().tracks.find((t) => t.id === clip.trackId);
  if (track?.locked) {
    toast('Track is locked', 'Unlock the track to move this clip.');
    return true;
  }
  engine.pause();
  const local = timeStore.get().t - clip.start;
  const val = (p) => {
    const f = clip.keyframes?.[p];
    if (!f?.length) return clip.transform?.[p] ?? 0;
    if (local <= f[0].t) return f[0].v;
    for (let i = 1; i < f.length; i++) if (local <= f[i].t) return f[i - 1].v + ((f[i].v - f[i - 1].v) * (local - f[i - 1].t)) / (f[i].t - f[i - 1].t || 1);
    return f[f.length - 1].v;
  };
  const now = Date.now();
  if (now - lastNudge > 700) checkpoint(); // one undo step per burst of presses
  lastNudge = now;
  const live = { history: false };
  if (dx) setTransform(clip.id, 'x', +(val('x') + dx / engine.W).toFixed(5), live);
  if (dy) setTransform(clip.id, 'y', +(val('y') + dy / engine.H).toFixed(5), live);
  return true;
}
