/**
 * FLARE EDIT for Windows — startup sequence, on every app launch (the splash markup and its
 * animations live in editor.html; it is never shown on the website):
 *
 *   t = 0      Splash 1, with its moving loader
 *   t = 8 s    Splash 2 crosses in (soft blur + light sweep); the same loader glides on, never restarting
 *   t ≥ 16 s   the splash fades away to reveal the editor — but only once the editor has really
 *              finished starting (signed-in check, plan loaded, editor rendered). If that takes longer,
 *              Splash 2 stays up, still animating, until it's ready. Signed out → the sign-in screen.
 *
 * The editor boots underneath the splash the whole time, so nothing half-loaded is ever shown.
 * t = 0 is the moment both images are decoded and Splash 1 is on screen (no pop-in).
 */
const HOLD = 8000;
const OUT = 700; // fade from the splash to the editor
const LEAVE = 600; // fade before switching to the sign-in page

const wait = (ms) => new Promise((r) => setTimeout(r, Math.max(0, ms)));
const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

/**
 * Start the sequence if this page is showing the launch splash; otherwise null.
 * `beforeEnd` runs after the 16 s and before the splash goes (the first-launch privacy notice).
 */
export function startSplash({ beforeEnd } = {}) {
  const el = document.getElementById('fe-splash');
  if (!el) return null;
  const log = (window.__splash = []);
  const mark = (e) => log.push({ e, t: Math.round(performance.now()) });

  const minimum = (async () => {
    const imgs = [...el.querySelectorAll('img')];
    await Promise.all(imgs.map((img) => img.decode().catch(() => {})));
    await frame();
    el.classList.add('is-1');
    const t0 = performance.now();
    mark('splash1');
    await wait(t0 + HOLD - performance.now());
    el.classList.add('is-2');
    mark('splash2');
    await wait(t0 + 2 * HOLD - performance.now());
    mark('minimum');
    if (beforeEnd) {
      await beforeEnd();
      mark('notice');
    }
  })();

  return {
    /** The editor is ready: once 16 s have passed, fade the splash away to show it. */
    async reveal() {
      mark('ready');
      await minimum;
      mark('reveal');
      el.classList.add('is-out');
      await wait(OUT);
      el.remove();
      document.documentElement.classList.remove('fe-splashing');
      mark('done');
    },
    /** Leave the editor page (e.g. to sign in): once 16 s have passed, fade out, then go. */
    async leave(url) {
      mark('ready');
      await minimum;
      mark('leave');
      el.classList.add('is-leave');
      await wait(LEAVE);
      location.replace(url);
    },
  };
}
