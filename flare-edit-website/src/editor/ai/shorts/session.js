/*
 * AI Short Video Editor — workflow controller.
 * upload → prompt → analyse → plan → build timeline → preview → refine → export
 */
import { useSyncExternalStore } from 'react';
import { getProject, update, toast } from '../../store.js';
import { importFiles, mediaFiles } from '../../engine/media.js';
import { engine } from '../../engine/engine.js';
import { tier } from '../../actions.js';
import { analyseVideo, analyseMusic } from './analyze.js';
import { parsePrompt, DEFAULT_INTENT } from './prompt.js';
import { styleById, styleIntent, headlineFrom } from './styles.js';
import { semanticIntents } from './model.js';
import { scoreWords, pickKeywordMoments } from './keywords.js';
import { direct } from './director.js';
import { planEdit, applyPlan } from './planner.js';
import { AI_ENGINES } from './tiers.js';
import { planVfx, parseVfxPrompt } from './vfxplan.js';
import { uid, clipEnd } from '../../store.js';

export const MIN_LEN = 0;
export const MAX_LEN = 60;
const TOL = 0.5;

const initial = () => ({
  step: 'upload', // upload | prompt | processing | result
  source: null, // media item
  music: null, // media item
  error: null,
  stages: [],
  versions: [], // [{ prompt, intent, plan, project, made, at }]
  current: -1,
  working: false,
  styleId: null,
  vfx: [], // names of the viral effects the user picked
  vfxAuto: false, // the effects picker was removed — no effects are added automatically
});

let state = initial();
const listeners = new Set();
const set = (patch) => {
  state = { ...state, ...(typeof patch === 'function' ? patch(state) : patch) };
  listeners.forEach((l) => l());
};
export const getSession = () => state;
export const useSession = (sel = (s) => s) =>
  useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => sel(state),
  );

export const engineFor = (t = tier()) => AI_ENGINES[Math.max(2, Math.min(4, t))];

function nearestAspect(w, h) {
  if (!w || !h) return '16:9';
  const r = w / h;
  const opts = { '16:9': 16 / 9, '9:16': 9 / 16, '1:1': 1, '4:5': 0.8, '21:9': 21 / 9 };
  return Object.entries(opts).reduce((b, [k, v]) => (Math.abs(v - r) < Math.abs(opts[b] - r) ? k : b), '16:9');
}

/* ------------------------------------------------------------------ */
/* Upload                                                              */
/* ------------------------------------------------------------------ */
export async function setSource(file) {
  if (!file) return;
  if (!file.type.startsWith('video')) return set({ error: `“${file.name}” isn’t a video file. Upload an MP4, MOV or WebM.` });
  set({ error: null, working: true });
  try {
    const [media] = await importFiles([file]);
    if (!media) throw new Error('This video could not be read.');
    if (media.duration < MIN_LEN - TOL || media.duration > MAX_LEN + TOL) {
      const mm = `${Math.floor(media.duration / 60)}:${String(Math.round(media.duration % 60)).padStart(2, '0')}`;
      set({ error: `This video is ${mm} long. FLARE 1.0 accepts videos up to 1 minute — trim it first or pick a shorter clip.`, working: false });
      return;
    }
    set({ source: media, step: 'prompt', working: false, versions: [], current: -1 });
  } catch (e) {
    set({ error: e.message, working: false });
  }
}

export async function setMusic(file) {
  if (!file) return set({ music: null });
  if (!file.type.startsWith('audio')) return set({ error: 'Background music must be an audio file (MP3, WAV, M4A…).' });
  const [media] = await importFiles([file]);
  if (media) set({ music: media, error: null });
}

export function useExistingMedia(media) {
  if (media.duration < MIN_LEN - TOL || media.duration > MAX_LEN + TOL) {
    set({ error: `“${media.name}” is ${Math.round(media.duration)}s. FLARE 1.0 accepts videos up to 60 seconds.` });
    return;
  }
  set({ source: media, step: 'prompt', error: null, versions: [], current: -1 });
}

export function resetSession() {
  engine.pause();
  set(initial());
}

/* ------------------------------------------------------------------ */
/* Edit                                                                */
/* ------------------------------------------------------------------ */
const STAGES = (speech, music) => [
  { id: 'think', label: 'FLARE 1.0 is reading your prompt' },
  { id: 'shots', label: 'Finding shots, motion & light' },
  { id: 'audio', label: 'Listening for beats & silences' },
  ...(music ? [{ id: 'music', label: 'Finding the beat of your music' }] : []),
  ...(speech ? [{ id: 'speech', label: 'Transcribing speech' }] : []),
  { id: 'plan', label: 'Planning the edit' },
  { id: 'build', label: 'Cutting, styling & titling' },
];

function stage(id, progress) {
  set((s) => ({
    stages: s.stages.map((x, i, arr) => {
      const at = arr.findIndex((y) => y.id === id);
      if (i < at) return { ...x, progress: 1 };
      if (x.id === id) return { ...x, progress };
      return x;
    }),
  }));
}

