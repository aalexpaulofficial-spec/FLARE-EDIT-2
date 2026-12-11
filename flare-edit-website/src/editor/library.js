import { VFX } from './engine/vfx/index.js';
import { FLARE_TRANSITIONS, FLARE_EFFECTS, FLARE_TITLES, DEMO_POOL } from './flarelib.js';
import { PHOTO_TEMPLATES, FRAME_OVERLAYS, EXTRA_TRANSITIONS } from './photolib.js';
export { DEMO_POOL };
/*
 * Creative library: effects, transitions, cinematic LUTs, title templates,
 * split-screen layouts and procedural backgrounds. `tier` gates each item to
 * its FLARE EDIT edition (1 FLARE EDIT · 2 PLUS · 3 PRO · 4 ULTRA).
 */

/* ------------------------------------------------------------------ */
/* Effects                                                            */
/* filter: CSS canvas filter (amount 0..1) · pre/post: custom passes  */
/* ------------------------------------------------------------------ */
export const EFFECTS = [
  // Basic — FLARE EDIT
  { id: 'bw', name: 'Black & White', tier: 1, cat: 'Basic', swatch: ['#222', '#ddd'], filter: (a) => `grayscale(${a})` },
  { id: 'sepia', name: 'Sepia', tier: 1, cat: 'Basic', swatch: ['#5a3d1e', '#e8c99a'], filter: (a) => `sepia(${a})` },
  { id: 'vivid', name: 'Vivid', tier: 1, cat: 'Basic', swatch: ['#ff3d7f', '#2f6bff'], filter: (a) => `saturate(${1 + 0.9 * a}) contrast(${1 + 0.12 * a})` },
  { id: 'faded', name: 'Faded Film', tier: 1, cat: 'Basic', swatch: ['#6d6a78', '#d9d2c8'], filter: (a) => `contrast(${1 - 0.25 * a}) brightness(${1 + 0.1 * a}) saturate(${1 - 0.3 * a})` },
  { id: 'blur', name: 'Soft Blur', tier: 1, cat: 'Basic', swatch: ['#7b8cff', '#c4b5fd'], filter: (a) => `blur(${(a * 10).toFixed(1)}px)` },
  { id: 'bright', name: 'Brighten', tier: 1, cat: 'Basic', swatch: ['#ffd36b', '#fff6d8'], filter: (a) => `brightness(${1 + 0.45 * a})` },
  // Advanced — PLUS
  { id: 'glow', name: 'Dreamy Glow', tier: 2, cat: 'Advanced', swatch: ['#a07bff', '#ffd0f0'], post: 'glow' },
  { id: 'vignette', name: 'Vignette', tier: 2, cat: 'Advanced', swatch: ['#000', '#6b5bff'], post: 'vignette' },
  { id: 'grain', name: 'Film Grain', tier: 2, cat: 'Advanced', swatch: ['#3a3a3a', '#9a9a9a'], post: 'grain' },
  { id: 'rgbsplit', name: 'RGB Split', tier: 2, cat: 'Advanced', swatch: ['#ff2d55', '#2de2ff'], post: 'rgbsplit' },
  { id: 'pixelate', name: 'Pixelate', tier: 2, cat: 'Advanced', swatch: ['#2f6bff', '#5be0ff'], pre: 'pixelate' },
  { id: 'mirror', name: 'Mirror', tier: 2, cat: 'Advanced', swatch: ['#5b5bff', '#c4b5fd'], pre: 'mirror' },
  { id: 'invert', name: 'Invert', tier: 2, cat: 'Advanced', swatch: ['#fff', '#000'], filter: (a) => `invert(${a})` },
  { id: 'duotone', name: 'Duotone Violet', tier: 2, cat: 'Advanced', swatch: ['#2f2a8f', '#ff7fc8'], post: 'duotone' },
  { id: 'grid', name: 'Motion Grid', tier: 2, cat: 'Advanced', swatch: ['#1a1a2e', '#ffc9a0'], post: 'grid' },
  // Cinematic — PRO
  { id: 'letterbox', name: 'Cinema 2.39', tier: 3, cat: 'Cinematic', swatch: ['#000', '#3d3d55'], post: 'letterbox' },
  { id: 'flare', name: 'Anamorphic Flare', tier: 3, cat: 'Cinematic', swatch: ['#5be0ff', '#2f6bff'], post: 'flare' },
  { id: 'halation', name: 'Halation', tier: 3, cat: 'Cinematic', swatch: ['#ff5a3d', '#ffd3ae'], post: 'halation' },
  // Templates — full-frame compositions built from the clip's own picture (engine/fxpack.js)
  { id: 'emotion-pick', name: 'Emotion Pick', tier: 1, hidden: true, cat: 'Templates', swatch: ['#c58cff', '#ff9ccf'], compose: 'emotion', demo: '/stock/people-fashion.jpg', thumbT: 2.4 },
  { id: 'gallery-view', lib: true, order: 20, name: 'Gallery View', tier: 1, cat: 'Templates', swatch: ['#2f7bd8', '#9fd2ff'], compose: 'gallery', demo: '/stock/people-friends.jpg', thumbT: 2 },
  { id: 'film-slide-4', lib: true, order: 21, name: '4-Film Slide 2', tier: 1, cat: 'Templates', swatch: ['#0c2a33', '#3fb6c9'], compose: 'film4', demo: '/stock/people-street.jpg', thumbT: 1 },
  { id: 'cinema-21-9', lib: true, order: 35, name: 'Cinema 21:9', tier: 1, cat: 'Templates', swatch: ['#000', '#3d3d55'], compose: 'cinema219', demo: '/stock/lake-shore.jpg', thumbT: 1 },
  { id: 'shiny-gold-overlay-08', lib: true, order: 34, name: 'Shiny Gold Overlay 08', tier: 1, cat: 'Templates', swatch: ['#3a2a10', '#ffc45c'], compose: 'shinygold', demo: '/stock/golden-cliff.jpg', thumbT: 2.2 },
  { id: 'star-particles-overlay-04', name: 'Star Particles Overlay 04', tier: 1, cat: 'Templates', swatch: ['#101830', '#dbe9ff'], compose: 'starparticles', demo: '/stock/forest-river.jpg', thumbT: 1.7 },
  { id: 'spark-orbit', name: 'Spark Orbit', tier: 1, cat: 'Templates', swatch: ['#2a1606', '#ffb347'], compose: 'sparkorbit', demo: '/stock/people-fashion.jpg', thumbT: 1.2 },
  { id: 'fire-particles-overlay-04', name: 'Fire Particles Overlay 04', tier: 1, cat: 'Templates', swatch: ['#2a0a04', '#ff6a1f'], compose: 'fireparticles', demo: '/stock/people-street.jpg', thumbT: 2 },
  { id: 'starlight', name: 'Starlight', tier: 1, cat: 'Templates', swatch: ['#0c1424', '#cfe6ff'], compose: 'starlight', demo: '/stock/lake-shore.jpg', thumbT: 1.9 },
  { id: 'pet-dream-spark', name: 'Pet Dream Spark', tier: 1, cat: 'Templates', swatch: ['#123a66', '#cfe6ff'], compose: 'petdream', demo: '/stock/people-skate.jpg', thumbT: 1.3 },
  { id: 'cover-flip', name: 'Cover Flip', tier: 1, cat: 'Templates', swatch: ['#8a6cf2', '#ffb3d9'], compose: 'coverflip', demo: '/stock/people-friends.jpg', thumbT: 0.3 },
  // Filmora-style library (reference order) — composed by engine/fxpack2.js
  { id: 'dynamic-flip-2', name: 'Dynamic Flip 2', tier: 1, cat: 'Templates', lib: true, order: 0, swatch: ['#2a2d35', '#8668e9'], compose: 'dynamic-flip-2', demo: '/stock/people-fashion.jpg', thumbT: 1.6 },
  { id: 'spiral-staircase-2', name: 'Spiral Staircase 2', tier: 1, cat: 'Templates', lib: true, order: 1, swatch: ['#2a2d35', '#8668e9'], compose: 'spiral-staircase-2', demo: '/stock/people-street.jpg', thumbT: 1.2 },
  { id: 'screen-projection-3', name: 'Screen Projection 3', tier: 1, cat: 'Templates', lib: true, order: 2, swatch: ['#2a2d35', '#8668e9'], compose: 'screen-projection-3', demo: '/stock/people-skate.jpg', thumbT: 1.5 },
  { id: 'lineup-draw', name: 'Lineup Draw', tier: 1, cat: 'Templates', lib: true, order: 3, swatch: ['#2a2d35', '#8668e9'], compose: 'lineup-draw', demo: '/stock/people-smile.jpg', thumbT: 1.6 },
  { id: 'screen-projection-2', name: 'Screen Projection 2', tier: 1, cat: 'Templates', lib: true, order: 4, swatch: ['#2a2d35', '#8668e9'], compose: 'screen-projection-2', demo: '/stock/people-fashion.jpg', thumbT: 1.5 },
  { id: '3d-film-rolling', name: '3D Film Rolling', tier: 1, cat: 'Templates', lib: true, order: 5, swatch: ['#2a2d35', '#8668e9'], compose: '3d-film-rolling', demo: '/stock/people-street.jpg', thumbT: 1.0 },
  { id: 'rotating-prism', name: 'Rotating Prism', tier: 1, cat: 'Templates', lib: true, order: 6, swatch: ['#2a2d35', '#8668e9'], compose: 'rotating-prism', demo: '/stock/people-skate.jpg', thumbT: 0.6 },
  { id: 'circular-display-2', name: 'Circular Display 2', tier: 1, cat: 'Templates', lib: true, order: 7, swatch: ['#2a2d35', '#8668e9'], compose: 'circular-display-2', demo: '/stock/people-fashion.jpg', thumbT: 1.2 },
  { id: 'screen-projection-1', name: 'Screen Projection 1', tier: 1, cat: 'Templates', lib: true, order: 8, swatch: ['#2a2d35', '#8668e9'], compose: 'screen-projection-1', demo: '/stock/people-smile.jpg', thumbT: 1.5 },
  { id: 'circular-display-1', name: 'Circular Display 1', tier: 1, cat: 'Templates', lib: true, order: 9, swatch: ['#2a2d35', '#8668e9'], compose: 'circular-display-1', demo: '/stock/people-street.jpg', thumbT: 1.2 },
  { id: 'circular-display-3', name: 'Circular Display 3', tier: 1, cat: 'Templates', lib: true, order: 10, swatch: ['#2a2d35', '#8668e9'], compose: 'circular-display-3', demo: '/stock/people-skate.jpg', thumbT: 1.2 },
  { id: 'ig-popup', name: 'IG Popup', tier: 1, cat: 'Templates', lib: true, order: 11, swatch: ['#2a2d35', '#8668e9'], compose: 'ig-popup', demo: '/stock/people-fashion.jpg', thumbT: 1.4 },
  { id: 'album-sliding', name: 'Album Sliding', tier: 1, cat: 'Templates', lib: true, order: 12, swatch: ['#2a2d35', '#8668e9'], compose: 'album-sliding', demo: '/stock/people-smile.jpg', thumbT: 1.0 },
  { id: 'double-rotation', name: 'Double Rotation', tier: 1, cat: 'Templates', lib: true, order: 13, swatch: ['#2a2d35', '#8668e9'], compose: 'double-rotation', demo: '/stock/people-street.jpg', thumbT: 1.2 },
  { id: 'spiral-staircase-1', name: 'Spiral Staircase 1', tier: 1, cat: 'Templates', lib: true, order: 14, swatch: ['#2a2d35', '#8668e9'], compose: 'spiral-staircase-1', demo: '/stock/people-skate.jpg', thumbT: 1.2 },
  { id: 'spiral-upward', name: 'Spiral Upward', tier: 1, cat: 'Templates', lib: true, order: 15, swatch: ['#2a2d35', '#8668e9'], compose: 'spiral-upward', demo: '/stock/people-fashion.jpg', thumbT: 1.2 },
  { id: '9-grid-slide', name: '9-Grid Slide', tier: 1, cat: 'Templates', lib: true, order: 16, swatch: ['#2a2d35', '#8668e9'], compose: '9-grid-slide', demo: '/stock/people-smile.jpg', thumbT: 1.8 },
  { id: '9-grid-flip', name: '9 Grid Flip', tier: 1, cat: 'Templates', lib: true, order: 17, swatch: ['#2a2d35', '#8668e9'], compose: '9-grid-flip', demo: '/stock/people-street.jpg', thumbT: 1.8 },
  { id: '4-film-slide-1', name: '4-Film Slide 1', tier: 1, cat: 'Templates', lib: true, order: 18, swatch: ['#2a2d35', '#8668e9'], compose: '4-film-slide-1', demo: '/stock/people-skate.jpg', thumbT: 1.0 },
  { id: 'dynamic-flip-1', name: 'Dynamic Flip 1', tier: 1, cat: 'Templates', lib: true, order: 19, swatch: ['#2a2d35', '#8668e9'], compose: 'dynamic-flip-1', demo: '/stock/people-fashion.jpg', thumbT: 1.6 },
  { id: 'lightning-strikes-01', name: 'Lightening Strikes 01', tier: 1, cat: 'Templates', lib: true, order: 22, swatch: ['#2a2d35', '#8668e9'], compose: 'lightning-strikes-01', demo: '/stock/lake-shore.jpg', thumbT: 0.04 },
  { id: 'film-rolling', name: 'Film Rolling', tier: 1, cat: 'Templates', lib: true, order: 23, swatch: ['#2a2d35', '#8668e9'], compose: 'film-rolling', demo: '/stock/golden-cliff.jpg', thumbT: 1.0 },
  { id: '3d-slideshow-9', name: '3D Slideshow Style 9', tier: 1, cat: 'Templates', lib: true, order: 24, swatch: ['#2a2d35', '#8668e9'], compose: '3d-slideshow-9', demo: '/stock/people-street.jpg', thumbT: 1.0 },
  { id: 'retro-phoframe-1', name: 'Retro Phoframe 1', tier: 1, cat: 'Templates', lib: true, order: 25, swatch: ['#2a2d35', '#8668e9'], compose: 'retro-phoframe-1', demo: '/stock/people-smile.jpg', thumbT: 1.0 },
  { id: '3d-slideshow-6', name: '3D Slideshow Style 6', tier: 1, cat: 'Templates', lib: true, order: 26, swatch: ['#2a2d35', '#8668e9'], compose: '3d-slideshow-6', demo: '/stock/people-skate.jpg', thumbT: 1.0 },
  { id: 'film-slides-2', name: 'Film Slides 2', tier: 1, cat: 'Templates', lib: true, order: 27, swatch: ['#2a2d35', '#8668e9'], compose: 'film-slides-2', demo: '/stock/people-fashion.jpg', thumbT: 1.0 },
  { id: 'simple-sliding', name: 'Simple Sliding', tier: 1, cat: 'Templates', lib: true, order: 28, swatch: ['#2a2d35', '#8668e9'], compose: 'simple-sliding', demo: '/stock/forest-river.jpg', thumbT: 1.0 },
  { id: 'retro-fade-overlay-02', name: 'Retro Fade Overlay 02', tier: 1, cat: 'Templates', lib: true, order: 29, swatch: ['#2a2d35', '#8668e9'], compose: 'retro-fade-overlay-02', demo: '/stock/coast-aerial.jpg', thumbT: 1.0 },
  { id: 'colorful-overlay-07', name: 'Colorful Frame Overlay 07', tier: 1, cat: 'Templates', lib: true, order: 30, swatch: ['#2a2d35', '#8668e9'], compose: 'colorful-overlay-07', demo: '/stock/people-street.jpg', thumbT: 1.0 },
  { id: 'rolling-screen-open', name: 'Rolling Screen Open', tier: 1, cat: 'Templates', lib: true, order: 31, swatch: ['#2a2d35', '#8668e9'], compose: 'rolling-screen-open', demo: '/stock/people-skate.jpg', thumbT: 1.0 },
  { id: 'tight-focus', name: 'Tight Focus', tier: 1, cat: 'Templates', lib: true, order: 32, swatch: ['#2a2d35', '#8668e9'], compose: 'tight-focus', demo: '/stock/people-smile.jpg', thumbT: 1.2 },
  { id: 'arc-whoosh-sfx', name: 'Arc Whoosh SFX', tier: 1, cat: 'Templates', lib: true, order: 33, swatch: ['#2a2d35', '#8668e9'], compose: 'arc-whoosh-sfx', demo: '/stock/people-fashion.jpg', thumbT: 0.5, sfx: 'whoosh' },
];
// The 5 viral video effects (claude-video-effects by @vibha.in.progress, MIT) — original names kept.
const VFX_SW = [['#ff8a3d', '#ffd36b'], ['#8668e9', '#ff9cf0'], ['#2de2ff', '#2f6bff'], ['#ff3d7f', '#ffb3d9'], ['#34d36e', '#c6ff3d']];
// FLARE EDIT Originals (flarelib.js → engine/flarepack.js): six categories × 30 effects.
FLARE_EFFECTS.forEach((e) => EFFECTS.push({ id: e.id, name: e.name, tier: 1, cat: 'Templates', group: e.cat, compose: e.id, demo: e.demo, thumbT: 1.6, swatch: ['#ff6a1a', '#ffd23f'] }));
// Photo templates (photolib.js → engine/fxpack3.js)
const PT_DEMO = ['/stock/people-friends.jpg', '/stock/people-fashion.jpg', '/stock/people-street.jpg', '/stock/people-skate.jpg', '/stock/people-smile.jpg', '/stock/lake-shore.jpg', '/stock/golden-cliff.jpg'];
PHOTO_TEMPLATES.forEach(([name, id, thumbT], i) => EFFECTS.push({ id, name, tier: 1, cat: 'Templates', pack: 'photo', swatch: ['#2a2d35', '#8668e9'], compose: id, demo: PT_DEMO[i % PT_DEMO.length], thumbT }));
FRAME_OVERLAYS.forEach(([name, id, thumbT], i) => EFFECTS.push({ id, name, tier: 1, cat: 'Templates', pack: 'frame', swatch: ['#ff6fa8', '#ffd36b'], compose: id, demo: PT_DEMO[i % PT_DEMO.length], thumbT }));
VFX.forEach((v, i) => EFFECTS.push({ id: `vfx:${v.name}`, name: v.name, n: v.n, tier: 1, cat: 'Viral', desc: v.desc, vfx: v.name, opts: v.opts, swatch: VFX_SW[i % VFX_SW.length] }));
export const effectById = (id) => EFFECTS.find((e) => e.id === id);

