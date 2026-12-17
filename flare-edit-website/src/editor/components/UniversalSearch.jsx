import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useUI, setUI, getUI, getProject, toast, clipEnd } from '../store.js';
import { select, tier } from '../actions.js';
import { timeStore } from '../timeStore.js';
import { editionByTier } from '../features.js';
import { AI_TOOL_TIER } from '../ai/tiers.js';
import { TRANSITIONS, EFFECTS, TITLE_TEMPLATES } from '../library.js';
import { FILTERS } from '../engine/filters.js';
import { SHORTCUT_GROUPS } from './Modals.jsx';
import { toggleTheme, getTheme } from '../theme.js';
import { toggleFullscreen } from './Viewer.jsx';
import { libraryVisibleIds } from './Panels.jsx';

/*
 * Universal Search (Ctrl/Cmd+K): finds tools, effects, transitions, filters, titles, clip and export
 * settings, shortcuts and help, and takes you to the real control — the panel opens and the control
 * is highlighted. Premium items are shown with their plan tag (the feature itself asks to upgrade).
 */

const CATS = ['AI Tools', 'Audio Tools', 'Video Tools', 'Clip Settings', 'Transitions', 'Effects', 'Filters', 'Titles', 'Export Settings', 'Keyboard Shortcuts', 'Application Settings', 'Help'];
const ICON = {
  'AI Tools': <path d="M12 3l1.8 4.6L18.5 9l-4.7 1.4L12 15l-1.8-4.6L5.5 9l4.7-1.4zM18 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z" />,
  'Audio Tools': <path d="M4 10v4M8 7v10M12 4v16M16 8v8M20 11v2" />,
  'Video Tools': <><rect x="3" y="6" width="13" height="12" rx="2" /><path d="m16 10 5-3v10l-5-3" /></>,
  'Clip Settings': <path d="M4 7h10M18 7h2M4 17h4M12 17h8M14 5v4M8 15v4" />,
  Transitions: <><rect x="2.5" y="5" width="8" height="14" rx="2" /><path d="M14 5h5.5a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H14" strokeDasharray="2.2 2.2" /></>,
  Effects: <path d="M15 3.5c.4 2.6 1.4 3.6 4 4-2.6.4-3.6 1.4-4 4-.4-2.6-1.4-3.6-4-4 2.6-.4 3.6-1.4 4-4zM7 13c.25 1.6.9 2.25 2.5 2.5-1.6.25-2.25.9-2.5 2.5-.25-1.6-.9-2.25-2.5-2.5 1.6-.25 2.25-.9 2.5-2.5z" />,
  Filters: <><circle cx="9" cy="9" r="5" /><circle cx="15" cy="15" r="5" /></>,
  Titles: <path d="M4 7V4h16v3M9 20h6M12 4v16" />,
  'Export Settings': <path d="M12 3v11M8 10l4 4 4-4M4 15v5h16v-5" />,
  'Keyboard Shortcuts': <><rect x="2" y="6" width="20" height="12" rx="2" /><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10" /></>,
  'Application Settings': <><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1" /></>,
  Help: <><circle cx="12" cy="12" r="10" /><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01" /></>,
};

/* ------------------------------ navigation ------------------------------ */
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const isMobile = () => window.matchMedia?.('(max-width: 760px)').matches;

/** Find an element (selector or visible text) — retried while lazy panels load — scroll to it and flash it. */
async function highlight(target, scope) {
  for (let i = 0; i < 25; i++) {
    await wait(i ? 80 : 60);
    const root = (scope && document.querySelector(scope)) || document.querySelector('.ed-app') || document.body;
    let el = null;
    if (target.sel) el = root.querySelector(target.sel);
    if (!el && target.text) {
      const want = target.text.toLowerCase();
      for (const n of root.querySelectorAll('button, span, b, h3, h4, label, header, strong, p, em, div')) {
        const own = [...n.childNodes].filter((c) => c.nodeType === 3).map((c) => c.textContent).join('').trim().toLowerCase();
        if (own === want && n.offsetParent !== null) {
          el = n;
          break;
        }
      }
      el = el?.closest('.fz-sec, .ri-sec, section, .au-row, .aix-sec, .stg__row, .stg__sec, li, .xp-field, label') || el;
    }
    if (el) {
      el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      el.classList.remove('fe-hit');
      void el.offsetWidth;
      el.classList.add('fe-hit');
      setTimeout(() => el.classList.remove('fe-hit'), 2400);
      return true;
    }
  }
  return false;
}

