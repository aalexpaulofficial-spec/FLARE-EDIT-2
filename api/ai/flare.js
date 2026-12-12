/**
 * POST /api/ai/flare   { action, … }   (signed-in users; generation needs PLUS, PRO or ULTRA credits — _lib/credits.js)
 *
 * FLARE VISION 1.0 (image generation) and FLARE MOTION 1.0 (video generation and
 * prompt-based video editing). Both run on open-licence base models on rented GPUs:
 *
 *   FLARE VISION 1.0  → FLUX.1 [schnell] (Black Forest Labs, Apache-2.0)
 *   FLARE MOTION 1.0  → Wan 2.1 text-to-video and Wan 2.1 VACE (Alibaba, Apache-2.0)
 *
 * They are NOT fine-tuned yet; the editor says so. Inference goes through the fal.ai
 * queue API with the server-side key FAL_KEY (never sent to browsers). Without the key
 * every action answers { configured: false } and the editor keeps generation switched off.
 * Endpoints can be swapped (e.g. for a fine-tuned LoRA endpoint) with the FLARE_*_ENDPOINT
 * environment variables, without a code change.
 *
 * Actions:
 *   config                                  → which models are live
 *   tools                                   → { tier, tools, generation, credits } the AI tools this account's plan unlocks
 *   upload  { name, type, size }            → { uploadUrl, fileUrl } (browser PUTs the file there)
 *   submit  { model, mode, prompt, settings, videoUrl?, refUrls? } → { job }
 *   status  { job }                         → { status: queued|running|done|failed, … }
 */
import { preflight, handle, json, readJson, HttpError } from '../_lib/http.js';
import { requireUser, getProfile, effectiveTier } from '../_lib/supabase.js';
import { creditStatus, costOf, spendCredits, refundCredits } from '../_lib/credits.js';

const QUEUE = 'https://queue.fal.run/';
const STORAGE = 'https://rest.alpha.fal.ai/storage/upload/initiate?storage_type=fal-cdn-v3';
const key = () => process.env.FAL_KEY || '';

export const MODELS = {
  vision: {
    name: 'FLARE VISION 1.0',
    base: 'FLUX.1 [schnell]',
    licence: 'Apache-2.0',
    endpoint: () => process.env.FLARE_VISION_ENDPOINT || 'fal-ai/flux/schnell',
  },
  motion: {
    name: 'FLARE MOTION 1.0',
    base: 'Wan 2.1 (T2V 14B · VACE)',
    licence: 'Apache-2.0',
    endpoint: () => process.env.FLARE_MOTION_ENDPOINT || 'fal-ai/wan-t2v',
    editEndpoint: () => process.env.FLARE_MOTION_EDIT_ENDPOINT || 'fal-ai/wan-vace',
  },
};

/** Plan needed for each on-device AI tool (same table as src/editor/ai/tiers.js). */
export const AI_TOOL_TIER = {
  enhance: 1, captions: 1, scenes: 1,
  reframe: 2, grade: 2, background: 2,
  mosaic: 3, relight: 3, portrait: 3,
  erase: 4,
  watermark: 3, // Video Watermark Remover (PRO and ULTRA only; runs on the device; per-plan limits in the editor)
};

const IMAGE_SIZE = { '16:9': 'landscape_16_9', '9:16': 'portrait_16_9', '1:1': 'square_hd', '4:5': 'portrait_4_3' };
const VIDEO_TYPES = /^video\/(mp4|webm|quicktime)$/;
const IMAGE_TYPES = /^image\/(jpeg|png|webp)$/;
const MAX_UPLOAD = 200 * 1024 * 1024;
const NEGATIVE = 'blurry, low quality, distorted, deformed, cartoon, watermark, text, logo, jpeg artifacts, flicker';

/** Only files we issued through `upload` (fal CDN) may be sent to the models. */
const ownCdn = (u) => {
  try {
    const url = new URL(u);
    return url.protocol === 'https:' && /(^|\.)fal\.media$/.test(url.hostname);
  } catch {
    return false;
  }
};
const pick = (v, list, d) => (list.includes(v) ? v : d);