/**
 * Run (or refine) an edit.
 * @param prompt  natural-language instruction
 * @param refine  true = adjust the current version instead of starting over
 */
export async function runEdit(prompt, { refine = false, styleId = null } = {}) {
  const s = state;
  if (!s.source || s.working) return;
  const T = tier();
  if (T < 4) {
    set({ error: 'FLARE 1.0 is available only in FLARE EDIT ULTRA.' });
    return;
  }
  const prev = refine && s.current >= 0 ? s.versions[s.current] : null;
  const style = styleById(styleId || prev?.styleId || state.styleId);
  if (style.tier > T) {
    set({ error: `${style.name} is part of FLARE 1.0 ${AI_ENGINES[style.tier].badge}. Switch edition (free) or pick another style.` });
    return;
  }
  engine.pause();
  // The style is the starting point; the prompt is applied on top of it.
  const base = prev?.intent || { ...DEFAULT_INTENT(), ...styleIntent(style, T) };
  let { intent, understood } = parsePrompt(prompt, base);
  if (!refine && !intent.title) {
    // Talking-head reel styles only get a headline when one is asked for in quotes.
    const h = headlineFrom(prompt, { quotedOnly: !!style.reel });
    if (h) {
      intent.title = h.sub ? `${h.head} | ${h.sub}` : h.head;
      understood.push({ cap: 'title', label: `Headline “${h.head}${h.sub ? ' · ' + h.sub : ''}”` });
    }
  }
  // Captions are part of every FLARE 1.0 tier; topic selection etc. stay ULTRA (gated in the planner).
  // Effects timed to a spoken word ("spotlight when I say 'watch'") need the transcript too.
  const vfxWords = parseVfxPrompt(prompt).some((m) => m.word) || (state.vfx.length > 0 || state.vfxAuto);
  const speechWanted = (it) => T >= 2 && it.captions !== false && !!(it.captions || it.keywords.length || it.trimSilence || it.mood === 'talk' || vfxWords);
  set({ step: 'processing', working: true, error: null, styleId: style.id, stages: STAGES(speechWanted(intent), !!s.music).map((x) => ({ ...x, progress: 0 })) });
  try {
    // 1 · the tiny language model reads the prompt (phrasings the rules don't know)
    stage('think', 0.2);
    const sem = await semanticIntents(prompt, new Set(understood.map((u) => u.cap))).catch(() => []);
    for (const x of sem) {
      intent = { ...intent, ...x.patch, effects: x.patch.effects ? [...new Set([...intent.effects, ...x.patch.effects])] : intent.effects };
      understood.push({ cap: x.cap, label: `${x.label} · “${x.clause}”`, ai: true });
    }
    stage('think', 1);
    const file = mediaFiles.get(s.source.id);
    if (!file) throw new Error('The original file is no longer available — upload it again.');
    // Pictures + sound first; only transcribe when there is actually speech-like audio.
    let analysis = await analyseVideo(s.source, file, { speech: false, onStage: (id, p) => stage(id, p) });
    const vv = analysis.audio?.voiced || [];
    const voicedRatio = vv.length ? vv.filter(Boolean).length / vv.length : 0;
    const speech = speechWanted(intent) && voicedRatio > 0.15;
    if (speech) {
      if (!state.stages.some((x) => x.id === 'speech')) set({ stages: STAGES(true, !!s.music).map((x) => ({ ...x, progress: ['think', 'shots', 'audio'].includes(x.id) ? 1 : 0 })) });
      analysis = await analyseVideo(s.source, file, { speech: true, onStage: (id, p) => stage(id, p) });
    }
    let music = null;
    if (s.music) {
      stage('music', 0.3);
      music = { media: s.music, analysis: await analyseMusic(s.music, mediaFiles.get(s.music.id)) };
      stage('music', 1);
    }
    stage('plan', 0.4);
    const plan = planEdit(analysis, intent, T, { music, style, sourceAspect: nearestAspect(s.source.width, s.source.height) });
    stage('plan', 1);
    // FLARE 1.0 reads the transcript: which words matter (caption emphasis, keyword graphics, punch-ins).
    if (analysis.transcript?.length && (style.reel || plan.captions === 'pending')) {
      const { scores, ranked, usedModel } = await scoreWords(analysis.transcript);
      plan.wordScores = scores;
      // Key words for the director's emphasis graphics (all five styles).
      {
        const total = plan.segments.reduce((a, x) => a + (x.out - x.in) / x.speed, 0);
        plan.accentWords = pickKeywordMoments(ranked, plan.segments, { max: Math.max(1, Math.round(total / 5)), gap: 2.4, minScore: 0.4 });
        if (plan.accentWords.length) plan.summary.push(`Key words ${usedModel ? 'picked by the on-device model' : 'detected'}: ${plan.accentWords.map((m) => m.word).join(', ')}`);
      }
      if (style.reel?.keywords || style.reel?.punchOnKeywords) {
        const total = plan.segments.reduce((a, x) => a + (x.out - x.in) / x.speed, 0);
        plan.keywordMoments = pickKeywordMoments(ranked, plan.segments, { max: Math.max(2, Math.round(total / 4)), gap: style.reel.keywords === 'pills' ? 0.9 : 2.2 });
        if (plan.keywordMoments.length) plan.summary.push(`Key words ${usedModel ? 'picked by the on-device model' : 'detected'}: ${plan.keywordMoments.map((m) => m.word).join(', ')}`);
      }
    } else if (style.reel?.keywords) plan.summary.push('No speech found, so keyword graphics were skipped');
    // FLARE 1.0 director: adapts the style to this footage (grade, cuts, palette, placement, accents).
    plan.direction = direct(analysis, plan, style, T, { keywords: plan.accentWords || [], mediaId: s.source.id });
    if (plan.direction) plan.summary.push(...plan.direction.notes);
    stage('build', 0.3);
    const rt = plan.tracking || style.reel?.cutout ? await import('../runtime.js') : null;
    if (plan.tracking) await rt.loadDetector().catch(() => {});
    if (style.reel?.cutout) {
      // MediaPipe selfie segmentation cuts the speaker out on every frame (preview and export).
      await rt.loadSegmenter().catch(() => {});
      plan.summary.push('Speaker cut out onto a studio gradient (AI segmentation)');
    }
    const made = applyPlan(plan, s.source, { analysis, music });
    // Viral video effects (claude-video-effects): picked by the user / prompt / on-device model, timed to the edit.
    {
      stage('build', 0.6);
      if (analysis.transcript?.length && !plan.accentWords?.length && !plan.keywordMoments?.length) {
        // key words to land effects on, picked by the on-device model
        const { ranked } = await scoreWords(analysis.transcript);
        plan.accentWords = pickKeywordMoments(ranked, plan.segments, { max: 6, gap: 2.4, minScore: 0.35 });
      }
      const { items, notes } = await planVfx({ prompt, picks: state.vfx, auto: state.vfxAuto, analysis, plan, media: s.source, total: plan.duration, title: intent.title?.split('|')[0]?.trim() });
      plan.summary.push(...notes);
      let placed = 0;
      update((d) => {
        const foot = d.clips.filter((c) => !c.parentId && ['video', 'image'].includes(c.kind)).sort((a, b) => a.start - b.start);
        for (const it of items) {
          // An effect window can cross the edit's cuts: it continues on each clip it covers, seamlessly.
          const end = it.start + it.dur;
          let any = false;
          for (const c of foot) {
            const a = Math.max(it.start, c.start);
            const b = Math.min(end, clipEnd(c));
            if (b - a < 0.05) continue;
            c.effects.push({ id: uid('fx'), type: `vfx:${it.name}`, amount: 1, start: +(a - c.start).toFixed(3), dur: +(b - a).toFixed(3), o: it.o, span: { off: +(a - it.start).toFixed(3), total: it.dur } });
            any = true;
          }
          if (any) placed++;
        }
      }, { history: false });
      if (items.length) plan.summary.push(`Effects: ${items.map((it) => `${it.name} ${it.start.toFixed(1)}–${(it.start + it.dur).toFixed(1)}s (${it.why})`).join(' · ')}`);
      made.vfx = placed;
      plan.vfx = items;
    }
    if (made.captions) plan.summary.push(`${made.captions} caption${made.captions > 1 ? 's' : ''} timed to your speech`);
    if (made.motion) plan.summary.push(`${style.name} motion: ${made.motion} animated graphic layer${made.motion > 1 ? 's' : ''} + kinetic typography`);
    stage('build', 1);
    const version = { prompt, intent, plan, understood, styleId: style.id, project: structuredClone(getProject()), made, at: Date.now(), refine };
    set((st) => {
      const versions = [...st.versions.slice(0, st.current + 1), version];
      return { versions, current: versions.length - 1, step: 'result', working: false };
    });
    engine.seek(0);
    setTimeout(() => engine.play(), 250);
  } catch (e) {
    console.error(e);
    set({ step: s.versions.length ? 'result' : 'prompt', working: false, error: e.message || 'The edit failed.' });
    toast('FLARE 1.0 edit failed', e.message || 'Please try again.', 'error');
  }
}

/** Jump back to an earlier AI version (the timeline is restored exactly). */
export function restoreVersion(i) {
  const v = state.versions[i];
  if (!v) return;
  engine.pause();
  update((d) => {
    for (const k of Object.keys(d)) delete d[k];
    Object.assign(d, structuredClone(v.project));
  });
  set({ current: i });
  engine.seek(0);
}

export const backToPrompt = () => set({ step: 'prompt', error: null });
export const chooseStyle = (styleId) => set({ styleId, error: null });
export const clearError = () => set({ error: null });
export const setVfxPicks = (vfx) => set({ vfx });
export const setVfxAuto = (vfxAuto) => set({ vfxAuto });
