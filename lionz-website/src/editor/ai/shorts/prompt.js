/*
 * Natural-language prompt → edit intent.
 *
 * An on-device interpreter for editing language: lengths ("a 30 second reel"),
 * formats ("vertical for TikTok"), pacing, moods, looks, transitions, captions,
 * titles in quotes, trims ("cut the first 10 seconds"), topics ("keep the parts
 * about pricing"), and relative refinements ("faster", "no captions", "warmer").
 * Each recognised instruction is reported back so the user sees what was understood.
 */

export const DEFAULT_INTENT = () => ({
  duration: null, // seconds; null = choose automatically
  fullLength: false,
  aspect: null,
  pace: null, // 'fast' | 'medium' | 'slow'
  mood: null, // 'energetic' | 'cinematic' | 'calm' | 'fun' | 'dramatic'
  highlights: true,
  trimSilence: false,
  captions: false,
  captionStyle: 'bold',
  look: null, // LUT id
  filter: null, // basic effect id
  effects: [], // post effects
  transition: null, // transition id or 'cut'
  beatSync: false,
  slowmo: false,
  speedRamp: false,
  speed: null,
  zoom: false,
  hook: false,
  title: null,
  outro: null,
  muteOriginal: false,
  musicLevel: null, // 'low' | 'high'
  normalize: false,
  trimStart: 0,
  trimEnd: 0,
  keywords: [],
  enhance: false,
  tracking: false,
  handle: null,
});

const num = (s) => {
  const words = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, ninety: 90, half: 0.5 };
  return words[s] ?? parseFloat(s);
};
const NUM = '(\\d+(?:\\.\\d+)?|a|an|one|two|three|four|five|six|seven|eight|nine|ten|fifteen|twenty|thirty|forty|fifty|sixty|ninety|half)';
const UNIT = '(s|sec|secs|second|seconds|m|min|mins|minute|minutes)\\b';
const toSec = (n, u) => num(n) * (u.startsWith('m') ? 60 : 1);

const LOOKS = [
  [/teal[\s-]*(and|&)?[\s-]*orange|blockbuster|hollywood/, 'teal-orange', 'Teal & orange grade'],
  [/\bnoir\b|black[\s-]*(and|&)[\s-]*white|\bb\s*&\s*w\b|\bmonochrome\b|grayscale|greyscale/, 'noir', 'Black & white'],
  [/bleach/, 'bleach', 'Bleach-bypass grade'],
  [/golden|warm\b|warmer|sunset|summer/, 'golden', 'Warm golden look'],
  [/cyber|neon|synthwave/, 'cyber', 'Cyberpunk neon look'],
  [/aurora|dreamy colou?rs|magenta/, 'aurora', 'Aurora teal-magenta look'],
  [/\bfilm\b|filmic|kodak|35 ?mm|analog/, 'film', 'Film-print look'],
];
const FILTERS = [
  [/vintage|retro|old[\s-]school|nostalgic/, 'faded', 'Vintage faded film'],
  [/sepia/, 'sepia', 'Sepia tone'],
  [/vibrant|vivid|colou?rful|punchy|saturated|pop/, 'vivid', 'Vibrant colours'],
  [/bright(er)?\b|lighter/, 'bright', 'Brighter image'],
];
const EFFECTS = [
  [/grain|grainy/, 'grain', 'Film grain'],
  [/vignette/, 'vignette', 'Vignette'],
  [/glow|dreamy|ethereal/, 'glow', 'Dreamy glow'],
  [/letterbox|widescreen bars|cinemascope|2\.39/, 'letterbox', 'Cinema letterbox'],
  [/flare|anamorphic/, 'flare', 'Anamorphic flare'],
  [/glitch|rgb split|chromatic/, 'rgbsplit', 'Glitch RGB split'],
];
const TRANSITIONS = [
  [/no transitions?|hard cuts?|straight cuts?|jump[\s-]?cuts?/, 'cut', 'Hard cuts'],
  [/cross[\s-]?dissolve|dissolves?|smooth transitions?|smooth/, 'dissolve', 'Smooth dissolves'],
  [/fade(s)?\b(?! out)(?! in)/, 'fade', 'Fades'],
  [/zoom transitions?|zoom cuts?/, 'zoom', 'Zoom transitions'],
  [/whip|swipe|slide transitions?|slides?\b/, 'slide-left', 'Slide transitions'],
  [/wipe/, 'wipe-left', 'Wipes'],
  [/flash|light leak/, 'flash', 'Light-leak flashes'],
  [/spin/, 'spin', 'Spin transitions'],
  [/glitch transitions?/, 'blur', 'Glitch-blur transitions'],
];

