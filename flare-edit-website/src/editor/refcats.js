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
// FLARE EDIT's own category names (the reference collection's organisation, renamed for the brand).
export const TRANSITION_REF_ORDER = [
  'Flare Signature', 'Silk Fades', 'Lens Rush', 'Glide Moves', 'Slideshow Moves', 'Opening Credits', 'End Credits',
  'Depth Flip', 'Celluloid Burn', "Painter's Stroke", 'Motion Shapes', 'Velocity', 'Sound Hits', 'Golden Luxe',
  'Winter Wonder', 'Colour Burst', 'Split Stage', 'Warp Drive', 'Heartline', 'Light Play', 'Game Day',
  'Manga Action', 'Camera Roll', 'Signal Break', 'Paper Craft', 'Stardust', 'Blockbuster FX', 'Liquid Flow',
  'Street Spray', 'Gallery Art', 'Four Seasons', 'Countdown Night',
];
const PREMIUM_T = ['Ember Edge Right', 'Energy Blade', 'Kaleido Bloom', 'Glitter Swoosh', 'Zoom Flash Ember', 'Speed Line Burst', 'Bloom Dissolve', 'Glass Shatter', 'Gold Star Flight', 'Crystal Dissolve', 'Glow Circle Open', 'Spiral Tiles', 'Paper Tear Right', 'Chroma Wave Soft', 'Card Shuffle Right', 'Ember Leak', 'Echo Rings', 'Rocket Zoom'];
const ART_CATS = ['Slideshow Moves', 'Opening Credits', 'End Credits', 'Sound Hits', 'Winter Wonder', 'Colour Burst', 'Heartline', 'Game Day', 'Manga Action', 'Camera Roll', 'Paper Craft', 'Stardust', 'Blockbuster FX', 'Street Spray', "Painter's Stroke", 'Four Seasons', 'Countdown Night'];
const T_RULES = [
  ['Flare Signature', (x) => PREMIUM_T.includes(x.name), PREMIUM_T],
  ...ART_CATS.map((c) => [c, isCat(c)]),
  ['Golden Luxe', has(/\bGold\b/), ['Gold Edge Diagonal', 'Zoom Flash Gold', 'Gold Bloom', 'Gold Bokeh', 'Gold Leak']],
  ['Heartline', has(/\bRose\b|Heart/), ['Heart Open', 'Rose Bloom', 'Rose Bokeh']],
  ['Signal Break', isCat('Glitch Lab'), ['RGB Shift Soft', 'Signal Tear Soft', 'Tape Roll Soft', 'Block Noise Soft']],
  ['Celluloid Burn', (x) => x.kind === 'light' && ['burn', 'leak'].includes(x.style), ['Ember Burn', 'Pearl Burn']],
  ['Stardust', (x) => x.kind === 'light' && x.style === 'bokeh'],
  ['Light Play', (x) => x.kind === 'light' || /Ring Burst|Sunburst|Ember Edge/.test(x.name), ['Ember Streak', 'Pearl Bloom', 'Ember Flash']],
  ["Painter's Stroke", (x) => x.field === 'brush'],
  ['Liquid Flow', (x) => ['wave', 'rain'].includes(x.field) || /Melt/.test(x.name), ['Wave Wipe Right', 'Light Melt']],
  ['Warp Drive', (x) => /Warp|Twist|Spiral|Swirl/.test(x.name), ['Warp Zoom', 'Swirl Dissolve']],
  ['Velocity', (x) => /Whip Pan|Spin|Roll|Bounce In|Tilt Shake/.test(x.name), ['Whip Pan Right', 'Spin Blur Right', 'Bounce In Up']],
  ['Depth Flip', (x) => /Card Shuffle|Tumble|Orbit/.test(x.name), ['Card Shuffle Left', 'Orbit Right']],
  ['Camera Roll', (x) => /Focus Pull|Lens Zoom|Corner Iris|Circle (Open|Close)|Oval|Keyhole/.test(x.name), ['Focus Pull Zoom', 'Circle Open']],
  ['Gallery Art', has(/Doors/), ['Doors Open Horizontal']],
  ['Lens Rush', isCat('Zoom & Spin'), ['Zoom Through', 'Punch Zoom', 'Dolly In']],
  ['Split Stage', (x) => x.cat === 'Panels & Tiles' || /Split Glide/.test(x.name), ['Split Glide Horizontal', 'Quarter Panels', 'Cascade Blinds']],
  ['Motion Shapes', (x) => x.cat === 'Shape Cuts' || x.field === 'zigzag', ['Diamond Open', 'Star Open', 'Zigzag Wipe Right', 'Clock Sweep']],
  ['Glide Moves', (x) => x.cat === 'Glide & Push' || x.cat === 'Reveal Wipes', ['Push Left', 'Glide Over Right', 'Soft Wipe 0°']],
  ['Silk Fades', () => true, ['Ember Dip', 'Midnight Dip', 'Ivory Dip', 'Cloud Dissolve', 'Grain Dissolve']],
];

