/*
 * FLARE VISION 1.0 (images) and FLARE MOTION 1.0 (video generation + prompt-based
 * video editing) — client side. All generation happens on the server (/api/ai/flare);
 * this module uploads inputs, submits the job, follows its real queue state and imports
 * the finished file into Project media. Nothing here fakes progress: stages come from
 * the upload's byte count and the inference queue's own status.
 */
import { getUI, setUI, uid } from '../store.js';
import { importFiles } from '../engine/media.js';

export const MODEL_INFO = {
  vision: { name: 'FLARE VISION 1.0', short: 'Image AI', task: 'Image generation' },
  motion: { name: 'FLARE MOTION 1.0', short: 'Video AI', task: 'Video generation & prompt editing' },
};
/**
 * Generation is shown as COMING SOON until each model is genuinely ready and tested.
 * Flip a flag to true only after that — the full generate / edit workflow is already wired.
 */
export const FLARE_LIVE = { vision: false, motion: false };

const call = async (body) => (await import('../../lib/account.js')).api('/ai/flare', body);

let configP = null;
/** { state: 'ready' | 'off' | 'unreachable', message? } — cached for the session. */
export function flareConfig(force = false) {
  if (!configP || force) {
    configP = call({ action: 'config' })
      .then((c) => (c.configured ? { state: 'ready' } : { state: 'off', message: 'Generation is not switched on yet: the server has no inference key configured.' }))
      .catch((e) => {
        configP = null;
        return { state: 'unreachable', message: e.message || 'The FLARE AI service could not be reached.' };
      });
  }
  return configP;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const abortErr = () => Object.assign(new Error('Cancelled'), { name: 'AbortError' });

/** PUT a file to the signed upload URL, reporting real byte progress. */
function put(url, file, onPct, signal) {
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open('PUT', url);
    x.setRequestHeader('Content-Type', file.type);
    x.upload.onprogress = (e) => e.lengthComputable && onPct(e.loaded / e.total);
    x.onload = () => (x.status < 300 ? resolve() : reject(new Error(`Upload failed (${x.status})`)));
    x.onerror = () => reject(new Error('Upload failed — check your connection.'));
    signal?.addEventListener('abort', () => (x.abort(), reject(abortErr())));
    x.send(file);
  });
}

async function upload(file, onPct, signal) {
  const { uploadUrl, fileUrl } = await call({ action: 'upload', name: file.name, type: file.type, size: file.size });
  await put(uploadUrl, file, onPct, signal);
  return fileUrl;
}

/** A few evenly spaced frames of a reference video, as JPEG files (VACE takes reference images). */
export async function referenceFrames(file, count = 3) {
  const url = URL.createObjectURL(file);
  try {
    const v = document.createElement('video');
    v.muted = true;
    v.preload = 'auto';
    v.src = url;
    await new Promise((res, rej) => ((v.onloadeddata = res), (v.onerror = () => rej(new Error('That reference video could not be read.')))));
    const c = document.createElement('canvas');
    const scale = Math.min(1, 1280 / v.videoWidth);
    c.width = Math.round(v.videoWidth * scale);
    c.height = Math.round(v.videoHeight * scale);
    const out = [];
    for (let i = 0; i < count; i++) {
      v.currentTime = v.duration * ((i + 0.5) / count);
      await new Promise((r) => (v.onseeked = r));
      c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
      const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.92));
      out.push(new File([blob], `reference-${i + 1}.jpg`, { type: 'image/jpeg' }));
    }
    return out;
  } finally {
    URL.revokeObjectURL(url);
  }
}

const update = (id, patch) => setUI({ aiResults: (getUI().aiResults || []).map((r) => (r.id === id ? { ...r, ...patch } : r)) });

/**
 * Run a FLARE VISION / FLARE MOTION job end to end.
 * @param {{model:'vision'|'motion', mode?:'generate'|'edit', prompt:string, settings:object, source?:File, reference?:File}} req
 * @param {(p:{stage:string, label:string, pct?:number, position?:number, log?:string}) => void} onProgress
 */
export async function runFlare(req, onProgress, signal) {
  const { model, mode = 'generate', prompt, settings = {}, source, reference } = req;
  const t0 = Date.now();
  const check = () => {
    if (signal?.aborted) throw abortErr();
  };
  let videoUrl;
  let refUrls = [];
  if (model === 'motion' && mode === 'edit') {
    if (!source) throw new Error('Choose the video you want to edit.');
    onProgress({ stage: 'upload', label: 'Uploading your video', pct: 0 });
    videoUrl = await upload(source, (p) => onProgress({ stage: 'upload', label: 'Uploading your video', pct: p }), signal);
    if (reference) {
      onProgress({ stage: 'upload', label: 'Reading the reference video' });
      const frames = await referenceFrames(reference);
      for (let i = 0; i < frames.length; i++) {
        check();
        refUrls.push(await upload(frames[i], (p) => onProgress({ stage: 'upload', label: `Uploading reference frame ${i + 1} of ${frames.length}`, pct: p }), signal));
      }
    }
  }
  check();
  onProgress({ stage: 'submit', label: 'Sending to ' + MODEL_INFO[model].name });
  const { job, credits } = await call({ action: 'submit', model, mode, prompt, settings, videoUrl, refUrls });
  if (credits && !credits.unlimited) setUI({ aiCredits: { ...(getUI().aiCredits || {}), remaining: credits.remaining, limit: credits.limit } });

  let outputs = null;
  for (;;) {
    check();
    const s = await call({ action: 'status', job });
    if (s.status === 'queued') onProgress({ stage: 'queued', label: s.position != null ? `Waiting for a GPU — position ${s.position + 1} in queue` : 'Waiting for a GPU' });
    else if (s.status === 'running') onProgress({ stage: 'running', label: `${MODEL_INFO[model].name} is generating`, log: s.log });
    else if (s.status === 'failed') throw new Error(s.error || 'Generation failed.');
    else if (s.status === 'done') {
      outputs = s.outputs;
      break;
    }
    await sleep(model === 'vision' ? 1000 : 2500);
  }

  const files = [];
  for (let i = 0; i < outputs.length; i++) {
    check();
    onProgress({ stage: 'download', label: outputs.length > 1 ? `Downloading result ${i + 1} of ${outputs.length}` : 'Downloading the result' });
    const o = outputs[i];
    const blob = await (await fetch(o.url, { signal })).blob();
    const ext = o.kind === 'video' ? 'mp4' : blob.type.includes('png') ? 'png' : blob.type.includes('webp') ? 'webp' : 'jpg';
    const short = prompt.replace(/[^\w ]+/g, '').trim().split(/\s+/).slice(0, 4).join(' ') || 'Result';
    files.push(new File([blob], `${model === 'vision' ? 'VISION' : 'MOTION'} · ${short}${outputs.length > 1 ? ` ${i + 1}` : ''}.${ext}`, { type: blob.type || (o.kind === 'video' ? 'video/mp4' : 'image/jpeg') }));
  }
  onProgress({ stage: 'import', label: 'Adding to Project media' });
  const media = await importFiles(files, { quiet: true });
  const secs = Math.round((Date.now() - t0) / 1000);
  const results = media.map((m) => ({ id: uid('air'), model, mode, prompt, mediaId: m.id, kind: m.type, thumb: m.thumb, duration: m.duration, width: m.width, height: m.height, secs, createdAt: Date.now() }));
  setUI({ aiResults: [...results, ...(getUI().aiResults || [])] });
  return results;
}

export const removeResult = (id) => setUI({ aiResults: (getUI().aiResults || []).filter((r) => r.id !== id) });
export { update as updateResult };
