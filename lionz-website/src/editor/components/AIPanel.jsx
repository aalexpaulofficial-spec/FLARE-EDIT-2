import { useEffect, useRef, useState } from 'react';
import { useProject, useUI, setUI, toast } from '../store.js';
import { tier, setVersion, selectedClip } from '../actions.js';
import { autoCaptions, setBackground, smartReframe, sceneDetect, autoEnhance } from '../ai/runtime.js';
import { generateScene, addSceneToTimeline, removeScene, gradeFromPrompt } from '../ai/scene.js';
import { drawGenerated } from '../engine/generators.js';
import { GEN_STYLES, GEN_PALETTES } from '../library.js';
import { DRAG_TYPE, dragState } from './Panels.jsx';
import Inspector from './Inspector.jsx';

/*
 * AI Tools — one sidebar (reference layout): the prompt card with its tabs
 * (Generate · Transcribe · Colorgrade), live progress, the generated results, the
 * clip AI tools as collapsible sections, and the selected clip's properties.
 */

const TABS = [
  ['generate', 'Generate'],
  ['transcribe', 'Transcribe'],
  ['grade', 'Colorgrade'],
];
const STEPS = ['Read your prompt', 'Built the scene recipe', 'Rendering preview frames', 'Added to your AI results'];
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const fmtSec = (s) => `00:${String(Math.round(s)).padStart(2, '0')}`;

const Wand = () => (
  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M2.5 13.5l7-7M9.5 4.5l2 2" />
    <path d="M11.5 1.8v2M10.5 2.8h2M13.8 5.2v1.6M13 6h1.6M5.5 2.2v1.4M4.8 2.9h1.4" />
  </svg>
);
const Check = () => (
  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 8.4l2.6 2.6L12 5.4" />
  </svg>
);

/** Animated preview of a generated scene (plays the real generator while hovered / playing). */
function ScenePreview({ r, playing }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!playing) return undefined;
    const c = ref.current;
    const ctx = c.getContext('2d');
    let raf = 0;
    const t0 = performance.now();
    const loop = (now) => {
      const t = ((now - t0) / 1000) % r.duration;
      drawGenerated(ctx, c.width, c.height, r.gen, t);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [playing, r]);
  return (
    <span className="aix-res__thumb" style={{ backgroundImage: `url(${r.thumb})` }}>
      {playing && <canvas ref={ref} width={320} height={180} />}
      <em>{fmtSec(r.duration)}</em>
    </span>
  );
}