/* ---------------------------------------------------------------- */
/* Effects — reference #46–79                                        */
/* ---------------------------------------------------------------- */
export const EFFECT_REF_ORDER = [
  'Hot Right Now', 'Colour Burst', 'Year in Review', 'Essentials', 'Camera Moves', 'Shake & Impact', 'Frames & Mirrors', 'Depth & Lens',
  'Winter Sparkle', 'Strobe & Flicker', 'Pet Moments', 'Openers', 'Closers', 'Energy Glow', 'Body FX',
];
const TRENDING_E = ['Teal Night', 'Golden Hour Glow', 'Super 8 Memory', 'VHS Home Tape', 'Letterbox Cinema', 'Dream Haze', 'Twin Leaks', 'Tilt Shift', 'Kaleido 8 Spin', 'Risograph', 'Duotone Sunset', 'Night Vision'];
const E_RULES = [
  ['Hot Right Now', (x) => TRENDING_E.includes(x.name), TRENDING_E],
  ['Year in Review', has(/^(Instant Photo|Postcard|Film Strip|Light Leak Reel|Sepia Diary|Faded Print|Kodachrome Feel)$/), ['Instant Photo', 'Film Strip']],
  ['Winter Sparkle', has(/^(Snow Glow|Sparkle Dust|Starfield Glow|Golden Bokeh|City Bokeh|Rose Bokeh)$/), ['Snow Glow', 'Sparkle Dust']],
  ['Strobe & Flicker', has(/^(Invert Flash|Strobe|Projector Flicker|Glow Pulse|Static TV|Glitch Frame Freeze|RGB Split Pulse|Pixel Pulse)$/), ['Strobe', 'Invert Flash']],
  ['Energy Glow', has(/^(Ember Sparks|Firefly Night|Neon Edges|Ember Edges|Godlight|Sun Rays|Aurora Wash|Prism Edge|Neon Outline Glow|Lens Flare Sweep|Blue Lens Flare|Shimmer Sweep|Burned Edges)$/), ['Ember Sparks', 'Lens Flare Sweep', 'Godlight']],
  ['Frames & Mirrors', has(/^(Split Panes 3|Split Panes 9|Quad Mirror|Pop Art Grid|Mirror Left|Mirror Top|Kaleido 6|Tunnel Echo)$/), ['Split Panes 9', 'Quad Mirror']],
  ['Depth & Lens', has(/^(Fisheye Bulge|Pinch Lens|Emboss|Relief Metal|Twirl)$/)],
  ['Shake & Impact', has(/^(Handheld Camera|Earthquake|Shake Glitch|Squash Bounce|Beat Punch)$/), ['Handheld Camera', 'Earthquake']],
  ['Camera Moves', has(/^(Slow Push In|Slow Pull Out|Pan Left|Pan Right|Tilt Up|Tilt Down|Zoom Blur|Lens Breathing|Drift Rotate|Dutch Angle|Defocus Pulse|Rack Focus)$/), ['Slow Push In', 'Zoom Blur']],
  ['Essentials', () => true, ['Ember Grade', 'Crisp Pop', 'Soft Bloom', 'Vignette Classic', 'Background Blur Fill']],
];