/** Make sure a clip that has the feature is selected (picked: the one under the playhead, else the first). */
function ensureClip(test, what) {
  const p = getProject();
  const cur = p.clips.find((c) => c.id === getUI().selectedId);
  if (cur && test(cur, p)) return true;
  const t = timeStore.get().t;
  const list = p.clips.filter((c) => test(c, p)).sort((a, b) => a.start - b.start);
  const pick = list.find((c) => c.start <= t && clipEnd(c) > t) || list[0];
  if (!pick) {
    toast(`Add ${what} first`, 'This setting belongs to a clip on the timeline.');
    return false;
  }
  select(pick.id);
  return true;
}
const visual = (c) => ['video', 'image', 'generated'].includes(c.kind);
const withAudio = (c, p) => (c.kind === 'audio' || c.kind === 'video') && p.media.find((m) => m.id === c.mediaId)?.hasAudio !== false;

const openPanel = (panel, extra = {}) => setUI({ panel, mPane: 'lib', ...extra });
const openInspector = (tab, extra = {}) => setUI({ side: 'props', inspTab: tab, mPane: 'insp', ...extra });
const inspScope = () => (isMobile() ? null : '.inspector');

const clipSetting = (tab, target, test = visual, what = 'a video or image clip', extra) => () => {
  if (!ensureClip(test, what)) return;
  openInspector(tab, extra);
  highlight(target, inspScope());
};
const aiPanel = (aiTab, target) => () => {
  openPanel('ai', aiTab ? { aiTab } : {});
  highlight(target, '.toolpanel');
};
let focusN = 0;
const libItem = (panel, kind, name) => () => {
  openPanel(panel, { libFocus: { kind, q: name, n: ++focusN } });
  highlight({ sel: `.fxc[title^="${CSS.escape(name)} —"]`, text: name }, '.toolpanel');
};
const settings = (text) => () => {
  setUI({ settingsOpen: true });
  highlight({ text }, '.rb-rail');
};
const exportField = (text) => () => {
  if (!getProject().clips.length) return toast('Add clips to export', 'Export settings open once the timeline has clips.');
  setUI({ modal: { type: 'export' } });
  if (text) highlight({ text }, '.modal-scrim');
};

