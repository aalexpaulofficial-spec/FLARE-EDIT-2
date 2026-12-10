/*
 * Inspector › Video › AI tools for video & image clips:
 *   AI Object Remover · Lens Correction · Relight · AI Face Mosaic · Chroma Key · AI Portrait Cutout
 * Every control writes clip settings that engine/srcfx.js renders (same pixels in preview and export).
 * Painting / picking happens on the preview through <AiToolOverlay> (ui.aiTool).
 */
import { useEffect, useState } from 'react';
import { setUI, useUI, toast, checkpoint } from '../store.js';
import { setAiTool, resetAiTool, setChromaValue, toggleKeyframe } from '../actions.js';
import { engine } from '../engine/engine.js';
import {
  LENS_DEVICES, LENS_PROFILES, LENS_RES, RELIGHT_PRESETS, FACE_DEFAULT, AMB_DEFAULT, MOSAIC_STYLES, PORTRAIT_MODELS, CUTOUT_MODES, PORTRAIT_PRESETS, CHROMA_DEFAULT, chromaValue, dropSrcCache,
} from '../engine/srcfx.js';
import { lastFaces, loadFaceDetector, loadSegmenter, loadMultiSegmenter } from '../ai/runtime.js';
import { RefSection, RangeRow, Diamond } from './InspectorRef.jsx';
import { AI_TOOL_TIER, AI_TOOL_LABEL, aiToolLocked, requireAiTool } from '../ai/tiers.js';
import { editionByTier } from '../features.js';

/** LOCKED badge with the plan that unlocks an AI tool (nothing when the active plan includes it). */
export function AiLock({ tool }) {
  const locked = useUI((u) => aiToolLocked(tool, u));
  if (!locked) return null;
  const e = editionByTier(AI_TOOL_TIER[tool]);
  return (
    <span
      className={`ai-lock plan-tag--${e.id}`}
      title={`LOCKED — ${AI_TOOL_LABEL[tool]} is included with ${e.name}. Click to see the plan.`}
      onClick={(ev) => (ev.stopPropagation(), requireAiTool(tool))}
    >
      <svg width="9" height="9" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="M4 7V5a4 4 0 0 1 8 0v2M3 7h10v7H3z" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" />
      </svg>
      LOCKED · {e.short}
    </span>
  );
}

const live = { history: false };
const pct = (v) => `${Math.round(v * 100)}`;
const frame = () => new Promise((r) => setTimeout(r, 60)); // timers (not rAF): keeps going in a background tab

function Head({ children, right }) {
  return (
    <div className="ri-row ri-row--head aiq-head">
      <span className="ri-lab">{children}</span>
      {right}
    </div>
  );
}
function Select({ value, onChange, options, label }) {
  return (
    <div className="ri-select">
      <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>
        {options.map(([v, n]) => (
          <option key={v} value={v}>
            {n}
          </option>
        ))}
      </select>
    </div>
  );
}
function Tabs({ value, onChange, tabs }) {
  return (
    <div className="aiq-tabs" role="tablist">
      {tabs.map(([id, n]) => (
        <button key={id} type="button" role="tab" aria-selected={value === id} className={value === id ? 'is-on' : ''} onClick={() => onChange(id)}>
          {n}
        </button>
      ))}
    </div>
  );
}
function ToolBtn({ on, onClick, title, children, label }) {
  return (
    <button type="button" className={`aiq-tool ${on ? 'is-on' : ''}`} onClick={onClick} title={title} aria-pressed={on}>
      <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {children}
      </svg>
      <span>{label}</span>
    </button>
  );
}
const useTool = (clip) => {
  const tool = useUI((u) => u.aiTool);
  return tool?.clipId === clip.id ? tool : null;
};
const Status = ({ children }) => <p className="aiq-status">{children}</p>;

