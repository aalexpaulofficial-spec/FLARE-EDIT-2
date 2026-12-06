import { useSyncExternalStore } from 'react';
import { editionById } from './features.js';
import { getAccessTier } from '../lib/access.js';

/* ------------------------------------------------------------------ */
/* Ids & helpers                                                      */
/* ------------------------------------------------------------------ */
let seq = 0;
export const uid = (p = 'id') => `${p}_${Date.now().toString(36)}${(seq++).toString(36)}`;

export const clipDuration = (c) => Math.max(0.04, (c.out - c.in) / (c.speed || 1));
export const clipEnd = (c) => c.start + clipDuration(c);

export const VISUAL_KINDS = new Set(['video', 'image', 'generated', 'color']);
// Video tracks hold footage, titles and effect layers — there are no separate title/effect tracks.
export const LAYER_KINDS = new Set([...VISUAL_KINDS, 'text', 'effect', 'mograph', 'split']);
export const trackAccepts = (track, kind) =>
  track.kind === 'video' ? LAYER_KINDS.has(kind) : track.kind === 'audio' ? kind === 'audio' : track.kind === 'text' ? kind === 'text' : false;

const urlVersion = new URLSearchParams(location.search).get('v');
// Old links used the internal plan ID — show the public name in the address bar instead.
if (urlVersion === 'lionz') {
  const u = new URL(location.href);
  u.searchParams.set('v', 'free');
  history.replaceState(history.state, '', u);
}
// Owned plan = the signed-in user's effective plan from Supabase (loaded in main.jsx before the editor mounts).
function ownedTierNow() {
  return getAccessTier();
}
/** Start in the edition asked for in the URL only if it's owned; otherwise the highest owned edition. */
function startVersion(owned) {
  const want = editionById(urlVersion);
  if (urlVersion && want.tier <= owned) return want.id;
  return (EDITION_IDS[owned - 1] || 'lionz');
}
const EDITION_IDS = ['lionz', 'plus', 'pro', 'ultra'];

/* ------------------------------------------------------------------ */
/* Initial state                                                      */
/* ------------------------------------------------------------------ */
const initialProject = () => ({
  name: 'Untitled Project',
  aspect: '16:9',
  resolution: '1080', // Settings › Resolution — also the Export default
  fps: 30, // Settings › Frame Rate — timecodes, frame stepping and export
  background: '#000000',
  media: [],
  // Default timeline: exactly one Video, one Text and one Audio track — all three are permanent.
  // More tracks are added with + Video Track / + Audio Track (or automatically when titles stack).
  tracks: [
    { id: 'v1', kind: 'video', name: 'Video 1', base: true, muted: false, hidden: false, locked: false },
    { id: 't1', kind: 'text', name: 'Text', base: true, muted: false, hidden: false, locked: false },
    { id: 'a1', kind: 'audio', name: 'Audio 1', base: true, muted: false, hidden: false, locked: false, volume: 1 },
  ],
  clips: [],
  markers: [],
});

const initialUI = () => ({
  previewRender: { state: 'none' }, // Render Preview: none | rendering (progress) | ready
  tool: 'select', // timeline tool: select | blade | hand | zoom | trackfwd
  multiSel: [], // Ctrl+A / group selection (clip ids); selectedId is the single selection
  owned: ownedTierNow(), // effective plan tier from the user's account (1 = Free … 4 = ULTRA)
  version: startVersion(ownedTierNow()),
  panel: 'media', // left column tool panel — opens on Project Folder
  side: 'media', // right column: 'media' (Project media) | 'props' (Properties)
  selectedId: null,
  zoom: 60, // px per second
  snapping: true,
  modal: null, // { type, ... }
  toast: null,
  busy: null, // { label, progress }
  aiResults: [], // scenes generated in AI Tools this session (newest first)
  aiTab: 'image', // AI Tools card tab: image · video · transcribe · grade
});

