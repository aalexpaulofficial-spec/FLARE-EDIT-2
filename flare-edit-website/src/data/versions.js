/** The four FLARE EDIT editions (prices: src/data/pricing.js). */
import { priceIn, perMonthIn, dealIn, fmtUSD, normPeriod, MONTHS } from './pricing.js';

export const VERSIONS = [
  {
    id: 'free',
    number: '01',
    base: 'FLARE EDIT',
    suffix: '',
    edition: 'Essential Editing',
    desc: 'Start creating polished videos with simple, powerful editing tools — free forever, no card needed.',
    includes: 'Everything you need to start',
    colors: ['#2F6BFF', '#5BE0FF'],
    accent: '#8FD8FF',
    icon: 'film',
    features: ['Video timeline, trim & split', 'Starter transitions, titles & lower thirds', 'Starter effects & filters', 'Split-screen templates', 'Audio editing & music', 'Auto captions, auto enhance & scene detect', 'HD export'],
    locked: ['Animated titles & keyframes', 'Colour grading', '4K export', 'AI Object Remover', 'AI image & video generation credits'],
  },
  {
    id: 'plus',
    number: '02',
    base: 'FLARE EDIT',
    suffix: 'PLUS',
    edition: 'Enhanced Creativity',
    desc: 'Unlock stunning effects, cinematic transitions, dynamic animated titles and full creative control.',
    includes: 'Everything in FLARE EDIT, plus',
    colors: ['#3D6BFF', '#8A6BFF'],
    accent: '#AFBDFF',
    icon: 'sparkle',
    features: ['More cinematic transitions', 'Premium titles, lower thirds & text animations', 'Advanced effects & filters', 'Keyframes & masks', 'Colour grading', 'Speed controls', 'Smart reframe, AI colour grade & background removal', '20 AI credits a month — FLARE VISION images & 480p FLARE MOTION video (coming soon)', '+1 year free with every purchase'],
    locked: ['Multi-layer compositing', '4K export', 'AI Object Remover'],
  },
  {
    id: 'pro',
    number: '03',
    base: 'FLARE EDIT',
    suffix: 'PRO',
    edition: 'Professional Editing',
    desc: 'Create studio-quality videos with advanced compositing, precision keyframes, professional audio and cinematic controls.',
    includes: 'Everything in PLUS, plus',
    colors: ['#7B4DFF', '#C4B5FD'],
    accent: '#CDBFFF',
    icon: 'layers',
    features: ['Most of the creative library', 'Multi-layer compositing & blend modes', 'Cinematic filters & colour tools', 'Precision editing controls', 'Professional audio tools', '4K export', 'AI Face Mosaic, Relight & Portrait Cutout', '60 AI credits a month — images & 720p video (coming soon)', '+1 year free with every purchase'],
    locked: ['AI Object Remover', 'The complete library'],
  },
  {
    id: 'ultra',
    number: '04',
    base: 'FLARE EDIT',
    suffix: 'ULTRA',
    edition: 'AI Creative Studio',
    desc: 'The ultimate editing workflow — AI-powered editing, intelligent captions, object removal, smart reframing and every creative tool unlocked.',
    includes: 'Everything in PRO, plus',
    colors: ['#7B4DFF', '#C44BD8', '#FF7FC8'],
    accent: '#F6B0E6',
    icon: 'aiChip',
    featured: true,
    features: ['The complete library — every transition, title, lower third, effect & filter', 'Every AI tool unlocked', 'AI Object Remover', 'AI video editing assistant', 'Intelligent captions & smart reframing', '200 AI credits a month — FLARE VISION, FLARE MOTION 720p & AI video editing (coming soon)'],
    locked: [],
  },
];

/**
 * Display price for a version and period (USD), e.g. 48 months →
 *   { amount: '$1.49', per: 'month', total: '$71.52', note: '$71.52 billed once for 48 months', save: 70 }
 *   free → { amount: '$0', per: 'forever', free: true }
 */
export const priceLabel = (v, period = 'm48') => {
  const p = normPeriod(period);
  const total = priceIn(v.id, p, 'USD');
  if (!total) return { amount: '$0', per: 'forever', note: 'No card needed', free: true };
  const m = MONTHS[p];
  return { amount: fmtUSD(perMonthIn(v.id, p, 'USD')), per: 'month', total: fmtUSD(total), note: `${fmtUSD(total)} billed once for ${m} month${m === 1 ? '' : 's'}`, save: dealIn(v.id, p, 'USD')?.pct || 0, free: false };
};

export const versionName = (v) => (v.suffix ? `${v.base} ${v.suffix}` : v.base);
