/*
 * AI Translation: transcribes the speech in a clip (or in the whole timeline) and places
 * translated captions on the timeline. Everything runs on the user's device:
 *   · speech → text:  Whisper base (multilingual, Hugging Face hub, downloaded on first use)
 *   · text → text:    MarianMT (opus-mt) for English → a supported language (small download), otherwise NLLB-200
 *                     (larger, covers Indian and other languages). Whisper translates any language → English.
 * The captions are ordinary title clips, so they stay editable.
 */
import { getProject, setUI, update, toast, makeClip, clipEnd } from '../store.js';
import { mediaFiles } from '../engine/media.js';
import { titleTrackFor } from '../actions.js';
import { loadPipeline } from './hfEnv.js';
import { audio16k } from './runtime.js';

/** [label, Whisper language name, NLLB code, opus-mt suffix (English → X), or null]. */
export const LANGS = [
  ['English (US)', 'english', 'eng_Latn', null],
  ['Hindi', 'hindi', 'hin_Deva', 'hi'],
  ['Tamil', 'tamil', 'tam_Taml', null],
  ['Telugu', 'telugu', 'tel_Telu', null],
  ['Malayalam', 'malayalam', 'mal_Mlym', null],
  ['Kannada', 'kannada', 'kan_Knda', null],
  ['Bengali', 'bengali', 'ben_Beng', null],
  ['Marathi', 'marathi', 'mar_Deva', null],
  ['Urdu', 'urdu', 'urd_Arab', null],
  ['Spanish', 'spanish', 'spa_Latn', 'es'],
  ['French', 'french', 'fra_Latn', 'fr'],
  ['German', 'german', 'deu_Latn', 'de'],
  ['Italian', 'italian', 'ita_Latn', 'it'],
  ['Portuguese', 'portuguese', 'por_Latn', null],
  ['Russian', 'russian', 'rus_Cyrl', 'ru'],
  ['Arabic', 'arabic', 'arb_Arab', 'ar'],
  ['Chinese (Simplified)', 'chinese', 'zho_Hans', 'zh'],
  ['Japanese', 'japanese', 'jpn_Jpan', null],
  ['Korean', 'korean', 'kor_Hang', null],
  ['Indonesian', 'indonesian', 'ind_Latn', 'id'],
  ['Vietnamese', 'vietnamese', 'vie_Latn', 'vi'],
  ['Dutch', 'dutch', 'nld_Latn', 'nl'],
  ['Swedish', 'swedish', 'swe_Latn', 'sv'],
];
const byLabel = (l) => LANGS.find((x) => x[0] === l);
const busy = (label, progress = null) => setUI({ busy: label ? { label, progress } : null });

const device = () => ('gpu' in navigator ? 'webgpu' : 'wasm');
let whisper;
export async function loadWhisper(onProgress) {
  if (whisper) return whisper;
  whisper = await loadPipeline({ local: false }, async ({ pipeline }) => {
    const dev = device();
    try {
      return await pipeline('automatic-speech-recognition', 'Xenova/whisper-base', { progress_callback: onProgress, device: dev, dtype: dev === 'webgpu' ? 'fp32' : 'q8' });
    } catch {
      return pipeline('automatic-speech-recognition', 'Xenova/whisper-base', { progress_callback: onProgress, device: 'wasm', dtype: 'q8' });
    }
  });
  return whisper;
}
const translators = new Map();
async function loadTranslator(model, onProgress) {
  if (translators.has(model)) return translators.get(model);
  const tr = await loadPipeline({ local: false }, ({ pipeline }) => pipeline('translation', model, { progress_callback: onProgress, device: 'wasm', dtype: 'q8' }));
  translators.set(model, tr);
  return tr;
}

/** Clips whose speech we translate. scope: 'timeline' | 'selected'. */
function targetClips(scope, selectedId) {
  const p = getProject();
  const hasAudio = (c) => (c.kind === 'audio' || c.kind === 'video') && c.mediaId && p.media.find((m) => m.id === c.mediaId)?.hasAudio !== false;
  if (scope === 'selected') {
    const c = p.clips.find((x) => x.id === selectedId);
    return c && hasAudio(c) ? [c] : [];
  }
  return p.clips.filter(hasAudio).sort((a, b) => a.start - b.start);
}

/**
 * opts: { scope, selectedId, source (label or 'Auto detect'), target (label), mode: 'translate' | 'bilingual' }
 */