/* ------------------------------ index ------------------------------ */
function buildIndex() {
  const E = (cat, title, desc, kw, go, t = 1) => ({ key: `${cat}:${title}`, cat, title, desc, kw: kw || '', go, tier: t });
  const list = [
    // AI Tools
    E('AI Tools', 'Auto Captions', 'Speech to editable captions, SRT import & export', 'captions subtitles subtitle transcribe transcription speech text srt vtt caption', aiPanel('transcribe', { sel: '#fe-auto-captions' }), AI_TOOL_TIER.captions),
    E('AI Tools', 'AI Translation', 'Translate speech into captions in another language', 'translate language hindi kannada telugu tamil bilingual subtitles', aiPanel('transcribe', { sel: '.aix-translate' }), AI_TOOL_TIER.captions),
    E('AI Tools', 'Background removal', 'Remove, blur or recolour a clip’s background', 'background remove cutout green screen bg blur', aiPanel(null, { text: 'Background removal' }), AI_TOOL_TIER.background),
    E('AI Tools', 'Smart reframe', 'Reframe a clip for another aspect ratio', 'reframe crop vertical 9:16 aspect follow subject', aiPanel(null, { text: 'Smart reframe' }), AI_TOOL_TIER.reframe),
    E('AI Tools', 'Scene detect', 'Split a clip at every shot change', 'scene cut shot detection split', aiPanel(null, { text: 'Scene detect' }), AI_TOOL_TIER.scenes),
    E('AI Tools', 'Auto enhance', 'One-click colour and light fix', 'enhance auto fix improve brighten', aiPanel(null, { text: 'Auto enhance' }), AI_TOOL_TIER.enhance),
    E('AI Tools', 'Video Watermark Remover', 'Remove your own logo or stamp from a video', 'watermark logo remove stamp timestamp', aiPanel(null, { text: 'Video Watermark Remover' }), AI_TOOL_TIER.watermark),
    E('AI Tools', 'AI colour grade', 'Grade a clip from a text prompt', 'color colour grade prompt look lut ai', aiPanel('grade', { sel: '.aix-prompt' }), AI_TOOL_TIER.grade),
    E('AI Tools', 'FLARE VISION — image generation', 'Create an image from a prompt', 'generate image picture ai art text to image', aiPanel('image', { sel: '.aix-prompt' }), 2),
    E('AI Tools', 'FLARE MOTION — video generation', 'Create a video from a prompt', 'generate video ai text to video motion', aiPanel('video', { sel: '.aix-prompt' }), 2),
    E('AI Tools', 'AI Object Remover', 'Paint over an object to erase it', 'object remove erase eraser inpaint', clipSetting('video', { text: 'AI Object Remover' }), AI_TOOL_TIER.erase),
    E('AI Tools', 'AI Portrait Cutout', 'Cut a person out of the background', 'portrait cutout person segment background', clipSetting('video', { text: 'AI Portrait Cutout' }), AI_TOOL_TIER.portrait),
    E('AI Tools', 'AI Face Mosaic', 'Blur or pixelate faces', 'face blur mosaic pixelate privacy', clipSetting('video', { text: 'AI Face Mosaic' }), AI_TOOL_TIER.mosaic),
    E('AI Tools', 'Relight', 'Relight a clip with virtual lights', 'relight light lighting', clipSetting('video', { text: 'Relight' }), AI_TOOL_TIER.relight),
    E('AI Tools', 'Chroma Key', 'Remove a green / blue screen', 'chroma key green screen blue screen keying', clipSetting('video', { text: 'Chroma Key' })),
    E('AI Tools', 'Lens Correction', 'Fix wide-angle lens distortion', 'lens distortion fisheye gopro correction', clipSetting('video', { text: 'Lens Correction' })),
    // Audio Tools
    E('Audio Tools', 'Noise Cancellation', 'Remove background noise — hiss, hum, wind, fan', 'noise denoise cancel cancellation reduce hiss hum background clean audio', clipSetting('audio', { sel: '#fe-noise-cancel' }, withAudio, 'a clip with sound')),
    E('Audio Tools', 'Voice Changer', 'Deep, robot, chipmunk, radio, echo, hall and more', 'voice changer robot deep chipmunk alien radio phone megaphone echo reverb hall cave monster kid effect', clipSetting('audio', { sel: '#fe-voice-changer' }, withAudio, 'a clip with sound')),
    E('Audio Tools', 'Auto-Ducking', 'Music dips by itself while someone talks', 'duck ducking auto music lower voice background sidechain', clipSetting('audio', { sel: '#fe-auto-duck' }, withAudio, 'a clip with sound')),
    E('Audio Tools', 'Auto-cut Silences', 'Remove pauses from a talking clip', 'silence silences pause pauses auto cut jump cut remove dead air', clipSetting('audio', { sel: '#fe-smart-cut' }, withAudio, 'a clip with sound'), 2),
    E('Audio Tools', 'Beat Sync', 'Beat markers on the music — cut on the beat', 'beat sync bpm rhythm music markers cut on beat', clipSetting('audio', { sel: '#fe-smart-cut' }, withAudio, 'a music clip'), 2),
    E('Audio Tools', 'Volume', 'Clip loudness in dB, with keyframes', 'volume loud gain db louder quieter', clipSetting('audio', { text: 'Volume' }, withAudio, 'a clip with sound')),
    E('Audio Tools', 'Fade in / Fade out', 'Fade a clip’s sound in or out', 'audio fadein fadeout fades', clipSetting('audio', { text: 'Fade In' }, withAudio, 'a clip with sound'), 3),
    E('Audio Tools', 'Pitch', 'Raise or lower the pitch', 'pitch voice semitone', clipSetting('audio', { text: 'Pitch' }, withAudio, 'a clip with sound'), 3),
    E('Audio Tools', 'Equalizer', '10-band EQ and presets', 'equalizer eq bass treble preset', clipSetting('audio', { text: 'Equalizer' }, withAudio, 'a clip with sound'), 3),
    E('Audio Tools', 'Audio Channels', 'Mono, left/right or swap channels', 'channels mono stereo left right swap', clipSetting('audio', { text: 'Audio Channels' }, withAudio, 'a clip with sound')),
    E('Audio Tools', 'Sound Balance', 'Pan the sound left or right', 'balance pan left right stereo', clipSetting('audio', { text: 'Sound Balance' }, withAudio, 'a clip with sound')),
    E('Audio Tools', 'Audio meter', 'Live L/R level meter next to the timeline', 'meter level db loudness vu', () => highlight({ sel: '.tl-meter' })),
    // Video Tools
    E('Video Tools', 'Freeze Frame', 'Hold the frame under the playhead', 'freeze frame hold still pause picture', clipSetting('video', { sel: '#fe-freeze-frame' }, (c) => c.kind === 'video', 'a video clip')),
    E('Video Tools', 'Video Stabilization', 'Smooth out shaky handheld footage', 'stabilize stabilization shaky shake steady smooth handheld gimbal', clipSetting('video', { sel: '#fe-stabilize' }, (c) => c.kind === 'video', 'a video clip'), 2),
    E('Video Tools', 'Screen & Webcam Recorder', 'Record your screen, webcam or both', 'record recorder screen webcam camera capture tutorial facecam', () => (openPanel('studio'), highlight({ sel: '#fe-recorder' }, '.toolpanel'))),
    E('Video Tools', 'Teleprompter', 'Read your script while you record', 'teleprompter script prompter read autocue', () => (openPanel('studio'), setUI({ v2prompter: true }), highlight({ sel: '#fe-teleprompter' }, '.toolpanel'))),
    E('Video Tools', 'Brand Kit', 'Your logo, colours and font in one click', 'brand kit logo watermark colours colors font channel', () => (openPanel('studio'), highlight({ sel: '#fe-brand-kit' }, '.toolpanel')), 2),
    E('Video Tools', 'Templates', 'Intro, reel hook, podcast, promo, sale, outro', 'template templates starter intro outro promo reel podcast sale', () => (openPanel('studio'), highlight({ sel: '#fe-templates' }, '.toolpanel'))),
    E('Video Tools', 'Split at playhead', 'Cut the selected clip at the playhead (Ctrl+B)', 'split cut blade razor', () => highlight({ sel: '[title^="Split"]' }, '.timeline, .ed-app')),
    E('Video Tools', 'Split Screen & Slideshows', 'Layouts that show several clips at once', 'split screen collage grid slideshow template', () => (openPanel('templates'), highlight({ sel: '.panel' }, '.toolpanel'))),
    E('Video Tools', 'Import media', 'Add videos, photos and music', 'import media upload add files project folder', () => (openPanel('media'), highlight({ sel: '.panel' }, '.toolpanel'))),
    E('Video Tools', 'Stock media', 'Free stock videos and photos', 'stock footage free videos photos', () => openPanel('stock')),
    E('Video Tools', 'Full-screen preview', 'Play the edit full screen (F)', 'fullscreen full screen preview play', () => toggleFullscreen()),
    // Clip Settings
    E('Clip Settings', 'Transform', 'Position, scale, rotate and flip', 'transform position scale size rotate rotation flip move zoom', clipSetting('video', { text: 'Transform' })),
    E('Clip Settings', 'Blend Mode', 'Normal, Multiply, Screen, Overlay, Soft Light…', 'blend blending mode multiply screen overlay darken lighten soft light hard light difference color dodge burn composite', clipSetting('video', { sel: '#fe-blend-mode' }, (c) => visual(c) || c.kind === 'text')),
    E('Clip Settings', 'Opacity', 'Make a clip see-through', 'opacity transparency transparent alpha', clipSetting('video', { sel: '#fe-blend-mode' }, (c) => visual(c) || c.kind === 'text')),
    E('Clip Settings', 'Crop', 'Trim the edges of the picture', 'crop trim edges frame', clipSetting('video', { text: 'Crop' })),
    E('Clip Settings', 'Speed', 'Slow motion, fast forward, reverse', 'speed slow motion fast reverse time', clipSetting('speed', { text: 'Uniform speed' }, (c) => ['video', 'audio', 'generated'].includes(c.kind), 'a video or audio clip'), 2),
    E('Clip Settings', 'Color', 'Temperature, tint, exposure, contrast…', 'color colour correction temperature tint exposure contrast saturation brightness white balance', clipSetting('color', { sel: '.fz' }, visual, 'a video or image clip', { colorMode: 'basic' })),
    E('Clip Settings', 'HSL', 'Adjust each colour’s hue, saturation, luminance', 'hsl hue saturation luminance', clipSetting('color', { sel: '.fz' }, visual, 'a video or image clip', { colorMode: 'hsl' }), 2),
    E('Clip Settings', 'Curves', 'RGB tone curves', 'curves rgb tone', clipSetting('color', { sel: '.fz' }, visual, 'a video or image clip', { colorMode: 'curves' }), 2),
    E('Clip Settings', 'Color Wheels', 'Lift, gamma, gain wheels', 'color wheels lift gamma gain grading', clipSetting('color', { sel: '.fz' }, visual, 'a video or image clip', { colorMode: 'wheels' }), 2),
    E('Clip Settings', 'HDR', 'HDR look controls', 'hdr dynamic range', clipSetting('color', { sel: '.fz' }, visual, 'a video or image clip', { colorMode: 'hdr' }), 2),
    E('Clip Settings', 'Keyframes', 'Animate a setting with ◇ keyframes', 'keyframe keyframes animate animation diamond', clipSetting('video', { text: 'Transform' }), 2),
    // Export
    E('Export Settings', 'Export', 'Render your video to a file', 'export render save video mp4 download', exportField()),
    E('Export Settings', 'Export format & codec', 'MP4, WebM and the video codec', 'format codec mp4 webm h264 hevc vp9 av1', exportField('Format')),
    E('Export Settings', 'Export frame rate', 'Frames per second of the file', 'fps frame rate 24 30 60', exportField('Frame rate')),
    E('Export Settings', 'Export bit rate & quality', 'File quality and size', 'bitrate bit rate quality size', exportField('Bit rate')),
    E('Export Settings', 'Export resolution (4K, 8K)', 'Output resolution of the file', 'resolution 720p 1080p 2k 4k 8k 10k', exportField('Resolution')),
    // App settings
    E('Application Settings', getTheme() === 'dark' ? 'Switch to Light theme' : 'Switch to Dark theme', 'Editor colour theme', 'theme dark light black white mode appearance', () => toggleTheme()),
    E('Application Settings', 'Aspect ratio', 'Project shape: 16:9, 9:16, 1:1…', 'aspect ratio 16:9 9:16 vertical square project', settings('Aspect ratio')),
    E('Application Settings', 'Project resolution & frame rate', 'Project size and fps', 'project resolution frame rate fps settings', settings('Resolution')),
    E('Application Settings', 'Snapping', 'Clips snap to edges and the playhead', 'snap snapping magnet', settings('Magnetic snapping')),
    E('Application Settings', 'Safe area guides', 'Title / action safe area on the preview', 'safe area guides', settings('Safe area')),
    E('Application Settings', 'Grid guides', 'Rule-of-thirds grid on the preview', 'grid guides thirds', settings('Guides')),
    // Help
    E('Help', 'Keyboard shortcuts', 'Every shortcut in the editor (?)', 'shortcuts keys keyboard hotkeys help', () => setUI({ modal: { type: 'shortcuts' } })),
    E('Help', 'About & Check for Updates', 'Version and updates', 'about version update updates check', () => setUI({ modal: { type: 'about' } })),
    E('Help', 'Projects', 'Open a saved project or start a new one', 'projects open new saved', () => setUI({ modal: { type: 'projects' } })),
    E('Help', 'Account & plan', 'Your plan, payments and notifications', 'account plan subscription billing upgrade pricing', () => window.open('/account.html?view=dashboard', '_blank', 'noopener')),
  ];
  for (const g of SHORTCUT_GROUPS) {
    for (const [keys, label] of g.items) {
      list.push(E('Keyboard Shortcuts', label, keys.join(' + '), `${g.title} shortcut ${keys.join(' ')}`, () => setUI({ modal: { type: 'shortcuts' } })));
    }
  }
  const vis = libraryVisibleIds();
  for (const x of TRANSITIONS) if (vis.transitions.has(x.id)) list.push(E('Transitions', x.name, 'Transition — drag between two clips', `transition ${x.cat || ''}`, libItem('transitions', 'transitions', x.name), x.tier || 1));
  for (const x of EFFECTS) if (vis.effects.has(x.id)) list.push(E('Effects', x.name, 'Effect — drop on a clip', `effect ${x.cat || ''}`, libItem('effects', 'effects', x.name), x.tier || 1));
  for (const x of FILTERS) if (!x.hidden) list.push(E('Filters', x.name, `Filter · ${x.cat}`, `filter look lut ${x.cat}`, libItem('filters', 'filters', x.name), x.tier || 1));
  for (const x of TITLE_TEMPLATES) if (vis.titles.has(x.id)) list.push(E('Titles', x.name, 'Title — add at the playhead', `title text ${x.cat || ''}`, libItem('titles', 'titles', x.name), x.tier || 1));
  return list;
}