async function fal(url, init = {}) {
  const r = await fetch(url, { ...init, headers: { Authorization: `Key ${key()}`, 'Content-Type': 'application/json', ...(init.headers || {}) } });
  const text = await r.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { detail: text.slice(0, 200) };
  }
  return { ok: r.ok, status: r.status, data };
}
const falError = (data) => {
  const d = data?.detail;
  if (Array.isArray(d)) return d.map((x) => x.msg || x.message).filter(Boolean).join('; ') || 'The model rejected the request.';
  return (typeof d === 'string' && d) || data?.error || 'The model service returned an error.';
};

function buildInput(model, mode, prompt, s, body) {
  const aspect = pick(s.aspect, ['16:9', '9:16', '1:1', '4:5'], '16:9');
  if (model === 'vision') {
    return {
      endpoint: MODELS.vision.endpoint(),
      input: {
        prompt,
        image_size: IMAGE_SIZE[aspect],
        num_images: Math.max(1, Math.min(4, Number(s.count) || 1)),
        num_inference_steps: 4,
        enable_safety_checker: true,
        ...(Number.isInteger(s.seed) ? { seed: s.seed } : {}),
      },
    };
  }
  const resolution = pick(s.resolution, ['480p', '720p'], '720p');
  const videoAspect = aspect === '4:5' ? '9:16' : aspect;
  if (mode === 'edit') {
    if (!ownCdn(body.videoUrl)) throw new HttpError(400, 'Upload the video you want to edit first.');
    const refs = (Array.isArray(body.refUrls) ? body.refUrls : []).filter(ownCdn).slice(0, 4);
    return {
      endpoint: MODELS.motion.editEndpoint(),
      input: {
        prompt,
        negative_prompt: NEGATIVE,
        video_url: body.videoUrl,
        ...(refs.length ? { ref_image_urls: refs } : {}),
        resolution,
        aspect_ratio: videoAspect,
        enable_safety_checker: true,
      },
    };
  }
  return {
    endpoint: MODELS.motion.endpoint(),
    input: { prompt, negative_prompt: NEGATIVE, resolution, aspect_ratio: videoAspect, enable_safety_checker: true },
  };
}

/** Normalise a finished fal result into [{ kind, url, width?, height?, contentType? }]. */
function outputsOf(data) {
  const out = [];
  for (const im of data?.images || []) out.push({ kind: 'image', url: im.url, width: im.width, height: im.height, contentType: im.content_type });
  if (data?.image?.url) out.push({ kind: 'image', url: data.image.url, width: data.image.width, height: data.image.height });
  if (data?.video?.url) out.push({ kind: 'video', url: data.video.url, contentType: data.video.content_type });
  return out.filter((o) => typeof o.url === 'string' && o.url.startsWith('https://'));
}

const queueUrl = (u) => typeof u === 'string' && u.startsWith(QUEUE);

