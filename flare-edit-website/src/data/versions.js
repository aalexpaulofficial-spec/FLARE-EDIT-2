/** The four FLARE EDIT editions (prices: src/data/pricing.js). */
import { priceOf, fmtUSD, PLAN_PRICES, yearlyPerMonth, yearlySaving, normPeriod } from './pricing.js';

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

/**
 * Display price for a version and billing period, e.g.
 *   monthly → { amount: '$7.99', per: 'month', note: 'Billed monthly · 30 days' }
 *   yearly  → { amount: '$5.33', per: 'month', note: 'Billed $63.99 yearly · 365 days', save: 33 }
 *   free    → { amount: '$0', per: 'forever', free: true }
 */
export const priceLabel = (v, period = 'monthly') => {
  const { usd } = priceOf(v.id, period);
  if (!usd) return { amount: '$0', per: 'forever', note: 'No card needed', free: true };
  if (normPeriod(period) === 'yearly')
    return { amount: fmtUSD(yearlyPerMonth(v.id)), per: 'month', total: fmtUSD(usd), note: `${fmtUSD(usd)} billed yearly · 365 days`, save: yearlySaving(v.id), free: false };
  return { amount: fmtUSD(usd), per: 'month', total: fmtUSD(usd), note: 'Billed monthly · 30 days', yearly: fmtUSD(PLAN_PRICES[v.id].yearly), free: false };
};

export const versionName = (v) => (v.suffix ? `${v.base} ${v.suffix}` : v.base);
