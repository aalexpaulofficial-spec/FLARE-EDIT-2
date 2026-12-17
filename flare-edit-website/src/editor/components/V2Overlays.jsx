import { useEffect, useRef, useState } from 'react';
import { useUI, setUI } from '../store.js';
import { stopRecording, pauseRecording } from '../v2/recorder.js';

const fmt = (ms) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

function RecBar() {
  const rec = useUI((u) => u.v2rec);
  const [, tick] = useState(0);
  useEffect(() => {
    if (rec?.state !== 'rec') return;
    const id = setInterval(() => tick((n) => n + 1), 500);
    return () => clearInterval(id);
  }, [rec?.state]);
  if (!rec) return null;
  if (rec.state === 'countdown')
    return (
      <div className="v2-count" role="status" aria-live="assertive">
        <span>{rec.n}</span>
        <small>Recording starts…</small>
      </div>
    );
  return (
    <div className={`v2-recbar is-${rec.state}`} role="status">
      <i className="v2-recbar__dot" aria-hidden="true" />
      <b>{rec.state === 'saving' ? 'Saving…' : rec.state === 'paused' ? 'Paused' : fmt(Date.now() - rec.startedAt)}</b>
      {rec.state !== 'saving' && (
        <>
          <button type="button" onClick={pauseRecording}>
            {rec.state === 'paused' ? 'Resume' : 'Pause'}
          </button>
          <button type="button" className="v2-recbar__stop" onClick={stopRecording}>
            Stop
          </button>
        </>
      )}
    </div>
  );
}

const SCRIPT_KEY = 'fe-teleprompter-v1';
function Teleprompter() {
  const on = useUI((u) => !!u.v2prompter);
  const [cfg, setCfg] = useState(() => {
    try {
      return { text: '', speed: 30, size: 34, mirror: false, ...JSON.parse(localStorage.getItem(SCRIPT_KEY) || '{}') };
    } catch {
      return { text: '', speed: 30, size: 34, mirror: false };
    }
  });
  const [play, setPlay] = useState(false);
  const [edit, setEdit] = useState(!cfg.text);
  const box = useRef(null);
  const save = (patch) =>
    setCfg((c) => {
      const n = { ...c, ...patch };
      try {
        localStorage.setItem(SCRIPT_KEY, JSON.stringify(n));
      } catch {
        /* storage full: keep it for this session */
      }
      return n;
    });
  useEffect(() => {
    if (!play || edit) return;
    let raf;
    let last = performance.now();
    let acc = 0; // sub-pixel progress: scrollTop only stores whole pixels
    const step = (now) => {
      const el = box.current;
      if (el) {
        acc += ((now - last) / 1000) * cfg.speed;
        const whole = Math.floor(acc);
        if (whole) {
          el.scrollTop += whole;
          acc -= whole;
        }
        if (el.scrollTop + el.clientHeight >= el.scrollHeight - 1) setPlay(false);
      }
      last = now;
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [play, edit, cfg.speed]);
  if (!on) return null;
  return (
    <div className="v2-prompter" role="dialog" aria-label="Teleprompter">
      <header className="v2-prompter__bar">
        <b>Teleprompter</b>
        {!edit && (
          <button type="button" className="is-main" onClick={() => setPlay((p) => !p)}>
            {play ? 'Pause' : 'Play'}
          </button>
        )}
        {!edit && (
          <button
            type="button"
            onClick={() => {
              setPlay(false);
              if (box.current) box.current.scrollTop = 0;
            }}
          >
            Restart
          </button>
        )}
        <button type="button" onClick={() => (setPlay(false), setEdit((e) => !e))}>
          {edit ? 'Done' : 'Edit script'}
        </button>
        <button type="button" className="v2-prompter__x" aria-label="Close teleprompter" onClick={() => setUI({ v2prompter: false })}>
          ×
        </button>
      </header>
      {edit ? (
        <textarea className="v2-prompter__edit" autoFocus placeholder="Paste or type your script here…" value={cfg.text} onChange={(e) => save({ text: e.target.value })} />
      ) : (
        <div ref={box} className={`v2-prompter__text ${cfg.mirror ? 'is-mirror' : ''}`} style={{ fontSize: cfg.size }}>
          <div className="v2-prompter__pad" />
          {cfg.text || 'Click “Edit script” and paste what you want to say.'}
          <div className="v2-prompter__pad" />
        </div>
      )}
      <footer className="v2-prompter__foot">
        <label>
          Speed
          <input type="range" min={10} max={120} value={cfg.speed} onChange={(e) => save({ speed: +e.target.value })} />
        </label>
        <label>
          Size
          <input type="range" min={20} max={64} value={cfg.size} onChange={(e) => save({ size: +e.target.value })} />
        </label>
        <label className="v2-prompter__chk">
          <input type="checkbox" checked={cfg.mirror} onChange={(e) => save({ mirror: e.target.checked })} />
          Mirror
        </label>
      </footer>
    </div>
  );
}

/** V2 overlays that live above the whole editor: the recording bar and the teleprompter. */
export default function V2Overlays() {
  return (
    <>
      <RecBar />
      <Teleprompter />
    </>
  );
}
