/**
 * FLARE EDIT V2 — timeline actions: Freeze Frame, Auto-cut Silences, Beat Markers, Stabilization.
 */
import { getProject, update, toast, undo, uid, clipEnd, clipDuration, setUI } from '../store.js';
import { timeStore } from '../timeStore.js';
import { mediaFiles, importFiles } from '../engine/media.js';
import { select, splitAt, requireFeature, clipLabel } from '../actions.js';
import { loadEnvelope, speechRanges, clipBeats } from './analysis.js';
import { analyseShake } from './stabilize.js';

const busy = (label, progress = 0) => setUI({ busy: label ? { label, progress } : null });

/* ------------------------------------------------------------------ */
/* Freeze Frame                                                        */
/* ------------------------------------------------------------------ */
export const FREEZE_DEFAULT = 2;

/** Grab one source frame of a video media at `srcT` seconds as a PNG File. */
async function grabFrame(media, srcT) {
  const file = mediaFiles.get(media.id);
  const v = document.createElement('video');
  v.muted = true;
  v.preload = 'auto';
  v.playsInline = true;
  v.src = file ? URL.createObjectURL(file) : media.url;
  await new Promise((res, rej) => {
    v.onloadeddata = res;
    v.onerror = () => rej(new Error('Could not read the video.'));
  });
  v.currentTime = Math.max(0, Math.min((v.duration || srcT) - 0.04, srcT));
  await new Promise((res) => (v.onseeked = res));
  const c = document.createElement('canvas');
  c.width = v.videoWidth;
  c.height = v.videoHeight;
  c.getContext('2d').drawImage(v, 0, 0);
  if (file) URL.revokeObjectURL(v.src);
  const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
  const base = (media.name || 'Clip').replace(/\.[a-z0-9]{2,4}$/i, '');
  return new File([blob], `${base}_freeze_${srcT.toFixed(2)}s.png`, { type: 'image/png' });
}

/** Freeze the selected video at the playhead: the picture holds for `seconds`, then the clip continues. */
export async function freezeFrame(clipId, seconds = FREEZE_DEFAULT) {
  const p = getProject();
  const c = p.clips.find((x) => x.id === clipId);
  if (!c || c.kind !== 'video') return toast('Select a video clip', 'Freeze Frame works on video clips.');
  const t = timeStore.get().t;
  if (t < c.start || t > clipEnd(c)) return toast('Move the playhead onto the clip', 'The frame under the playhead is the one that freezes.');
  const media = p.media.find((m) => m.id === c.mediaId);
  if (!media) return;
  busy('Freezing frame…', 0.3);
  try {
    const srcT = c.in + (t - c.start) * (c.speed || 1);
    const file = await grabFrame(media, srcT);
    const [img] = await importFiles([file], { quiet: true });
    if (!img) return;
    // Cut at the playhead (if inside), push everything after it on this track right, drop the still in the gap.
    const right = t > c.start + 0.05 && t < clipEnd(c) - 0.05 ? splitAt(c.id, t) : null;
    const at = right ? t : t >= clipEnd(c) - 0.05 ? clipEnd(c) : c.start;
    let id;
    update((d) => {
      const moved = new Set();
      for (const x of d.clips) {
        if (x.trackId === c.trackId && !x.parentId && x.start >= at - 1e-6) {
          x.start += seconds;
          moved.add(x.id);
        }
      }
      d.clips.forEach((x) => x.parentId && moved.has(x.parentId) && (x.start += seconds));
      const src = d.clips.find((x) => x.id === c.id) || c;
      const still = {
        ...structuredClone(src),
        id: uid('clip'),
        kind: 'image',
        mediaId: img.id,
        name: `Freeze · ${clipLabel(src)}`,
        start: at,
        in: 0,
        out: seconds,
        speed: 1,
        muted: true,
        volume: 0,
        keyframes: {},
        transitionIn: null,
        transitionOut: null,
        freeze: true,
      };
      delete still.stab;
      delete still.denoise;
      delete still.voice;
      delete still.duck;
      d.clips.push(still);
      id = still.id;
    });
    select(id);
    toast('Freeze frame added', `The picture holds for ${seconds} s — drag its edge to make it longer or shorter.`, 'info', { action: { label: 'Undo', run: undo } });
  } catch (e) {
    toast('Freeze frame failed', e.message, 'error');
  } finally {
    busy(null);
  }
}

/* ------------------------------------------------------------------ */
/* Auto-cut Silences                                                   */
/* ------------------------------------------------------------------ */
export const SILENCE_DEFAULTS = { threshold: -32, minSilence: 0.45, pad: 0.12 };

