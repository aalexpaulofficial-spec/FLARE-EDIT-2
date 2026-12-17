/**
 * FLARE EDIT V2 — Screen + Webcam Recorder (free on every plan, runs on device).
 *
 * Modes: 'screen' (a screen / window / tab), 'camera' (webcam), 'both' (screen with a round webcam
 * bubble in the corner). Microphone is optional. The finished recording is imported into the
 * Project Folder like any other file.
 *
 * Screen + webcam are composited on a canvas. A Worker drives the frame timer, because timers and
 * requestAnimationFrame in a page that is not in front (the user is recording another window) are slowed
 * down to once a second by the browser.
 */
import { setUI, getUI, toast } from '../store.js';
import { importFiles } from '../engine/media.js';

let session = null;

const pickMime = () =>
  ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'].find((m) => window.MediaRecorder?.isTypeSupported?.(m)) || '';

export const recorderSupported = () => !!(navigator.mediaDevices && window.MediaRecorder);
export const screenSupported = () => !!navigator.mediaDevices?.getDisplayMedia;

function ticker(fps, fn) {
  const src = `let id; onmessage = (e) => { clearInterval(id); if (e.data > 0) id = setInterval(() => postMessage(0), e.data); };`;
  const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
  const w = new Worker(url);
  w.onmessage = fn;
  w.postMessage(1000 / fps);
  return () => {
    w.postMessage(0);
    w.terminate();
    URL.revokeObjectURL(url);
  };
}

const playing = (stream) => {
  const v = document.createElement('video');
  v.muted = true;
  v.playsInline = true;
  v.srcObject = stream;
  return v.play().then(() => v);
};

/** Start a recording. opts = { mode: 'screen'|'camera'|'both', mic: boolean, countdown: seconds } */
export async function startRecording({ mode = 'screen', mic = true, countdown = 3 } = {}) {
  if (session) return;
  if (!recorderSupported()) return toast('Recording is not supported here', 'Use the latest Chrome, Edge or the FLARE EDIT desktop app.', 'error');
  const streams = [];
  const stopAll = () => streams.forEach((s) => s.getTracks().forEach((t) => t.stop()));
  try {
    let screen = null;
    let cam = null;
    if (mode !== 'camera') {
      if (!screenSupported()) throw new Error('Screen recording is not available in this browser.');
      screen = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30 }, audio: true });
      streams.push(screen);
    }
    if (mode !== 'screen') {
      cam = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      streams.push(cam);
    }
    let micStream = null;
    if (mic) {
      micStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }).catch(() => null);
      if (micStream) streams.push(micStream);
      else toast('Recording without microphone', 'Microphone access was not allowed.', 'info');
    }

    // Picture
    let video;
    let stopTicker = null;
    if (mode === 'both') {
      const sv = await playing(screen);
      const cv = await playing(cam);
      const st = screen.getVideoTracks()[0].getSettings();
      const W = Math.min(1920, st.width || sv.videoWidth || 1920);
      const H = Math.round((W * (st.height || sv.videoHeight || 1080)) / (st.width || sv.videoWidth || 1920) / 2) * 2;
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const g = c.getContext('2d');
      const draw = () => {
        g.drawImage(sv, 0, 0, W, H);
        const r = Math.round(H * 0.16);
        const x = W - r - Math.round(H * 0.05);
        const y = H - r - Math.round(H * 0.05);
        g.save();
        g.beginPath();
        g.arc(x, y, r, 0, Math.PI * 2);
        g.closePath();
        g.lineWidth = Math.max(4, r * 0.06);
        g.strokeStyle = '#ffffff';
        g.shadowColor = 'rgba(0,0,0,0.45)';
        g.shadowBlur = 18;
        g.stroke();
        g.clip();
        const cw = cv.videoWidth || 1280;
        const ch = cv.videoHeight || 720;
        const k = (2 * r) / Math.min(cw, ch);
        // mirrored, like a selfie camera
        g.translate(x, y);
        g.scale(-1, 1);
        g.drawImage(cv, (-cw * k) / 2, (-ch * k) / 2, cw * k, ch * k);
        g.restore();
      };
      draw();
      stopTicker = ticker(30, draw);
      video = c.captureStream(30).getVideoTracks()[0];
    } else {
      video = (screen || cam).getVideoTracks()[0];
    }

    // Sound: system / tab audio (if shared) + microphone, mixed.
    const audioIns = [screen, micStream].filter((s) => s && s.getAudioTracks().length);
    let audioTrack = null;
    let actx = null;
    if (audioIns.length === 1) audioTrack = audioIns[0].getAudioTracks()[0];
    else if (audioIns.length > 1) {
      actx = new AudioContext();
      const dest = actx.createMediaStreamDestination();
      audioIns.forEach((s) => actx.createMediaStreamSource(s).connect(dest));
      audioTrack = dest.stream.getAudioTracks()[0];
    }
    const out = new MediaStream([video, ...(audioTrack ? [audioTrack] : [])]);

    // Countdown
    for (let n = countdown; n > 0; n--) {
      setUI({ v2rec: { mode, state: 'countdown', n } });
      await new Promise((r) => setTimeout(r, 1000));
    }

    const mime = pickMime();
    const rec = new MediaRecorder(out, { ...(mime ? { mimeType: mime } : {}), videoBitsPerSecond: 8_000_000 });
    const chunks = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    session = { rec, chunks, stopAll, stopTicker, actx, mode, startedAt: Date.now(), paused: 0, pausedAt: 0 };
    // Stopping the share from the browser's own bar ends the recording too.
    (screen || cam).getVideoTracks()[0].addEventListener('ended', () => stopRecording());
    rec.start(1000);
    setUI({ v2rec: { mode, state: 'rec', startedAt: session.startedAt } });
  } catch (e) {
    stopAll();
    session = null;
    setUI({ v2rec: null });
    if (e?.name === 'NotAllowedError') toast('Recording cancelled', 'Permission to record was not given.', 'info');
    else toast('Could not start recording', e?.message || String(e), 'error');
  }
}