/* ------------------------------ matching ------------------------------ */
function lev1(a, b) {
  // true when a and b differ by at most one edit (typo tolerance)
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = 0, e = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) (i++, j++);
    else {
      if (++e > 1) return false;
      if (a.length > b.length) i++;
      else if (b.length > a.length) j++;
      else (i++, j++);
    }
  }
  return e + (a.length - i) + (b.length - j) <= 1;
}
function score(item, q, toks) {
  const t = item.title.toLowerCase();
  const hay = `${t} ${item.kw} ${item.desc.toLowerCase()} ${item.cat.toLowerCase()}`;
  const words = hay.split(/[^a-z0-9:]+/);
  let s = 0;
  if (t === q) s += 120;
  else if (t.startsWith(q)) s += 90;
  else if (t.includes(q)) s += 70;
  for (const k of toks) {
    if (t.split(/[^a-z0-9]+/).some((w) => w.startsWith(k))) s += 30;
    else if (words.some((w) => w.startsWith(k))) s += 18;
    else if (hay.includes(k)) s += 10;
    else if (k.length >= 4 && words.some((w) => w.length >= 3 && lev1(k, w.slice(0, k.length + 1)) )) s += 6;
    else return 0; // every word must match somewhere
  }
  // tools and settings above single library items for broad words like "fade" or "color",
  // and a tool whose keywords name the word exactly ("multiply" → Blend Mode) near the top
  if (!['Transitions', 'Effects', 'Filters', 'Titles', 'Keyboard Shortcuts'].includes(item.cat)) {
    s += 6;
    const kws = item.kw.split(/\s+/);
    if (toks.some((k) => kws.includes(k))) s += 45;
  }
  return s;
}