export async function aiTranslate(opts) {
  const clips = targetClips(opts.scope, opts.selectedId);
  if (!clips.length) return toast(opts.scope === 'selected' ? 'Select a clip with speech' : 'No clips with sound on the timeline', 'AI Translation listens to the audio of video and audio clips.');
  const src = opts.source === 'Auto detect' ? null : byLabel(opts.source);
  const tgt = byLabel(opts.target);
  if (!tgt) return toast('Choose a target language');
  if (src && src[0] === tgt[0] && opts.mode !== 'bilingual') opts = { ...opts, sameLang: true };
  const prog = (label) => (e) => {
    if (e.status === 'progress' && e.total) busy(label, e.loaded / e.total);
  };
  try {
    busy('Downloading the speech model (first run only)…', 0);
    const asr = await loadWhisper(prog('Downloading the speech model (first run only)…'));
    // How the text gets to the target language:
    //   target English → Whisper's own translate task; source English → opus-mt if available;
    //   otherwise transcribe in the source language and translate with NLLB-200.
    const toEnglishByWhisper = tgt[1] === 'english' && (!src || src[1] !== 'english');
    const needsMT = !opts.sameLang && tgt[1] !== 'english';
    if (needsMT && !src) return toast('Choose the spoken language', 'Auto detect works when translating to English. For other target languages, pick the source language.');
    let translate = null;
    if (needsMT) {
      const opus = src[1] === 'english' && tgt[3];
      const model = opus ? `Xenova/opus-mt-en-${tgt[3]}` : 'Xenova/nllb-200-distilled-600M';
      const label = opus ? 'Downloading the translation model (first run only)…' : 'Downloading the multilingual translation model (≈600 MB, first run only)…';
      busy(label, 0);
      const tr = await loadTranslator(model, prog(label));
      translate = async (text) => {
        const out = opus ? await tr(text) : await tr(text, { src_lang: src[2], tgt_lang: tgt[2] });
        return (Array.isArray(out) ? out[0] : out)?.translation_text?.trim() || text;
      };
    }
    let placed = 0;
    for (const [ci, clip] of clips.entries()) {
      const file = mediaFiles.get(clip.mediaId);
      if (!file) continue;
      busy(`Listening${clips.length > 1 ? ` (clip ${ci + 1} of ${clips.length})` : ''}…`);
      const audio = await audio16k(file, clip.in, Math.min(clip.out, clip.in + 600));
      const base = { chunk_length_s: 30, stride_length_s: 5, return_timestamps: true };
      const lang = src ? { language: src[1] } : {};
      const heard = await asr(audio, { ...base, ...lang, task: 'transcribe' });
      let chunks = (heard.chunks || []).filter((c) => c.text?.trim()).map((c) => ({ ts: c.timestamp, orig: c.text.trim(), text: c.text.trim() }));
      if (!chunks.length) continue;
      if (toEnglishByWhisper) {
        const en = await asr(audio, { ...base, ...lang, task: 'translate' });
        const enChunks = (en.chunks || []).filter((c) => c.text?.trim());
        // Align by time: give each original chunk the English text overlapping it most.
        chunks = chunks.map((c) => {
          const [s, e] = c.ts;
          const m = enChunks.find((x) => x.timestamp[0] < (e ?? s + 3) && (x.timestamp[1] ?? x.timestamp[0] + 3) > s);
          return { ...c, text: m ? m.text.trim() : c.text };
        });
      } else if (translate) {
        for (const [i, c] of chunks.entries()) {
          busy(`Translating to ${tgt[0]}…`, (i + 1) / chunks.length);
          c.text = await translate(c.orig);
        }
      }
      placed += placeCaptions(clip, chunks, opts.mode === 'bilingual');
    }
    if (!placed) return toast('No speech detected', 'Try clips with clear dialogue.');
    toast(`${placed} translated captions added`, `${src ? src[0] : 'Detected speech'} → ${tgt[0]}. They are title clips on a caption track; click one to edit it.`);
  } catch (e) {
    console.error(e);
    toast('Translation failed', e.message || 'The AI models could not run on this device.', 'error');
  } finally {
    busy(null);
  }
}

function placeCaptions(clip, chunks, bilingual) {
  let placed = 0;
  update((d) => {
    d.clips = d.clips.filter((c) => !(c.kind === 'text' && c.name === 'Translation' && c.start < clipEnd(clip) && clipEnd(c) > clip.start));
    const sp = clip.speed || 1;
    let track = null;
    chunks.forEach((ch, i) => {
      const [s, e] = ch.ts;
      const start = clip.start + s / sp;
      const next = chunks[i + 1]?.ts?.[0];
      const end = clip.start + (e ?? next ?? s + 2.5) / sp;
      const dur = Math.max(0.6, end - start);
      const fits = track && !d.clips.some((c) => c.trackId === track.id && start < clipEnd(c) - 1e-6 && start + dur > c.start + 1e-6);
      const tr = fits ? track : titleTrackFor(d, track?.id, start, dur).track;
      track ||= tr;
      placed++;
      d.clips.push(
        makeClip('text', {
          trackId: tr.id,
          name: 'Translation',
          start,
          out: dur,
          text: { content: bilingual && ch.orig !== ch.text ? `${ch.orig}\n${ch.text}` : ch.text, font: 'Inter', weight: 600, size: 44, color: '#ffffff', align: 'center', x: 0.5, y: 0.86, bg: 'rgba(5,6,26,0.62)', shadow: true, animation: 'none', letter: 0, italic: false },
        }),
      );
    });
  });
  return placed;
}