let project = initialProject();
let ui = initialUI();
const past = [];
const future = [];
// Real user edits (undoable steps) and project swaps — lets the sample tell "untouched" apart
// from background refreshes (thumbnails, waveforms) that don't go through history.
let edits = 0;
let generation = 0;
export const editStamp = () => `${generation}:${edits}`;
/** Count a change made without an undo step (e.g. typing the project name) as a real edit. */
export const noteEdit = () => void edits++;
const listeners = new Set();

const emit = () => listeners.forEach((l) => l());
export const subscribe = (l) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
export const getProject = () => project;
export const getUI = () => ui;

/** Name tracks by stacking position, like Filmora: V1 is the bottom video layer, A1 the first audio track. */
/** Sequential names: Video 1 (bottom video track) … Video N (top); Audio 1 … Audio N (top to bottom). Renamed tracks keep their name. */
export function renumberTracks(p) {
  const vids = p.tracks.filter((t) => t.kind === 'video');
  vids.forEach((t, i) => {
    t.num = vids.length - i;
    if (!t.custom) t.name = `Video ${t.num}`;
  });
  p.tracks
    .filter((t) => t.kind === 'audio')
    .forEach((t, i) => {
      t.num = i + 1;
      if (!t.custom) t.name = `Audio ${t.num}`;
    });
  // One Text track always exists (above the audio tracks), so titles never need a + click first.
  if (!p.tracks.some((t) => t.kind === 'text')) {
    const at = p.tracks.findIndex((t) => t.kind === 'audio');
    p.tracks.splice(at < 0 ? p.tracks.length : at, 0, { id: 't1', kind: 'text', name: 'Text', muted: false, hidden: false, locked: false });
  }
  // the first video, text and audio tracks are permanent
  const v1 = vids[vids.length - 1];
  const a1 = p.tracks.find((t) => t.kind === 'audio');
  const tx = p.tracks.filter((t) => t.kind === 'text').find((t) => t.id === 't1') || p.tracks.find((t) => t.kind === 'text');
  p.tracks.forEach((t) => (t.base = t === v1 || t === a1 || t === tx));
}

/** Mutate the project through a draft. Pushes an undo step unless history=false. */
export function update(mutator, { history = true } = {}) {
  const draft = structuredClone(project);
  const res = mutator(draft);
  if (res === false) return;
  // Video layers created automatically for titles/effects disappear again once they're empty.
  const used = (t) => draft.clips.some((c) => c.trackId === t.id);
  // (the permanent Text track stays even when empty)
  const removable = (t) => (t.auto || t.kind === 'text') && !(t.kind === 'text' && t.base) && !used(t);
  if (draft.tracks.some(removable)) draft.tracks = draft.tracks.filter((t) => !removable(t));
  renumberTracks(draft);
  if (history) {
    edits++;
    past.push(project);
    if (past.length > 120) past.shift();
    future.length = 0;
  }
  project = draft;
  emit();
}

/** Push the current project as an undo checkpoint (used before live drags). */
export function checkpoint() {
  edits++;
  past.push(project);
  if (past.length > 120) past.shift();
  future.length = 0;
}

export function undo() {
  if (!past.length) return;
  edits++;
  future.push(project);
  project = past.pop();
  if (ui.selectedId && !project.clips.some((c) => c.id === ui.selectedId)) ui = { ...ui, selectedId: null };
  emit();
}
export function redo() {
  if (!future.length) return;
  edits++;
  past.push(project);
  project = future.pop();
  emit();
}
/** A new, empty project (default tracks and settings). */
export const freshProject = () => initialProject();
/** Swap in another project (open / new). Undo history belongs to the old project and is cleared. */
export function replaceProject(p) {
  const base = initialProject();
  project = { ...base, ...p, tracks: p.tracks?.length ? p.tracks : base.tracks, clips: p.clips || [], media: p.media || [], markers: p.markers || [] };
  past.length = 0;
  future.length = 0;
  generation++;
  emit();
}
export const canUndo = () => past.length > 0;
export const canRedo = () => future.length > 0;