const RECENT_KEY = 'fe-search-recent';
const loadRecent = () => {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY)) || [];
  } catch {
    return [];
  }
};
const SUGGEST = ['AI Tools:Auto Captions', 'Audio Tools:Noise Cancellation', 'Clip Settings:Blend Mode', 'AI Tools:Background removal', 'Export Settings:Export'];

/* ------------------------------ UI ------------------------------ */
export function SearchButton() {
  const mac = /Mac|iPhone|iPad/.test(navigator.platform);
  return (
    <button type="button" className="rb-search" onClick={() => setUI({ searchOpen: true })} title={`Search tools, effects, transitions and more (${mac ? '⌘' : 'Ctrl'}+K)`} aria-label="Search">
      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
        <circle cx="7" cy="7" r="4.5" />
        <path d="m10.5 10.5 3 3" />
      </svg>
      <span className="rb-search__ph">Search tools, effects, transitions and more...</span>
      <kbd>{mac ? '⌘' : 'Ctrl'} K</kbd>
    </button>
  );
}

export default function UniversalSearch() {
  const open = useUI((u) => !!u.searchOpen);
  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        e.stopPropagation();
        setUI((u) => ({ searchOpen: !u.searchOpen }));
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);
  if (!open) return null;
  // Portalled to <body> (never into a node React itself renders), styled through .us-portal.
  return createPortal(
    <div className="us-portal">
      <Palette />
    </div>,
    document.body,
  );
}

