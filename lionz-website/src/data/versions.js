/** The four FLARE EDIT editions (prices: src/data/pricing.js). */
import { priceOf, fmtUSD, fmtINR } from './pricing.js';

export const VERSIONS = [
  {
    id: 'lionz',
    number: '01',
    base: 'FLARE EDIT',
    suffix: '',
    edition: 'Essential Editing',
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
    colors: ['#7B4DFF', '#C44BD8', '#FF7FC8'],
    accent: '#F6B0E6',
    icon: 'aiChip',
    featured: true,
    features: ['AI video editing', 'Automatic captions', 'Background & object removal', 'AI generation', 'Smart reframing', 'AI editing assistant'],
  },
];

/** Display prices for a version, e.g. { usd: '$10', inr: '₹880' }. */
export const priceLabel = (v) => {
  const p = priceOf(v.id);
  return { usd: fmtUSD(p.usd), inr: fmtINR(p.inr) };
};

export const versionName = (v) => (v.suffix ? `${v.base} ${v.suffix}` : v.base);