/** AI panel section: ON/OFF switch · title · chevron (same switch as Auto Enhance). Controls are locked while OFF. */
function AiSec({ title, on: rawOn, onToggle, disabled, defaultOpen = false, children, tool }) {
  const [open, setOpen] = useState(defaultOpen);
  const locked = useUI((u) => !!tool && aiToolLocked(tool, u));
  const on = rawOn && !locked;
  return (
    <section className={`aix-sec aiq-sec ${open ? 'is-open' : ''} ${on ? 'is-live' : ''} ${locked ? 'is-locked' : ''}`}>
      <header className="aix-sec__head">
        <button
          type="button"
          role="switch"
          aria-checked={!!on}
          disabled={disabled}
          className={`aix-switch ${on ? 'is-on' : ''}`}
          onClick={() => {
            if (locked) return requireAiTool(tool);
            onToggle(!on);
            if (!on) setOpen(true);
          }}
          aria-label={`${title} ${on ? 'on' : 'off'}`}
          title={disabled ? 'Select a video or image clip first' : on ? `${title} is ON — click to turn off` : `${title} is OFF — click to turn on`}
        />
        <button type="button" className="aix-sec__title" onClick={() => setOpen(!open)} aria-expanded={open}>
          <span className="aix-sec__name">{title}</span>
          {tool ? <AiLock tool={tool} /> : null}
          {!locked && <em className={`aiq-state ${on ? 'is-on' : ''}`}>{on ? 'ON' : 'OFF'}</em>}
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 10l4-4 4 4" />
          </svg>
        </button>
      </header>
      {open && (
        <div
          className={`aix-sec__body aiq-body ${on ? '' : 'is-off'} ${locked ? 'aiq-locked' : ''}`}
          aria-disabled={!on}
          onClickCapture={locked ? (e) => (e.preventDefault(), e.stopPropagation(), requireAiTool(tool)) : undefined}
        >
          {locked && (
            <p className="aiq-offnote aiq-locknote">
              {title} is included with {editionByTier(AI_TOOL_TIER[tool]).name}. <button type="button" className="ri-link" onClick={() => requireAiTool(tool)}>See plans</button>
            </p>
          )}
          {!on && !disabled && !locked && <p className="aiq-offnote">Switch ON to use {title}.</p>}
          {children}
        </div>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
function ObjectRemover({ clip }) {
  const E = clip.erase || {};
  const tool = useTool(clip);
  const size = useUI((u) => u.aiBrush ?? 0.06);
  const [prog, setProg] = useState(null);
  const strokes = E.strokes || [];
  const painted = strokes.some((s) => s.t !== 'erase');
  const pickTool = (t) => setUI({ aiTool: tool?.kind === 'erase' && tool.tool === t ? null : { clipId: clip.id, kind: 'erase', tool: t } });
  const remove = async () => {
    if (!painted) return toast('Select the object first', 'Use Magic Box or Smart Brush to paint over what should disappear.');
    setProg(0.08);
    await frame();
    dropSrcCache(clip.id);
    setProg(0.35);
    await frame();
    setAiTool(clip.id, 'erase', { applied: true, on: true });
    setProg(0.7);
    engine.requestDraw();
    await frame();
    await frame();
    setProg(1);
    setUI({ aiTool: null });
    toast('Object removed', 'Filled from its surroundings in every frame of this clip. Undo (Ctrl+Z) or Reset brings it back.');
    setTimeout(() => setProg(null), 700);
  };
  return (
    <AiSec tool="erase" title="AI Object Remover" on={!!clip.erase && E.on !== false} onToggle={(v) => (setAiTool(clip.id, 'erase', { on: v }), !v && setUI({ aiTool: null }))}>
      <Head right={<span className="aiq-credit" title="AI Object Remover runs on this device — no credits are used">Credits: ∞ on-device</span>}>Selection</Head>
      <div className="aiq-tools">
        <ToolBtn on={tool?.kind === 'erase' && tool.tool === 'box'} onClick={() => pickTool('box')} title="Magic Box — drag a box around the object on the preview" label="Magic Box">
          <rect x="3.5" y="4.5" width="13" height="11" rx="2" strokeDasharray="2.4 2" />
          <path d="m14.5 2 .6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6z" fill="currentColor" stroke="none" />
        </ToolBtn>
        <ToolBtn on={tool?.kind === 'erase' && tool.tool === 'brush'} onClick={() => pickTool('brush')} title="Smart Brush — paint over the object on the preview" label="Smart Brush">
          <path d="M12.5 3.5 16.5 7.5 9 15l-4 .9.9-4z" />
          <path d="m11 5 4 4" />
        </ToolBtn>
        <ToolBtn on={tool?.kind === 'erase' && tool.tool === 'erase'} onClick={() => pickTool('erase')} title="Eraser — un-paint part of the selection" label="Eraser">
          <path d="m8 16 8.5-8.5-4-4L4 12l4 4h8" />
          <path d="m7.5 8.5 4 4" />
        </ToolBtn>
      </div>
      <RangeRow label="Size" value={size} min={0.01} max={0.2} step={0.005} display={`${Math.round(size * 1080)} px`} onChange={(v) => setUI({ aiBrush: v })} kf={<Diamond disabled />} />
      <Status>{tool?.kind === 'erase' ? 'Paint on the preview · Esc to finish' : painted ? `${strokes.length} selection stroke${strokes.length === 1 ? '' : 's'}${E.applied ? ' · removed' : ' · press Remove'}` : 'Pick a tool, then select the object on the preview.'}</Status>
      {prog != null && (
        <div className="aiq-prog" role="progressbar" aria-valuenow={Math.round(prog * 100)} aria-valuemin={0} aria-valuemax={100}>
          <i style={{ width: `${prog * 100}%` }} />
          <span>{prog < 1 ? `Removing… ${Math.round(prog * 100)}%` : 'Done'}</span>
        </div>
      )}
      <div className="aiq-actions">
        <button type="button" className="aiq-btn aiq-btn--go" onClick={remove} disabled={!painted || prog != null}>
          Remove
        </button>
        <button type="button" className="aiq-btn" onClick={() => setAiTool(clip.id, 'erase', { strokes: [], applied: false })} disabled={!strokes.length}>
          Clear
        </button>
        <button type="button" className="aiq-btn" onClick={() => (resetAiTool(clip.id, 'erase'), setUI({ aiTool: null }))} disabled={!clip.erase}>
          Reset
        </button>
      </div>
    </AiSec>
  );
}

/* ------------------------------------------------------------------ */
function LensSection({ clip }) {
  const L = { device: 'action5', profile: 'wide', res: '4k', level: 0.6, ...(clip.lens || {}) };
  const set = (patch, o) => setAiTool(clip.id, 'lens', { on: true, ...patch }, o);
  return (
    <RefSection title="Lens Correction" on={!!clip.lens?.on} onToggle={(v) => setAiTool(clip.id, 'lens', { ...L, on: v })} defaultOpen={false}>
      <Head>Device Model</Head>
      <Select label="Device model" value={L.device} onChange={(v) => set({ device: v })} options={LENS_DEVICES.map((d) => [d.id, d.name])} />
      <Head>Profile</Head>
      <Select label="Lens profile" value={L.profile} onChange={(v) => set({ profile: v })} options={LENS_PROFILES.map((d) => [d.id, d.name])} />
      <Head>Resolution</Head>
      <Select label="Recording resolution" value={L.res} onChange={(v) => set({ res: v })} options={LENS_RES.map((d) => [d.id, d.name])} />
      <RangeRow label="Adjust level" value={L.level} min={0} max={1} step={0.01} display={pct(L.level)} onChange={(v) => set({ level: v }, live)} kf={<Diamond disabled />} />
      <div className="aiq-actions">
        <button type="button" className="aiq-btn" onClick={() => resetAiTool(clip.id, 'lens')} disabled={!clip.lens}>
          Reset
        </button>
      </div>
    </RefSection>
  );
}

/* ------------------------------------------------------------------ */
const swatchOf = (p) => (p.face || p.amb ? `radial-gradient(circle at 35% 35%, ${p.face?.color || '#fff'} 0 22%, transparent 60%), linear-gradient(135deg, ${p.amb?.color || '#30333a'}, #15161a)` : 'repeating-linear-gradient(45deg,#2a2a2a 0 6px,#232323 6px 12px)');
function RelightSection({ clip, t }) {
  const R = clip.relight || {};
  const F = { ...FACE_DEFAULT, ...(R.face || {}) };
  const M = { ...AMB_DEFAULT, ...(R.amb || {}) };
  const [tab, setTab] = useState(R.preset && R.preset !== 'custom' ? 'presets' : 'facial');
  const setF = (k, v, o = live) => setAiTool(clip.id, 'relight', (r) => ({ on: true, preset: 'custom', face: { ...FACE_DEFAULT, ...(r.face || {}), [k]: v } }), o);
  const setM = (k, v, o = live) => setAiTool(clip.id, 'relight', (r) => ({ on: true, preset: 'custom', amb: { ...AMB_DEFAULT, ...(r.amb || {}), [k]: v } }), o);
  const usePreset = (p) => {
    setAiTool(clip.id, 'relight', { on: true, preset: p.id, face: { ...FACE_DEFAULT, ...(p.face || {}), amount: p.face?.amount ?? 0 }, amb: { ...AMB_DEFAULT, ...(p.amb || {}), amount: p.amb?.amount ?? 0 } });
    if (p.face) loadFaceDetector();
  };
  const faces = F.amount > 0 ? lastFaces(clip.id).length : null;
  useEffect(() => {
    if (F.amount > 0) loadFaceDetector();
  }, [F.amount]);
  return (
    <AiSec
      tool="relight"
      title="Relight"
      on={R.on !== false && !!clip.relight}
      onToggle={(v) => setAiTool(clip.id, 'relight', (r) => (v && !r.face && !r.amb ? { on: true, preset: 'custom', face: { ...FACE_DEFAULT, amount: 0.5 } } : { on: v }))}
    >
      <Tabs value={tab} onChange={setTab} tabs={[['facial', 'Facial'], ['ambient', 'Ambient'], ['presets', 'Presets']]} />
      {tab === 'facial' && (
        <>
          <RangeRow label="Intensity" value={F.amount} min={0} max={1} step={0.01} display={pct(F.amount)} onChange={(v) => setF('amount', v)} kf={<Diamond disabled />} />
          <RangeRow label="Direction" value={F.angle} min={-180} max={180} step={1} display={`${Math.round(F.angle)}°`} onChange={(v) => setF('angle', v)} kf={<Diamond disabled />} />
          <RangeRow label="Height" value={F.height} min={-0.6} max={1} step={0.01} display={pct(F.height)} onChange={(v) => setF('height', v)} kf={<Diamond disabled />} />
          <RangeRow label="Softness" value={F.soft} min={0} max={1} step={0.01} display={pct(F.soft)} onChange={(v) => setF('soft', v)} kf={<Diamond disabled />} />
          <div className="ri-row aiq-color">
            <span className="ri-lab">Light colour</span>
            <input type="color" value={F.color} onPointerDown={checkpoint} onChange={(e) => setF('color', e.target.value)} aria-label="Face light colour" />
          </div>
          <Status>{faces == null ? 'Raise Intensity to light the faces in this clip.' : faces ? `Lighting ${faces} face${faces === 1 ? '' : 's'} in this frame (tracked while playing).` : 'No face found in this frame yet.'}</Status>
        </>
      )}
      {tab === 'ambient' && (
        <>
          <RangeRow label="Intensity" value={M.amount} min={0} max={1} step={0.01} display={pct(M.amount)} onChange={(v) => setM('amount', v)} kf={<Diamond disabled />} />
          <RangeRow label="Brightness" value={M.bright} min={-1} max={1} step={0.01} display={pct(M.bright)} onChange={(v) => setM('bright', v)} kf={<Diamond disabled />} />
          <RangeRow label="Direction" value={M.angle} min={-180} max={180} step={1} display={`${Math.round(M.angle)}°`} onChange={(v) => setM('angle', v)} kf={<Diamond disabled />} />
          <div className="ri-row aiq-color">
            <span className="ri-lab">Ambient colour</span>
            <input type="color" value={M.color} onPointerDown={checkpoint} onChange={(e) => setM('color', e.target.value)} aria-label="Ambient light colour" />
          </div>
        </>
      )}
      {tab === 'presets' && (
        <div className="aiq-grid">
          {RELIGHT_PRESETS.map((p) => (
            <button key={p.id} type="button" className={`aiq-card ${(R.preset || 'none') === p.id ? 'is-on' : ''}`} onClick={() => usePreset(p)} title={p.name}>
              <i style={{ background: swatchOf(p) }}>{p.id === 'none' && <b>⊘</b>}</i>
              <span>{p.name}</span>
            </button>
          ))}
        </div>
      )}
      <div className="aiq-actions">
        <button type="button" className="aiq-btn" onClick={() => resetAiTool(clip.id, 'relight')} disabled={!clip.relight}>
          Reset
        </button>
      </div>
    </AiSec>
  );
}

/* ------------------------------------------------------------------ */
function MosaicSection({ clip, t }) {
  const Mz = clip.mosaic || {};
  const tool = useTool(clip);
  const style = Mz.style || 'none';
  const faces = style !== 'none' ? lastFaces(clip.id) : [];
  useEffect(() => {
    if (style !== 'none') loadFaceDetector();
  }, [style]);
  return (
    <AiSec tool="mosaic" title="AI Face Mosaic" on={Mz.on !== false && style !== 'none'} onToggle={(v) => (setAiTool(clip.id, 'mosaic', { on: v, style: v && style === 'none' ? 'blur' : style }), !v && setUI({ aiTool: null }))}>
      <div className="aiq-grid aiq-grid--mosaic">
        {MOSAIC_STYLES.map(([id, name]) => (
          <button key={id} type="button" className={`aiq-card ${style === id ? 'is-on' : ''}`} onClick={() => setAiTool(clip.id, 'mosaic', { on: true, style: id })} title={name}>
            <i className={`aiq-mz aiq-mz--${id}`}>{id === 'none' && <b>⊘</b>}</i>
            <span>{name}</span>
          </button>
        ))}
      </div>
      {style !== 'none' && (
        <>
          <RangeRow label="Coverage" value={Mz.size ?? 0.5} min={0} max={1} step={0.01} display={pct(Mz.size ?? 0.5)} onChange={(v) => setAiTool(clip.id, 'mosaic', { size: v }, live)} kf={<Diamond disabled />} />
          <Head>Faces</Head>
          <div className="aiq-tabs">
            <button type="button" className={Mz.faces !== 'picked' ? 'is-on' : ''} onClick={() => (setAiTool(clip.id, 'mosaic', { faces: 'all' }), setUI({ aiTool: null }))}>
              All faces
            </button>
            <button type="button" className={Mz.faces === 'picked' ? 'is-on' : ''} onClick={() => (setAiTool(clip.id, 'mosaic', { faces: 'picked', pick: Mz.pick || [] }), setUI({ aiTool: { clipId: clip.id, kind: 'faces' } }))}>
              Selected faces
            </button>
          </div>
          {Mz.faces === 'picked' && (
            <button type="button" className={`aiq-btn aiq-btn--wide ${tool?.kind === 'faces' ? 'is-on' : ''}`} onClick={() => setUI({ aiTool: tool?.kind === 'faces' ? null : { clipId: clip.id, kind: 'faces' } })}>
              {tool?.kind === 'faces' ? 'Done selecting' : 'Select faces on the preview'}
            </button>
          )}
          <Status>{faces.length ? `${faces.length} face${faces.length === 1 ? '' : 's'} detected in this frame${Mz.faces === 'picked' ? ` · ${(Mz.pick || []).length} selected` : ''} — tracked as they move.` : 'Looking for faces… move the playhead over a face.'}</Status>
        </>
      )}
    </AiSec>
  );
}

/* ------------------------------------------------------------------ */
const CHROMA_ROWS = [
  ['tolerance', 'Tolerance', 0, 1],
  ['pedestal', 'Pedestal', 0, 0.9],
  ['spill', 'Spill Suppression', 0, 1],
  ['feather', 'Edge Feather', 0, 1],
  ['thickness', 'Edge Thickness', -1, 1],
];
function ChromaSection({ clip, t }) {
  const C = clip.chroma || {};
  const tool = useTool(clip);
  const local = t - clip.start;
  const kf = clip.keyframes || {};
  const picking = tool?.kind === 'pick';
  return (
    <RefSection title="Chroma Key" on={!!C.on} onToggle={(v) => setAiTool(clip.id, 'chroma', { on: v, color: C.color || '#00b140' })} defaultOpen={!!C.on}>
      <div className="ri-row aiq-color">
        <span className="ri-lab">Select Color</span>
        <input type="color" value={C.color || '#00b140'} onPointerDown={checkpoint} onChange={(e) => setAiTool(clip.id, 'chroma', { on: true, color: e.target.value }, live)} aria-label="Key colour" />
        <button
          type="button"
          className={`fz-icon aiq-drop ${picking ? 'is-on' : ''}`}
          onClick={() => setUI({ aiTool: picking ? null : { clipId: clip.id, kind: 'pick' } })}
          title="Eyedropper — click the background colour on the preview"
          aria-pressed={picking}
        >
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round">
            <path d="m10.2 2.6 3.2 3.2-1.4 1.4-3.2-3.2zM8.8 4 3 9.8 2.4 13.6 6.2 13l5.8-5.8" />
          </svg>
        </button>
      </div>
      {picking && <Status>Click the screen colour on the preview to key it out · Esc to cancel</Status>}
      {CHROMA_ROWS.map(([k, label, min, max]) => {
        const v = chromaValue(clip, k, local);
        const on = (kf[`chroma.${k}`] || []).some((f) => Math.abs(f.t - local) < 0.05);
        return (
          <RangeRow
            key={k}
            label={label}
            value={v}
            min={min}
            max={max}
            step={0.01}
            display={pct(v)}
            onChange={(x) => setChromaValue(clip.id, k, x, live)}
            kf={<Diamond active={on} onClick={() => toggleKeyframe(clip.id, `chroma.${k}`)} />}
          />
        );
      })}
      <div className="ri-row aiq-toggle">
        <span className="ri-lab">Alpha Channel</span>
        <button type="button" className={`toggle ${C.alpha ? 'is-on' : ''}`} role="switch" aria-checked={!!C.alpha} aria-label="Show the alpha channel (matte)" onClick={() => setAiTool(clip.id, 'chroma', { alpha: !C.alpha })} />
      </div>
      <div className="aiq-actions">
        <button type="button" className="aiq-btn" onClick={() => resetAiTool(clip.id, 'chroma')} disabled={!clip.chroma}>
          Reset
        </button>
      </div>
    </RefSection>
  );
}

/* ------------------------------------------------------------------ */
const PRESET_ICON = {
  none: 'repeating-linear-gradient(45deg,#2a2a2a 0 6px,#232323 6px 12px)',
  human: 'conic-gradient(#3a3a3a 25%,#2a2a2a 0 50%,#3a3a3a 0 75%,#2a2a2a 0) 0 0/10px 10px',
  neon: 'radial-gradient(circle at 50% 60%, transparent 34%, #ff3dbb 36% 40%, #2fd8e0 44%, transparent 60%), #15161a',
  flashing: 'radial-gradient(circle at 50% 60%, transparent 34%, #fff 36% 40%, rgba(255,255,255,.3) 48%, transparent 64%), #1b1c22',
  outline: 'radial-gradient(circle at 50% 60%, #7e8aa0 30%, #fff 31% 40%, transparent 41%), #3c4a5e',
  glow: 'radial-gradient(circle at 50% 60%, #7e8aa0 30%, #ffc46b 34%, transparent 66%), #2a2320',
  shadow: 'radial-gradient(circle at 46% 56%, #9aa6ba 30%, transparent 31%), radial-gradient(circle at 60% 66%, #000 30%, transparent 33%), #5a6a80',
  echo: 'radial-gradient(circle at 40% 60%, #9aa6ba 26%, transparent 27%), radial-gradient(circle at 52% 58%, #ff3dbb 26%, transparent 27%), radial-gradient(circle at 64% 56%, #2fd8e0 26%, transparent 27%), #222',
  spot: 'radial-gradient(circle at 50% 55%, #f3e2c4 26%, #3a3226 40%, #0d0d0f 70%)',
  comic: 'radial-gradient(circle at 50% 60%, #222 30%, transparent 31%), repeating-conic-gradient(#ffd23f 0 10deg, #ff4d6d 10deg 20deg)',
};
function PortraitSection({ clip }) {
  const P = { model: 'fast', mode: 'standard', preset: 'none', ...(clip.portrait || {}) };
  const [loading, setLoading] = useState(false);
  const set = async (patch) => {
    const next = { ...P, ...patch };
    if (next.preset !== 'none') {
      setLoading(true);
      try {
        await (next.model === 'hd' ? loadMultiSegmenter() : loadSegmenter());
      } catch (e) {
        toast('Cutout model failed to load', e.message || 'Try the other model.', 'error');
        setLoading(false);
        return;
      }
      setLoading(false);
    }
    setAiTool(clip.id, 'portrait', patch);
  };
  const tinted = ['neon', 'flashing', 'outline', 'glow', 'shadow', 'echo', 'comic'].includes(P.preset);
  return (
    <AiSec tool="portrait" title="AI Portrait Cutout" on={P.preset !== 'none'} onToggle={(v) => set({ preset: v ? (clip.portrait?.lastPreset || 'human') : 'none', lastPreset: P.preset !== 'none' ? P.preset : clip.portrait?.lastPreset })} defaultOpen={P.preset !== 'none'}>
      <Head>Model</Head>
      <Select label="Cutout model" value={P.model} onChange={(v) => set({ model: v })} options={PORTRAIT_MODELS.map(([v, n]) => [v, n])} />
      <p className="aiq-note">{PORTRAIT_MODELS.find(([v]) => v === P.model)?.[2]}</p>
      <Head>Advanced Cutout Mode</Head>
      <Select label="Advanced cutout mode" value={P.mode} onChange={(v) => set({ mode: v })} options={CUTOUT_MODES} />
      <div className="aiq-grid">
        {PORTRAIT_PRESETS.map((p) => (
          <button key={p.id} type="button" className={`aiq-card ${P.preset === p.id ? 'is-on' : ''}`} onClick={() => set({ preset: p.id })} title={p.hint || p.name}>
            <i style={{ background: PRESET_ICON[p.id] }}>{p.id === 'none' && <b>⊘</b>}</i>
            <span>{p.name}</span>
          </button>
        ))}
      </div>
      {tinted && (
        <div className="ri-row aiq-color">
          <span className="ri-lab">Effect colour</span>
          <input type="color" value={P.color || '#ff3dbb'} onPointerDown={checkpoint} onChange={(e) => setAiTool(clip.id, 'portrait', { color: e.target.value }, live)} aria-label="Effect colour" />
          {P.color && (
            <button type="button" className="ri-link" onClick={() => setAiTool(clip.id, 'portrait', { color: null })}>
              Auto
            </button>
          )}
        </div>
      )}
      {loading && <Status>Loading the cutout model (first use only)…</Status>}
    </AiSec>
  );
}

/** Non-AI picture tools in Clip Properties › Video: Chroma Key and Lens Correction. */
export default function AiTools({ clip, t }) {
  if (clip.kind !== 'video' && clip.kind !== 'image') return null;
  return (
    <div className="aiq">
      <ChromaSection clip={clip} t={t} />
      <LensSection clip={clip} />
    </div>
  );
}

/** AI-powered clip tools, grouped in the AI Tools panel (top toolbar › AI Tools). */
export function AiClipTools({ clip, t }) {
  if (!clip || (clip.kind !== 'video' && clip.kind !== 'image')) {
    return (
      <div className="aiq">
        {[['erase', 'AI Object Remover'], ['portrait', 'AI Portrait Cutout'], ['relight', 'Relight'], ['mosaic', 'AI Face Mosaic']].map(([id, n]) => (
          <AiSec key={n} tool={id} title={n} on={false} disabled onToggle={() => {}}>
            <p className="aiq-note">Select a video or image clip.</p>
          </AiSec>
        ))}
      </div>
    );
  }
  return (
    <div className="aiq">
      <ObjectRemover clip={clip} />
      <PortraitSection clip={clip} />
      <RelightSection clip={clip} t={t} />
      <MosaicSection clip={clip} t={t} />
    </div>
  );
}