export function setUI(patch) {
  ui = { ...ui, ...(typeof patch === 'function' ? patch(ui) : patch) };
  emit();
}

let toastTimer;
/**
 * Show a notification. `opts.action = { label, run }` adds a button (e.g. Undo);
 * errors and toasts with an action stay up a little longer.
 */
export function toast(title, detail, kind = 'info', opts = {}) {
  clearTimeout(toastTimer);
  const duration = opts.duration ?? (kind === 'error' || opts.action ? 5200 : 3600);
  setUI({ toast: { title, detail, kind, action: opts.action || null, duration, key: Date.now() } });
  toastTimer = setTimeout(() => setUI({ toast: null }), duration);
}
export function dismissToast() {
  clearTimeout(toastTimer);
  setUI({ toast: null });
}

if (import.meta.env.DEV) window.__flareStore = { getProject: () => project, getUI: () => ui };

export const useProject = (sel = (p) => p) => useSyncExternalStore(subscribe, () => sel(project));
export const useUI = (sel = (u) => u) => useSyncExternalStore(subscribe, () => sel(ui));

/* ------------------------------------------------------------------ */
/* Clip factory                                                       */
/* ------------------------------------------------------------------ */
export function makeClip(kind, props = {}) {
  return {
    id: uid('clip'),
    kind,
    trackId: null,
    parentId: null, // titles: the video/image clip they belong to
    mediaId: null,
    name: '',
    start: 0,
    in: 0,
    out: 5,
    speed: 1,
    volume: 1,
    muted: false,
    fadeIn: 0,
    fadeOut: 0,
    eqBass: 0,
    eqTreble: 0,
    transform: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 },
    keyframes: {},
    rect: null,
    fit: 'contain', // Fit: show the whole picture (bars where the aspect differs). Fill crops — opt-in from the Inspector.
    effects: [],
    color: { exposure: 0, contrast: 0, saturation: 0, temperature: 0, tint: 0, hue: 0, vignette: 0 },
    lut: null,
    transitionIn: null,
    transitionOut: null,
    masks: [], // mask layers: [{ id, name, shape: 'rect'|'ellipse', x, y, scale, rotation, width, height, radius, blur, opacity, invert }]
    blend: 'source-over',
    ai: { bg: null, bgColor: '#00C853', reframe: false },
    text: null,
    gen: null,
    ...props,
  };
}

/** Titles attached to a clip (they ride on the clip, not on their own track). */
export const childrenOf = (clips, id) => clips.filter((c) => c.parentId === id);
export const isTopLevel = (c) => !c.parentId;

/** Find a free start time on a track at or after `start` for a clip of `dur` seconds. */
export function freeSlot(clips, trackId, start, dur, ignoreId) {
  const others = clips.filter((c) => c.trackId === trackId && c.id !== ignoreId && !c.parentId).sort((a, b) => a.start - b.start);
  let s = Math.max(0, start);
  for (const o of others) {
    const oe = clipEnd(o);
    if (s + dur <= o.start + 1e-6) break;
    if (s < oe - 1e-6) s = oe;
  }
  return s;
}

export const overlaps = (clips, trackId, start, dur, ignoreId) =>
  clips.some((c) => c.trackId === trackId && c.id !== ignoreId && !c.parentId && start < clipEnd(c) - 1e-6 && start + dur > c.start + 1e-6);

export const projectDuration = (p) => p.clips.reduce((m, c) => Math.max(m, clipEnd(c)), 0);

export const ASPECTS = {
  '16:9': [1920, 1080],
  '9:16': [1080, 1920],
  '1:1': [1080, 1080],
  '4:5': [1080, 1350],
  '21:9': [2520, 1080],
};
