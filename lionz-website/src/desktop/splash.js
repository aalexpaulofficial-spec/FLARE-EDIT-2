/**
 * FLARE EDIT for Windows — startup sequence, on every launch:
 *   Splash 1 for 8 s → crossfade → Splash 2 for 8 s → fade → editor.
 *
 * Timing: Splash 1 is fully on screen from t = 0 (once both images are decoded, so neither pops in)
 * until t = 8 s, when Splash 2 begins to cross in; Splash 2 is on screen from t = 8 s to t = 16 s,
 * then the window fades to the editor's background and opens the editor. While the splash is up the
 * editor's code is preloaded, so it opens straight away. The images are shown exactly as supplied —
 * object-fit: contain, no cropping or stretching (the window opens at their 16:9 shape).
 *
 * Only for the desktop app: on the website this page just redirects home.
 */
import { isDesktop } from '../lib/platform.js';

const HOLD = 8000; // each image
const CROSS = 900; // crossfade 1 → 2
const OUT = 650; // fade into the editor
const EDITOR = '/editor.html';

const log = (window.__splash = []);
const mark = (e) => log.push({ e, t: Math.round(performance.now()) });

const preview = import.meta.env.DEV && new URLSearchParams(location.search).has('preview');
if (!isDesktop() && !preview) {
  location.replace('/');
} else {
  run();
}

async function run() {
  const [a, b] = document.querySelectorAll('.sp__img');
  await Promise.all([a, b].map((img) => img.decode().catch(() => {})));
  preloadEditor();

  document.documentElement.style.setProperty('--sp-cross', `${CROSS}ms`);
  document.documentElement.style.setProperty('--sp-out', `${OUT}ms`);
  await frame();
  a.classList.add('is-on');
  const t0 = performance.now();
  mark('splash1');

  await until(t0 + HOLD);
  b.classList.add('is-on'); // Splash 2 sits on top and fades in over a still-solid Splash 1 (no dip to black)
  mark('splash2');

  await until(t0 + 2 * HOLD);
  document.body.classList.add('is-leaving');
  mark('leave');
  await wait(OUT);
  mark('editor');
  if (preview) return; // dev preview: stay here so the timeline can be inspected
  location.replace(EDITOR);
}

/** Warm the editor's scripts and styles while the splash is showing. */
async function preloadEditor() {
  try {
    const html = await (await fetch(EDITOR, { cache: 'no-cache' })).text();
    const doc = new DOMParser().parseFromString(html, 'text/html');
    doc.querySelectorAll('script[type="module"][src], link[rel="modulepreload"][href], link[rel="stylesheet"][href]').forEach((el) => {
      const href = el.getAttribute('src') || el.getAttribute('href');
      const link = document.createElement('link');
      link.rel = el.tagName === 'SCRIPT' || el.rel === 'modulepreload' ? 'modulepreload' : 'preload';
      if (link.rel === 'preload') link.as = 'style';
      link.href = href;
      document.head.appendChild(link);
    });
  } catch {
    /* the editor still opens normally, just without the head start */
  }
}

const wait = (ms) => new Promise((r) => setTimeout(r, Math.max(0, ms)));
const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
const until = (t) => wait(t - performance.now());