export function pauseRecording() {
  if (!session) return;
  const { rec } = session;
  if (rec.state === 'recording') {
    rec.pause();
    session.pausedAt = Date.now();
    setUI({ v2rec: { ...getUI().v2rec, state: 'paused' } });
  } else if (rec.state === 'paused') {
    rec.resume();
    session.paused += Date.now() - session.pausedAt;
    setUI({ v2rec: { ...getUI().v2rec, state: 'rec', startedAt: session.startedAt + session.paused } });
  }
}

export function stopRecording() {
  const s = session;
  if (!s) return;
  session = null;
  setUI({ v2rec: { mode: s.mode, state: 'saving' } });
  s.rec.onstop = async () => {
    s.stopTicker?.();
    s.stopAll();
    s.actx?.close().catch(() => {});
    try {
      const type = (s.rec.mimeType || 'video/webm').split(';')[0];
      const blob = new Blob(s.chunks, { type });
      const stamp = new Date().toISOString().slice(0, 19).replace(/[-:T]/g, '');
      const label = { screen: 'Screen', camera: 'Camera', both: 'Screen+Camera' }[s.mode];
      const file = new File([blob], `${label}_Recording_${stamp}.${type.includes('mp4') ? 'mp4' : 'webm'}`, { type });
      const [m] = await importFiles([file], { quiet: true });
      toast('Recording saved', m ? `${m.name} is in your Project Folder — drag it onto the timeline.` : 'Find it in your Project Folder.');
    } catch (e) {
      toast('Saving the recording failed', e?.message || String(e), 'error');
    } finally {
      setUI({ v2rec: null });
    }
  };
  if (s.rec.state !== 'inactive') s.rec.stop();
  else s.rec.onstop();
}

export const isRecording = () => !!session;