function Results({ list }) {
  const [playing, setPlaying] = useState(null);
  if (!list.length) return null;
  return (
    <div className="aix-results">
      {list.map((r, i) => (
        <div
          key={r.id}
          className="aix-res"
          draggable
          onDragStart={(e) => {
            dragState.current = { type: 'aiscene', id: r.id };
            e.dataTransfer.setData(DRAG_TYPE, JSON.stringify({ type: 'aiscene', id: r.id }));
            e.dataTransfer.effectAllowed = 'copy';
          }}
          onMouseEnter={() => setPlaying(r.id)}
          onMouseLeave={() => setPlaying(null)}
          title="Hover to preview · drag onto the timeline or press + to add it at the playhead"
        >
          <div className="aix-res__text">
            <span className="aix-res__lab">Scene {list.length - i}</span>
            <p>{r.prompt}</p>
            <span className="aix-res__meta">
              {cap(r.recipe.style)} · {cap(r.recipe.palette)}
            </span>
          </div>
          <div className="aix-res__media">
            <ScenePreview r={r} playing={playing === r.id} />
            <div className="aix-res__acts">
              <button type="button" onClick={() => addSceneToTimeline(r)} title="Add to the timeline at the playhead" aria-label="Add to timeline">
                <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                  <path d="M8 3.5v9M3.5 8h9" />
                </svg>
              </button>
              <button type="button" onClick={() => removeScene(r.id)} title="Remove from results" aria-label="Remove from results">
                <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
                  <path d="M4.5 4.5l7 7M11.5 4.5l-7 7" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

/** Collapsible tool section (reference: lime switch / dot · condensed title · chevron). */
function Section({ title, on, onToggle, dot, children, defaultOpen = true }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className={`aix-sec ${open ? 'is-open' : ''}`}>
      <header className="aix-sec__head">
        {onToggle ? (
          <button type="button" role="switch" aria-checked={!!on} className={`aix-switch ${on ? 'is-on' : ''}`} onClick={onToggle} aria-label={`${title} on/off`} />
        ) : (
          <i className={`aix-dot ${dot ? 'is-on' : ''}`} aria-hidden="true" />
        )}
        <button type="button" className="aix-sec__title" onClick={() => setOpen(!open)} aria-expanded={open}>
          {title}
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 10l4-4 4 4" />
          </svg>
        </button>
      </header>
      {open && <div className="aix-sec__body">{children}</div>}
    </section>
  );
}

function Progress({ title, pct, sub, steps, at }) {
  return (
    <div className="aix-prog" role="status" aria-live="polite">
      <div className="aix-prog__top">
        <strong>{title}</strong>
        {pct != null && <b>{Math.round(pct * 100)}%</b>}
      </div>
      {sub && <p className="aix-prog__sub">{sub}</p>}
      {pct != null && (
        <div className="aix-prog__bar">
          <span style={{ width: `${pct * 100}%` }} />
        </div>
      )}
      {steps && (
        <ol className="aix-steps">
          {steps.map((s, i) => (
            <li key={s} className={i < at ? 'is-done' : i === at ? 'is-now' : ''}>
              <i>{i < at ? <Check /> : null}</i>
              {s}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

export default function AIPanel() {
  useProject();
  const version = useUI((u) => u.version);
  const busy = useUI((u) => u.busy);
  const selectedId = useUI((u) => u.selectedId);
  const results = useUI((u) => u.aiResults) || [];
  const tab = useUI((u) => u.aiTab) || 'generate';
  const aspect = useProject((p) => p.aspect);
  const [prompt, setPrompt] = useState('Fast motocross energy — warm sunset sky with glowing dust particles, 6s');
  const [gradePrompt, setGradePrompt] = useState('Color grade this video with a soft Japanese morning aesthetic: natural daylight, slightly warm highlights, pastel shadows and gentle contrast.');
  const [opts, setOpts] = useState({ duration: 'auto', style: 'auto', palette: 'auto' });
  const [gen, setGen] = useState(null); // { step, pct, recipe }
  const [gradeMsg, setGradeMsg] = useState('');
  const [bgColor, setBgColor] = useState('#00C853');
  const [menu, setMenu] = useState(false);
  const clip = selectedClip();
  const visual = clip && ['video', 'image'].includes(clip.kind);
  const locked = tier() < 4;
  const disabled = !!busy || !!gen;

  useEffect(() => setGradeMsg(''), [selectedId]);

  const runGenerate = async () => {
    if (locked) return setVersion('ultra');
    try {
      setGen({ step: 0, pct: 0 });
      const r = await generateScene(prompt, opts, (s) => setGen(s));
      toast('Scene generated', `${cap(r.recipe.style)} · ${cap(r.recipe.palette)} · ${r.duration}s — hover to preview, then add it to the timeline.`);
    } catch (e) {
      toast('Generation failed', e.message, 'error');
    } finally {
      setTimeout(() => setGen(null), 700);
    }
  };
  const runGrade = () => {
    if (!visual) return;
    const { looks, lut } = gradeFromPrompt(clip.id, gradePrompt);
    if (!looks.length && !lut) setGradeMsg('No look recognised — try words like warm, cool, pastel, vivid, moody, vintage, cinematic or teal and orange.');
    else setGradeMsg(`Applied: ${[...looks, lut && `${lut} LUT`].filter(Boolean).join(' · ')}. Fine-tune it below in Color.`);
  };

  const tabBody = {
    generate: (
      <div className="aix-box">
        <textarea className="aix-prompt" value={prompt} onChange={(e) => setPrompt(e.target.value)} rows={5} placeholder="Describe the scene you want — mood, colours, motion and length (e.g. 8s)." aria-label="Scene prompt" />
        <div className="aix-opts">
          <label>
            <span>Length</span>
            <select value={opts.duration} onChange={(e) => setOpts({ ...opts, duration: e.target.value })}>
              <option value="auto">Auto</option>
              {[4, 6, 8, 10, 15].map((d) => (
                <option key={d} value={d}>
                  {d}s
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>Style</span>
            <select value={opts.style} onChange={(e) => setOpts({ ...opts, style: e.target.value })}>
              <option value="auto">Auto</option>
              {GEN_STYLES.map((s) => (
                <option key={s} value={s}>
                  {cap(s)}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>Palette</span>
            <select value={opts.palette} onChange={(e) => setOpts({ ...opts, palette: e.target.value })}>
              <option value="auto">Auto</option>
              {Object.keys(GEN_PALETTES).map((s) => (
                <option key={s} value={s}>
                  {cap(s)}
                </option>
              ))}
            </select>
          </label>
        </div>
        <button className="aix-go" disabled={disabled || !prompt.trim()} onClick={runGenerate}>
          <Wand />
          {locked ? 'Unlock to generate' : 'Generate now'}
        </button>
      </div>
    ),
    transcribe: (
      <div className="aix-box">
        <div className="aix-info">
          {clip && (clip.kind === 'video' || clip.kind === 'audio') ? (
            <>
              <b>{(clip.name || clip.kind).replace(/\.[a-z0-9]{2,4}$/i, '')}</b>
              <span>Whisper listens to this clip on your device and places timed captions on the timeline.</span>
            </>
          ) : (
            <span>Select a video or audio clip with speech. Whisper transcribes it on your device and adds timed caption clips you can edit.</span>
          )}
        </div>
        <button className="aix-go" disabled={disabled || locked} onClick={() => autoCaptions(clip?.id)}>
          <Wand />
          Generate captions
        </button>
      </div>
    ),
    grade: (
      <div className="aix-box">
        <textarea className="aix-prompt" value={gradePrompt} onChange={(e) => setGradePrompt(e.target.value)} rows={5} placeholder="Describe the look — e.g. warm vintage film with soft contrast." aria-label="Colour grade prompt" />
        <button className="aix-go" disabled={disabled || !visual || locked || !gradePrompt.trim()} onClick={runGrade}>
          <Wand />
          {visual ? 'Apply grade' : 'Select a clip to grade'}
        </button>
        {gradeMsg && <p className="aix-msg">{gradeMsg}</p>}
      </div>
    ),
  };

  return (
    <div className="panel panel--ai aix">
      <section className="aix-card">
        <header className="aix-head">
          <h2>AI Tools</h2>
          <div className="aix-menuwrap">
            <button type="button" className="aix-burger" onClick={() => setMenu(!menu)} aria-label="AI tools menu" aria-expanded={menu}>
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
                <path d="M2.5 4h11M2.5 8h11M2.5 12h11" />
              </svg>
            </button>
            {menu && (
              <div className="aix-menu" role="menu" onMouseLeave={() => setMenu(false)}>
                {TABS.map(([id, label]) => (
                  <button key={id} role="menuitem" onClick={() => (setUI({ aiTab: id }), setMenu(false))}>
                    {label}
                  </button>
                ))}
                <button role="menuitem" disabled={!results.length} onClick={() => (setUI({ aiResults: [] }), setMenu(false))}>
                  Clear generated results
                </button>
              </div>
            )}
          </div>
        </header>
        <div className="aix-tabs" role="tablist">
          {TABS.map(([id, label]) => (
            <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'is-on' : ''} onClick={() => setUI({ aiTab: id })}>
              {label}
            </button>
          ))}
        </div>
        {locked && (
          <div className="aix-lock">
            <b>AI tools are part of FLARE EDIT ULTRA</b>
            <span>Scene generation, captions, colour grading, background removal and more — all on-device.</span>
            <button className="aix-go aix-go--sm" onClick={() => setVersion('ultra')}>
              Unlock FLARE EDIT ULTRA
            </button>
            <em>Current edition: {version.toUpperCase()}</em>
          </div>
        )}
        {tabBody[tab]}
      </section>

      {gen && (
        <Progress
          title="Creating your scene"
          pct={gen.pct}
          sub={gen.recipe ? `${cap(gen.recipe.style)} · ${cap(gen.recipe.palette)} palette · ${gen.recipe.duration}s${gen.frame ? ` — frame ${gen.frame} of ${gen.frames}` : ''}` : 'Reading your prompt…'}
          steps={STEPS}
          at={gen.step}
        />
      )}
      {busy && !gen && <Progress title={busy.label.replace(/…$/, '')} pct={busy.progress} sub="Running on your device — keep this tab open." />}

      {tab === 'generate' && <Results list={results} />}

      {!locked && (
        <div className="aix-tools">
          <Section
            title="Background removal"
            on={visual && !!clip.ai?.bg}
            onToggle={() => visual && !disabled && setBackground(clip.id, clip.ai?.bg ? null : 'remove')}
          >
            {visual ? (
              <>
                <div className="aix-seg">
                  {[
                    ['remove', 'Remove'],
                    ['blur', 'Blur'],
                    ['color', 'Color'],
                  ].map(([v, l]) => (
                    <button key={v} type="button" disabled={disabled} className={clip.ai?.bg === v ? 'is-on' : ''} onClick={() => setBackground(clip.id, v, v === 'color' ? bgColor : undefined)}>
                      {l}
                    </button>
                  ))}
                </div>
                {clip.ai?.bg === 'color' && (
                  <label className="aix-row">
                    Background
                    <input
                      type="color"
                      value={bgColor}
                      onChange={(e) => {
                        setBgColor(e.target.value);
                        setBackground(clip.id, 'color', e.target.value);
                      }}
                    />
                  </label>
                )}
              </>
            ) : (
              <p className="aix-note">Select a video or image clip.</p>
            )}
          </Section>
          <Section title="Smart reframe" dot>
            <div className="aix-seg">
              {['16:9', '9:16', '1:1', '4:5'].map((v) => (
                <button key={v} type="button" disabled={disabled} className={aspect === v ? 'is-on' : ''} onClick={() => smartReframe(v)}>
                  {v}
                </button>
              ))}
            </div>
            <p className="aix-note">Tracks the subject and re-centres every clip for the new shape.</p>
          </Section>
          <Section title="Scene detect" dot={clip?.kind === 'video'} defaultOpen={false}>
            <button className="aix-ghost" disabled={disabled || clip?.kind !== 'video'} onClick={() => sceneDetect(clip.id)}>
              Detect & split scenes
            </button>
            {clip?.kind !== 'video' && <p className="aix-note">Select a video clip.</p>}
          </Section>
          <Section title="Auto enhance" dot={visual} defaultOpen={false}>
            <button className="aix-ghost" disabled={disabled || !visual} onClick={() => autoEnhance(clip.id)}>
              Enhance selected clip
            </button>
            {!visual && <p className="aix-note">Select a video or image clip.</p>}
          </Section>
        </div>
      )}

      {clip && (
        <div className="aix-props">
          <div className="aix-props__head">
            <span>Clip properties</span>
            <b>{(clip.name || clip.kind).replace(/\.[a-z0-9]{2,4}$/i, '')}</b>
          </div>
          <Inspector />
        </div>
      )}
    </div>
  );
}