/* ------------------------------------------------------------------ */
/* Cinematic LUT presets — PRO                                         */
/* ------------------------------------------------------------------ */
export const LUTS = [
  { id: 'teal-orange', name: 'Teal & Orange', swatch: ['#0f6b7a', '#ff9a4d'], filter: 'contrast(1.12) saturate(1.15)', overlay: ['#00a3b4', '#ff8a3d'], blend: 'soft-light', alpha: 0.45 },
  { id: 'noir', name: 'Noir', swatch: ['#000', '#bbb'], filter: 'grayscale(1) contrast(1.35) brightness(0.95)', overlay: null },
  { id: 'bleach', name: 'Bleach Bypass', swatch: ['#56616a', '#d8dde0'], filter: 'saturate(0.45) contrast(1.3) brightness(1.05)', overlay: null },
  { id: 'golden', name: 'Golden Hour', swatch: ['#ff8a3d', '#ffe08a'], filter: 'saturate(1.2) contrast(1.05)', overlay: ['#ffb347', '#ff6b6b'], blend: 'soft-light', alpha: 0.4 },
  { id: 'cyber', name: 'Cyberpunk', swatch: ['#ff2dd4', '#2de2ff'], filter: 'saturate(1.35) contrast(1.15)', overlay: ['#ff2dd4', '#2d6bff'], blend: 'overlay', alpha: 0.35 },
  { id: 'aurora', name: 'Aurora Teal-Magenta', swatch: ['#2de2ff', '#c44bd8'], filter: 'saturate(1.2) contrast(1.08)', overlay: ['#3dd6ff', '#c44bd8'], blend: 'soft-light', alpha: 0.42 },
  { id: 'film', name: 'Film Print 2383', swatch: ['#3a2b25', '#e2c9a4'], filter: 'contrast(1.18) saturate(0.9) sepia(0.18)', overlay: ['#1d3b4f', '#f0b27a'], blend: 'soft-light', alpha: 0.3 },
];
export const lutById = (id) => LUTS.find((l) => l.id === id);