const negated = (text, idx) => /\b(no|without|remove|drop|don'?t (add|use|want)|stop|turn off|disable|less)\s+(\w+\s+){0,2}$/.test(text.slice(Math.max(0, idx - 30), idx));

/**
 * Parse a prompt. With `prev` (a previous intent) relative instructions like
 * "faster" or "remove captions" refine it.
 */
export function parsePrompt(raw, prev = null) {
  const intent = prev ? structuredClone(prev) : DEFAULT_INTENT();
  const understood = []; // { cap, label }
  const say = (cap, label) => understood.push({ cap, label });
  let text = ` ${raw.toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, ' ')} `;
  const original = raw;

  /* ---------- quoted titles / end cards ---------- */
  const quoted = [...original.matchAll(/["“”']([^"“”']{2,60})["“”']/g)].map((m) => ({ s: m[1].trim(), i: m.index }));
  for (const q of quoted) {
    const before = original.slice(Math.max(0, q.i - 40), q.i).toLowerCase();
    if (/comment\s*$|comment (the )?(word )?$/.test(before.trim() + ' ') || /\bcomment\b[^"“”]{0,12}$/.test(before)) {
      // Reel CTA: Comment “WORD”
      intent.outro = `Comment “${q.s}”`;
      say('outro', `CTA: Comment “${q.s}”`);
    } else if (/(end card|outro|ending|end with|call to action|cta|closing)/.test(before)) {
      intent.outro = q.s;
      say('outro', `End card “${q.s}”`);
    } else if (/(title|called|named|heading|intro text|caption it|text)/.test(before) || !intent.title) {
      intent.title = q.s;
      say('title', `Headline “${q.s.replace(/\s*\|\s*/g, ' · ')}”`);
    }
    text = text.replace(q.s.toLowerCase(), ' ');
  }
  const handle = original.match(/(^|\s)@([A-Za-z0-9_.]{2,30})/);
  if (handle) {
    intent.handle = `@${handle[2]}`;
    say('outro', `Watermark ${intent.handle}`);
  }
  if (/\bsubscribe\b|follow for more|like and subscribe/.test(text) && !intent.outro) {
    intent.outro = /follow/.test(text) ? 'Follow for more' : 'Subscribe for more';
    say('outro', `End card “${intent.outro}”`);
  }
  if (/\b(no|remove|without) (the )?(title|intro text)/.test(text)) {
    intent.title = null;
    say('title', 'Remove the intro title');
  }
  if (/\b(no|remove|without) (the )?(end card|outro|cta)/.test(text)) {
    intent.outro = null;
    say('outro', 'Remove the end card');
  }

  /* ---------- trims ---------- */
  const trimRe = new RegExp(`(cut|remove|skip|drop|trim|lose|delete)\\s+(off\\s+)?the\\s+(first|last|opening|final)\\s+${NUM}\\s*${UNIT}`, 'g');
  text = text.replace(trimRe, (m, _v, _o, which, n, u) => {
    const s = toSec(n, u);
    if (which === 'first' || which === 'opening') {
      intent.trimStart = s;
      say('trimRange', `Skip the first ${s}s`);
    } else {
      intent.trimEnd = s;
      say('trimRange', `Skip the last ${s}s`);
    }
    return ' ';
  });
  if (/skip (the )?intro|cut (the )?intro/.test(text) && !intent.trimStart) {
    intent.trimStart = 5;
    say('trimRange', 'Skip the intro (first 5s)');
  }

  /* ---------- target length ---------- */
  const lenRe = new RegExp(`(under|less than|max(imum)?|at most|about|around|roughly|exactly|~)?\\s*\\b${NUM}[\\s-]*${UNIT}`, 'g');
  let m;
  while ((m = lenRe.exec(text))) {
    const n = m[3];
    const u = m[4];
    // "2 seconds of slow motion" is not the video length
    if (/^\s*(of )?slo/.test(text.slice(m.index + m[0].length, m.index + m[0].length + 16))) continue;
    let s = toSec(n, u);
    if (/under|less than|max|at most/.test(m[1] || '')) s = Math.max(5, s - 2);
    intent.duration = s;
    intent.fullLength = false;
    say('duration', `Length ≈ ${Math.round(s)}s`);
    break;
  }
  if (/full length|keep (it )?all|whole video|entire video|don'?t shorten/.test(text)) {
    intent.fullLength = true;
    intent.duration = null;
    say('duration', 'Keep the full length');
  }
  if (prev) {
    if (/\bshorter\b|tighten|trim it down|more concise/.test(text)) {
      intent.duration = Math.max(8, Math.round((prev.duration || 40) * 0.7));
      intent.fullLength = false;
      say('duration', `Shorter — about ${intent.duration}s`);
    }
    if (/\blonger\b|extend|more footage/.test(text)) {
      intent.duration = Math.round((prev.duration || 40) * 1.35);
      intent.fullLength = false;
      say('duration', `Longer — about ${intent.duration}s`);
    }
  }

  /* ---------- format ---------- */
  if (/tik ?tok|reels?\b|shorts\b|vertical|portrait|9[:x/]16|stories|story\b|snap/.test(text)) {
    intent.aspect = '9:16';
    say('aspect', 'Vertical 9:16');
  } else if (/square|1[:x/]1|instagram post|feed post/.test(text)) {
    intent.aspect = '1:1';
    say('aspect', 'Square 1:1');
  } else if (/4[:x/]5|portrait post/.test(text)) {
    intent.aspect = '4:5';
    say('aspect', 'Portrait 4:5');
  } else if (/youtube\b(?! shorts)|landscape|widescreen|16[:x/]9|horizontal/.test(text)) {
    intent.aspect = '16:9';
    say('aspect', 'Landscape 16:9');
  }

  /* ---------- pacing & mood ---------- */
  if (/fast|quick cuts?|rapid|snappy|energetic|high[\s-]energy|hype|dynamic|punchy|action|exciting|montage/.test(text) || (prev && /\bfaster\b|more cuts|speed it up/.test(text))) {
    intent.pace = 'fast';
    intent.mood = /hype|energetic|high[\s-]energy|exciting|action/.test(text) ? 'energetic' : intent.mood || 'energetic';
    say('pacing', 'Fast pacing, quick cuts');
  }
  if (/\bslow(er)? (pace|pacing|cuts|edit)|calm|relax|chill|peaceful|gentle|meditative|laid[\s-]back|longer shots/.test(text) || (prev && /\bslower\b|fewer cuts|less cuts/.test(text))) {
    intent.pace = 'slow';
    intent.mood = 'calm';
    say('pacing', 'Relaxed pacing, longer shots');
  }
  if (/cinematic|epic|movie|film look|trailer|dramatic|moody/.test(text)) {
    intent.mood = /dramatic|trailer|epic/.test(text) ? 'dramatic' : 'cinematic';
    intent.pace ||= 'medium';
    if (!intent.look) intent.look = 'teal-orange';
    if (!intent.effects.includes('vignette')) intent.effects.push('vignette');
    if (!intent.transition && intent.pace !== 'fast') intent.transition = 'dissolve';
    say('cinematicLook', 'Cinematic mood (grade, vignette, dissolves)');
  }
  if (/funny|fun\b|playful|meme|comedy/.test(text)) {
    intent.mood = 'fun';
    intent.pace ||= 'fast';
    intent.zoom = true;
    say('zoom', 'Playful punch-in zooms');
  }
  if (/vlog|talking|podcast|interview|tutorial|explain|speech|lecture|presentation/.test(text)) {
    intent.mood ||= 'talk';
    intent.trimSilence = true;
    say('speechFocus', 'Speech-focused edit (keeps the talking)');
  }
  if (/highlights?|best (parts|moments|bits|shots)|recap|key moments|most interesting/.test(text)) {
    intent.highlights = true;
    say('highlights', 'Pick the best moments');
  }

  /* ---------- silence ---------- */
  if (/silence|silent|dead air|pauses|awkward|ums?\b|filler|jump[\s-]?cuts?/.test(text)) {
    const neg = /\b(keep|don'?t remove|leave) (the )?(silence|pauses)/.test(text);
    intent.trimSilence = !neg;
    say('trimSilence', neg ? 'Keep pauses' : 'Remove silences & dead air');
  }

  /* ---------- captions ---------- */
  if (/captions?|subtitles?|subs\b|transcri|text on screen|words on screen/.test(text)) {
    const neg = /\b(no|remove|without|drop|hide|turn off|don'?t (add|want))\s+(the\s+)?(auto\s+)?(captions?|subtitles?|subs)/.test(text);
    intent.captions = !neg;
    if (/minimal|simple|small|clean/.test(text)) intent.captionStyle = 'minimal';
    if (/karaoke|word by word|animated|big|bold|tiktok style|viral/.test(text)) intent.captionStyle = 'bold';
    say('captions', neg ? 'Remove captions' : `Auto captions (${intent.captionStyle})`);
  }
  const topic = text.match(/(?:about|mentions? of|talk(?:s|ing)? about|parts? (?:about|where|with)|focus on|only)\s+(?:the\s+|my\s+|our\s+)?([a-z0-9][a-z0-9 \-]{2,40}?)(?=[,.;!]| and | with | in | for | to | $)/);
  if (topic && !/best|moments|action|talking|speech|it\b/.test(topic[1])) {
    const kws = topic[1]
      .split(/\s+(?:and|or)\s+|,/)
      .map((s) => s.trim())
      .filter((s) => s.length > 2);
    if (kws.length) {
      intent.keywords = kws;
      say('topics', `Focus on: ${kws.join(', ')}`);
    }
  }

  /* ---------- looks / effects ---------- */
  for (const [re, id, label] of LOOKS) {
    const mm = text.match(re);
    if (mm && !negated(text, mm.index)) {
      intent.look = id;
      say('cinematicLook', label);
      break;
    }
  }
  if (/cool(er)? tones?|cold|blue tint|icy/.test(text)) {
    intent.look = 'aurora';
    say('cinematicLook', 'Cool tones');
  }
  for (const [re, id, label] of FILTERS) {
    const mm = text.match(re);
    if (mm && !negated(text, mm.index)) {
      intent.filter = id;
      say('basicLook', label);
      break;
    }
  }
  for (const [re, id, label] of EFFECTS) {
    const mm = text.match(re);
    if (!mm) continue;
    if (negated(text, mm.index)) {
      intent.effects = intent.effects.filter((e) => e !== id);
      say('cinematicLook', `Remove ${label.toLowerCase()}`);
    } else if (!intent.effects.includes(id)) {
      intent.effects.push(id);
      say('cinematicLook', label);
    }
  }
  if (/\b(no|remove|without) (the )?(effects|filters?|colou?r grade|grading|look)\b|natural look|no filter|original colou?rs/.test(text)) {
    intent.look = null;
    intent.filter = null;
    intent.effects = [];
    say('basicLook', 'Natural colours, no effects');
  }
  if (/enhance|fix (the )?(lighting|colou?rs|exposure)|improve (the )?(quality|colou?rs|look)|colou?r correct|auto[\s-]?colou?r/.test(text)) {
    intent.enhance = true;
    say('autoEnhance', 'Auto-enhance every shot');
  }

  /* ---------- transitions ---------- */
  for (const [re, id, label] of TRANSITIONS) {
    const mm = text.match(re);
    if (mm && !negated(text, mm.index)) {
      intent.transition = id;
      say(['fade', 'dissolve', 'cut'].includes(id) ? 'basicTransitions' : 'advTransitions', label);
      break;
    }
  }
  if (/\b(no|remove|without) (the )?transitions?/.test(text)) {
    intent.transition = 'cut';
    say('basicTransitions', 'Hard cuts only');
  }

  /* ---------- rhythm & motion ---------- */
  if (/beat|rhythm|to the music|music sync|on the drop|bpm/.test(text)) {
    intent.beatSync = !/\b(no|without|don'?t) (sync|beat)/.test(text);
    say('beatSync', 'Cut on the beat');
  }
  if (/slow[\s-]?mo|slow motion|slowed down/.test(text)) {
    intent.slowmo = !/\b(no|without|remove) slow/.test(text);
    say('slowmo', intent.slowmo ? 'Slow-motion on the best action' : 'No slow motion');
  }
  if (/speed ramp|ramp|speed up (the )?(boring|slow|dull)|time[\s-]?lapse/.test(text)) {
    intent.speedRamp = true;
    say('speedRamp', 'Speed ramps through quieter parts');
  }
  const sp = text.match(/(\d(?:\.\d+)?)\s*x\s*(speed|faster)?/);
  if (sp && parseFloat(sp[1]) > 0 && parseFloat(sp[1]) <= 4) {
    intent.speed = parseFloat(sp[1]);
    say('speedRamp', `Play at ${intent.speed}×`);
  }
  if (/zoom|punch[\s-]?in|ken burns|push[\s-]?in/.test(text)) {
    const neg = /\b(no|without|remove|less) (the )?(zoom|punch)/.test(text);
    intent.zoom = !neg;
    say('zoom', neg ? 'No zooms' : 'Dynamic punch-in zooms');
  }
  if (/hook|grab attention|strong (start|opening)|(start|open|begin|lead)s? (it )?(with|on) (the |a )?(best|most|strongest|biggest|coolest)|attention[\s-]grabbing/.test(text)) {
    intent.hook = true;
    say('hook', 'Open with the strongest moment');
  }
  if (/track|follow (the )?(subject|person|speaker|me)|keep (me|the (subject|person|speaker)) (centred|centered|in frame)|auto[\s-]?reframe/.test(text)) {
    intent.tracking = true;
    say('tracking', 'Keep the subject centred');
  }

  /* ---------- audio ---------- */
  if (/mute|no original (audio|sound)|remove (the )?(audio|sound|voice)|music only|silent video/.test(text)) {
    intent.muteOriginal = true;
    say('music', 'Mute the original audio');
  }
  if (/(keep|restore|unmute) (the )?(original )?(audio|sound|voice)/.test(text)) {
    intent.muteOriginal = false;
    say('music', 'Keep the original audio');
  }
  if (/(quiet|low|soft|background|lower) music|music (quiet|low|softer|lower)/.test(text)) {
    intent.musicLevel = 'low';
    say('music', 'Music in the background');
  }
  if (/(loud|louder) music|music (loud|louder|up)/.test(text)) {
    intent.musicLevel = 'high';
    say('music', 'Music up front');
  }
  if (/normali[sz]e|level (the )?audio|balance (the )?audio|consistent volume|louder voice|boost (the )?audio/.test(text)) {
    intent.normalize = true;
    say('normalize', 'Normalise loudness');
  }

  return { intent, understood, matched: understood.length > 0 };
}

/** Prompt ideas per tier (videos are up to 60 seconds). */
export const PROMPT_IDEAS = {
  2: ['A 20 second vertical promo for my coffee shop, title "Fresh Brew", smooth and warm', 'Cut the pauses, keep the best moments, 15 seconds, end card "Follow for more"', 'Calm square recap with soft dissolves and the title "Weekend | in Goa"'],
  3: ['Hype 15s TikTok cut to the beat with punch-in zooms and a strong hook, title "Game Day"', 'Cinematic 20 second trailer with slow motion and film grain, title "The Journey"', 'Fast montage with speed ramps, flashes and normalised audio'],
  4: ['Talking-head reel: remove silences, bold captions, keep me centred, open with the best line', 'Keep only the parts where I talk about the product, add captions, end card "Shop now"', 'Podcast clip under 30 seconds with captions and auto-enhanced colour'],
};

/** Quick refinement chips shown after the first edit. */
export const REFINE_IDEAS = ['Make it faster', 'Make it shorter', 'Add captions', 'Warmer colours', 'Add punch-in zooms', 'No transitions', 'Black & white', 'Open with the best moment'];
