/*
 * Default sample project: licensed motocross footage and photos (see
 * /public/editor-samples/CREDITS.txt) loaded into a fresh, empty editor so it never
 * opens blank. Everything is ordinary project media — users can remove it, replace it
 * or import their own files exactly as usual.
 */
import { getProject, getUI, setUI, update } from './store.js';
import { importFiles } from './engine/media.js';
import { addMedia, setClip, tier } from './actions.js';
import { generateScene } from './ai/scene.js';

const BASE = '/editor-samples/';
const VIDEOS = ['ride-02.mp4', 'ride-03.mp4', 'ride-01.mp4'];
const PHOTOS = Array.from({ length: 11 }, (_, i) => `moto-${String(i + 1).padStart(2, '0')}.jpg`);
// Readable names in the media bin.
const NAMES = {
  'ride-01.mp4': 'Track race.mp4',
  'ride-02.mp4': 'Pack start.mp4',
  'ride-03.mp4': 'Berm turn.mp4',
};
const SAMPLE_SCENES = [
  'Fast motocross energy — warm sunset sky with glowing dust particles, 6s',
  'Slow aurora over snowy mountains at night for the outro, 8s',
];

let started = false;
let sampleState = null;
/** True while the project is still exactly the sample as loaded (nothing to lose on leaving). */
export const isUntouchedSample = () => !!sampleState && getProject() === sampleState;

async function fetchFile(name, type) {
  const res = await fetch(BASE + name);
  if (!res.ok) throw new Error(`${name}: ${res.status}`);
  const blob = await res.blob();
  return new File([blob], NAMES[name] || name.replace(/^moto-/, 'Moto ').replace('.jpg', '.jpg'), { type: blob.type || type });
}

export async function loadSampleProject() {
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
    if (v1) addMedia(v1.id, { trackId: 'v1', start: 0 });
    if (v2) addMedia(v2.id, { trackId: 'v2', start: Math.max(0, (v1?.duration || 8) - 0.5) });
    if (v3) {
      const id = addMedia(v3.id, { trackId: 'v3', start: Math.max(0, (v1?.duration || 8) + (v2?.duration || 7) - 1) });
      if (id) setClip(id, (c) => void (c.out = Math.min(c.out, c.in + 10)));
    }
    setUI({ selectedId: null, multiSel: [] });
    sampleState = getProject();
    setUI({ busy: { label: 'Loading the sample project…', progress: 0.85 } });
    // Two ready-made AI scenes so AI Tools shows real results (generated on this device).
    if (tier() >= 4 && !(getUI().aiResults || []).length) {
      for (const prompt of SAMPLE_SCENES) await generateScene(prompt);
    }
  } catch (e) {
    console.warn('Sample project unavailable', e);
  } finally {
    setUI({ busy: null });
  }
}