/* ------------------------------------------------------------------ */
/* Transitions                                                        */
/* ------------------------------------------------------------------ */
export const TRANSITIONS = [
  { id: 'fade', name: 'Fade', tier: 1, icon: '◐', fx: true, cat: 'Basic', thumbP: 0.35 },
  { id: 'dissolve', name: 'Dissolve', tier: 1, icon: '◑', fx: true, cat: 'Basic', thumbP: 0.5 },
  { id: 'dip-white', name: 'Dip to White', tier: 1, icon: '○' },
  { id: 'wipe-left', name: 'Wipe Left', tier: 2, icon: '⇐' },
  { id: 'wipe-right', name: 'Wipe Right', tier: 2, icon: '⇒' },
  { id: 'slide-left', name: 'Slide', tier: 2, icon: '↤' },
  { id: 'slide-up', name: 'Push Up', tier: 2, icon: '↥' },
  { id: 'zoom', name: 'Zoom In', tier: 2, icon: '⤢' },
  { id: 'blur', name: 'Blur Dissolve', tier: 2, icon: '◌' },
  { id: 'iris', name: 'Iris', tier: 3, icon: '◎' },
  { id: 'spin', name: 'Spin', tier: 3, icon: '↻' },
  { id: 'flash', name: 'Light Leak Flash', tier: 3, icon: '✺' },
  // Templates — rendered by engine/fxpack.js with both shots (outgoing + incoming)
  { id: 'slide3d', name: '3D Slide – Style 2', tier: 1, fx: true, cat: 'Templates', thumbP: 0.4 },
  { id: 'revelation', name: 'Loss Revelation 10', tier: 1, fx: true, cat: 'Templates', thumbP: 0.42 },
  { id: 'lightning', name: 'Lightning Storm SFX', tier: 1, fx: true, cat: 'Templates', sfx: 'thunder', thumbP: 0.38, dur: 1.4 },
  { id: 'tropical', name: 'Tropical Transition 3', tier: 1, fx: true, cat: 'Templates', thumbP: 0.42 },
  { id: 'fadedissolve', name: 'Fade Dissolve', tier: 1, fx: true, cat: 'Templates', thumbP: 0.5 },
  { id: 'seamless', name: 'Seamless 01', tier: 1, fx: true, cat: 'Templates', thumbP: 0.3 },
  { id: 'glowink', name: 'Glow Ink Up', tier: 1, fx: true, cat: 'Templates', thumbP: 0.5 },
  { id: 'filmburn', name: 'Film Burn Light 01', tier: 1, fx: true, cat: 'Library', order: 31, thumbP: 0.42 },
  { id: 'glowswitch', name: 'Glow Switch', tier: 1, fx: true, cat: 'Templates', thumbP: 0.42 },
  { id: 'slide3d-sfx', name: '3D Slide – Style 2', tier: 1, hidden: true, fx: true, cat: 'Templates', sfx: 'whoosh', thumbP: 0.62 },
  { id: 'carousel-close', name: '3D Carousel – Close', tier: 1, fx: true, cat: 'Templates', thumbP: 0.5 },
  { id: 'carousel-right', name: '3D Carousel – Right', tier: 1, fx: true, cat: 'Templates', thumbP: 0.5 },
  // Filmora-style library (reference order) — rendered by engine/fxpack2.js
  { id: 'christmas-02', name: 'Christmas Transition 02', tier: 1, fx: true, cat: 'Library', order: 0, thumbP: 0.3 },
  { id: 'santa-sparkle-01', name: 'Santa Sparkle Transition 01', tier: 1, fx: true, cat: 'Library', order: 1, thumbP: 0.34 },
  { id: 'merry-christmas-06', name: 'Merry Christmas Transition 06', tier: 1, fx: true, cat: 'Library', order: 2, thumbP: 0.3 },
  { id: 'sequin-particles-01', name: 'Sequin Particles 01', tier: 1, fx: true, cat: 'Library', order: 3, thumbP: 0.28 },
  { id: 'santa-sparkle-02', name: 'Santa Sparkle Transition 02', tier: 1, fx: true, cat: 'Library', order: 4, thumbP: 0.36 },
  { id: 'santa-sparkle-05', name: 'Santa Sparkle Transition 05', tier: 1, fx: true, cat: 'Library', order: 5, thumbP: 0.36 },
  { id: 'sparkle-07', name: 'Sparkle Transition 07', tier: 1, fx: true, cat: 'Library', order: 6, thumbP: 0.36 },
  { id: 'photo-freeze-sfx', name: 'Photo Freeze SFX', tier: 1, fx: true, cat: 'Library', order: 7, thumbP: 0.35, sfx: 'shutter' },
  { id: 'glitch-blocks-sfx', name: 'Glitch Blocks SFX', tier: 1, fx: true, cat: 'Library', order: 8, thumbP: 0.4, sfx: 'glitch' },
  { id: 'flash-zoom-out-sfx', name: 'Flash Zoom Out SFX', tier: 1, fx: true, cat: 'Library', order: 9, thumbP: 0.3, sfx: 'whoosh' },
  { id: 'train-right', name: 'Train Right', tier: 1, fx: true, cat: 'Library', order: 10, thumbP: 0.45 },
  { id: 'glitch-blur', name: 'Glitch Blur', tier: 1, fx: true, cat: 'Library', order: 11, thumbP: 0.4 },
  { id: 'fast-motion-blur-right', name: 'Fast Motion Blur Right', tier: 1, fx: true, cat: 'Library', order: 12, thumbP: 0.42 },
  { id: 'youtube-02', name: 'YouTube Transition 02', tier: 1, fx: true, cat: 'Library', order: 13, thumbP: 0.5 },
  { id: 'dynamic-commercial-4', name: 'Dynamic Commercial 4', tier: 1, fx: true, cat: 'Library', order: 14, thumbP: 0.45 },
  { id: 'dynamic-commercial-2', name: 'Dynamic Commercial 2', tier: 1, fx: true, cat: 'Library', order: 15, thumbP: 0.45 },
  { id: 'dynamic-commercial-5', name: 'Dynamic Commercial 5', tier: 1, fx: true, cat: 'Library', order: 16, thumbP: 0.45 },
  { id: 'dynamic-commercial-1', name: 'Dynamic Commercial 1', tier: 1, fx: true, cat: 'Library', order: 17, thumbP: 0.45 },
  { id: 'dynamic-commercial-3', name: 'Dynamic Commercial 3', tier: 1, fx: true, cat: 'Library', order: 18, thumbP: 0.45 },
  { id: 'youtube-01', name: 'YouTube Transition 01', tier: 1, fx: true, cat: 'Library', order: 19, thumbP: 0.5 },
  { id: 'moonlight-04', name: 'Moonlight Transition 04', tier: 1, fx: true, cat: 'Library', order: 20, thumbP: 0.2 },
  { id: 'romantic-03', name: 'Romantic Transition 03', tier: 1, fx: true, cat: 'Library', order: 21, thumbP: 0.22 },
  { id: 'ink-brush', name: 'Ink Brush Transition', tier: 1, fx: true, cat: 'Library', order: 22, thumbP: 0.2 },
  { id: 'moonlight-05', name: 'Moonlight Transition 05', tier: 1, fx: true, cat: 'Library', order: 23, thumbP: 0.2 },
  { id: 'travel-memories-2', name: 'Travel Memories Transition 2', tier: 1, fx: true, cat: 'Library', order: 24, thumbP: 0.78 },
  { id: 'grid-01', name: 'Grid Transition 01', tier: 1, fx: true, cat: 'Library', order: 25, thumbP: 0.45 },
  { id: 'tear-paper-recovery', name: 'Tear Paper Recovery', tier: 1, fx: true, cat: 'Library', order: 26, thumbP: 0.4 },
  { id: 'depth-slice', name: 'Depth Slice', tier: 1, fx: true, cat: 'Library', order: 27, thumbP: 0.35 },
  { id: 'photo-switch-left', name: 'Photo Switch Left', tier: 1, fx: true, cat: 'Library', order: 28, thumbP: 0.4 },
  { id: 'cinematic-02', name: 'Cinematic Transition 02', tier: 1, fx: true, cat: 'Library', order: 29, thumbP: 0.5 },
  { id: 'strobe-split-03', name: 'Strobe Split 03', tier: 1, fx: true, cat: 'Library', order: 30, thumbP: 0.3 },
  { id: 'multilayer-prism-1', name: 'Multilayer Prism 1', tier: 1, fx: true, cat: 'Library', order: 32, thumbP: 0.5 },
  { id: 'row-split', name: 'Row Split', tier: 1, fx: true, cat: 'Library', order: 33, thumbP: 0.45 },
  { id: 'flashback-zoom', name: 'Flashback Zoom', tier: 1, fx: true, cat: 'Library', order: 34, thumbP: 0.3 },
  { id: 'lightning-zoom', name: 'Lightning Zoom', tier: 1, fx: true, cat: 'Library', order: 35, thumbP: 0.32 },
];
// FLARE EDIT Originals (flarelib.js → engine/flarepack.js): eight categories × 30 transitions.
FLARE_TRANSITIONS.forEach((t) => TRANSITIONS.push({ id: t.id, name: t.name, tier: 1, fx: true, cat: 'Library', group: t.cat, demo: t.demo, ...(t.sfx ? { sfx: t.sfx } : {}), thumbP: t.kind === 'art' ? (t.thumbP ?? 0.5) : t.kind === 'dip' ? 0.3 : t.kind === 'light' ? (['flash', 'bloom', 'burn'].includes(t.style) ? 0.3 : 0.42) : t.kind === 'glitch' ? 0.42 : 0.45 }));
// Romantic / anime / light transitions (photolib.js → engine/fxpack4.js)
EXTRA_TRANSITIONS.forEach(([name, id, pack, thumbP, sfx]) => TRANSITIONS.push({ id, name, tier: 1, fx: true, cat: 'Library', pack, thumbP, ...(sfx ? { sfx } : {}) }));
/** Demo shots used by the library thumbnails and the preview window. */
export const FX_DEMO = ['/stock/people-skate.jpg', '/stock/people-smile.jpg', '/stock/people-fashion.jpg', '/stock/people-street.jpg'];
export const transitionById = (id) => TRANSITIONS.find((t) => t.id === id);

