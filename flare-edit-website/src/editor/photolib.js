/*
 * FLARE EDIT photo templates, frames & overlays and extra transitions (engine/fxpack3.js, fxpack4.js).
 * Plain data so library.js can list them without importing canvas code.
 */
/** Library entries (name, id, thumbnail time) — [name, compose id, thumbnail time]. */
export const PHOTO_TEMPLATES = [
  ['Centered Zoom', 'centered-zoom', 1.6], ['Around Display', 'around-display', 1.2], ['Three Row Reveal', 'three-row-reveal', 0.5],
  ['Column Slide', 'column-slide', 0.5], ['Large Grid Carousel', 'large-grid-carousel', 1.2], ['Comic Five Panels', 'comic-five-panels', 1.6],
  ['Block Mask Slide', 'block-mask-slide', 0.35], ['Fullscreen Strip Sweep', 'fullscreen-strip-sweep', 0.5], ['Grid Clockwise', 'grid-clockwise', 0.8],
  ['Alternating Grid Flow', 'alternating-grid-flow', 1.2], ['Filmstrip Waves', 'filmstrip-waves', 1.2], ['Glass Orbit', 'glass-orbit', 1.4],
  ['Hex Tunnel Panels', 'hex-tunnel-panels', 1.4], ['Sparse Tile Hop', 'sparse-tile-hop', 1.3], ['Three Panel Slide In', 'three-panel-slide-in', 0.45],
  ['Downward Photo Drift', 'downward-photo-drift', 1.4], ['Floating Columns', 'floating-columns', 1.2], ['Cinematic Grid Slide', 'cinematic-grid-slide', 1.2],
  ['3D Slideshow Style 1', '3d-slideshow-1', 1.2], ['3D Slideshow Style 2', '3d-slideshow-2', 1.2], ['3D Slideshow Style 3', '3d-slideshow-3', 1.2],
  ['3D Slideshow Style 4', '3d-slideshow-4', 1.4], ['3D Slideshow Style 5', '3d-slideshow-5', 1.2], ['3D Slideshow Style 7', '3d-slideshow-7', 1.2],
  ['3D Slideshow Style 8', '3d-slideshow-8', 1.4], ['Parallax Photobook', 'parallax-photobook', 1.7], ['Parallax Slideshow', 'parallax-slideshow', 1.2],
  ['Segmented Slide', 'segmented-slide', 0.4], ['Vinyl Opening', 'vinyl-opening', 1.6], ['Slide And Move', 'slide-and-move', 1.2],
  ['Quad Frame Slide', 'quad-frame-slide', 0.5], ['Photo Cluster', 'photo-cluster', 1.4], ['Oblique Close', 'oblique-close', 0.6],
  ['Screen Flip 3D', 'screen-flip-3d', 2.0], ['Tilted Motion', 'tilted-motion', 1.2], ['Spin Reveal', 'spin-reveal', 0.7],
  ['Spin Close', 'spin-close', 1.1], ['Section In', 'section-in', 0.45], ['Matrix Flip', 'matrix-flip', 1.45],
  ['Photo Stacking', 'photo-stacking', 1.9], ['3D Split View', '3d-split-view', 1.2], ['Triple Depth', 'triple-depth', 1.2],
  ['3D Giant Screen 1', '3d-giant-screen-1', 1.2], ['3D Giant Screen 2', '3d-giant-screen-2', 1.2], ['Screen Gallery', 'screen-gallery', 1.2],
  ['Diagonal Slide In', 'diagonal-slide-in', 0.6], ['Flashing Photos', 'flashing-photos', 0.66], ['Slide And Magnify', 'slide-and-magnify', 1.2],
  ['Graphics Focus', 'graphics-focus', 1.0], ['Three Screen Slide Left', 'three-screen-slide-left', 1.2], ['Tear Paper Stroke', 'tear-paper-stroke', 0.7],
  ['Rainbow Stroke', 'rainbow-stroke', 1.0], ['Collage Stroke', 'collage-stroke', 1.2], ['Streamer Stroke', 'streamer-stroke', 1.0],
];

