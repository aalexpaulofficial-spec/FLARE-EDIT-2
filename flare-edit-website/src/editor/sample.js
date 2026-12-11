/*
 * Default sample project: licensed motocross footage and photos (see
 * /public/editor-samples/CREDITS.txt) loaded into a fresh, empty editor so it never
 * opens blank. Everything is ordinary project media — users can remove it, replace it
 * or import their own files exactly as usual.
 */
import { getProject, setUI, update, makeClip, editStamp, uid } from './store.js';
import { TITLE_TEMPLATES } from './library.js';
import { importFiles } from './engine/media.js';
import { addMedia, setClip, addSfx } from './actions.js';
import { splitById, emptySlot } from './splits.js';

const BASE = '/editor-samples/';
const VIDEOS = ['ride-02.mp4', 'ride-03.mp4', 'ride-01.mp4'];
const PHOTOS = Array.from({ length: 11 }, (_, i) => `moto-${String(i + 1).padStart(2, '0')}.jpg`);
// Readable names in the media bin.
const NAMES = {
  'ride-01.mp4': 'Track race.mp4',
  'ride-02.mp4': 'Pack start.mp4',
  'ride-03.mp4': 'Berm turn.mp4',
};

let started = false;
let sampleState = null;
/** True while the project is still exactly the sample as loaded (nothing to lose on leaving). */
let sampleStamp = null;
export const isUntouchedSample = () => !!sampleState && (getProject() === sampleState || editStamp() === sampleStamp);
/** True while the sample is still being built (its intermediate states are never saved). */
export const sampleLoading = () => started && !sampleState && !sampleFailed;
let sampleFailed = false;

async function fetchFile(name, type) {
  const res = await fetch(BASE + name);
  if (!res.ok) throw new Error(`${name}: ${res.status}`);
  const blob = await res.blob();
  return new File([blob], NAMES[name] || name.replace(/^moto-/, 'Moto ').replace('.jpg', '.jpg'), { type: blob.type || type });
}