/* ------------------------------------------------------------------ */
/* Title templates                                                    */
/* ------------------------------------------------------------------ */
const T = (o) => ({ font: 'Inter', weight: 700, size: 96, color: '#ffffff', align: 'center', x: 0.5, y: 0.5, bg: null, shadow: true, animation: 'fade', letter: 0, italic: false, ...o });
export const TITLE_TEMPLATES = [
  { id: 'modern-title-11', name: 'Modern Title 11', tier: 1, text: T({ design: 'modern11', content: 'PUT YOUR TEXT HERE', font: 'Sora', size: 100, x: 0.5, y: 0.8, color: '#141414', accent: '#ffd23f', shadow: false, animation: 'none' }) },
  { id: 'gaming-lower-third-1', lib: true, order: 15, name: 'Gaming Lower Third 1', tier: 1, text: T({ design: 'gaming-lt1', content: `RACING PACK\nSUBSCRIBE FOR MORE`, font: 'Sora', size: 100, x: 0.3, y: 0.78, color: '#ffffff', accent: '#1f6bff', shadow: false, animation: 'none' }) },
  { id: 'gaming-title-03', name: 'Gaming Title 03', tier: 1, text: T({ design: 'gaming03', content: `GAMING LOGO EXPERIENCE\nSUBSCRIBE TO THE CHANNEL`, font: 'Sora', size: 100, x: 0.5, y: 0.5, color: '#ffffff', accent: '#ff5a1f', shadow: false, animation: 'none' }) },
  { id: 'gaming-lower-third-2', name: 'Gaming Lower Third 2', tier: 1, text: T({ design: 'gaming-lt2', content: `RAD SPEED\nNEW EPISODE`, font: 'Sora', size: 100, x: 0.32, y: 0.78, color: '#ffffff', accent: '#1aa3ff', shadow: false, animation: 'none' }) },
  { id: 'world-cup-lower-third-04', name: 'World Cup Lower Third 04', tier: 1, text: T({ design: 'worldcup04', content: `YOUR TITLE HERE\nMATCH DAY`, font: 'Sora', size: 100, x: 0.5, y: 0.8, color: '#ffffff', accent: '#ff3b2f', shadow: false, animation: 'none' }) },
  { id: 'modern-title-22', name: 'Modern Title 22', tier: 1, text: T({ design: 'modern22', content: 'YOUR TITLE HERE', font: 'Inter', size: 100, x: 0.5, y: 0.78, color: '#141414', accent: '#c6ff3d', shadow: false, animation: 'none' }) },
  { id: 'default', lib: true, order: 19, name: 'Default Title', tier: 1, text: T({ content: 'YOUR TITLE HERE', font: 'Inter', weight: 800, size: 104, animation: 'fade', upper: true }) },
  { id: 'cinematic', name: 'Cinematic Title', tier: 1, text: T({ content: 'A U R O R A', font: 'Inter', weight: 300, size: 110, letter: 18, animation: 'fade' }) },
  { id: 'bold', name: 'Big Bold', tier: 1, text: T({ content: 'UNLEASH YOUR\nCREATIVITY', font: 'Sora', weight: 700, size: 120 }) },
  { id: 'subtitle', name: 'Subtitle', tier: 1, text: T({ content: 'Your caption goes here', weight: 500, size: 48, y: 0.86, bg: 'rgba(5,6,26,0.62)', animation: 'none' }) },
  { id: 'lower', name: 'Lower Third', tier: 1, text: T({ content: 'Alex Rivera\nDirector', weight: 600, size: 54, align: 'left', x: 0.08, y: 0.8, bg: 'rgba(123,77,255,0.75)', animation: 'slide' }) },
  { id: 'serif', name: 'Elegant Serif', tier: 2, text: T({ content: 'Unleash Your Creativity.', font: 'Instrument Serif', italic: true, weight: 400, size: 120, animation: 'rise' }) },
  { id: 'neon', name: 'Neon Glow', tier: 2, text: T({ content: 'FLARE EDIT', font: 'Sora', weight: 700, size: 180, color: '#ff9cf0', animation: 'glow', letter: 8 }) },
  { id: 'type', name: 'Typewriter', tier: 2, text: T({ content: 'Chapter One — The Beginning', font: 'JetBrains Mono', weight: 500, size: 64, animation: 'typewriter' }) },
  { id: 'pop', name: 'Pop Up', tier: 2, text: T({ content: 'WOW!', font: 'Sora', weight: 700, size: 200, color: '#FFE08A', animation: 'pop' }) },
  // Filmora-style social / creator titles (reference order) — drawn by engine/titledesigns2.js
  { id: 'social-media-lower-third-03', name: 'Social Media Lower Third 03', tier: 1, lib: true, order: 0, thumbScale: 2.0, text: T({ design: 'sm-lt03', content: 'YOUR TITLE HERE', font: 'Inter', size: 100, x: 0.5, y: 0.82, color: '#1b1b1b', accent: '#25d366', shadow: false, animation: 'none' }) },
  { id: 'social-media-lower-third-05', name: 'Social Media Lower Third 05', tier: 1, lib: true, order: 1, thumbScale: 2.0, text: T({ design: 'sm-lt05', content: 'YOUR TITLE HERE', font: 'Inter', size: 100, x: 0.5, y: 0.82, color: '#1b1b1b', accent: '#1877f2', shadow: false, animation: 'none' }) },
  { id: 'outro-youtube-title-06', name: 'Outro YouTube Title 06', tier: 1, lib: true, order: 2, thumbScale: 1.0, text: T({ design: 'outro-yt06', content: 'YOUR CHANNEL\nSUBSCRIBE', font: 'Inter', size: 100, x: 0.5, y: 0.5, color: '#141414', accent: '#ff2a2a', shadow: false, animation: 'none' }) },
  { id: 'creator-youtube-title-01', name: 'Creator YouTube Title 01', tier: 1, lib: true, order: 3, thumbScale: 1.4, text: T({ design: 'creator-yt01', content: 'YouTube\nYOUR CHANNEL NAME', font: 'Inter', size: 100, x: 0.5, y: 0.5, color: '#1b1b1b', accent: '#ff0000', shadow: false, animation: 'none' }) },
  { id: 'subscribe-title-09', name: 'Subscribe Title 09', tier: 1, lib: true, order: 4, thumbScale: 1.3, text: T({ design: 'subscribe09', content: 'YOUR CHANNEL NAME\nSUBSCRIBE', font: 'Inter', size: 100, x: 0.5, y: 0.5, color: '#1b1b1b', accent: '#ff2a2a', shadow: false, animation: 'none' }) },
  { id: 'social-media-title-01', name: 'Social Media Title 01', tier: 1, lib: true, order: 5, thumbScale: 1.3, text: T({ design: 'sm-title01', content: '@your_name\nFollow for more', font: 'Inter', size: 100, x: 0.5, y: 0.5, color: '#1b1b1b', accent: '#ff3b6b', shadow: false, animation: 'none' }) },
  { id: 'social-media-lower-third-12', name: 'Social Media Lower Third 12', tier: 1, lib: true, order: 6, thumbScale: 1.8, text: T({ design: 'sm-lt12', content: 'SAMPLE TEXT\nYOUR SUBTITLE', font: 'Inter', size: 100, x: 0.5, y: 0.78, color: '#ffffff', accent: '#ff7a3d', shadow: false, animation: 'none' }) },
  { id: 'social-media-lower-third-04', name: 'Social Media Lower Third 04', tier: 1, lib: true, order: 7, thumbScale: 2.0, text: T({ design: 'sm-lt04', content: '@socialname', font: 'Inter', size: 100, x: 0.5, y: 0.82, color: '#1b1b1b', accent: '#e1306c', shadow: false, animation: 'none' }) },
  { id: 'social-media-lower-third-01', name: 'Social Media Lower Third 01', tier: 1, lib: true, order: 9, thumbScale: 1.8, text: T({ design: 'sm-lt01', content: 'YOUR TITLE HERE', font: 'Inter', size: 100, x: 0.5, y: 0.82, color: '#1b1b1b', accent: '#ff0000', shadow: false, animation: 'none' }) },
  { id: 'outro-youtube-title-01', name: 'Outro YouTube Title 01', tier: 1, lib: true, order: 12, thumbScale: 1.0, text: T({ design: 'outro-yt01', content: 'Channel name\nSUBSCRIBE', font: 'Inter', size: 100, x: 0.5, y: 0.5, color: '#2a2a2a', accent: '#ff2a8a', shadow: false, animation: 'none' }) },
  { id: 'social-end-title-14', name: 'Social End Title 14', tier: 1, lib: true, order: 13, thumbScale: 1.1, text: T({ design: 'se-title14', content: 'Channel Name\nSUBSCRIBE NOW', font: 'Inter', size: 100, x: 0.5, y: 0.5, color: '#ffffff', accent: '#ff1f1f', shadow: false, animation: 'none' }) },
  { id: 'subscribe-title-05', name: 'Subscribe Title 05', tier: 1, lib: true, order: 14, thumbScale: 1.8, text: T({ design: 'subscribe05', content: 'SUBSCRIBE', font: 'Inter', size: 100, x: 0.5, y: 0.5, color: '#ffffff', accent: '#ff1f1f', shadow: false, animation: 'none' }) },
  { id: 'road-trip-lowerthird-3', name: 'Road Trip Lowerthird 3', tier: 1, lib: true, order: 16, thumbScale: 1.8, text: T({ design: 'road-trip-lt3', content: 'LOWER THIRD\nROAD TRIP', font: 'Inter', size: 100, x: 0.32, y: 0.8, color: '#ffffff', accent: '#ff9a2a', shadow: false, animation: 'none' }) },
  { id: 'news-style-lower-third-03', name: 'News Style Lower Third 03', tier: 1, lib: true, order: 17, thumbScale: 1.6, text: T({ design: 'news-lt03', content: 'NEWS STYLE PACK\nBREAKING', font: 'Inter', size: 100, x: 0.5, y: 0.8, color: '#ffffff', accent: '#ff3a1f', shadow: false, animation: 'none' }) },
  { id: 'typewriter-title-04', name: 'Typewriter Title 04', tier: 1, lib: true, order: 18, thumbScale: 1.4, text: T({ design: 'typewriter04', content: 'COMMENT BELOW', font: 'Inter', size: 100, x: 0.5, y: 0.5, color: '#ff2a2a', accent: '#ff1f1f', shadow: false, animation: 'none' }) },
];

