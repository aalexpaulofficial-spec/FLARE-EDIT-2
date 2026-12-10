import { useEffect, useMemo, useRef, useState } from 'react';
import { useUI, setUI, useProject } from '../store.js';
import { tier, setVersion } from '../actions.js';
import { engine } from '../engine/engine.js';
import { useTime, usePlaying, formatTC } from '../timeStore.js';
import '../ai-editor.css';
import '../ai-editor-light.css';
import CaptionControls from './CaptionControls.jsx';
import StyleChooser from './StyleChooser.jsx';
import { AI_ENGINES, AI_CAPS, CAP_LABEL } from '../ai/shorts/tiers.js';
import { parsePrompt, PROMPT_IDEAS, REFINE_IDEAS } from '../ai/shorts/prompt.js';
import { STYLES, styleById } from '../ai/shorts/styles.js';
import { loadModel, rankStyles, modelStatus, onModelStatus } from '../ai/shorts/model.js';
import { useSession, setSource, setMusic, useExistingMedia, runEdit, restoreVersion, backToPrompt, resetSession, clearError, chooseStyle, MAX_LEN } from '../ai/shorts/session.js';

const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const tierBadge = (t) => AI_ENGINES[t]?.badge;

function Bolt({ size = 22, mono }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <defs>
        <linearGradient id="lz-bolt" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#5BE0FF" />
          <stop offset="0.5" stopColor="#FF7A1A" />
          <stop offset="1" stopColor="#FF5FC8" />
        </linearGradient>
      </defs>
      <path d="M13.5 2 4 13.5h6.2L9 22l10-12.2h-6.3L13.5 2z" fill={mono ? 'currentColor' : 'url(#lz-bolt)'} />
    </svg>
  );
}

function useModelStatus() {
  const [s, set] = useState(modelStatus());
  useEffect(() => onModelStatus(set), []);
  return s;
}

const STEPS = ['Upload', 'Prompt', 'Create', 'Export'];

