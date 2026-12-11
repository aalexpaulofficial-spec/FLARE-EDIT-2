/*
 * Default sample project: a short cinematic car film ("Night Drive") cut from licensed BMW
 * stock footage (see /public/editor-samples/CREDITS.txt), loaded into a fresh, empty editor
 * so it never opens blank. It deliberately uses every category — transitions, a filter
 * look, colour grading, an effect layer, slow motion, keyframes, titles, sound effects and a
 * split-screen finale — so a new user can click any clip and see how it was made.
 * Everything is ordinary project media: users can remove it, replace it or import their own.
 */
import { getProject, setUI, update, makeClip, editStamp, uid, clipDuration } from './store.js';
import { TITLE_TEMPLATES } from './library.js';
import { importFiles } from './engine/media.js';
import { addSfx } from './actions.js';
import { splitById, emptySlot } from './splits.js';

const BASE = '/editor-samples/';
// Readable names in the media bin.
const CLIPS = [
  ['car-01.mp4', 'Emblem close-up.mp4'],
  ['car-02.mp4', 'Headlight reveal.mp4'],
  ['car-03.mp4', 'Red coupe garage.mp4'],
  ['car-04.mp4', 'M3 wheels.mp4'],
  ['car-05.mp4', 'M3 at dusk.mp4'],
  ['car-06.mp4', 'Sunset highway.mp4'],
  ['car-07.mp4', 'Blue coupe drive.mp4'],
];

let started = false;
let sampleState = null;
/** True while the project is still exactly the sample as loaded (nothing to lose on leaving). */
let sampleStamp = null;
export const isUntouchedSample = () => !!sampleState && (getProject() === sampleState || editStamp() === sampleStamp);
/** True while the sample is still being built (its intermediate states are never saved). */
export const sampleLoading = () => started && !sampleState && !sampleFailed;
let sampleFailed = false;

async function fetchFile(file, name) {
  const res = await fetch(BASE + file);
  if (!res.ok) throw new Error(`${file}: ${res.status}`);
  const blob = await res.blob();
  return new File([blob], name, { type: blob.type || 'video/mp4' });
}

/*
 * The cut, in order on Video 1 (source in → out seconds, playback speed, transition into the
 * shot, filter look, title). Transitions sit centred on each cut, as when dropped in the editor.
 */