// FLARE EDIT Originals (flarelib.js → engine/flaretitles.js): six categories × 30 titles.
FLARE_TITLES.forEach((t) => {
  const s = t.style;
  TITLE_TEMPLATES.push({
    id: t.id,
    name: t.name,
    tier: 1,
    group: t.cat,
    demo: t.demo,
    thumbScale: s.layout === 'lower' ? 1.7 : 1.5,
    text: T({ design: t.id, content: s.sub ? `${s.content}
${s.sub}` : s.content, font: s.font, weight: s.weight, italic: !!s.italic, size: s.size, color: s.color, accent: s.accent, x: s.layout === 'lower' ? 0.3 : 0.5, y: s.layout === 'lower' ? 0.8 : 0.5, shadow: false, animation: 'none' }),
  });
});

export const TITLE_ANIMATIONS = [
  { id: 'none', name: 'None', tier: 1 },
  { id: 'fade', name: 'Fade', tier: 1 },
  { id: 'slide', name: 'Slide In', tier: 1 },
  { id: 'rise', name: 'Rise', tier: 2 },
  { id: 'pop', name: 'Pop', tier: 2 },
  { id: 'typewriter', name: 'Typewriter', tier: 2 },
  { id: 'glow', name: 'Glow Pulse', tier: 2 },
  { id: 'focus', name: 'Focus Pull', tier: 2 },
];
export const FONTS = ['Inter', 'Sora', 'Instrument Serif', 'JetBrains Mono', 'Georgia', 'Impact'];

