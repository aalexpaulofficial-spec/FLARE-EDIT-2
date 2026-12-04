/*
 * FLARE EDIT library categories, following the owner's reference collection
 * (references/README.md — screenshot numbering preserved in the comments).
 *
 * Only FLARE EDIT originals (flarelib.js) are listed in the panels; the older items stay in
 * library.js so existing projects keep rendering, but they no longer appear in the library.
 * Each item lands in exactly one category (first matching rule wins), and each category lists
 * its featured items first ("best at the top").
 */
import { FLARE_TRANSITIONS, FLARE_EFFECTS, FLARE_TITLES } from './flarelib.js';

/** Build [[category, ids[]], …] from ordered rules. rules: [category, test(item), top?: names[]] */
function build(items, rules, order) {
  const buckets = new Map(order.map((c) => [c, []]));
  const fallback = order[order.length - 1];
  for (const it of items) {
    const rule = rules.find(([, test]) => test(it));
    buckets.get(rule ? rule[0] : fallback).push(it);
  }
  const tops = new Map(rules.filter((r) => r[2]).map(([c, , top]) => [c, top]));
  return order.map((c) => {
    const list = buckets.get(c);
    const top = tops.get(c) || [];
    const rank = (x) => {
      const i = top.indexOf(x.name);
      return i < 0 ? top.length : i;
    };
    return [c, [...list].sort((a, b) => rank(a) - rank(b)).map((x) => x.id)];
  });
}
const has = (re) => (x) => re.test(x.name);
const isCat = (c) => (x) => x.cat === c;

/* ---------------------------------------------------------------- */
/* Transitions — reference #1–45 (+ batch 1 Fade & Dissolve)         */
/* ---------------------------------------------------------------- */
export const TRANSITION_REF_ORDER = [
  'Premium', 'Fade & Dissolve', 'Zoom', 'Slide', '3D', 'Film Burn', 'Brush', 'MG', 'Speed Blur', 'SFX',
  'Gold & Luxury', 'Christmas', 'Desi Vibes', 'Split', 'Warp', 'Valentine', 'Light', 'Sports', 'Anime',
  'Camera', 'Glitch', 'Paper', 'Particles', 'VFX', 'Liquid', 'Graffiti', 'Art', 'Seasonal', 'New Year',
];
const PREMIUM_T = ['Ember Edge Right', 'Zoom Flash Ember', 'Bloom Dissolve', 'Crystal Dissolve', 'Glow Circle Open', 'Spiral Tiles', 'Chroma Wave Soft', 'Card Shuffle Right', 'Mosaic Sweep', 'Ember Leak', 'Echo Rings', 'Rocket Zoom'];
const T_RULES = [
  ['Premium', (x) => PREMIUM_T.includes(x.name), PREMIUM_T],
  ['Gold & Luxury', has(/\bGold\b/), ['Gold Edge Diagonal', 'Zoom Flash Gold', 'Gold Bloom', 'Gold Bokeh', 'Gold Leak']],
  ['Valentine', has(/\bRose\b|Heart/), ['Heart Open', 'Rose Bloom', 'Rose Bokeh']],
  ['Glitch', isCat('Glitch Lab'), ['RGB Shift Soft', 'Signal Tear Soft', 'Tape Roll Soft', 'Block Noise Soft']],
  ['Film Burn', (x) => x.kind === 'light' && ['burn', 'leak'].includes(x.style), ['Ember Burn', 'Pearl Burn']],
  ['Particles', (x) => x.kind === 'light' && x.style === 'bokeh'],
  ['Light', (x) => x.kind === 'light' || /Ring Burst|Sunburst|Ember Edge/.test(x.name), ['Ember Streak', 'Pearl Bloom', 'Ember Flash']],
  ['Brush', (x) => x.field === 'brush'],
  ['Liquid', (x) => ['wave', 'rain'].includes(x.field) || /Melt/.test(x.name), ['Wave Wipe Right', 'Light Melt']],
  ['Warp', (x) => /Warp|Twist|Spiral|Swirl/.test(x.name), ['Warp Zoom', 'Swirl Dissolve']],
  ['Speed Blur', (x) => /Whip Pan|Spin|Roll|Bounce In|Tilt Shake/.test(x.name), ['Whip Pan Right', 'Spin Blur Right', 'Bounce In Up']],
  ['3D', (x) => /Card Shuffle|Tumble|Orbit/.test(x.name), ['Card Shuffle Left', 'Orbit Right']],
  ['Camera', (x) => /Focus Pull|Lens Zoom|Corner Iris|Circle (Open|Close)|Oval|Keyhole/.test(x.name), ['Focus Pull Zoom', 'Circle Open']],
  ['Art', has(/Doors/), ['Doors Open Horizontal']],
  ['Zoom', isCat('Zoom & Spin'), ['Zoom Through', 'Punch Zoom', 'Dolly In']],
  ['Split', (x) => x.cat === 'Panels & Tiles' || /Split Glide/.test(x.name), ['Split Glide Horizontal', 'Quarter Panels', 'Cascade Blinds']],
  ['MG', (x) => x.cat === 'Shape Cuts' || x.field === 'zigzag', ['Diamond Open', 'Star Open', 'Zigzag Wipe Right', 'Clock Sweep']],
  ['Slide', (x) => x.cat === 'Glide & Push' || x.cat === 'Reveal Wipes', ['Push Left', 'Glide Over Right', 'Soft Wipe 0°']],
  ['Fade & Dissolve', () => true, ['Ember Dip', 'Midnight Dip', 'Ivory Dip', 'Cloud Dissolve', 'Grain Dissolve']],
];