export const POST = handle(async (request) => {
  const body = await readJson(request);
  const action = String(body.action || '');
  const configured = !!key();
  const info = Object.fromEntries(Object.entries(MODELS).map(([id, m]) => [id, { name: m.name, base: m.base, licence: m.licence, finetuned: false }]));
  if (action === 'config') return json({ configured, provider: 'fal.ai', models: info });

  const user = await requireUser(request);
  const profile = await getProfile(user.id);
  const tier = await effectiveTier(profile);
  const credits = await creditStatus(user, profile);
  // Which AI tools the editor may unlock — decided here from the account's subscription.
  if (action === 'tools') {
    const tools = Object.keys(AI_TOOL_TIER).filter((id) => tier >= AI_TOOL_TIER[id]);
    return json({ tier, tools, generation: credits.tier >= 2, credits });
  }
  if (credits.tier < 2) throw new HttpError(403, 'FLARE VISION and FLARE MOTION need a paid PLUS, PRO or ULTRA plan (AI credits run during the paid months).');
  if (!configured) return json({ configured: false, error: 'FLARE AI generation is not switched on yet on this server.' }, 503);

  if (action === 'upload') {
    const type = String(body.type || '');
    const size = Number(body.size) || 0;
    if (!VIDEO_TYPES.test(type) && !IMAGE_TYPES.test(type)) throw new HttpError(400, 'Upload an MP4, WebM or MOV video (or a JPEG/PNG/WebP frame).');
    if (size <= 0 || size > MAX_UPLOAD) throw new HttpError(400, 'Files must be under 200 MB.');
    const name = String(body.name || 'upload').replace(/[^\w.\- ]+/g, '_').slice(0, 80);
    const r = await fal(STORAGE, { method: 'POST', body: JSON.stringify({ content_type: type, file_name: name }) });
    if (!r.ok || !r.data?.upload_url) throw new HttpError(502, `Upload could not start: ${falError(r.data)}`);
    return json({ uploadUrl: r.data.upload_url, fileUrl: r.data.file_url });
  }

  if (action === 'submit') {
    const model = pick(body.model, ['vision', 'motion'], null);
    if (!model) throw new HttpError(400, 'Unknown model.');
    const prompt = String(body.prompt || '').trim();
    if (prompt.length < 3) throw new HttpError(400, 'Describe what you want to create.');
    if (prompt.length > 1500) throw new HttpError(400, 'Keep the prompt under 1,500 characters.');
    const mode = model === 'motion' && body.mode === 'edit' ? 'edit' : 'generate';
    const settings = { ...(body.settings || {}) };
    const acc = credits.access;
    if (!acc[model]) throw new HttpError(403, 'Your plan doesn’t include this model.');
    if (model === 'motion') {
      if (mode === 'edit' && !acc.edit) throw new HttpError(403, 'Prompt-based video editing is part of FLARE EDIT ULTRA.');
      if (!acc.res.includes(settings.resolution)) settings.resolution = acc.res[acc.res.length - 1]; // highest the plan allows
    }
    const { endpoint, input } = buildInput(model, mode, prompt, settings, body);
    const cost = costOf(model, settings);
    let remaining;
    try {
      remaining = await spendCredits(user.id, cost, credits);
    } catch (e) {
      throw new HttpError(402, e.message);
    }
    const r = await fal(QUEUE + endpoint, { method: 'POST', body: JSON.stringify(input) }).catch((e) => ({ ok: false, data: { error: e.message } }));
    if (!r.ok || !r.data?.request_id) {
      await refundCredits(user.id, cost, credits);
      throw new HttpError(502, falError(r.data));
    }
    return json({
      job: { model, mode, id: r.data.request_id, statusUrl: r.data.status_url, responseUrl: r.data.response_url },
      model: info[model],
      credits: { cost, remaining, limit: credits.limit, unlimited: credits.unlimited },
    });
  }

  if (action === 'status') {
    const job = body.job || {};
    if (!queueUrl(job.statusUrl) || !queueUrl(job.responseUrl)) throw new HttpError(400, 'Unknown job.');
    const s = await fal(`${job.statusUrl}${job.statusUrl.includes('?') ? '&' : '?'}logs=1`, { method: 'GET' });
    if (!s.ok) return json({ status: 'failed', error: falError(s.data) });
    const st = s.data?.status;
    if (st === 'IN_QUEUE') return json({ status: 'queued', position: s.data.queue_position ?? null });
    if (st === 'IN_PROGRESS') {
      const logs = (s.data.logs || []).map((l) => l.message).filter(Boolean);
      return json({ status: 'running', log: logs[logs.length - 1] || null });
    }
    if (st !== 'COMPLETED') return json({ status: 'failed', error: `Unexpected job state: ${st || 'unknown'}` });
    const res = await fal(job.responseUrl, { method: 'GET' });
    if (!res.ok) return json({ status: 'failed', error: falError(res.data) });
    if (res.data?.has_nsfw_concepts?.some?.(Boolean)) return json({ status: 'failed', error: 'The safety filter blocked this result. Try a different prompt.' });
    const outputs = outputsOf(res.data);
    if (!outputs.length) return json({ status: 'failed', error: 'The model finished without returning a file.' });
    return json({ status: 'done', outputs, seed: res.data?.seed ?? null });
  }

  throw new HttpError(400, 'Unknown action.');
});

// CORS preflight from the FLARE EDIT Windows app.
export const OPTIONS = preflight;