/* ------------------------------------------------------------------ */
/* Masks (PLUS) — Filmora-style shapes and settings                    */
/* ------------------------------------------------------------------ */
// Filmora-style: two mask types. A clip can carry several mask layers (combined together).
export const MASK_SHAPES = [
  { id: 'rect', name: 'Rectangle' },
  { id: 'ellipse', name: 'Ellipse' },
];

/** Defaults for every mask property (x/y: −1…1 of the frame, width/height: fraction of the frame). */
export const MASK_DEFAULTS = { x: 0, y: 0, scale: 1, rotation: 0, width: 0.6, height: 0.6, radius: 0, blur: 0, opacity: 1, invert: false };

/** Inspector controls: prop, label, display unit conversion, range in display units. */
export const MASK_CONTROLS = [
  { prop: 'x', label: 'Position X', min: -100, max: 100, step: 0.5, toUi: (v) => v * 100, fromUi: (v) => v / 100, unit: '%' },
  { prop: 'y', label: 'Position Y', min: -100, max: 100, step: 0.5, toUi: (v) => v * 100, fromUi: (v) => v / 100, unit: '%' },
  { prop: 'scale', label: 'Scale', min: 5, max: 300, step: 1, toUi: (v) => v * 100, fromUi: (v) => v / 100, unit: '%' },
  { prop: 'rotation', label: 'Rotate', min: -180, max: 180, step: 1, toUi: (v) => v, fromUi: (v) => v, unit: '°' },
  { prop: 'width', label: 'Width', min: 1, max: 200, step: 0.5, toUi: (v) => v * 100, fromUi: (v) => v / 100, unit: '%' },
  { prop: 'height', label: 'Height', min: 1, max: 200, step: 0.5, toUi: (v) => v * 100, fromUi: (v) => v / 100, unit: '%' },
  { prop: 'radius', label: 'Radius', min: 0, max: 100, step: 1, toUi: (v) => v * 100, fromUi: (v) => v / 100, unit: '%', shapes: ['rect'] },
  { prop: 'blur', label: 'Blur Strength', min: 0, max: 100, step: 1, toUi: (v) => v, fromUi: (v) => v, unit: '' },
  { prop: 'opacity', label: 'Opacity', min: 0, max: 100, step: 1, toUi: (v) => v * 100, fromUi: (v) => v / 100, unit: '%' },
];

