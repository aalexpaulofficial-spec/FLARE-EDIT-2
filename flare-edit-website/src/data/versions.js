/** The four FLARE EDIT editions (prices: src/data/pricing.js). */
import { priceOf, fmtINR, PLAN_DAYS } from './pricing.js';

export const VERSIONS = [
  {
    id: 'lionz',
    number: '01',
    base: 'FLARE EDIT',
    suffix: '',
    edition: 'Essential Editing',
    desc: 'For beginners getting started with clean, polished edits — no commitment, no clutter.',
    includes: 'Everything you need to start',
    colors: ['#2F6BFF', '#5BE0FF'],
    accent: '#8FD8FF',
    icon: 'film',
    features: ['Video timeline', 'Trim & split', 'Titles & text', 'Basic effects & transitions', 'Audio editing', 'Split screen', 'Export'],
  },
  {
    id: 'plus',
    number: '02',
    base: 'FLARE EDIT',
    suffix: 'PLUS',
    edition: 'Enhanced Creativity',
    desc: 'For creators who want richer looks, motion and more creative control.',
    includes: 'Everything in FLARE EDIT, plus',
    colors: ['#3D6BFF', '#8A6BFF'],
    accent: '#AFBDFF',
    icon: 'sparkle',
    features: ['Advanced effects', 'Advanced transitions', 'Keyframes', 'Masks', 'Color grading', 'Speed controls', 'Enhanced timeline'],
  },
  {
    id: 'pro',
    number: '03',
    base: 'FLARE EDIT',
    suffix: 'PRO',
    edition: 'Professional Editing',
    desc: 'For professionals working with layers, precise timing and pro audio.',
    includes: 'Everything in PLUS, plus',
    colors: ['#7B4DFF', '#C4B5FD'],
    accent: '#CDBFFF',
    icon: 'layers',
    features: ['Multi-layer composition', 'Advanced compositing', 'Precision editing', 'Professional audio tools', 'Cinematic editing controls'],
  },
  {
    id: 'ultra',
    number: '04',
    base: 'FLARE EDIT',
    suffix: 'ULTRA',
    edition: 'AI Creative Studio',
    desc: 'For creators who want AI to cut, caption and reframe for them.',
    includes: 'Everything in PRO, plus',
    colors: ['#7B4DFF', '#C44BD8', '#FF7FC8'],
    accent: '#F6B0E6',
    icon: 'aiChip',
    featured: true,
    features: ['AI video editing', 'Automatic captions', 'Background & object removal', 'AI generation', 'Smart reframing', 'AI editing assistant'],
  },
];

/** Display price for a version, e.g. { amount: '₹249', per: '30 days', free: false } or { amount: 'Free', per: 'forever', free: true }. */
export const priceLabel = (v) => {
  const { inr } = priceOf(v.id);
  return { amount: fmtINR(inr), per: inr ? `${PLAN_DAYS} days` : 'forever', free: !inr };
};

export const versionName = (v) => (v.suffix ? `${v.base} ${v.suffix}` : v.base);
