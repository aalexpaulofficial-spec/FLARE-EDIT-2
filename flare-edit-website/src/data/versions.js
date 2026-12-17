/** The four FLARE EDIT editions (prices: src/data/pricing.js). */
import { priceIn, perMonthIn, dealIn, fmtUSD, normPeriod, MONTHS } from './pricing.js';

export const VERSIONS = [
  {
    id: 'free',
    number: '01',
    base: 'FLARE EDIT',
    suffix: '',
    edition: 'Essential Editing',
    desc: 'Cut, caption and share your first videos in minutes — free forever, no card and no watermark.',
    includes: 'Everything you need to start',
    colors: ['#2F6BFF', '#5BE0FF'],
    accent: '#8FD8FF',
    icon: 'film',
    features: ['230+ transitions & 120+ titles', '130+ effects, 60+ filters & 30+ split screens', 'Trim, split, music & audio editing', 'Basic noise cancellation, voice changer & auto-ducking', 'Screen + webcam recorder & teleprompter', 'Freeze frame', 'Auto captions — edit, style, SRT import & export', 'Basic blend modes & opacity', 'Auto enhance & scene detect', 'Universal search (Ctrl/⌘ + K)', '2 video + 2 audio tracks', '720p & 1080p HD export — no watermark'],
    locked: ['Keyframes, masks & colour grading', 'Speed controls', 'Auto-cut silences, beat sync & video stabilization', 'Brand kit & premium templates', '240+ premium transitions & 140+ premium titles', '2K, 4K, 8K & 10K export', 'AI tools & AI credits'],
  },
  {
    id: 'plus',
    number: '02',
    base: 'FLARE EDIT',
    suffix: 'PLUS',
    edition: 'Enhanced Creativity',
    desc: 'Make every video look cinematic — premium transitions, animated titles, keyframes and colour grading.',
    includes: 'Everything in FLARE EDIT, plus',
    colors: ['#3D6BFF', '#8A6BFF'],
    accent: '#AFBDFF',
    icon: 'sparkle',
    features: ['340+ transitions & 190+ animated titles', '180+ effects, 110+ filters & 50 split screens', 'Keyframes, masks & colour grading', 'Speed controls', 'Auto-cut silences & beat sync', 'Video stabilization', 'Brand kit & template library', 'Smart reframe, AI colour grade & background removal', '4 video + 4 audio tracks', '720p & 1080p HD export — no watermark', '20 AI credits a month — FLARE VISION images & 480p FLARE MOTION video (coming soon)', '+1 year free with every purchase'],
    locked: ['Multi-layer compositing & advanced blend modes', '2K, 4K, 8K & 10K export', 'AI Face Mosaic, Relight & Object Remover', 'AI Video Watermark Remover'],
  },
  {
    id: 'pro',
    number: '03',
    base: 'FLARE EDIT',
    suffix: 'PRO',
    edition: 'Professional Editing',
    desc: 'Studio-grade editing — layer, blend and grade like a pro, with sharper 2K exports and pro audio.',
    includes: 'Everything in PLUS, plus',
    colors: ['#7B4DFF', '#C4B5FD'],
    accent: '#CDBFFF',
    icon: 'layers',
    features: ['430+ transitions & 230+ titles', '220+ effects, 140+ filters & 60+ split screens', 'Multi-layer compositing & advanced blend modes', 'Cinematic colour, precision & pro audio tools', 'AI Face Mosaic, Relight & Portrait Cutout', 'AI Video Watermark Remover — 10 videos a month, up to 5 min & 1440p', '8 video + 8 audio tracks', '2K (1440p) export — no watermark', '60 AI credits a month — images & 720p video (coming soon)', '+1 year free with every purchase'],
    locked: ['The complete library', '4K, 8K & 10K export', 'AI Object Remover', 'Unlimited tracks'],
  },
  {
    id: 'ultra',
    number: '04',
    base: 'FLARE EDIT',
    suffix: 'ULTRA',
    edition: 'AI Creative Studio',
    desc: 'Everything, unlimited — the complete library, every AI tool and exports up to 10K.',
    includes: 'Everything in PRO, plus',
    colors: ['#7B4DFF', '#C44BD8', '#FF7FC8'],
    accent: '#F6B0E6',
    icon: 'aiChip',
    featured: true,
    features: ['The complete library — all 479 transitions, 269 titles, 246 effects, 169 filters & 72 split screens', 'Unlimited video & audio tracks', '4K, 8K & 10K export — no watermark', 'Every AI tool, including AI Object Remover', 'Unlimited AI Video Watermark Remover — up to 20 min & 4K', 'AI video editing assistant', 'Intelligent captions & smart reframing', '200 AI credits a month — FLARE VISION, FLARE MOTION 720p & AI video editing (coming soon)'],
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