/** Mask with defaults filled in (also upgrades older single-mask formats). */
export function maskWithDefaults(m = {}) {
  const base = m.size != null && m.width == null ? { width: m.size, height: m.size } : {};
  const radius = m.shape === 'rounded' && m.radius == null ? { radius: 0.25 } : {};
  const shape = m.shape === 'circle' || m.shape === 'ellipse' ? 'ellipse' : 'rect';
  return { ...MASK_DEFAULTS, ...base, ...radius, ...m, shape };
}

/** A clip's mask layers (upgrades the older single `mask` field on the fly). */
export function getMasks(clip) {
  if (Array.isArray(clip?.masks)) return clip.masks.map(maskWithDefaults);
  const m = clip?.mask;
  if (m && m.shape && m.shape !== 'none') return [maskWithDefaults({ id: 'mask_legacy', name: 'Mask 1', ...m })];
  return [];
}

/* ------------------------------------------------------------------ */
/* Split screen layouts — normalized slot rects {x,y,w,h}             */
/* ------------------------------------------------------------------ */
export const SPLIT_LAYOUTS = [
  { id: 'side', name: 'Side by Side', slots: [{ x: 0, y: 0, w: 0.5, h: 1 }, { x: 0.5, y: 0, w: 0.5, h: 1 }] },
  { id: 'stack', name: 'Top & Bottom', slots: [{ x: 0, y: 0, w: 1, h: 0.5 }, { x: 0, y: 0.5, w: 1, h: 0.5 }] },
  { id: 'pip', name: 'Picture in Picture', slots: [{ x: 0, y: 0, w: 1, h: 1 }, { x: 0.64, y: 0.06, w: 0.32, h: 0.32 }] },
  { id: 'three', name: 'Three Columns', slots: [{ x: 0, y: 0, w: 1 / 3, h: 1 }, { x: 1 / 3, y: 0, w: 1 / 3, h: 1 }, { x: 2 / 3, y: 0, w: 1 / 3, h: 1 }] },
  { id: 'onetwo', name: 'One + Two', slots: [{ x: 0, y: 0, w: 0.5, h: 1 }, { x: 0.5, y: 0, w: 0.5, h: 0.5 }, { x: 0.5, y: 0.5, w: 0.5, h: 0.5 }] },
  { id: 'grid', name: '2 × 2 Grid', slots: [{ x: 0, y: 0, w: 0.5, h: 0.5 }, { x: 0.5, y: 0, w: 0.5, h: 0.5 }, { x: 0, y: 0.5, w: 0.5, h: 0.5 }, { x: 0.5, y: 0.5, w: 0.5, h: 0.5 }] },
];

