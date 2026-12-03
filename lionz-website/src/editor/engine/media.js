import { uid, update, toast } from '../store.js';

/** Original File objects, kept outside the (cloned) project state. */
export const mediaFiles = new Map();

const once = (el, ev) => new Promise((res, rej) => {
  el.addEventListener(ev, res, { once: true });
  el.addEventListener('error', () => rej(new Error(`Could not read media (${ev})`)), { once: true });
});

async function videoInfo(url) {
  const v = document.createElement('video');
  v.preload = 'auto';
  v.muted = true;
  v.src = url;
  await once(v, 'loadedmetadata');
  let duration = v.duration;
  if (!Number.isFinite(duration)) {
    // MediaRecorder WebM files report Infinity until fully scanned.
    v.currentTime = 1e7;
    await once(v, 'seeked');
    duration = v.duration;
    v.currentTime = 0;
  }
  // A frame from inside the clip (intros are often black), like Filmora's library thumbnails.
  const at = Math.min(duration * 0.2, 12);
  v.currentTime = at;
  await once(v, 'seeked');
  const c = document.createElement('canvas');
  c.width = 320;
  c.height = Math.round((320 * v.videoHeight) / v.videoWidth) || 180;
  c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
  return { duration, width: v.videoWidth, height: v.videoHeight, thumb: c.toDataURL('image/jpeg', 0.7) };
}

async function imageInfo(url) {
  const img = new Image();
  img.src = url;
  await img.decode();
  const c = document.createElement('canvas');
  c.width = 320;
  c.height = Math.round((320 * img.naturalHeight) / img.naturalWidth);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return { duration: 5, width: img.naturalWidth, height: img.naturalHeight, thumb: c.toDataURL('image/jpeg', 0.7) };
}

let decodeCtx;
export async function decodeAudio(file) {
  decodeCtx ||= new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 1, 44100);
  const buf = await file.arrayBuffer();
  return decodeCtx.decodeAudioData(buf);
}

function waveformImage(audioBuffer, color = '#ffffff') {
  // A clean, filled waveform centred on the mid line (peak envelope per pixel column).
  const W = 1600;
  const H = 64;
  const data = audioBuffer.getChannelData(0);
  const step = Math.max(1, Math.floor(data.length / W));
  const peaks = new Float32Array(W);
  let top = 1e-6;
  for (let x = 0; x < W; x++) {
    let max = 0;
    for (let i = 0; i < step; i += 4) max = Math.max(max, Math.abs(data[x * step + i] || 0));
    peaks[x] = max;
    top = Math.max(top, max);
  }
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, H / 2);
  for (let x = 0; x < W; x++) ctx.lineTo(x, H / 2 - Math.max(1, (peaks[x] / top) * H * 0.46));
  for (let x = W - 1; x >= 0; x--) ctx.lineTo(x, H / 2 + Math.max(1, (peaks[x] / top) * H * 0.46));
  ctx.closePath();
  ctx.fill();
  return c.toDataURL('image/png');
}

/** Import user files into the project media bin. Returns the created media items. */
export async function importFiles(fileList, { quiet = false } = {}) {
  const files = [...fileList];
  const created = [];
  for (const file of files) {
    const type = file.type.startsWith('video') ? 'video' : file.type.startsWith('audio') ? 'audio' : file.type.startsWith('image') ? 'image' : null;
    if (!type) {
      toast('Unsupported file', `${file.name} isn’t a video, audio or image file.`, 'error');
      continue;
    }
    const url = URL.createObjectURL(file);
    try {
      let info;
      if (type === 'video') info = await videoInfo(url);
      else if (type === 'image') info = await imageInfo(url);
      else {
        const ab = await decodeAudio(file);
        info = { duration: ab.duration, waveform: waveformImage(ab) };
      }
      if (type === 'video') {
        try {
          const ab = await decodeAudio(file);
          info.waveform = waveformImage(ab);
          info.hasAudio = true;
        } catch {
          info.hasAudio = false;
        }
      }
      const item = { id: uid('media'), name: file.name, type, url, size: file.size, ...info };
      mediaFiles.set(item.id, file);
      created.push(item);
    } catch (e) {
      URL.revokeObjectURL(url);
      toast('Import failed', `${file.name}: ${e.message}`, 'error');
    }
  }
  if (created.length) {
    update((p) => {
      p.media.push(...created);
    });
    if (!quiet) toast(`Imported ${created.length} file${created.length > 1 ? 's' : ''}`, 'Drag media onto the timeline, or press + to append.');
  }
  return created;
}

/** Record a voice-over from the microphone; resolves with the imported media. */
export async function recordVoiceover() {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const rec = new MediaRecorder(stream);
  const chunks = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  rec.start();
  return {
    stop: () =>
      new Promise((resolve) => {
        rec.onstop = async () => {
          stream.getTracks().forEach((t) => t.stop());
          const blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
          const file = new File([blob], `Voiceover_${new Date().toLocaleTimeString().replace(/[: ]/g, '')}.webm`, { type: blob.type });
          resolve((await importFiles([file]))[0]);
        };
        rec.stop();
      }),
  };
}

/** Bring a bundled stock photo into the project (re-uses it if it's already in the media bin). */
export async function importStock(photo, getProject) {
  const video = photo.kind === 'video';
  const file = `${photo.name}.${video ? 'mp4' : 'jpg'}`;
  const have = getProject?.().media.find((m) => m.name === file);
  if (have) return have;
  const res = await fetch(photo.src);
  if (!res.ok) {
    toast(video ? 'Stock video unavailable' : 'Stock photo unavailable', `${photo.name} could not be loaded.`, 'error');
    return null;
  }
  const blob = await res.blob();
  const [item] = await importFiles([new File([blob], file, { type: blob.type || (video ? 'video/mp4' : 'image/jpeg') })]);
  return item || null;
}
