import { useEffect, useRef, useState } from 'react';
import { COMING_SOON_AI } from '../v2/roadmap.js';
import { useProject, useUI, setUI, getProject, toast } from '../store.js';
import { setVersion, selectedClip, addMedia } from '../actions.js';
import { PLAN_NAME } from '../../lib/account.js';
import { setBackground, smartReframe, sceneDetect, sceneDetectOff, autoEnhance, autoEnhanceOff } from '../ai/runtime.js';
import { gradeFromPrompt } from '../ai/scene.js';
import { MODEL_INFO, FLARE_LIVE, flareConfig, runFlare, removeResult } from '../ai/flare.js';
import { mediaFiles } from '../engine/media.js';
import { timeStore } from '../timeStore.js';
import { DRAG_TYPE, dragState } from './Panels.jsx';
import { AiClipTools, AiLock } from './AiTools.jsx';
import AiTranslate from './AiTranslate.jsx';
import AutoCaptions from './AutoCaptions.jsx';
import { aiToolLocked, requireAiTool, syncAiAccess } from '../ai/tiers.js';
import { useTime } from '../timeStore.js';
import '../wm/wm.css';

/*
 * AI Tools — one sidebar (reference layout): the prompt card with its tabs
 * (Image · Video · Captions · Grade), live progress, the generated results, the
 * clip AI tools as collapsible sections, and the selected clip's properties.
 *
 * Image  → FLARE VISION 1.0, Video → FLARE MOTION 1.0 (server-side models, see
 * api/ai/flare.js). Their base models are disclosed in the panel.
 */

const TABS = [
  ['image', 'Image'],
  ['video', 'Video'],
  ['transcribe', 'Captions'],
  ['grade', 'Grade'],
];
const ASPECTS = ['16:9', '9:16', '1:1', '4:5'];
const fmtSec = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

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

/** Model identity block: FLARE model name, task and live status. */
function ModelCard({ id, cfg }) {
  const m = MODEL_INFO[id];
  const state = cfg?.state || 'checking';
  return (
    <div className="aix-model">
      <div className="aix-model__top">
        <span className="aix-model__task">{m.short}</span>
        <span className={`aix-model__state is-${state}`}>{state === 'ready' ? 'Online' : state === 'checking' ? 'Checking…' : 'Offline'}</span>
      </div>
      <strong className="aix-model__name">{m.name}</strong>
      <small className="aix-model__base">{m.task}</small>
      {cfg && cfg.state !== 'ready' && <p className="aix-model__note">{cfg.message}</p>}
    </div>
  );
}

/** Premium COMING SOON card shown until the model is genuinely ready and tested. */
const PLANNED = {
  vision: ['Text to image from a prompt', '16:9, 9:16, 1:1 and 4:5 frames', 'Results land in Project media'],
  motion: ['Text to video from a prompt', 'Edit your own video with a prompt', 'Optional reference video for look and subject'],
};
function ComingSoon({ id }) {
  const m = MODEL_INFO[id];
  return (
    <div className="aix-soon" role="status">
      <span className="aix-soon__glow" aria-hidden="true" />
      <div className="aix-soon__top">
        <span className="aix-soon__kind">{m.short}</span>
        <span className="aix-soon__badge">Coming soon</span>
      </div>
      <strong className="aix-soon__name">{m.name}</strong>
      <p className="aix-soon__task">{m.task}</p>
      <ul className="aix-soon__list">
        {PLANNED[id].map((x) => (
          <li key={x}>{x}</li>
        ))}
      </ul>
      <p className="aix-soon__note">In development and testing. Generation switches on here only once {m.name} is ready — nothing is generated or simulated before then.</p>
    </div>
  );
}