/* ------------------------------------------------------------------ */
/* Procedural backgrounds (all editions) & AI generation palettes      */
/* ------------------------------------------------------------------ */
export const GEN_PALETTES = {
  aurora: ['#040722', '#10125A', '#4A2396', '#B24A9E', '#FFC59E'],
  ocean: ['#020B1F', '#073B6B', '#0E7FA8', '#5BE0FF', '#D8FBFF'],
  sunset: ['#1A0A2E', '#5A1E6B', '#C44B6A', '#FF8A3D', '#FFD9A0'],
  neon: ['#05010F', '#2A0B4F', '#7B2DFF', '#FF2DD4', '#2DE2FF'],
  forest: ['#020D08', '#0B3A24', '#1F7A4A', '#7BD389', '#E6FFD8'],
  fire: ['#120302', '#4A0B05', '#B3260B', '#FF6A1F', '#FFD36B'],
  space: ['#000004', '#05052A', '#1E1460', '#5B3BFF', '#C4B5FD'],
  mono: ['#050505', '#1C1C24', '#3C3C4A', '#8A8AA0', '#E8E8F0'],
  candy: ['#2A0B3A', '#8A2BE2', '#FF6FB5', '#FFC2E2', '#FFF4FB'],
};
export const GEN_STYLES = ['aurora', 'particles', 'waves', 'gradient', 'stars', 'bokeh'];

export const BACKGROUNDS = [
  { id: 'bg-aurora', name: 'Aurora Sky', gen: { palette: 'aurora', style: 'aurora' } },
  { id: 'bg-ocean', name: 'Ocean Waves', gen: { palette: 'ocean', style: 'waves' } },
  { id: 'bg-neon', name: 'Neon Particles', gen: { palette: 'neon', style: 'particles' } },
  { id: 'bg-sunset', name: 'Sunset Gradient', gen: { palette: 'sunset', style: 'gradient' } },
  { id: 'bg-space', name: 'Deep Space', gen: { palette: 'space', style: 'stars' } },
  { id: 'bg-candy', name: 'Bokeh Dream', gen: { palette: 'candy', style: 'bokeh' } },
];

/** Map a free-text prompt to a palette + motion style (used by ULTRA "AI Generate"). */
export function interpretPrompt(prompt) {
  const p = prompt.toLowerCase();
  const pick = (map, fallback) => {
    for (const [k, words] of Object.entries(map)) if (words.some((w) => p.includes(w))) return k;
    return fallback;
  };
  const palette = pick(
    {
      aurora: ['aurora', 'northern', 'borealis', 'night sky', 'lights'],
      ocean: ['ocean', 'sea', 'water', 'wave', 'blue', 'underwater', 'beach'],
      sunset: ['sunset', 'sunrise', 'dusk', 'warm', 'golden', 'evening'],
      neon: ['neon', 'cyber', 'city', 'synth', 'retro', 'club', 'glow'],
      forest: ['forest', 'green', 'nature', 'jungle', 'leaf', 'tree'],
      fire: ['fire', 'flame', 'lava', 'heat', 'ember', 'burn'],
      space: ['space', 'galaxy', 'cosmic', 'star', 'universe', 'nebula'],
      mono: ['black and white', 'monochrome', 'minimal', 'grey', 'gray'],
      candy: ['pink', 'candy', 'dream', 'pastel', 'love', 'bokeh'],
    },
    'aurora',
  );
  const style = pick(
    {
      aurora: ['aurora', 'borealis', 'ribbon', 'lights'],
      particles: ['particle', 'dust', 'spark', 'confetti', 'ember', 'firefly'],
      waves: ['wave', 'ocean', 'flow', 'liquid', 'water'],
      stars: ['star', 'space', 'galaxy', 'night', 'cosmic'],
      bokeh: ['bokeh', 'blur', 'dream', 'lights', 'pastel'],
      gradient: ['gradient', 'minimal', 'smooth', 'calm', 'sunset'],
    },
    palette === 'space' ? 'stars' : palette === 'ocean' ? 'waves' : palette === 'aurora' ? 'aurora' : 'particles',
  );
  const durMatch = p.match(/(\d+(?:\.\d+)?)\s*(?:s|sec|seconds)/);
  const duration = durMatch ? Math.min(30, Math.max(1, parseFloat(durMatch[1]))) : 5;
  const slow = /slow|calm|gentle|time-?lapse/.test(p);
  const fast = /fast|energetic|hyper|intense/.test(p);
  return { palette, style, duration, speed: slow ? 0.5 : fast ? 1.8 : 1 };
}

/** Ready-to-use stock photos bundled in /public/stock (Unsplash License — free to use, no credit required). */
/**
 * Stock library (Stock panel). Every file is bundled with the site and licensed for commercial use —
 * photos and videos: Pexels License — BMW stock footage and stills taken from it (see /public/editor-samples/CREDITS.txt).
 */
export const STOCK_PHOTOS = [
  { id: 'st-car-01', name: 'BMW Emblem', src: '/editor-samples/car-01.jpg' },
  { id: 'st-car-02', name: 'Headlight Reveal', src: '/editor-samples/car-02.jpg' },
  { id: 'st-car-03', name: 'Red Coupe Garage', src: '/editor-samples/car-03.jpg' },
  { id: 'st-car-04', name: 'M3 Wheels', src: '/editor-samples/car-04.jpg' },
  { id: 'st-car-05', name: 'M3 at Dusk', src: '/editor-samples/car-05.jpg' },
  { id: 'st-car-06', name: 'Sunset Highway', src: '/editor-samples/car-06.jpg' },
  { id: 'st-car-07', name: 'Blue Coupe Drive', src: '/editor-samples/car-07.jpg' },
];
export const STOCK_VIDEOS = [
  { id: 'st-carv-01', kind: 'video', name: 'BMW Emblem', src: '/editor-samples/car-01.mp4', poster: '/editor-samples/car-01.jpg' },
  { id: 'st-carv-02', kind: 'video', name: 'Headlight Reveal', src: '/editor-samples/car-02.mp4', poster: '/editor-samples/car-02.jpg' },
  { id: 'st-carv-03', kind: 'video', name: 'Red Coupe Garage', src: '/editor-samples/car-03.mp4', poster: '/editor-samples/car-03.jpg' },
  { id: 'st-carv-04', kind: 'video', name: 'M3 Wheels', src: '/editor-samples/car-04.mp4', poster: '/editor-samples/car-04.jpg' },
  { id: 'st-carv-05', kind: 'video', name: 'M3 at Dusk', src: '/editor-samples/car-05.mp4', poster: '/editor-samples/car-05.jpg' },
  { id: 'st-carv-06', kind: 'video', name: 'Sunset Highway', src: '/editor-samples/car-06.mp4', poster: '/editor-samples/car-06.jpg' },
  { id: 'st-carv-07', kind: 'video', name: 'Blue Coupe Drive', src: '/editor-samples/car-07.mp4', poster: '/editor-samples/car-07.jpg' },
];
/** Clean solid backgrounds (colour clips — any length, any resolution). */
export const STOCK_COLORS = [
  { id: 'white', name: 'White', color: '#ffffff' },
  { id: 'black', name: 'Black', color: '#000000' },
  { id: 'red', name: 'Red', color: '#e5262b' },
  { id: 'green', name: 'Green', color: '#1fae4b' },
  { id: 'blue', name: 'Blue', color: '#1f5fe0' },
  { id: 'lime', name: 'Lime', color: '#dbff02' },
  { id: 'charcoal', name: 'Charcoal', color: '#1c1e1f' },
  { id: 'chroma', name: 'Chroma Green', color: '#00b140' },
];