/** Frames & overlays (engine/fxpack4.js): [name, compose id, thumbnail time]. */
export const FRAME_OVERLAYS = [
  ['Romantic Frame 01', 'romantic-frame-01', 1.4], ['Romantic Frame 02', 'romantic-frame-02', 1.0], ['Romantic Frame 03', 'romantic-frame-03', 1.0],
  ['Romantic Frame 04', 'romantic-frame-04', 1.6], ['Romantic Frame 05', 'romantic-frame-05', 1.0], ['Romantic Frame 06', 'romantic-frame-06', 1.4],
  ['Polaroid Frame 01', 'polaroid-frame-01', 1.0], ['Polaroid Frame 02', 'polaroid-frame-02', 1.0], ['Polaroid Frame 03', 'polaroid-frame-03', 1.0],
  ['Social Media Overlay 01', 'social-media-overlay-01', 1.2], ['Social Media Overlay 02', 'social-media-overlay-02', 3.6],
  ['Retro Vlog Overlay', 'retro-vlog-overlay', 1.2], ['Retro Record Overlay', 'retro-record-overlay', 1.6],
  ['Wedding Frame 01', 'wedding-frame-01', 1.4], ['Wedding Frame 02', 'wedding-frame-02', 1.6],
  ['Christmas Frame 01', 'christmas-frame-01', 1.4], ['Christmas Frame 02', 'christmas-frame-02', 1.4],
  ['Colorful Frame 01', 'colorful-frame-01', 1.0], ['Elegant Frame 01', 'elegant-frame-01', 1.6], ['Luxury Frame 01', 'luxury-frame-01', 1.4],
  ['Valentine Frame 01', 'valentine-frame-01', 1.4], ['Photo Memory Frame', 'photo-memory-frame', 1.0], ['Modern Frame 01', 'modern-frame-01', 1.2],
  ['Digital Frame 01', 'digital-frame-01', 1.2], ['Love You Overlay', 'love-you-overlay', 1.4], ['Pretty Frame 01', 'pretty-frame-01', 1.0],
  ['Old Slide Frame', 'old-slide-frame', 1.0], ['Trending Overlay', 'trending-overlay', 1.2], ['Lovers Photo Frame', 'lovers-photo-frame', 1.0],
  ['Graduation Book', 'graduation-book', 1.4], ['Cinematic Overlay 01', 'cinematic-overlay-01', 1.2], ['3D Magic Overlay', '3d-magic-overlay', 1.2],
  ['Light Streak Traverse', 'light-streak-traverse', 0.75],
];

/** Extra transitions (engine/fxpack4.js): [name, id, group, thumbnail progress, sfx?]. */
export const EXTRA_TRANSITIONS = [
  ['Heart Burst Reveal', 'heart-burst-reveal', 'Valentine & Romance', 0.4], ['Heart Wipe Rain', 'heart-wipe-rain', 'Valentine & Romance', 0.45],
  ['Valentine Hearts 01', 'valentine-hearts-01', 'Valentine & Romance', 0.45], ['Valentine Hearts 02', 'valentine-hearts-02', 'Valentine & Romance', 0.45],
  ['Romantic Transition 01', 'romantic-transition-01', 'Valentine & Romance', 0.45], ['Romantic Transition 02', 'romantic-transition-02', 'Valentine & Romance', 0.35],
  ['Love Letter Fold', 'love-letter-fold', 'Valentine & Romance', 0.4], ['Pink Petal Sweep', 'pink-petal-sweep', 'Valentine & Romance', 0.45],
  ['Cupid Arrow', 'cupid-arrow', 'Valentine & Romance', 0.5, 'whoosh'],
  ['Anime Speed Burst', 'anime-speed-burst', 'Anime Energy', 0.42, 'whoosh'], ['Comic Impact Pow', 'comic-impact-pow', 'Anime Energy', 0.4, 'boom'],
  ['Manga Slash', 'manga-slash', 'Anime Energy', 0.5, 'swish'], ['Energy Burst 01', 'energy-burst-01', 'Anime Energy', 0.45, 'zap'],
  ['Energy Burst 02', 'energy-burst-02', 'Anime Energy', 0.42, 'thunder'], ['Anime Focus Lines', 'anime-focus-lines', 'Anime Energy', 0.42],
  ['Comic Panel Split', 'comic-panel-split', 'Anime Energy', 0.45], ['Super Charge', 'super-charge', 'Anime Energy', 0.4, 'zap'],
  ['Light Leak 01', 'light-leak-01', 'Light Leaks & Flash', 0.45], ['Light Leak 02', 'light-leak-02', 'Light Leaks & Flash', 0.45],
  ['Light Leak 03', 'light-leak-03', 'Light Leaks & Flash', 0.45], ['Cinematic Flash 01', 'cinematic-flash-01', 'Light Leaks & Flash', 0.35],
  ['Flashbulb Pop', 'flashbulb-pop', 'Light Leaks & Flash', 0.38, 'shutter'], ['Lens Flare Wipe', 'lens-flare-wipe', 'Light Leaks & Flash', 0.5],
  ['Film Burn Light 02', 'film-burn-light-02', 'Light Leaks & Flash', 0.4], ['Golden Light Sweep', 'golden-light-sweep', 'Light Leaks & Flash', 0.5],
  ['Cinematic Bars Flash', 'cinematic-bars-flash', 'Light Leaks & Flash', 0.38],
];