/* ---------------------------------------------------------------- */
/* Effects — reference #46–79                                        */
/* ---------------------------------------------------------------- */
export const EFFECT_REF_ORDER = [
  'Trending', 'Desi Vibes', 'Annual Highlights', 'Basic', 'Zoom', 'Shake', 'Multi-Frame', '3D',
  'Christmas Particles', 'Flicker', 'Pet', 'Opening', 'Closing', 'Energy', 'Body',
];
const TRENDING_E = ['Teal Night', 'Golden Hour Glow', 'Super 8 Memory', 'VHS Home Tape', 'Letterbox Cinema', 'Dream Haze', 'Twin Leaks', 'Tilt Shift', 'Kaleido 8 Spin', 'Risograph', 'Duotone Sunset', 'Night Vision'];
const E_RULES = [
  ['Trending', (x) => TRENDING_E.includes(x.name), TRENDING_E],
  ['Annual Highlights', has(/^(Instant Photo|Postcard|Film Strip|Light Leak Reel|Sepia Diary|Faded Print|Kodachrome Feel)$/), ['Instant Photo', 'Film Strip']],
  ['Christmas Particles', has(/^(Snow Glow|Sparkle Dust|Starfield Glow|Golden Bokeh|City Bokeh|Rose Bokeh)$/), ['Snow Glow', 'Sparkle Dust']],
  ['Flicker', has(/^(Invert Flash|Strobe|Projector Flicker|Glow Pulse|Static TV|Glitch Frame Freeze|RGB Split Pulse|Pixel Pulse)$/), ['Strobe', 'Invert Flash']],
  ['Energy', has(/^(Ember Sparks|Firefly Night|Neon Edges|Ember Edges|Godlight|Sun Rays|Aurora Wash|Prism Edge|Neon Outline Glow|Lens Flare Sweep|Blue Lens Flare|Shimmer Sweep|Burned Edges)$/), ['Ember Sparks', 'Lens Flare Sweep', 'Godlight']],
  ['Multi-Frame', has(/^(Split Panes 3|Split Panes 9|Quad Mirror|Pop Art Grid|Mirror Left|Mirror Top|Kaleido 6|Tunnel Echo)$/), ['Split Panes 9', 'Quad Mirror']],
  ['3D', has(/^(Fisheye Bulge|Pinch Lens|Emboss|Relief Metal|Twirl)$/)],
  ['Shake', has(/^(Handheld Camera|Earthquake|Shake Glitch|Squash Bounce|Beat Punch)$/), ['Handheld Camera', 'Earthquake']],
  ['Zoom', has(/^(Slow Push In|Slow Pull Out|Pan Left|Pan Right|Tilt Up|Tilt Down|Zoom Blur|Lens Breathing|Drift Rotate|Dutch Angle|Defocus Pulse|Rack Focus)$/), ['Slow Push In', 'Zoom Blur']],
  ['Basic', () => true, ['Ember Grade', 'Crisp Pop', 'Soft Bloom', 'Vignette Classic', 'Background Blur Fill']],
];