/** Remove the quiet parts of a talking clip and close the gaps. Returns how many seconds were removed. */
export async function cutSilences(clipId, opts = SILENCE_DEFAULTS) {
  if (!requireFeature('autoCut', 'Auto-cut Silences')) return;
  const p = getProject();
  const c = p.clips.find((x) => x.id === clipId);
  if (!c || (c.kind !== 'video' && c.kind !== 'audio')) return toast('Select a clip with sound', 'Auto-cut works on video and audio clips.');
  busy('Finding silences…', 0.2);
  try {
    const env = await loadEnvelope(p.media.find((m) => m.id === c.mediaId));
    if (!env) return toast('No sound found', 'This clip has no audio to analyse.', 'error');
    const keep = speechRanges(env, c, opts);
    const sp = c.speed || 1;
    const kept = keep.reduce((s, [a, b]) => s + (b - a), 0);
    const removed = (c.out - c.in - kept) / sp;
    if (!keep.length) return toast('Only silence found', 'Lower the threshold — this clip is quiet all the way through.');
    if (removed < 0.15) return toast('No long silences', 'This clip has no pauses long enough to cut.');
    update((d) => {
      const a = d.clips.find((x) => x.id === c.id);
      const end0 = clipEnd(a);
      let cursor = a.start;
      const pieces = keep.map(([s0, s1], i) => {
        const pc = { ...structuredClone(a), id: i ? uid('clip') : a.id, in: s0, out: s1, start: cursor, keyframes: {} };
        pc.effects = (a.effects || []).filter((fx) => fx.start == null).map((fx) => (i ? { ...fx, id: uid('fx') } : fx));
        pc.transitionIn = i === 0 ? a.transitionIn : null;
        pc.transitionOut = i === keep.length - 1 ? a.transitionOut : null;
        cursor += (s1 - s0) / sp;
        return pc;
      });
      d.clips = d.clips.filter((x) => x.id !== a.id).concat(pieces);
      // close the gap on this track; titles on the clip stay with its first piece
      const shift = end0 - cursor;
      d.clips.forEach((x) => {
        if (x.trackId === a.trackId && !x.parentId && x.start >= end0 - 1e-6 && !pieces.includes(x)) x.start -= shift;
      });
    });
    toast('Silences removed', `${keep.length} parts kept · ${removed.toFixed(1)} s of pauses cut.`, 'info', { action: { label: 'Undo', run: undo } });
    return removed;
  } finally {
    busy(null);
  }
}

/* ------------------------------------------------------------------ */
/* Beat Sync — beat markers on the ruler (clips snap to them)          */
/* ------------------------------------------------------------------ */
export async function addBeatMarkers(clipId, every = 1) {
  if (!requireFeature('beatSync', 'Beat Sync')) return;
  const p = getProject();
  const c = p.clips.find((x) => x.id === clipId);
  if (!c || (c.kind !== 'audio' && c.kind !== 'video')) return toast('Select a music clip', 'Beat Sync reads the beat of an audio clip.');
  busy('Finding the beat…', 0.3);
  try {
    const { bpm, times } = await clipBeats(p, c);
    if (!times.length) return toast('No beat found', 'This clip has no steady rhythm to follow.', 'error');
    const pick = times.filter((_, i) => i % every === 0);
    update((d) => {
      d.markers = d.markers.filter((m) => m.beatOf !== c.id);
      pick.forEach((t, i) => d.markers.push({ id: `beat_${c.id}_${i}`, t, name: `Beat ${i + 1}`, color: '#b026ff', beatOf: c.id }));
    });
    setUI({ snapping: true });
    toast(`${pick.length} beat markers · ${bpm} BPM`, 'Clips now snap to the beat — drag cuts onto the purple markers.');
  } finally {
    busy(null);
  }
}
export function clearBeatMarkers(clipId) {
  update((d) => void (d.markers = d.markers.filter((m) => (clipId ? m.beatOf !== clipId : !m.beatOf))));
}
/** Cut the clips under the music on every N-th beat (Beat Sync auto-cut). */
export function cutOnBeats(clipId) {
  if (!requireFeature('beatSync', 'Beat Sync')) return;
  const p = getProject();
  const beats = p.markers.filter((m) => m.beatOf === clipId).map((m) => m.t);
  if (!beats.length) return toast('Add beat markers first', 'Find the beat, then cut on it.');
  const visual = p.clips.filter((c) => !c.parentId && (c.kind === 'video' || c.kind === 'image') && p.tracks.find((t) => t.id === c.trackId)?.kind === 'video');
  let cuts = 0;
  for (const t of beats) for (const c of visual) {
    const live = getProject().clips.filter((x) => x.trackId === c.trackId && !x.parentId);
    const under = live.find((x) => t > x.start + 0.1 && t < clipEnd(x) - 0.1);
    if (under && splitAt(under.id, t)) cuts++;
  }
  toast(cuts ? `${cuts} cuts on the beat` : 'No clips under the beats', cuts ? 'Add transitions or delete pieces — every cut lands on the music.' : 'Put video on the timeline under the music first.');
}

/* ------------------------------------------------------------------ */
/* Stabilization                                                       */
/* ------------------------------------------------------------------ */
export const STAB_DEFAULT = 60;
export async function stabilizeClip(clipId, strength = STAB_DEFAULT) {
  if (!requireFeature('stabilize', 'Video Stabilization')) return;
  const p = getProject();
  const c = p.clips.find((x) => x.id === clipId);
  if (!c || c.kind !== 'video') return toast('Select a video clip', 'Stabilization works on video clips.');
  const media = p.media.find((m) => m.id === c.mediaId);
  busy('Analysing camera shake…', 0);
  try {
    const path = await analyseShake(media, c.in, c.out, (k) => busy('Analysing camera shake…', k));
    update((d) => {
      const a = d.clips.find((x) => x.id === c.id);
      if (a) a.stab = { on: true, strength, ...path };
    });
    toast('Video stabilized', 'Shaky movement is smoothed out — adjust Smoothness to taste.');
  } catch (e) {
    toast('Stabilization failed', e.message, 'error');
  } finally {
    busy(null);
  }
}
export { clipDuration };