/* ------------------------------------------------------------------ */
/* Live preview — mirrors the FLARE EDIT renderer                           */
/* ------------------------------------------------------------------ */
function Preview() {
  const ref = useRef(null);
  const t = useTime();
  const playing = usePlaying();
  const dur = useProject((p) => p.clips.reduce((m, c) => Math.max(m, c.start + (c.out - c.in) / (c.speed || 1)), 0));
  const aspect = useProject((p) => p.aspect);
  useEffect(() => {
    let raf;
    const loop = () => {
      const c = ref.current;
      const src = engine.offline ? engine.offline.canvas : engine.canvas;
      if (c && src && src.width) {
        if (c.width !== src.width || c.height !== src.height) {
          c.width = src.width;
          c.height = src.height;
        }
        c.getContext('2d').drawImage(src, 0, 0);
      }
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, []);
  const pct = dur ? (t / dur) * 100 : 0;
  return (
    <div className="lz-preview">
      <div className="lz-preview__stage">
        <canvas ref={ref} className="lz-preview__canvas" onClick={() => engine.toggle()} />
      </div>
      <div className="lz-preview__bar">
        <button className="lz-play" onClick={() => engine.toggle()} aria-label={playing ? 'Pause' : 'Play'}>
          {playing ? (
            <svg width="13" height="13" viewBox="0 0 12 12" aria-hidden="true">
              <rect x="2.5" y="1.5" width="2.6" height="9" rx="0.8" fill="currentColor" />
              <rect x="6.9" y="1.5" width="2.6" height="9" rx="0.8" fill="currentColor" />
            </svg>
          ) : (
            <svg width="13" height="13" viewBox="0 0 12 12" aria-hidden="true">
              <path d="M3 1.5v9L10 6 3 1.5z" fill="currentColor" />
            </svg>
          )}
        </button>
        <span className="lz-time">{formatTC(t)}</span>
        <input
          className="lz-scrub"
          type="range"
          min="0"
          max={dur || 1}
          step="0.01"
          value={t}
          style={{ '--pct': `${pct}%` }}
          onChange={(e) => {
            engine.pause();
            engine.seek(parseFloat(e.target.value));
          }}
          aria-label="Preview position"
        />
        <span className="lz-time lz-time--dim">{formatTC(dur)}</span>
        <span className="lz-pill">{aspect}</span>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Steps                                                               */
/* ------------------------------------------------------------------ */
function Upload({ T }) {
  const media = useProject((p) => p.media);
  const { error, working } = useSession();
  const [drag, setDrag] = useState(false);
  const usable = media.filter((m) => m.type === 'video' && m.duration <= MAX_LEN + 0.5);
  return (
    <div className="lz-upload">
      <h1 className="lz-hero">
        Edit with a <span>sentence.</span>
      </h1>
      <p className="lz-lede">Drop a clip up to one minute. Describe the edit. FLARE 1.0 cuts, styles and titles it — right on your device.</p>
      <label
        className={`lz-drop ${drag ? 'is-drag' : ''} ${working ? 'is-busy' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          setSource(e.dataTransfer.files[0]);
        }}
      >
        <input type="file" accept="video/*" hidden onChange={(e) => setSource(e.target.files[0])} />
        <span className="lz-drop__icon">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M12 16V4m0 0-4.5 4.5M12 4l4.5 4.5M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
        <strong>{working ? 'Reading your clip…' : 'Drop a video, or click to choose'}</strong>
        <span>MP4 · MOV · WebM — up to 60 seconds</span>
      </label>
      {error && (
        <p className="lz-err" onClick={clearError}>
          {error}
        </p>
      )}
      {usable.length > 0 && (
        <div className="lz-recent">
          <span className="lz-eyebrow">From this project</span>
          <div className="lz-recent__row">
            {usable.map((m) => (
              <button key={m.id} className="lz-recent__item" onClick={() => useExistingMedia(m)}>
                {m.thumb && <img src={m.thumb} alt="" />}
                <span>{m.name}</span>
                <em>{fmt(m.duration)}</em>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function SourceCard() {
  const { source, music } = useSession();
  const musicRef = useRef(null);
  return (
    <aside className="lz-source">
      <div className="lz-source__media">
        <video src={source.url} muted autoPlay loop playsInline />
        <span className="lz-pill lz-pill--float">{fmt(source.duration)}</span>
      </div>
      <div className="lz-source__meta">
        <strong>{source.name}</strong>
        <span>
          {source.width}×{source.height}
        </span>
      </div>
      <div className="lz-source__actions">
        <button className="lz-ghost" onClick={resetSession}>
          Replace clip
        </button>
        {music ? (
          <button className="lz-ghost is-on" onClick={() => setMusic(null)} title="Remove music">
            ♪ {music.name.length > 16 ? `${music.name.slice(0, 15)}…` : music.name} ×
          </button>
        ) : (
          <button className="lz-ghost" onClick={() => musicRef.current?.click()}>
            + Music
          </button>
        )}
        <input ref={musicRef} type="file" accept="audio/*" hidden onChange={(e) => setMusic(e.target.files[0])} />
      </div>
    </aside>
  );
}

function Understood({ understood, T }) {
  if (!understood?.length) return null;
  return (
    <div className="lz-chips">
      {understood.map((u, i) => {
        const need = AI_CAPS[u.cap] ?? 2;
        const ok = need <= T;
        return (
          <span key={i} className={`lz-chip ${ok ? '' : 'is-locked'} ${u.ai ? 'is-ai' : ''}`} title={ok ? (u.ai ? 'Understood by the FLARE 1.0 model' : 'Understood') : `Needs FLARE 1.0 ${tierBadge(need)}`}>
            {ok ? (u.ai ? '✦' : '✓') : '🔒'} {u.label}
            {!ok && <em>{tierBadge(need)}</em>}
          </span>
        );
      })}
    </div>
  );
}

function Compose({ T }) {
  const { error, versions, styleId } = useSession();
  const [prompt, setPrompt] = useState(versions[versions.length - 1]?.prompt || '');
  const ms = useModelStatus();
  const parsed = useMemo(() => parsePrompt(prompt), [prompt]);
  const ready = prompt.trim().length >= 3;
  // The editing-style picker is replaced by the 5 video effects; edits use the clean base look.
  const style = styleById('minimal');

  useEffect(() => {
    loadModel();
  }, []);
  const go = () => ready && runEdit(prompt.trim(), { styleId: style.id });
  return (
    <>
      <div className="lz-compose">
        <SourceCard />
        <section className="lz-ask">
          <span className="lz-eyebrow">Describe your edit</span>
          <div className="lz-field">
            <textarea
              id="lz-prompt"
              value={prompt}
              autoFocus
              maxLength={600}
              placeholder="A 20 second vertical promo for my coffee shop — warm, punchy, title “Fresh Brew”"
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) go();
              }}
            />
          </div>
          <Understood understood={parsed.understood} T={T} />
          {!ready && (
            <div className="lz-ideas">
              {PROMPT_IDEAS[T].map((p) => (
                <button key={p} onClick={() => setPrompt(p)}>
                  {p}
                </button>
              ))}
            </div>
          )}
        </section>
      </div>
      {error && <p className="lz-err lz-err--wide">{error}</p>}
      <div className="lz-cta lz-cta--wide">
        <div className="lz-cta__info">
          {ready ? (
            <>
              <b>Ready to edit</b>
              <span>FLARE 1.0 cuts, styles and titles your clip from your prompt</span>
            </>
          ) : (
            <span>Describe your edit to get started</span>
          )}
        </div>
        <button className="lz-primary" disabled={!ready} onClick={go}>
          <Bolt size={15} mono /> Create with FLARE 1.0
        </button>
      </div>
    </>
  );
}

function Processing() {
  const stages = useSession((s) => s.stages);
  const total = stages.length ? stages.reduce((a, s) => a + (s.progress || 0), 0) / stages.length : 0;
  const current = stages.find((s) => s.progress < 1) || stages[stages.length - 1];
  return (
    <div className="lz-processing">
      <div className="lz-orbit" style={{ '--p': total }}>
        <span className="lz-orbit__glow" />
        <Bolt size={40} />
      </div>
      <strong className="lz-processing__now">{current?.label || 'Preparing'}…</strong>
      <span className="lz-processing__pct">{Math.round(total * 100)}%</span>
      <ol className="lz-steps-list">
        {stages.map((s) => (
          <li key={s.id} className={s.progress >= 1 ? 'is-done' : s.progress > 0 ? 'is-active' : ''}>
            <i />
            {s.label}
          </li>
        ))}
      </ol>
    </div>
  );
}

function Result({ T }) {
  const { versions, current, working, error } = useSession();
  const v = versions[current];
  const [prompt, setPrompt] = useState('');
  const parsed = useMemo(() => parsePrompt(prompt, v?.intent), [prompt, v]);
  if (!v) return null;
  const plan = v.plan;
  const refine = (p = prompt) => {
    if (!p.trim()) return;
    runEdit(p.trim(), { refine: true });
    setPrompt('');
  };
  return (
    <div className="lz-result">
      <div className="lz-result__main">
        <Preview />
        <div className="lz-versions">
          {versions.map((x, i) => (
            <button key={x.at} className={i === current ? 'is-on' : ''} onClick={() => restoreVersion(i)} title={x.prompt}>
              <b>V{i + 1}</b>
              <span>{x.prompt}</span>
              <em>{fmt(x.plan.duration)}</em>
            </button>
          ))}
        </div>
      </div>
      <aside className="lz-panel">
        <div className="lz-panel__head">
          <span className="lz-eyebrow">Your edit</span>
          <h3>{plan.style?.name || 'FLARE 1.0 edit'}</h3>
          <span className="lz-panel__sub">
            {fmt(plan.duration)} · {plan.segments.length} shots · {plan.aspect}
          </span>
        </div>
        <ul className="lz-did">
          {plan.summary.map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ul>
        <Understood understood={v.understood.filter((u) => u.ai)} T={T} />
        {plan.locked.length > 0 && (
          <div className="lz-locked">
            {plan.locked.map((l) => (
              <button key={l.cap} onClick={() => setVersion(l.engine.edition)}>
                <span>{l.label}</span>
                <em>FLARE 1.0 {l.engine.badge} · switch free →</em>
              </button>
            ))}
          </div>
        )}
        <CaptionsBlock />
        <span className="lz-eyebrow lz-eyebrow--gap">Refine</span>
        <div className="lz-field lz-field--sm">
          <textarea
            value={prompt}
            placeholder="Make it faster and add captions…"
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                refine();
              }
            }}
          />
          <button className="lz-send" disabled={working || !prompt.trim()} onClick={() => refine()} aria-label="Apply refinement">
            <Bolt size={14} mono />
          </button>
        </div>
        <Understood understood={prompt ? parsed.understood : []} T={T} />
        <div className="lz-quick">
          {REFINE_IDEAS.map((p) => (
            <button key={p} disabled={working} onClick={() => refine(p)}>
              {p}
            </button>
          ))}
        </div>
        {error && <p className="lz-err">{error}</p>}
        <div className="lz-panel__actions">
          <button
            className="lz-primary"
            onClick={() => {
              engine.pause();
              setUI({ modal: { type: 'export' } });
            }}
          >
            Export video
          </button>
          <button
            className="lz-ghost"
            onClick={() => {
              engine.pause();
              setUI({ aiEditor: false });
            }}
          >
            Open in timeline
          </button>
          <button className="lz-link" onClick={backToPrompt}>
            New prompt or effects
          </button>
        </div>
      </aside>
    </div>
  );
}

function CaptionsBlock() {
  const has = useProject((p) => !!p.captions);
  const [open, setOpen] = useState(true);
  if (!has) return null;
  return (
    <div className="lz-captions">
      <button className="lz-eyebrow lz-eyebrow--gap lz-captions__head" onClick={() => setOpen((o) => !o)}>
        {open ? '▾' : '▸'} Captions
      </button>
      {open && <CaptionControls />}
    </div>
  );
}

/** FLARE 1.0 is exclusive to FLARE EDIT ULTRA — every other edition sees this lock. */
function Locked() {
  const version = useUI((u) => u.version);
  return (
    <div className="lz-upload lz-locked-f1">
      <span className="lz-locked-f1__lock" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <rect x="5" y="11" width="14" height="10" rx="2.5" />
          <path d="M8 11V8a4 4 0 0 1 8 0v3" />
        </svg>
      </span>
      <h1 className="lz-hero">
        FLARE <span>1.0</span>
      </h1>
      <p className="lz-lede">FLARE 1.0 is available exclusively in FLARE EDIT ULTRA (V4). Unlock ULTRA to edit with a prompt, styles, motion graphics and word-synced captions.</p>
      <button className="lz-primary lz-locked-f1__cta" onClick={() => setVersion('ultra')}>
        Unlock FLARE EDIT ULTRA — from $6.99 a month
      </button>
      <span className="lz-locked-f1__cur">Current edition: {String(version).toUpperCase()}</span>
    </div>
  );
}

/* ------------------------------------------------------------------ */
export default function AIEditor() {
  const open = useUI((u) => u.aiEditor);
  useUI((u) => u.version);
  const step = useSession((s) => s.step);
  const styleId = useSession((s) => s.styleId);
  const modal = useUI((u) => u.modal);
  const ms = useModelStatus();
  if (!open) return null;
  const T = tier();
  const stepIdx = modal?.type === 'export' ? 3 : step === 'upload' ? 0 : step === 'prompt' ? 1 : 2;
  const close = () => {
    engine.pause();
    setUI({ aiEditor: false });
  };
  return (
    <div className="lz" role="dialog" aria-label="FLARE 1.0">
      <div className="lz__aurora" />
      <header className="lz__head">
        <div className="lz__brand">
          <Bolt size={20} />
          <span className="lz__word">FLARE 1.0</span>
          {T >= 4 && <span className="lz__tier">{tierBadge(T)}</span>}
        </div>
        {T >= 4 && (
          <ol className="lz__progress" aria-label="Progress">
            {STEPS.map((s, i) => (
              <li key={s} className={`${i < stepIdx ? 'is-done' : ''} ${i === stepIdx ? 'is-on' : ''}`}>
                {s}
              </li>
            ))}
          </ol>
        )}
        <div className="lz__right">
          {T >= 4 && (
            <span className={`lz-model lz-model--${ms.state}`} title="Tiny on-device language model (MiniLM-L6, 23 MB) that reads your prompt">
              <i />
              {ms.state === 'loading' ? `Loading model ${Math.round((ms.progress || 0) * 100)}%` : ms.state === 'error' ? 'Rules mode' : 'On-device model'}
            </span>
          )}
          <button className="lz__close" onClick={close} title="Back to the editor (Esc)">
            Done
          </button>
        </div>
      </header>
      <main className="lz__body">
        {T < 4 ? <Locked /> : step === 'upload' ? <Upload T={T} /> : step === 'prompt' ? <Compose T={T} /> : step === 'processing' ? <Processing /> : <Result T={T} />}
      </main>
    </div>
  );
}

export function openAIEditor() {
  setUI({ aiEditor: true });
}