/* ---------------------------------------------------------------- */
/* Titles — reference #80–89 (Title Effects)                         */
/* ---------------------------------------------------------------- */
export const TITLE_REF_ORDER = ['Animated Titles', 'Lower Thirds', 'Subtitles', 'Social Media', 'News', 'Callouts', 'Slideshow'];
const TI_RULES = [
  ['Social Media', has(/Social Handle|Podcast Guest|Like|Level Up/)],
  ['News', has(/News Strip|Breaking Bold|Sports Score Bar|Warning Sign/)],
  ['Callouts', has(/Arrow Callout|Arrow Tag|Location Pin|Corner Caption|Highlight Box|Tech Bracket|Brackets Tag/)],
  ['Slideshow', has(/Credits Roll|Chapter Marker|Index Number|Minimal Date|Grand Opening|Opening Act|Final Chapter/)],
  ['Subtitles', has(/Typewriter Note|Fade Words|Slide Words|Blur Words|Mono Note|Fine Print|Love Letter|Italic Note|Clean Quote|Classic Quote/), ['Fade Words', 'Slide Words']],
  ['Lower Thirds', isCat('Lower Thirds'), ['Ember Bar', 'Glass Card', 'Clean Plate', 'Interview Name']],
  ['Animated Titles', () => true, ['Horizon', 'Neon Sign', 'Impact Slam', 'Hologram', 'Trailer Slam', 'Wedding Script', 'Glitch Code', 'Sticker Pop']],
];

const trMeta = FLARE_TRANSITIONS.map((t) => ({ ...t }));
export const TRANSITION_REF_GROUPS = build(trMeta, T_RULES, TRANSITION_REF_ORDER);
export const EFFECT_REF_GROUPS = build(FLARE_EFFECTS, E_RULES, EFFECT_REF_ORDER);
export const TITLE_REF_GROUPS = build(FLARE_TITLES, TI_RULES, TITLE_REF_ORDER);

/** Categories from the reference collection that have nothing built yet (shown to the owner, not in the panels). */
export const REF_TO_BUILD = {
  transitions: TRANSITION_REF_GROUPS.filter(([, ids]) => !ids.length).map(([c]) => c),
  effects: EFFECT_REF_GROUPS.filter(([, ids]) => !ids.length).map(([c]) => c),
  titles: TITLE_REF_GROUPS.filter(([, ids]) => !ids.length).map(([c]) => c),
};