/* ---------------------------------------------------------------- */
/* Titles — reference #80–89 (Title Effects)                         */
/* ---------------------------------------------------------------- */
export const TITLE_REF_ORDER = ['Glow & Neon', 'Motion Titles', 'Lower Thirds', 'Opening Titles', 'End Credits', 'Social Labels', 'Broadcast Desk', 'Captions', 'Callouts', 'Slideshow Stories'];
const TI_RULES = [
  ['Glow & Neon', isCat('Glow Titles')],
  ['Opening Titles', isCat('Opening Titles')],
  ['End Credits', isCat('End Credits')],
  ['Social Labels', has(/Social Handle|Podcast Guest|Like|Level Up/)],
  ['Broadcast Desk', has(/News Strip|Breaking Bold|Sports Score Bar|Warning Sign/)],
  ['Callouts', has(/Arrow Callout|Arrow Tag|Location Pin|Corner Caption|Highlight Box|Tech Bracket|Brackets Tag/)],
  ['Slideshow Stories', has(/Credits Roll|Chapter Marker|Index Number|Minimal Date|Grand Opening|Opening Act|Final Chapter/)],
  ['Captions', has(/Typewriter Note|Fade Words|Slide Words|Blur Words|Mono Note|Fine Print|Love Letter|Italic Note|Clean Quote|Classic Quote/), ['Fade Words', 'Slide Words']],
  ['Lower Thirds', isCat('Lower Thirds'), ['Executive Card', 'Presenter Two-Tone', 'Video Channel Handle', 'Photo Feed Handle', 'Breaking News Strap', 'Location Tag', 'Cinematic Fade Name', 'Ember Bar', 'Glass Card', 'Clean Plate', 'Interview Name']],
  ['Motion Titles', () => true, ['Horizon', 'Neon Sign', 'Impact Slam', 'Hologram', 'Trailer Slam', 'Wedding Script', 'Glitch Code', 'Sticker Pop']],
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
    'Flare Signature': ['neon-moto', 'concert-blue', 'surf-city', 'fireworks-gold', 'skate-air', 'wedding-vineyard'],
    'Silk Fades': ['blossom-lake', 'snow-cabin', 'lake-shore', 'mountain-mist', 'wedding-hill', 'golden-cliff'],
    'Lens Rush': ['neon-crossing', 'skate-air', 'people-street', 'stadium-night'],
    'Glide Moves': ['desert-road', 'coast-aerial', 'golden-cliff', 'surf-city'],
    'Slideshow Moves': ['wedding-vineyard', 'coast-aerial', 'blossom-lake', 'people-friends', 'golden-cliff', 'snow-cabin'],
    'Opening Credits': ['mountain-mist', 'concert-stage', 'desert-road', 'coast-aerial'],
    'End Credits': ['golden-cliff', 'lake-shore', 'wedding-hill', 'fireworks-night'],
    'Depth Flip': ['dancer-studio', 'neon-moto', 'studio-neon-set', 'people-fashion'],
    'Celluloid Burn': ['concert-stage', 'fireworks-gold', 'classic-car', 'film-crew'],
    "Painter's Stroke": ['blossom-branch', 'autumn-maple', 'concert-stage', 'coast-aerial'],
    'Motion Shapes': ['vlogger', 'news-studio', 'moto-01', 'dancer-studio'],
    Velocity: ['moto-04', 'skate-air', 'surf-city', 'desert-road', 'moto-07'],
    'Sound Hits': ['skate-air', 'concert-blue', 'stadium-night', 'neon-crossing', 'moto-04'],
    'Golden Luxe': ['fireworks-gold', 'golden-cliff', 'wedding-vineyard', 'xmas-bokeh'],
    'Winter Wonder': ['xmas-tree', 'snow-cabin', 'xmas-bokeh', 'snow-road'],
    'Colour Burst': ['concert-stage', 'fireworks-gold', 'people-friends', 'fireworks-night'],
    'Split Stage': ['dancer-studio', 'people-friends', 'concert-blue', 'stadium-night'],
    'Warp Drive': ['neon-crossing', 'concert-stage', 'surf-city'],
    Heartline: ['wedding-hill', 'wedding-vineyard', 'blossom-branch', 'portrait-pink'],
    'Light Play': ['concert-stage', 'concert-blue', 'fireworks-night', 'studio-neon-set'],
    'Game Day': ['stadium-night', 'football-grass', 'skate-air', 'people-skate'],
    'Manga Action': ['neon-crossing', 'skate-air', 'moto-04', 'dancer-studio'],
    'Camera Roll': ['vlogger', 'cinema-camera', 'clapperboard', 'pet-cat-eyes'],
    'Signal Break': ['neon-moto', 'neon-crossing', 'studio-neon-set', 'editing-desk'],
    'Paper Craft': ['blossom-branch', 'people-friends', 'coast-aerial', 'autumn-maple'],
    Stardust: ['xmas-bokeh', 'fireworks-night', 'concert-stage', 'concert-blue'],
    'Blockbuster FX': ['neon-moto', 'concert-stage', 'moto-07', 'neon-crossing'],
    'Liquid Flow': ['surf-city', 'blossom-lake', 'coast-aerial'],
    'Street Spray': ['neon-crossing', 'people-skate', 'people-street', 'skate-air'],
    'Gallery Art': ['people-friends', 'blossom-lake', 'autumn-maple'],
    'Four Seasons': ['blossom-branch', 'autumn-maple', 'blossom-lake', 'mountain-mist', 'coast-aerial', 'snow-road'],
    'Countdown Night': ['fireworks-night', 'fireworks-gold', 'concert-stage', 'neon-crossing'],
  },
  effects: {
    'Hot Right Now': ['neon-moto', 'concert-blue', 'wedding-vineyard', 'surf-city', 'pet-dog-jump', 'concert-stage'],
    'Year in Review': ['wedding-hill', 'people-friends', 'fireworks-night', 'pet-dog-beach'],
    'Camera Moves': ['skate-air', 'stadium-night', 'pet-dog-jump', 'moto-07'],
    'Shake & Impact': ['moto-04', 'concert-blue', 'dancer-studio', 'stadium-night'],
    'Frames & Mirrors': ['people-friends', 'people-fashion', 'pet-cat', 'dancer-studio'],
    'Depth & Lens': ['neon-crossing', 'studio-neon-set', 'dancer-studio'],
    'Winter Sparkle': ['xmas-tree', 'xmas-bokeh', 'snow-cabin', 'snow-road'],
    'Strobe & Flicker': ['concert-stage', 'dancer-studio', 'neon-moto'],
    'Energy Glow': ['fireworks-night', 'concert-blue', 'concert-stage', 'neon-crossing'],
  },
  titles: {
    'Motion Titles': ['fireworks-night', 'neon-crossing', 'surf-city', 'blossom-lake', 'concert-blue', 'desert-road', 'autumn-maple', 'snow-road'],
    'Lower Thirds': ['vlogger', 'hero-portrait', 'portrait-blazer', 'filmmaker', 'people-smile', 'news-studio', 'portrait-leather', 'people-street'],
    'Opening Titles': ['mountain-mist', 'concert-stage', 'coast-aerial', 'desert-road', 'golden-cliff', 'neon-crossing', 'wedding-vineyard', 'forest-river'],
    'End Credits': ['golden-cliff', 'lake-shore', 'fireworks-night', 'wedding-hill', 'mountain-mist', 'snow-road'],
    Captions: ['people-street', 'wedding-hill', 'desert-road', 'people-friends'],
    'Social Labels': ['vlogger', 'dancer-studio', 'pet-dog-beach'],
    'Broadcast Desk': ['news-studio', 'stadium-night', 'neon-crossing'],
    Callouts: ['classic-car', 'editing-desk', 'pet-cat', 'football-grass'],
    'Slideshow Stories': ['wedding-vineyard', 'coast-aerial', 'people-friends', 'snow-cabin'],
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
