/** FLARE EDIT editions and the feature tier each capability belongs to. Prices and licences live in billing.js. */
export const EDITIONS = [
  { id: 'free', v: 'V1', tier: 1, name: 'FLARE EDIT', short: 'FLARE', tagline: 'Essential Editing', colors: ['#2F6BFF', '#5BE0FF'], accent: '#8FD8FF' },
  { id: 'plus', v: 'V2', tier: 2, name: 'FLARE EDIT PLUS', short: 'PLUS', tagline: 'Enhanced Creativity', colors: ['#3D6BFF', '#8A6BFF'], accent: '#AFBDFF' },
  { id: 'pro', v: 'V3', tier: 3, name: 'FLARE EDIT PRO', short: 'PRO', tagline: 'Professional Editing', colors: ['#7B4DFF', '#C4B5FD'], accent: '#CDBFFF' },
  { id: 'ultra', v: 'V4', tier: 4, name: 'FLARE EDIT ULTRA', short: 'ULTRA', tagline: 'AI Creative Studio', colors: ['#7B4DFF', '#C44BD8', '#FF7FC8'], accent: '#F6B0E6' },
];

/** Edition ids = plan ids (?v=free|plus|pro|ultra). "lionz" is the free plan's old id, still accepted. */
export const editionSlug = (id) => (id === 'lionz' ? 'free' : id);
export const editionById = (id) => EDITIONS.find((e) => e.id === (id === 'lionz' ? 'free' : id)) || EDITIONS[3];
export const editionByTier = (tier) => EDITIONS.find((e) => e.tier === tier);

/** Minimum tier for every gated capability. */
export const FEATURE_TIER = {
  // V1 — FLARE EDIT: essential editing
  import: 1,
  timeline: 1,
  trim: 1,
  split: 1,
  titles: 1,
  audio: 1,
  basicEffects: 1,
  basicTransitions: 1,
  splitScreen: 1,
  export: 1,
  // App V2 additions on every plan (FREE too)
  voiceChanger: 1,
  autoDuck: 1,
  freezeFrame: 1,
  recorder: 1,
  teleprompter: 1,
  // V2 — FLARE EDIT PLUS
  advancedEffects: 2,
  advancedTransitions: 2,
  keyframes: 2,
  masks: 2,
  colorGrading: 2,
  speed: 2,
  enhancedTimeline: 2,
  titleAnimations: 2,
  autoCut: 2, // App V2: Auto-cut Silences
  beatSync: 2, // App V2: Beat Sync
  stabilize: 2, // App V2: Video Stabilization
  brandKit: 2, // App V2: Brand Kit
  templates: 2, // App V2: premium starter templates (a few are free)
  // V3 — FLARE EDIT PRO
  multiLayer: 3,
  blendModes: 3, // advanced blend modes only — the basic set (Normal…Color Burn) is free
  cinematicColor: 3,
  precision: 3,
  proAudio: 3,
  export2k: 3,
  // V4 — FLARE EDIT ULTRA
  export4k: 4, // 4K, 8K and 10K export
  ai: 4,
};

export const FEATURE_LABEL = {
  advancedEffects: 'Advanced effects',
  advancedTransitions: 'Advanced transitions',
  keyframes: 'Keyframes',
  masks: 'Masks',
  colorGrading: 'Color grading',
  speed: 'Speed controls',
  enhancedTimeline: 'Enhanced timeline',
  titleAnimations: 'Animated titles',
  autoCut: 'Auto-cut Silences',
  beatSync: 'Beat Sync',
  stabilize: 'Video Stabilization',
  brandKit: 'Brand Kit',
  templates: 'Template Library',
  multiLayer: 'Multi-layer compositing',
  blendModes: 'Advanced blend modes',
  cinematicColor: 'Cinematic color tools',
  precision: 'Precision controls',
  proAudio: 'Professional audio tools',
  export2k: '2K export',
  export4k: '4K, 8K & 10K export',
  ai: 'AI creative tools',
};

/** Max video / audio tracks on the timeline per edition: FREE 2, PLUS 4, PRO 8, ULTRA unlimited. */
export const MAX_VIDEO_TRACKS = { 1: 2, 2: 4, 3: 8, 4: Infinity };
export const MAX_AUDIO_TRACKS = { 1: 2, 2: 4, 3: 8, 4: Infinity };
/** Track limit for a kind ('video' | 'audio'; titles are not limited) on a tier. */
export const trackLimit = (kind, t) => (kind === 'video' ? MAX_VIDEO_TRACKS : kind === 'audio' ? MAX_AUDIO_TRACKS : null)?.[t] ?? Infinity;

export const canUse = (tier, feature) => tier >= (FEATURE_TIER[feature] ?? 1);
