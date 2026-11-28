/** FLARE 1.0 — the short-video AI editor, in three tiers (PLUS · PRO · ULTRA). FLARE 1.0 is part of V4 — ULTRA. */
export const AI_ENGINES = {
  2: { id: 'plus', name: 'FLARE 1.0', badge: 'PLUS', edition: 'plus', editionName: 'FLARE EDIT PLUS', tagline: 'Smart cuts, 5 styles, word-synced captions', colors: ['#3D6BFF', '#8A6BFF'] },
  3: { id: 'pro', name: 'FLARE 1.0', badge: 'PRO', edition: 'pro', editionName: 'FLARE EDIT PRO', tagline: 'Beat sync, motion, cinematic grades', colors: ['#2F6BFF', '#7B4DFF', '#C44BD8'] },
  4: { id: 'ultra', name: 'FLARE 1.0', badge: 'ULTRA', edition: 'ultra', editionName: 'FLARE EDIT ULTRA', tagline: 'Topic edits, subject tracking & auto-enhance', colors: ['#5BE0FF', '#7B4DFF', '#C44BD8', '#FF7FC8'] },
};

/** Capability → minimum tier. */
export const AI_CAPS = {
  // FLARE 1.0 · PLUS
  highlights: 2,
  trimSilence: 2,
  pacing: 2,
  duration: 2,
  aspect: 2,
  basicTransitions: 2,
  basicLook: 2,
  title: 2,
  outro: 2,
  audioFades: 2,
  music: 2,
  trimRange: 2,
  // FLARE 1.0 · PRO
  beatSync: 3,
  advTransitions: 3,
  cinematicLook: 3,
  speedRamp: 3,
  slowmo: 3,
  zoom: 3,
  hook: 3,
  normalize: 3,
  captions: 2, // word-synced captions: every FLARE 1.0 tier
  // FLARE 1.0 · ULTRA
  topics: 4,
  tracking: 4,
  autoEnhance: 4,
  speechFocus: 4,
};

export const CAP_LABEL = {
  highlights: 'Highlight detection',
  trimSilence: 'Silence & dead-air removal',
  pacing: 'Pacing control',
  duration: 'Target length',
  aspect: 'Format / aspect ratio',
  basicTransitions: 'Fades & dissolves',
  basicLook: 'Filters & colour looks',
  title: 'Intro title',
  outro: 'End card / call to action',
  audioFades: 'Audio fades',
  music: 'Background music mix',
  trimRange: 'Trim start / end',
  beatSync: 'Beat-synced cuts',
  advTransitions: 'Advanced transitions',
  cinematicLook: 'Cinematic grading & film effects',
  speedRamp: 'Speed ramps',
  slowmo: 'Slow motion',
  zoom: 'Dynamic punch-in zooms',
  hook: 'Hook-first opening',
  normalize: 'Loudness normalisation',
  captions: 'Auto captions (speech-to-text)',
  topics: 'Topic & keyword selection',
  tracking: 'Subject-tracking reframe',
  autoEnhance: 'Per-shot auto enhance',
  speechFocus: 'Speech-aware editing',
};

export const capsFor = (tier) => Object.keys(AI_CAPS).filter((k) => AI_CAPS[k] <= tier);
export const canAI = (tier, cap) => tier >= (AI_CAPS[cap] ?? 2);