function Palette() {
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const [recent, setRecent] = useState(loadRecent);
  const input = useRef(null);
  const listRef = useRef(null);
  useUI((u) => u.version);
  const T = tier();
  const index = useMemo(buildIndex, []);
  const close = () => setUI({ searchOpen: false });

  const groups = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) {
      const byKey = new Map(index.map((x) => [x.key, x]));
      const rec = recent.map((k) => byKey.get(k)).filter(Boolean).slice(0, 6);
      const sug = SUGGEST.map((k) => byKey.get(k)).filter((x) => x && !rec.includes(x));
      return [rec.length ? ['Recent', rec] : null, ['Suggested', sug]].filter(Boolean);
    }
    const toks = needle.split(/\s+/).filter(Boolean);
    const hits = index.map((x) => [x, score(x, needle, toks)]).filter(([, s]) => s > 0);
    const by = new Map();
    for (const [x, s] of hits) {
      if (!by.has(x.cat)) by.set(x.cat, []);
      by.get(x.cat).push([x, s]);
    }
    return [...by.entries()]
      .map(([cat, l]) => [cat, l.sort((a, b) => b[1] - a[1]).slice(0, cat === 'Keyboard Shortcuts' ? 4 : 6), Math.max(...l.map((z) => z[1]))])
      .sort((a, b) => b[2] - a[2] || CATS.indexOf(a[0]) - CATS.indexOf(b[0]))
      .map(([cat, l]) => [cat, l.map((z) => z[0])]);
  }, [q, index, recent]);
  const flat = groups.flatMap(([, l]) => l);

  useEffect(() => {
    setSel(0);
  }, [q]);
  useEffect(() => {
    input.current?.focus();
  }, []);
  // (block body: scrollIntoView may return a Promise in newer browsers — effects must return nothing)
  useEffect(() => {
    listRef.current?.querySelector('.us-item.is-sel')?.scrollIntoView({ block: 'nearest' });
  }, [sel]);

  const run = (item) => {
    if (!item) return;
    const next = [item.key, ...recent.filter((k) => k !== item.key)].slice(0, 8);
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(next));
    } catch {}
    setRecent(next);
    close();
    setTimeout(() => item.go(), 0);
  };
  const onKey = (e) => {
    e.stopPropagation();
    if (e.key === 'ArrowDown') (e.preventDefault(), setSel((s) => Math.min(flat.length - 1, s + 1)));
    else if (e.key === 'ArrowUp') (e.preventDefault(), setSel((s) => Math.max(0, s - 1)));
    else if (e.key === 'Enter') (e.preventDefault(), run(flat[sel]));
    else if (e.key === 'Escape') (e.preventDefault(), close());
  };

  let i = -1;
  return (
    <div className="us-scrim" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div className="us" role="dialog" aria-label="Search the editor">
        <div className="us-bar">
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
            <circle cx="7" cy="7" r="4.5" />
            <path d="m10.5 10.5 3 3" />
          </svg>
          <input
            ref={input}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={onKey}
            placeholder="Search tools, effects, transitions and more..."
            aria-label="Search"
            role="combobox"
            aria-expanded="true"
            aria-controls="us-list"
            aria-activedescendant={flat[sel] ? `us-${sel}` : undefined}
            spellCheck={false}
          />
          <kbd onClick={close}>Esc</kbd>
        </div>
        <div className="us-list" id="us-list" role="listbox" ref={listRef}>
          {!flat.length && <p className="us-empty">No results for “{q}”. Try “noise”, “captions”, “fade” or “export”.</p>}
          {groups.map(([cat, l]) => (
            <div key={cat} className="us-group">
              <div className="us-group__head">
                {cat}
                {cat === 'Recent' && (
                  <button type="button" onClick={() => (localStorage.removeItem(RECENT_KEY), setRecent([]))}>
                    Clear
                  </button>
                )}
              </div>
              {l.map((x) => {
                i++;
                const n = i;
                const lockEd = x.tier > T ? editionByTier(x.tier) : null;
                return (
                  <button
                    key={x.key}
                    id={`us-${n}`}
                    type="button"
                    role="option"
                    aria-selected={n === sel}
                    className={`us-item ${n === sel ? 'is-sel' : ''}`}
                    onMouseMove={() => n !== sel && setSel(n)}
                    onClick={() => run(x)}
                  >
                    <svg className="us-item__ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      {ICON[x.cat]}
                    </svg>
                    <span className="us-item__txt">
                      <b>{x.title}</b>
                      <span>{x.desc}</span>
                    </span>
                    {lockEd && <em className={`us-tag plan-tag--${lockEd.id}`}>{lockEd.short}</em>}
                    {(cat === 'Recent' || cat === 'Suggested') && <i className="us-cat">{x.cat}</i>}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
        <div className="us-foot">
          <span><kbd>↑</kbd><kbd>↓</kbd> move</span>
          <span><kbd>Enter</kbd> open</span>
          <span><kbd>Esc</kbd> close</span>
        </div>
      </div>
    </div>
  );
}