export async function loadSampleProject({ again = false } = {}) {
  if (again) {
    started = false;
    sampleState = null;
    sampleStamp = null;
    sampleFailed = false;
  }
  const p = getProject();
  if (started || p.clips.length || p.media.length) return;
  started = true;
  setUI({ busy: { label: 'Loading the sample project…', progress: 0 } });
  try {
    const all = [...VIDEOS.map((n) => [n, 'video/mp4']), ...PHOTOS.map((n) => [n, 'image/jpeg'])];
    let done = 0;
    const files = await Promise.all(
      all.map(([n, t]) =>
        fetchFile(n, t).then((f) => {
          done++;
          setUI({ busy: { label: 'Loading the sample project…', progress: (done / all.length) * 0.7 } });
          return f;
        }),
      ),
    );
    // The user may have started their own edit while this loaded — never overwrite it.
    if (getProject().clips.length || getProject().media.length) return;
    const items = await importFiles(files, { quiet: true });
    const byName = (n) => items.find((m) => m.name === n);
    const v1 = byName('Pack start.mp4');
    const v2 = byName('Berm turn.mp4');
    const v3 = byName('Track race.mp4');
    update((d) => {
      d.name = 'Moto Session 2026';
    });
    // Staggered across three video layers, like the reference timeline.
    // Reference cascade: the first shot on the top row, each next shot one row lower.
    // The sample uses three video layers (a new project starts with one).
    update((d) => {
      const at = d.tracks.findIndex((t) => t.id === 'v1');
      for (const id of ['v3', 'v2']) if (!d.tracks.some((t) => t.id === id)) d.tracks.splice(d.tracks.findIndex((t) => t.id === 'v1'), 0, { id, kind: 'video', name: id, muted: false, hidden: false, locked: false });
      d.tracks = d.tracks.filter((t) => t.id !== 'v4');
      return at < 0 ? false : undefined;
    });
    if (v1) addMedia(v1.id, { trackId: 'v3', start: 0 });
    if (v2) addMedia(v2.id, { trackId: 'v2', start: Math.max(0, (v1?.duration || 8) - 0.5) });
    const d1 = v1?.duration || 8;
    const d2 = v2?.duration || 7;
    const t3 = Math.max(0, d1 + d2 - 1);
    // Track race in slow motion (Speed): 5 s of footage played at 0.5× = 10 s on the timeline.
    const slow = Math.min(5, v3?.duration || 5);
    const raceEnd = t3 + slow / 0.5;
    if (v3) {
      const id = addMedia(v3.id, { trackId: 'v1', start: t3 });
      if (id)
        setClip(id, (c) => {
          c.out = Math.min(c.out, c.in + slow);
          c.speed = 0.5;
          c.fadeOut = 1; // audio fades out under the finale
        });
    }
    // Show off every category, so a new user sees what each one does.
    update((d) => {
      const clipOf = (m) => m && d.clips.find((c) => c.mediaId === m.id && !c.parentId);
      const c1 = clipOf(v1);
      const c2 = clipOf(v2);
      if (c1) {
        c1.transitionIn = { type: 'fade', duration: 0.8 }; // Transitions: fade up from black
        c1.transitionOut = { type: 'dissolve', duration: 0.5 }; // …and dissolve into the next shot
        c1.color = { ...c1.color, saturation: 0.22, contrast: 0.14, temperature: 0.08, vignette: 0.3 }; // Color
      }
      const c3 = clipOf(v3);
      if (c3) c3.effects.push({ id: uid('fx'), type: 'fire-particles-overlay-04', amount: 1 }); // Effects: embers over the slow-mo race
      if (c2) {
        c2.filter = { id: 'flt-cinematic-lantern-woods', amount: 0.85 }; // Filters
        c2.transitionOut = { type: 'glowswitch', duration: 0.8 };
      }
    });
    // Split Screen / photo slideshow finale: nine photos popping into a mosaic.
    const photos = PHOTOS.slice(0, 9).map((n) => byName(n.replace(/^moto-/, 'Moto ')));
    if (photos.every(Boolean) && splitById('show-nine-mosaic-pop')) {
      update((d) => {
        const clip = makeClip('split', { name: 'Nine Mosaic Pop', out: 6, trackId: 'v1', start: raceEnd });
        clip.split = { tpl: 'show-nine-mosaic-pop', slots: photos.map((m) => ({ ...emptySlot(), mediaId: m.id })), border: 0, borderColor: '#ffffff', speed: 1 };
        clip.transitionIn = { type: 'fade', duration: 0.6 };
        d.clips.push(clip);
      });
    }
    // Sound effects on the cuts (Audio): a whoosh into the berm, a boom when the race starts.
    await addSfx('whoosh', Math.max(0, d1 - 0.9)).catch(() => {});
    await addSfx('boom', t3 + 0.2).catch(() => {});
    // Text track between the video layers and the music, with three subtitles (reference timeline).
    const sub = TITLE_TEMPLATES.find((t) => t.id === 'subtitle');
    const tpl = (id) => TITLE_TEMPLATES.find((t) => t.id === id);
    if (sub) {
      update((d) => {
        if (!d.tracks.some((t) => t.id === 't1')) {
          const at = d.tracks.findIndex((t) => t.kind === 'audio');
          d.tracks.splice(at < 0 ? d.tracks.length : at, 0, { id: 't1', kind: 'text', name: 'Text', muted: false, hidden: false, locked: false });
        }
        // Titles: subtitles, a lower third and an outro title, each from the Titles library.
        [
          [sub, 0.4, 3.2, 'Gate drops — Moto Session 2026'],
          [sub, d1 - 0.2, 3, 'Into the berm'],
          [tpl('gaming-lower-third-2'), d1 + 3, Math.max(1.5, d2 - 3.9), 'RAD SPEED\nBERM TURN'],
          [sub, t3 + 0.4, 3.4, 'Full send on the final lap'],
          [tpl('bold'), raceEnd + 1.2, 4.6, 'MOTO SESSION\n2026'],
        ].forEach(([t, start, dur, content]) => {
          if (!t) return;
          const text = structuredClone(t.text);
          text.content = content;
          d.clips.push(makeClip('text', { name: t.name, out: dur, text, trackId: 't1', start }));
        });
        // Evenly spaced beat markers, alternating red / blue (reference scrubber).
        const total = raceEnd + 6;
        const names = ['Gate drop', 'Holeshot', 'Cut to berm', 'Whoops', 'Jump', 'Pass', 'Final lap'];
        d.markers = names.map((name, i) => ({ id: `m${i + 1}`, t: Math.round(((total * (i + 0.5)) / names.length) * 10) / 10, name, color: i % 2 ? '#4f8bff' : '#ff5a4f' }));
      });
    }
    setUI({ selectedId: null, multiSel: [] });
    sampleState = getProject();
    sampleStamp = editStamp();
  } catch (e) {
    console.warn('Sample project unavailable', e);
  } finally {
    if (!sampleState) sampleFailed = true;
    setUI({ busy: null });
  }
}