const SHOTS = [
  { name: 'Emblem close-up.mp4', in: 0, out: 3.6, tr: ['fade', 1], flt: 'flt-cinematic-underworld', push: true },
  { name: 'Headlight reveal.mp4', in: 0, out: 4.2, tr: ['filmburn', 0.8], flt: 'flt-cinematic-whisper-blue' },
  { name: 'Red coupe garage.mp4', in: 0, out: 2.9, tr: ['fast-motion-blur-right', 0.5], flt: 'flt-cinematic-red-room' },
  { name: 'M3 wheels.mp4', in: 0.4, out: 3.4, speed: 0.5, tr: ['dip-white', 0.6], flt: 'flt-cinematic-skyline-hero' },
  { name: 'M3 at dusk.mp4', in: 0, out: 4.2, tr: ['glowswitch', 0.8], flt: 'flt-cinematic-skyline-hero' },
  { name: 'Sunset highway.mp4', in: 0, out: 4.5, tr: ['seamless', 0.8], flt: 'flt-cinematic-firestorm' },
  { name: 'Blue coupe drive.mp4', in: 0, out: 5, tr: ['fadedissolve', 0.8], flt: 'flt-cinematic-skyline-hero' },
];
const FINALE = ['Headlight reveal.mp4', 'M3 at dusk.mp4', 'Sunset highway.mp4', 'Blue coupe drive.mp4'];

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
    let done = 0;
    const files = await Promise.all(
      CLIPS.map(([f, n]) =>
        fetchFile(f, n).then((file) => {
          done++;
          setUI({ busy: { label: 'Loading the sample project…', progress: (done / CLIPS.length) * 0.7 } });
          return file;
        }),
      ),
    );
    // The user may have started their own edit while this loaded — never overwrite it.
    if (getProject().clips.length || getProject().media.length) return;
    const items = await importFiles(files, { quiet: true });
    const byName = (n) => items.find((m) => m.name === n);
    const tpl = (id) => TITLE_TEMPLATES.find((t) => t.id === id);

    let t = 0;
    const cuts = [];
    let finaleAt = 0;
    update((d) => {
      d.name = 'Night Drive — Cinematic Sample';
      // Video 1 holds the film; Video 2 above it carries the Cinema 21:9 letterbox effect layer.
      if (!d.tracks.some((tr) => tr.id === 'v2')) {
        d.tracks.splice(d.tracks.findIndex((tr) => tr.id === 'v1'), 0, { id: 'v2', kind: 'video', name: 'v2', muted: false, hidden: false, locked: false });
      }
      d.tracks = d.tracks.filter((tr) => tr.id !== 'v3' && tr.id !== 'v4');
      if (!d.tracks.some((tr) => tr.id === 't1')) {
        const at = d.tracks.findIndex((tr) => tr.kind === 'audio');
        d.tracks.splice(at < 0 ? d.tracks.length : at, 0, { id: 't1', kind: 'text', name: 'Text', muted: false, hidden: false, locked: false });
      }

      // ---- The cut: Transitions · Filters · Color · Speed · Keyframes -----------------------
      let prev = null;
      for (const s of SHOTS) {
        const m = byName(s.name);
        if (!m) continue;
        const c = makeClip('video', { mediaId: m.id, name: m.name, trackId: 'v1', start: t, in: s.in, out: Math.min(s.out, m.duration || s.out), speed: s.speed || 1, fit: 'cover' });
        c.volume = 0;
        const dur = clipDuration(c);
        const [type, len] = s.tr;
        const tl = Math.min(len, dur / 2, prev ? clipDuration(prev) : Infinity);
        c.transitionIn = { type, duration: +tl.toFixed(3), ...(prev ? { offset: +(-tl / 2).toFixed(3) } : {}) };
        c.filter = { id: s.flt, amount: 0.8 };
        // A shared grade: punchier contrast, slightly muted colour, a soft vignette.
        c.color = { ...c.color, contrast: 0.16, saturation: -0.06, vignette: 0.4 };
        // Keyframes: a slow push-in on the opening shot.
        if (s.push) c.keyframes = { scale: [{ t: 0, v: 1 }, { t: +dur.toFixed(3), v: 1.14 }] };
        d.clips.push(c);
        if (prev) cuts.push(t);
        prev = c;
        t += dur;
      }

      // ---- Split Screen finale: four shots popping into a grid -----------------------------
      const slots = FINALE.map(byName);
      if (slots.every(Boolean) && splitById('show-quad-grid-pop')) {
        finaleAt = t;
        const sp = makeClip('split', { name: 'Quad Grid Pop', out: 5, trackId: 'v1', start: t });
        sp.split = { tpl: 'show-quad-grid-pop', slots: slots.map((m) => ({ ...emptySlot(), mediaId: m.id, muted: true })), border: 0, borderColor: '#ffffff', speed: 1 };
        sp.transitionIn = { type: 'fade', duration: 0.6, offset: -0.3 };
        sp.transitionOut = { type: 'fade', duration: 1 };
        d.clips.push(sp);
        cuts.push(t);
        t += 5;
      }

      // ---- Effects: Cinema 21:9 letterbox over the whole film ------------------------------
      d.clips.push(makeClip('effect', { name: 'Cinema 21:9', out: t, trackId: 'v2', start: 0, fx: { type: 'cinema-21-9', amount: 1 } }));

      // ---- Titles --------------------------------------------------------------------------
      const shotStart = (i) => d.clips.filter((c) => c.trackId === 'v1' && c.kind === 'video')[i]?.start ?? 0;
      const title = (id, start, dur, content, patch = {}) => {
        const tt = tpl(id);
        if (!tt) return;
        const text = { ...structuredClone(tt.text), ...patch, content };
        d.clips.push(makeClip('text', { name: tt.name, out: dur, text, trackId: 't1', start }));
      };
      title('cinematic', 0.7, 2.6, 'D R I V E N');
      title('subtitle', shotStart(1) + 0.6, 3, 'Every line, sculpted by light.', { bg: null, italic: true, y: 0.8 });
      title('lower', shotStart(4) + 0.3, 3.4, 'BMW M3\nDusk run', { bg: 'rgba(8,10,16,0.62)' });
      title('subtitle', shotStart(5) + 0.5, 3.2, 'Chase the last light.', { bg: null, italic: true, y: 0.8 });
      if (finaleAt) title('cinematic', finaleAt + 1, 3.6, 'N I G H T   D R I V E');

      // Markers on every cut (red / blue, like beat markers).
      d.markers = cuts.map((ct, i) => ({ id: `m${i + 1}`, t: +ct.toFixed(2), name: `Cut ${i + 1}`, color: i % 2 ? '#4f8bff' : '#ff5a4f' }));
    });

    // ---- Audio: sound effects on the big moments ---------------------------------------------
    await addSfx('boom', 0.6).catch(() => {});
    if (cuts[1] != null) await addSfx('whoosh', Math.max(0, cuts[1] - 0.6)).catch(() => {});
    if (cuts[2] != null) await addSfx('swish', Math.max(0, cuts[2] - 0.3)).catch(() => {});
    if (finaleAt) await addSfx('chime', finaleAt + 0.2).catch(() => {});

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