/* ---------------------------------------------------------------- */
/* Themed preview photos per category (/public/fx-demo, Unsplash     */
/* License — credits in fx-demo/CREDITS.txt)                         */
/* ---------------------------------------------------------------- */
const PHOTOS = {
  transitions: {
    Premium: ['neon-moto', 'concert-blue', 'surf-city', 'fireworks-gold', 'skate-air', 'wedding-vineyard'],
    'Fade & Dissolve': ['blossom-lake', 'snow-cabin', 'lake-shore', 'mountain-mist', 'wedding-hill', 'golden-cliff'],
    Zoom: ['neon-crossing', 'skate-air', 'people-street', 'stadium-night'],
    Slide: ['desert-road', 'coast-aerial', 'golden-cliff', 'surf-city'],
    '3D': ['dancer-studio', 'neon-moto', 'studio-neon-set', 'people-fashion'],
    'Film Burn': ['concert-stage', 'fireworks-gold', 'classic-car', 'film-crew'],
    Brush: ['blossom-branch', 'autumn-maple', 'holi-colours'],
    MG: ['vlogger', 'news-studio', 'moto-01', 'dancer-studio'],
    'Speed Blur': ['moto-04', 'skate-air', 'surf-city', 'desert-road', 'moto-07'],
    'Gold & Luxury': ['fireworks-gold', 'diwali-lamps', 'wedding-vineyard', 'xmas-bokeh'],
    Split: ['dancer-studio', 'people-friends', 'concert-blue', 'stadium-night'],
    Warp: ['neon-crossing', 'holi-colours', 'surf-city'],
    Valentine: ['wedding-hill', 'wedding-vineyard', 'blossom-branch', 'portrait-pink'],
    Light: ['concert-stage', 'concert-blue', 'fireworks-night', 'studio-neon-set'],
    Camera: ['vlogger', 'cinema-camera', 'clapperboard', 'pet-cat-eyes'],
    Glitch: ['neon-moto', 'neon-crossing', 'studio-neon-set', 'editing-desk'],
    Particles: ['xmas-bokeh', 'fireworks-night', 'diwali-circle'],
    Liquid: ['surf-city', 'blossom-lake', 'coast-aerial'],
    Art: ['holi-crowd', 'diwali-circle', 'autumn-maple'],
  },
  effects: {
    Trending: ['neon-moto', 'concert-blue', 'wedding-vineyard', 'surf-city', 'pet-dog-jump', 'holi-colours'],
    'Annual Highlights': ['wedding-hill', 'people-friends', 'fireworks-night', 'pet-dog-beach'],
    Zoom: ['skate-air', 'stadium-night', 'pet-dog-jump', 'moto-07'],
    Shake: ['moto-04', 'concert-blue', 'dancer-studio', 'stadium-night'],
    'Multi-Frame': ['people-friends', 'people-fashion', 'pet-cat', 'holi-colours'],
    '3D': ['neon-crossing', 'studio-neon-set', 'dancer-studio'],
    'Christmas Particles': ['xmas-tree', 'xmas-bokeh', 'snow-cabin', 'snow-road'],
    Flicker: ['concert-stage', 'dancer-studio', 'neon-moto'],
    Energy: ['fireworks-night', 'concert-blue', 'diwali-lamps', 'neon-crossing'],
  },
  titles: {
    'Animated Titles': ['fireworks-night', 'neon-crossing', 'surf-city', 'blossom-lake', 'concert-blue', 'desert-road', 'autumn-maple', 'snow-road'],
    'Lower Thirds': ['vlogger', 'hero-portrait', 'portrait-blazer', 'filmmaker', 'people-smile'],
    Subtitles: ['people-street', 'wedding-hill', 'desert-road', 'people-friends'],
    'Social Media': ['vlogger', 'dancer-studio', 'pet-dog-beach'],
    News: ['news-studio', 'stadium-night', 'neon-crossing'],
    Callouts: ['classic-car', 'editing-desk', 'pet-cat', 'football-grass'],
    Slideshow: ['wedding-vineyard', 'coast-aerial', 'holi-crowd', 'snow-cabin'],
  },
};
const ph = (n) => `/fx-demo/${n}.jpg`;
/** Give every item in a themed category its category's photos (transitions get an A/B pair). */
export function applyCategoryPhotos({ TRANSITIONS, EFFECTS, TITLE_TEMPLATES }) {
  const run = (groups, list, map, pair) => {
    const byId = new Map(list.map((x) => [x.id, x]));
    for (const [cat, ids] of groups) {
      const pics = map[cat];
      if (!pics) continue;
      ids.forEach((id, i) => {
        const it = byId.get(id);
        if (!it) return;
        it.demo = pair ? [ph(pics[i % pics.length]), ph(pics[(i + 1) % pics.length])] : ph(pics[i % pics.length]);
      });
    }
  };
  run(TRANSITION_REF_GROUPS, TRANSITIONS, PHOTOS.transitions, true);
  run(EFFECT_REF_GROUPS, EFFECTS, PHOTOS.effects, false);
  run(TITLE_REF_GROUPS, TITLE_TEMPLATES, PHOTOS.titles, false);
}