function Results({ list, model }) {
  const shown = list.filter((r) => r.model === model);
  const media = useProject((p) => p.media);
  const live = shown.filter((r) => media.some((m) => m.id === r.mediaId));
  if (!live.length) return <p className="aix-empty">{model === 'vision' ? 'Images you generate with FLARE VISION appear here and in Project media.' : 'Videos you generate or edit with FLARE MOTION appear here and in Project media.'}</p>;
  return (
    <div className="aix-results">
      {live.map((r) => (
        <div
          key={r.id}
          className="aix-res"
          draggable
          onDragStart={(e) => {
            dragState.current = { type: 'media', id: r.mediaId };
            e.dataTransfer.setData(DRAG_TYPE, JSON.stringify({ type: 'media', id: r.mediaId }));
            e.dataTransfer.effectAllowed = 'copy';
          }}
          title="Drag onto the timeline or press + to add it at the playhead"
        >
          <div className="aix-res__text">
            <span className="aix-res__lab">{MODEL_INFO[r.model].name}</span>
            <p>{r.prompt}</p>
            <span className="aix-res__meta">
              {r.width}×{r.height} · {r.mode === 'edit' ? 'edited' : 'generated'} in {r.secs}s
            </span>
          </div>
          <div className="aix-res__media">
            <span className="aix-res__thumb" style={{ backgroundImage: `url(${r.thumb})` }}>
              {r.kind === 'video' && <em>{fmtSec(r.duration || 0)}</em>}
            </span>
            <div className="aix-res__acts">
              <button type="button" onClick={() => addMedia(r.mediaId, { start: timeStore.get().t })} title="Add to the timeline at the playhead" aria-label="Add to timeline">
                <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                  <path d="M8 3.5v9M3.5 8h9" />
                </svg>
              </button>
              <button type="button" onClick={() => removeResult(r.id)} title="Remove from this list (stays in Project media)" aria-label="Remove from results">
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
function Section({ title, on, onToggle, dot, children, defaultOpen = true, tool }) {
  const [open, setOpen] = useState(defaultOpen);
  const locked = useUI((u) => tool && aiToolLocked(tool, u));
  return (
    <section className={`aix-sec ${open ? 'is-open' : ''} ${locked ? 'is-locked' : ''}`}>
      <header className="aix-sec__head">
        {onToggle ? (
          <button
            type="button"
            role="switch"
            aria-checked={!!on && !locked}
            className={`aix-switch ${on && !locked ? 'is-on' : ''}`}
            onClick={() => (locked ? requireAiTool(tool) : onToggle())}
            aria-label={`${title} on/off`}
          />
        ) : (
          <i className={`aix-dot ${dot ? 'is-on' : ''}`} aria-hidden="true" />
        )}
        <button type="button" className="aix-sec__title" onClick={() => setOpen(!open)} aria-expanded={open}>
          <span className="aix-sec__name">{title}</span>
          {tool && <AiLock tool={tool} />}
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 10l4-4 4 4" />
          </svg>
        </button>
      </header>
      {open && (
        <div className={`aix-sec__body ${locked ? 'aiq-locked' : ''}`} onClickCapture={locked ? (e) => (e.preventDefault(), e.stopPropagation(), requireAiTool(tool)) : undefined}>
          {children}
        </div>
      )}
    </section>
  );
}

function Progress({ title, pct, sub, steps, at, onCancel }) {
  return (
    <div className="aix-prog" role="status" aria-live="polite">
      <div className="aix-prog__top">
        <strong>{title}</strong>
        {pct != null && <b>{Math.round(pct * 100)}%</b>}
      </div>
      {sub && <p className="aix-prog__sub">{sub}</p>}
      <div className={`aix-prog__bar ${pct == null ? 'is-indet' : ''}`}>
        <span style={pct == null ? undefined : { width: `${pct * 100}%` }} />
      </div>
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
      {onCancel && (
        <button type="button" className="aix-ghost aix-prog__cancel" onClick={onCancel}>
          Stop waiting
        </button>
      )}
    </div>
  );
}

const STAGES = {
  vision: [
    ['submit', 'Sent to FLARE VISION 1.0'],
    ['queued', 'GPU assigned'],
    ['running', 'Image generated'],
    ['download', 'Added to Project media'],
  ],
  motion: [
    ['upload', 'Inputs uploaded'],
    ['submit', 'Sent to FLARE MOTION 1.0'],
    ['queued', 'GPU assigned'],
    ['running', 'Video generated'],
    ['download', 'Added to Project media'],
  ],
};
const ORDER = ['upload', 'submit', 'queued', 'running', 'download', 'import'];

/** Elapsed seconds, ticking while a job runs (real wall-clock time, not an estimate). */
function useElapsed(since) {
  const [, tick] = useState(0);
  useEffect(() => {
    if (!since) return undefined;
    const t = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [since]);
  return since ? Math.floor((Date.now() - since) / 1000) : 0;
}

function FilePick({ label, file, onFile, accept, hint }) {
  const ref = useRef(null);
  return (
    <div className="aix-file">
      <span>{label}</span>
      <button type="button" className={`aix-file__btn ${file ? 'has-file' : ''}`} onClick={() => ref.current?.click()}>
        {file ? file.name : hint}
      </button>
      {file && (
        <button type="button" className="aix-file__x" onClick={() => onFile(null)} aria-label={`Clear ${label}`}>
          ×
        </button>
      )}
      <input ref={ref} type="file" accept={accept} hidden onChange={(e) => (onFile(e.target.files?.[0] || null), (e.target.value = ''))} />
    </div>
  );
}

export default function AIPanel() {
  useProject();
  const version = useUI((u) => u.version);
  const busy = useUI((u) => u.busy);
  const selectedId = useUI((u) => u.selectedId);
  const results = useUI((u) => u.aiResults) || [];
  const rawTab = useUI((u) => u.aiTab) || 'image';
  const tab = TABS.some(([id]) => id === rawTab) ? rawTab : 'image';
  const aspect = useProject((p) => p.aspect);
  const reframeOn = useProject((p) => p.clips.some((c) => c.ai?.reframe));
  const allMedia = useProject((p) => p.media);
  const videos = allMedia.filter((m) => m.type === 'video');
  const [cfg, setCfg] = useState(null);
  const [imgPrompt, setImgPrompt] = useState('');
  const [imgOpts, setImgOpts] = useState({ aspect: '16:9', count: 1 });
  const [vidPrompt, setVidPrompt] = useState('');
  const [vidOpts, setVidOpts] = useState({ mode: 'generate', aspect: '16:9', resolution: '720p' });
  const [srcId, setSrcId] = useState('');
  const [srcFile, setSrcFile] = useState(null);
  const [refFile, setRefFile] = useState(null);
  const [job, setJob] = useState(null); // { model, stage, label, pct, log, since }
  const abort = useRef(null);
  const elapsed = useElapsed(job?.since);
  const [gradePrompt, setGradePrompt] = useState('Color grade this video with a soft Japanese morning aesthetic: natural daylight, slightly warm highlights, pastel shadows and gentle contrast.');
  const [gradeMsg, setGradeMsg] = useState('');
  const [bgColor, setBgColor] = useState('#00C853');
  const [menu, setMenu] = useState(false);
  const clip = selectedClip();
  const t = useTime();
  const visual = clip && ['video', 'image'].includes(clip.kind);
  // FLARE VISION / FLARE MOTION generation: PLUS, PRO or ULTRA with AI credits (the server decides).
  const aiGen = useUI((u) => u.aiGen);
  const credits = useUI((u) => u.aiCredits);
  const locked = !aiGen;
  const genTab = tab === 'image' || tab === 'video';
  useUI((u) => u.aiAccess);
  const capLocked = aiToolLocked('captions');
  const gradeLocked = aiToolLocked('grade');
  useEffect(() => void syncAiAccess(), []);
  const disabled = !!busy || !!job;
  const ready = cfg?.state === 'ready';

  useEffect(() => setGradeMsg(''), [selectedId]);
  useEffect(() => {
    if (locked || !(FLARE_LIVE.vision || FLARE_LIVE.motion)) return;
    let live = true;
    flareConfig().then((c) => live && setCfg(c));
    return () => void (live = false);
  }, [locked]);
  // Default the edit source to the selected video clip's media.
  useEffect(() => {
    const c = getProject().clips.find((x) => x.id === selectedId);
    if (c?.kind === 'video' && c.mediaId) setSrcId(c.mediaId);
  }, [selectedId]);

  const run = async (req) => {
    if (locked) return setVersion('ultra');
    const ctrl = new AbortController();
    abort.current = ctrl;
    setJob({ model: req.model, stage: 'submit', label: 'Starting…', since: Date.now() });
    try {
      const out = await runFlare(req, (p) => setJob((j) => j && { ...j, ...p, pct: p.pct ?? null, log: p.log ?? null }), ctrl.signal);
      toast(`${MODEL_INFO[req.model].name} finished`, `${out.length} ${out[0]?.kind === 'video' ? 'video' : out.length > 1 ? 'images' : 'image'} added to Project media — drag onto the timeline or press +.`);
    } catch (e) {
      if (e.name === 'AbortError') toast('Stopped waiting', 'The result was not added. Any job already on the GPU may still finish on the server.');
      else toast(`${MODEL_INFO[req.model].name} failed`, e.message, 'error');
    } finally {
      abort.current = null;
      setJob(null);
    }
  };
  const runImage = () => run({ model: 'vision', prompt: imgPrompt, settings: imgOpts });
  const runVideo = () => {
    const edit = vidOpts.mode === 'edit';
    const source = edit ? srcFile || mediaFiles.get(srcId) || null : null;
    run({ model: 'motion', mode: vidOpts.mode, prompt: vidPrompt, settings: vidOpts, source, reference: edit ? refFile : null });
  };
  const runGrade = () => {
    if (!visual) return;
    const { looks, lut } = gradeFromPrompt(clip.id, gradePrompt);
    if (!looks.length && !lut) setGradeMsg('No look recognised — try words like warm, cool, pastel, vivid, moody, vintage, cinematic or teal and orange.');
    else setGradeMsg(`Applied: ${[...looks, lut && `${lut} LUT`].filter(Boolean).join(' · ')}. Fine-tune it below in Color.`);
  };

  const aspectSelect = (opts, set) => (
    <label>
      <span>Aspect</span>
      <select value={opts.aspect} onChange={(e) => set({ ...opts, aspect: e.target.value })}>
        {ASPECTS.filter((a) => set === setImgOpts || a !== '4:5').map((a) => (
          <option key={a} value={a}>
            {a}
          </option>
        ))}
      </select>
    </label>
  );
  const editNeedsSource = vidOpts.mode === 'edit' && !srcFile && !mediaFiles.get(srcId);

  const tabBody = {
    image: !FLARE_LIVE.vision ? (
      <ComingSoon id="vision" />
    ) : (
      <div className="aix-box">
        <ModelCard id="vision" cfg={cfg} />
        <textarea className="aix-prompt" value={imgPrompt} onChange={(e) => setImgPrompt(e.target.value)} rows={5} placeholder="Describe the image — subject, setting, lighting, lens and mood. e.g. Motocross rider mid-air over a dirt jump at golden hour, dust backlit by the sun, 85mm telephoto, shallow depth of field." aria-label="Image prompt" />
        <div className="aix-opts">
          {aspectSelect(imgOpts, setImgOpts)}
          <label>
            <span>Images</span>
            <select value={imgOpts.count} onChange={(e) => setImgOpts({ ...imgOpts, count: Number(e.target.value) })}>
              {[1, 2, 3, 4].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        </div>
        <button className="aix-go" disabled={disabled || !ready || imgPrompt.trim().length < 3} onClick={runImage}>
          <Wand />
          {locked ? 'Unlock to generate' : ready ? 'Generate image' : 'FLARE VISION is offline'}
        </button>
      </div>
    ),
    video: !FLARE_LIVE.motion ? (
      <ComingSoon id="motion" />
    ) : (
      <div className="aix-box">
        <ModelCard id="motion" cfg={cfg} />
        <div className="aix-seg aix-seg--mode">
          {[
            ['generate', 'Text to video'],
            ['edit', 'Edit my video'],
          ].map(([v, l]) => (
            <button key={v} type="button" className={vidOpts.mode === v ? 'is-on' : ''} onClick={() => setVidOpts({ ...vidOpts, mode: v })}>
              {l}
            </button>
          ))}
        </div>
        {vidOpts.mode === 'edit' && (
          <div className="aix-inputs">
            <label className="aix-file">
              <span>Your video</span>
              <select value={srcFile ? '' : srcId} onChange={(e) => (setSrcFile(null), setSrcId(e.target.value))} disabled={!!srcFile}>
                <option value="">{videos.length ? 'Choose from Project media…' : 'No videos in Project media'}</option>
                {videos.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </label>
            <FilePick label="or upload" file={srcFile} onFile={setSrcFile} accept="video/mp4,video/webm,video/quicktime" hint="Upload a video…" />
            <FilePick label="Reference (optional)" file={refFile} onFile={setRefFile} accept="video/mp4,video/webm,video/quicktime" hint="Upload a reference video…" />
            <p className="aix-note">Key frames from the reference guide the look and subject; your video provides the motion and layout.</p>
          </div>
        )}
        <textarea
          className="aix-prompt"
          value={vidPrompt}
          onChange={(e) => setVidPrompt(e.target.value)}
          rows={5}
          placeholder={vidOpts.mode === 'edit' ? 'Describe the change — e.g. Turn the track into a rain-soaked night race with wet reflections and stadium floodlights; keep the riders and their motion.' : 'Describe the shot — subject, action, camera move and light. e.g. Slow tracking shot of a motocross rider carving a berm, roost of mud flying, overcast soft light, cinematic.'}
          aria-label="Video prompt"
        />
        <div className="aix-opts">
          {aspectSelect(vidOpts, setVidOpts)}
          <label>
            <span>Quality</span>
            <select value={vidOpts.resolution} onChange={(e) => setVidOpts({ ...vidOpts, resolution: e.target.value })}>
              <option value="720p">720p</option>
              <option value="480p">480p (faster)</option>
            </select>
          </label>
        </div>
        <button className="aix-go" disabled={disabled || !ready || vidPrompt.trim().length < 3 || editNeedsSource} onClick={runVideo}>
          <Wand />
          {locked ? 'Unlock to generate' : !ready ? 'FLARE MOTION is offline' : vidOpts.mode === 'edit' ? (editNeedsSource ? 'Choose a video to edit' : 'Edit video') : 'Generate video'}
        </button>
      </div>
    ),
    transcribe: (
      <div className="aix-box">
        <AutoCaptions disabled={disabled} />
        <AiTranslate disabled={disabled} />
      </div>
    ),
    grade: (
      <div className="aix-box">
        <textarea className="aix-prompt" value={gradePrompt} onChange={(e) => setGradePrompt(e.target.value)} rows={5} placeholder="Describe the look — e.g. warm vintage film with soft contrast." aria-label="Colour grade prompt" />
        <button className="aix-go" disabled={disabled || (!gradeLocked && (!visual || !gradePrompt.trim()))} onClick={() => requireAiTool('grade') && runGrade()}>
          <Wand />
          {gradeLocked ? <>Apply grade <AiLock tool="grade" /></> : visual ? 'Apply grade' : 'Select a clip to grade'}
        </button>
        {gradeMsg && <p className="aix-msg">{gradeMsg}</p>}
      </div>
    ),
  };

  const stages = job ? STAGES[job.model].filter(([s]) => job.model === 'vision' || s !== 'upload' || vidOpts.mode === 'edit') : [];
  const at = job ? stages.findIndex(([s]) => ORDER.indexOf(s) >= ORDER.indexOf(job.stage === 'import' ? 'download' : job.stage)) : 0;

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
                <button role="menuitem" onClick={() => (flareConfig(true).then(setCfg), setMenu(false))}>
                  Check model status again
                </button>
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
        {locked && genTab && (
          <div className="aix-lock">
            <span className="aix-lock__ico" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
                <rect x="4" y="11" width="16" height="10" rx="2" />
                <path d="M8 11V7a4 4 0 0 1 8 0v4" />
              </svg>
            </span>
            <b>{tab === 'video' ? 'Video generation' : 'Image generation'} needs a paid plan</b>
            <span>
              FLARE VISION images and FLARE MOTION video use AI credits: PLUS 20, PRO 60 and ULTRA 200 a month, during the paid months of your plan. The other AI
              tools below unlock with your plan.
            </span>
            <button className="aix-go aix-go--sm" onClick={() => setVersion('plus')}>
              See plans
            </button>
            <em>Current plan · {PLAN_NAME[version] || 'FLARE EDIT'}</em>
          </div>
        )}
        {!locked && genTab && credits && !credits.unlimited && (
          <p className="aix-credits">
            <b>{credits.remaining ?? 0}</b> of {credits.limit} AI credits left this month · image 1 · 5-s video 20 (480p) / 40 (720p)
          </p>
        )}
        {tabBody[tab]}
      </section>

      {job && (
        <Progress
          title={job.label}
          pct={job.pct}
          sub={`${MODEL_INFO[job.model].name} · ${fmtSec(elapsed)} elapsed${job.log ? ` · ${job.log}` : ''}`}
          steps={stages.map(([, l]) => l)}
          at={Math.max(0, at)}
          onCancel={() => abort.current?.abort()}
        />
      )}
      {busy && !job && <Progress title={busy.label.replace(/…$/, '')} pct={busy.progress} sub="Running on your device — keep this tab open." />}

      {tab === 'image' && !locked && FLARE_LIVE.vision && <Results list={results} model="vision" />}
      {tab === 'video' && !locked && FLARE_LIVE.motion && <Results list={results} model="motion" />}

      {(
        <div className="aix-tools">
          <Section tool="watermark" title="Video Watermark Remover" dot>
            <div className="wmc">
              <div className="wmc__demo" style={{ backgroundImage: 'url(/editor-samples/car-06.jpg)' }} aria-hidden="true">
                <div className="wmc__ink">
                  <span className="wmc__mark">© MY STUDIO</span>
                </div>
                <i className="wmc__line" />
                <span className="wmc__tag">FLARE CLEAN 1.0</span>
              </div>
              <p className="aix-note">Remove your own logo, preview stamp or timestamp from a video — fixed or moving. Runs on this device; nothing is uploaded.</p>
              <button
                className="aix-go aix-go--sm"
                onClick={() => requireAiTool('watermark') && setUI({ modal: { type: 'watermark', clipId: clip?.kind === 'video' ? clip.id : null } })}
              >
                {clip?.kind === 'video' ? 'Open with selected clip' : 'Open Watermark Remover'}
              </button>
            </div>
          </Section>
          <Section
            tool="background"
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
          <Section
            tool="reframe"
            title="Smart reframe"
            on={reframeOn}
            onToggle={() => !disabled && smartReframe(reframeOn ? '16:9' : aspect === '16:9' ? '9:16' : aspect)}
          >
            <div className="aix-seg">
              {['16:9', '9:16', '1:1', '4:5'].map((v) => (
                <button key={v} type="button" disabled={disabled} className={aspect === v ? 'is-on' : ''} onClick={() => smartReframe(v)}>
                  {v}
                </button>
              ))}
            </div>
            <p className="aix-note">Tracks the subject and re-centres every clip for the new shape.</p>
          </Section>
          <Section
            tool="scenes"
            title="Scene detect"
            on={!!clip?.ai?.scenes}
            onToggle={() => clip?.kind === 'video' && !disabled && (clip.ai?.scenes ? sceneDetectOff(clip.id) : sceneDetect(clip.id))}
            defaultOpen={false}
          >
            <button className="aix-ghost" disabled={disabled || clip?.kind !== 'video'} onClick={() => sceneDetect(clip.id)}>
              Detect & split scenes
            </button>
            {clip?.kind !== 'video' && <p className="aix-note">Select a video clip.</p>}
          </Section>
          <Section
            tool="enhance"
            title="Auto enhance"
            on={visual && !!clip.ai?.enhance}
            onToggle={() => visual && !disabled && (clip.ai?.enhance ? autoEnhanceOff(clip.id) : autoEnhance(clip.id))}
            defaultOpen={false}
          >
            <button className="aix-ghost" disabled={disabled || !visual} onClick={() => autoEnhance(clip.id)}>
              Enhance selected clip
            </button>
            {!visual && <p className="aix-note">Select a video or image clip.</p>}
          </Section>
        </div>
      )}

      {(
        <div className="aix-props aix-cliptools">
          <div className="aix-props__head">
            <span>AI clip tools</span>
            {visual ? <b>{(clip.name || clip.kind).replace(/\.[a-z0-9]{2,4}$/i, '')}</b> : null}
          </div>
          <div className="inspector aiq-embed">
            <AiClipTools clip={clip} t={t} />
          </div>
          <button type="button" className="aix-ghost aix-cliptools__props" onClick={() => setUI({ panel: 'props' })}>
            {clip ? 'Open clip settings' : 'Open project settings'}
          </button>
        </div>
      )}

      {/* V2 roadmap: AI tools in the works. */}
      <div className="aix-roadmap" id="fe-ai-soon">
        <div className="aix-props__head">
          <span>Coming soon</span>
        </div>
        <div className="sx-soon">
          {COMING_SOON_AI.map((x) => (
            <div key={x.id} className="sx-soon__card">
              <span className="sx-soon__img" style={{ backgroundImage: `url(${x.photo})` }} aria-hidden="true" />
              <span className="sx-soon__txt">
                <span className="aix-soon__badge sx-soon__badge">Coming soon</span>
                <b>{x.name}</b>
                <small>{x.desc}</small>
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
