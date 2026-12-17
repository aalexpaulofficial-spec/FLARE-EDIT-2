import { MOGRAPH_TYPES } from '../engine/motion.js';
import CaptionControls from './CaptionControls.jsx';
import { TransformSection, CompositeSection, CropSection } from './InspectorRef.jsx';
import { ColorInspector, FSection, FRow } from './FilmoraColor.jsx';
import AudioInspector from './AudioInspector.jsx';
import V2VideoTools from './V2VideoTools.jsx';
import SplitInspector from './SplitInspector.jsx';
const KINETIC = [
  { id: 'rise-blur', name: 'Rise + blur (per letter)' },
  { id: 'tracking', name: 'Tracking in' },
  { id: 'mask-up', name: 'Mask reveal' },
  { id: 'word-blur', name: 'Word blur-in' },
  { id: 'neon', name: 'Neon flicker' },
  { id: 'pop-chars', name: 'Letter pop' },
  { id: 'slam', name: 'Slam + RGB shake' },
  { id: 'words-focus', name: 'Word focus pull' },
  { id: 'karaoke', name: 'Karaoke highlight' },
];
import Icon from '../../components/Icon.jsx';
import { useProject, useUI, update, clipDuration, checkpoint, ASPECTS, projectDuration } from '../store.js';
import { useTime, formatTC, FPS } from '../timeStore.js';
import { setClip, setTransform, toggleKeyframe, deleteClip, tier, requireFeature, requireTier } from '../actions.js';
import { setUI } from '../store.js';
import { kfValue } from '../engine/engine.js';
import { useEffect, useState } from 'react';
import { engine } from '../engine/engine.js';
import { VfxInspectorRow } from './VfxLibrary.jsx';
import { effectById, transitionById, TRANSITIONS, TITLE_ANIMATIONS, FONTS, EFFECTS, MASK_SHAPES, MASK_CONTROLS, MASK_DEFAULTS, getMasks } from '../library.js';
import { setMaskValue, resetMaskProp, resetMask, addMask, deleteMask, selectMask } from '../actions.js';
import { canUse, editionById } from '../features.js';
import { Section, Slider, Toggle, Seg, LockedBadge, Empty, PanelResizer, Stepper } from './ui.jsx';
import { gradient } from '../../lib/color.js';
import { filterById, filterCss, FILTERS } from '../engine/filters.js';
import TitleFxPicker from './TitleFx.jsx';
import ColorModes from './ColorModes.jsx';
import AiTools from './AiTools.jsx';

/** Show a just-changed transition in the preview: park the playhead inside it (only while paused). */
function showTransition(clip, k, duration) {
  if (engine.playing) return;
  const len = clipDuration(clip);
  const t = k === 'transitionIn' ? clip.start + Math.min(len, duration) * 0.5 : clip.start + len - duration * 0.5;
  engine.seek(Math.max(0, t));
}

/** Transition length in seconds: free typing, applied on Enter / blur / arrows, clamped to half the clip. */
function TrDuration({ value, max, onCommit }) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(+(+value).toFixed(2))), [value]);
  const commit = (raw) => {
    const n = parseFloat(String(raw).replace(',', '.'));
    if (!Number.isFinite(n)) return setDraft(String(+(+value).toFixed(2)));
    const v = Math.round(Math.min(max, Math.max(0.1, n)) * 100) / 100;
    setDraft(String(v));
    if (v !== value) onCommit(v);
  };
  return (
    <label className="tr-dur" title={`Transition length (0.1 – ${max.toFixed(1)} s)`}>
      <input
        type="number"
        inputMode="decimal"
        min="0.1"
        max={max}
        step="0.1"
        value={draft}
        onChange={(e) => {
          setDraft(e.target.value);
          // spinner arrows / complete numbers apply immediately; partial input waits for Enter or blur
          if (!e.nativeEvent?.inputType || e.nativeEvent.inputType === 'insertReplacementText') commit(e.target.value);
        }}
        onBlur={(e) => commit(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && (commit(e.currentTarget.value), e.currentTarget.blur())}
        aria-label="Transition duration (seconds)"
      />
      <span>s</span>
      <Stepper label="transition length" onStep={(d) => commit((Math.round((parseFloat(draft) || value) * 10) + d) / 10)} />
    </label>
  );
}

/** Blend modes. The basic set is free on every plan; entries marked `true` are the advanced ones (PRO). */
const BLENDS = [
  ['source-over', 'Normal'],
  ['multiply', 'Multiply'],
  ['screen', 'Screen'],
  ['overlay', 'Overlay'],
  ['darken', 'Darken'],
  ['lighten', 'Lighten'],
  ['soft-light', 'Soft Light'],
  ['hard-light', 'Hard Light'],
  ['difference', 'Difference'],
  ['color-dodge', 'Color Dodge'],
  ['color-burn', 'Color Burn'],
  ['exclusion', 'Exclusion', true],
  ['lighter', 'Add (Linear Dodge)', true],
  ['hue', 'Hue', true],
  ['saturation', 'Saturation', true],
  ['color', 'Color', true],
  ['luminosity', 'Luminosity', true],
];

const live = { history: false };

function KfSlider({ clip, prop, label, min, max, step, format, t }) {
  const frames = clip.keyframes?.[prop];
  const local = t - clip.start;
  const active = frames?.some((f) => Math.abs(f.t - local) < 0.05);
  const value = kfValue(frames, local, clip.transform[prop]);
  return (
    <Slider
      label={frames?.length ? `${label} · ${frames.length}◆` : label}
      value={value}
      min={min}
      max={max}
      step={step}
      format={format}
      kf={() => toggleKeyframe(clip.id, prop)}
      kfActive={active}
      onChange={(v) => setTransform(clip.id, prop, v, live)}
    />
  );
}

/* ------------------------------------------------------------------ */
/* Masks (Filmora-style): Rectangle / Ellipse mask layers              */
/* ------------------------------------------------------------------ */
const MASK_ICONS = {
  rect: <rect x="2.5" y="3.5" width="11" height="9" rx="1.5" />,
  ellipse: <ellipse cx="8" cy="8" rx="5.5" ry="4.5" />,
};

function MaskRow({ ctl, value, onChange, onReset, isDefault }) {
  const ui = ctl.toUi(value);
  const shown = +ui.toFixed(ctl.step < 1 ? 1 : 0);
  const [draft, setDraft] = useState(null);
  const pct = ((ui - ctl.min) / (ctl.max - ctl.min)) * 100;
  const commit = (raw) => {
    setDraft(null);
    if (raw == null || raw === '' || +raw === shown) return;
    const n = parseFloat(raw);
    if (!Number.isFinite(n)) return;
    checkpoint();
    onChange(ctl.fromUi(Math.min(ctl.max, Math.max(ctl.min, n))));
  };
  const dec = ctl.step < 1 ? 1 : 0;
  const nudge = (d) => {
    setDraft(null);
    const n = Math.min(ctl.max, Math.max(ctl.min, +(shown + d * Math.max(1, ctl.step)).toFixed(dec))); // buttons move in whole units
    if (n !== shown) onChange(ctl.fromUi(n));
  };
  return (
    <div className="mask-row">
      <div className="mask-row__head">
        <span className="mask-row__label">{ctl.label}</span>
        <span className="mask-row__box">
        <input
          className="mask-row__num"
          type="number"
          min={ctl.min}
          max={ctl.max}
          step={ctl.step}
          value={draft ?? shown}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={(e) => commit(e.target.value)}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Enter') commit(e.currentTarget.value);
            if (e.key === 'Escape') setDraft(null);
          }}
          aria-label={ctl.label}
        />
        <span className="mask-row__unit">{ctl.unit}</span>
        <Stepper onStep={nudge} label={ctl.label} />
        </span>
        <button type="button" className="mask-row__reset" onClick={onReset} disabled={isDefault} title={`Reset ${ctl.label}`}>
          ↺
        </button>
      </div>
      <input
        type="range"
        min={ctl.min}
        max={ctl.max}
        step={ctl.step}
        value={ui}
        style={{ '--pct': `${pct}%` }}
        onPointerDown={() => checkpoint()}
        onChange={(e) => onChange(ctl.fromUi(parseFloat(e.target.value)))}
        aria-label={`${ctl.label} slider`}
      />
    </div>
  );
}

function MaskSettings({ clip, locked }) {
  const masks = getMasks(clip);
  const selId = useUI((u) => u.maskId);
  const active = masks.find((m) => m.id === selId) || masks[0];
  const add = (shape) => (locked ? requireFeature('masks') : addMask(clip.id, shape));
  return (
    <Section title="MASK" locked={locked} tier={2} right={active ? <button className="link-btn" onClick={() => resetMask(clip.id, active.id)}>Reset</button> : null}>
      <div className="mask-add">
        {MASK_SHAPES.map((s) => (
          <button key={s.id} type="button" onClick={() => add(s.id)} title={`Add ${s.name} mask`}>
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
              {MASK_ICONS[s.id]}
            </svg>
            + {s.name}
          </button>
        ))}
      </div>

      {masks.length > 0 && (
        <div className="mask-layers" role="listbox" aria-label="Mask layers">
          {masks.map((m) => (
            <div
              key={m.id}
              role="option"
              aria-selected={active?.id === m.id}
              className={`mask-layer ${active?.id === m.id ? 'is-active' : ''}`}
              onClick={() => selectMask(m.id)}
            >
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                {MASK_ICONS[m.shape]}
              </svg>
              <span className="mask-layer__name">{m.name}</span>
              {m.invert && <em>INV</em>}
              <button
                type="button"
                className="mask-layer__del"
                title="Delete mask"
                onClick={(e) => {
                  e.stopPropagation();
                  deleteMask(clip.id, m.id);
                }}
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}

      {!masks.length && <p className="insp-hint">Add a Rectangle or Ellipse mask. You can stack several mask layers on one clip.</p>}

      {active && !locked && (
        <div className="mask-settings">
          {MASK_CONTROLS.filter((c) => !c.shapes || c.shapes.includes(active.shape)).map((ctl) => (
            <MaskRow
              key={`${active.id}-${ctl.prop}`}
              ctl={ctl}
              value={active[ctl.prop]}
              onChange={(v) => setMaskValue(clip.id, active.id, ctl.prop, v, live)}
              onReset={() => resetMaskProp(clip.id, active.id, ctl.prop)}
              isDefault={Math.abs(active[ctl.prop] - MASK_DEFAULTS[ctl.prop]) < 1e-6}
            />
          ))}
          <Toggle label="Invert Mask" on={active.invert} onChange={(on) => setMaskValue(clip.id, active.id, 'invert', on)} />
          <p className="insp-hint">Drag on the preview: inside to move, corners to scale, edges for width/height, top handle to rotate{active.shape === 'rect' ? ', inner dot for radius' : ''}.</p>
        </div>
      )}
    </Section>
  );
}


function ProjectInspector() {
  const p = useProject();
  const total = projectDuration(p);
  return (
    <div className="insp-body fz">
      <FSection title="Project">
        <div className="fz-row fz-row--field">
          <span className="fz-row__lab">Aspect ratio</span>
          <select className="fz-select" value={p.aspect} onChange={(ev) => update((d) => void (d.aspect = ev.target.value))}>
            {Object.keys(ASPECTS).map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </div>
        <div className="fz-row fz-row--field">
          <span className="fz-row__lab">Background</span>
          <input className="fz-color" type="color" value={p.background} onChange={(ev) => update((d) => void (d.background = ev.target.value), live)} onPointerDown={checkpoint} aria-label="Background colour" />
          <span className="fz-row__val">{p.background.toUpperCase()}</span>
        </div>
        <div className="fz-kv">
          <span>Duration</span>
          <b>{formatTC(total)}</b>
          <span>Clips</span>
          <b>{p.clips.length}</b>
          <span>Media</span>
          <b>{p.media.length}</b>
          <span>Tracks</span>
          <b>{p.tracks.length}</b>
        </div>
      </FSection>
      <p className="fz-empty">Select a clip on the timeline to edit its Video, Audio, Color and Speed.</p>
    </div>
  );
}

const TABS = [
  ['video', 'Video'],
  ['audio', 'Audio'],
  ['color', 'Color'],
  ['speed', 'Speed'],
];
function Tabs({ tab }) {
  return (
    <header className="inspector__tabs ri-tabs" role="tablist">
      {TABS.map(([id, label]) => (
        <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'is-active' : ''} onClick={() => setUI({ inspTab: id })}>
          {label}
        </button>
      ))}
    </header>
  );
}
const TabEmpty = ({ children }) => <p className="ri-empty">{children}</p>;

export default function Inspector() {
  useProject();
  const selectedId = useUI((u) => u.selectedId);
  useUI((u) => u.version);
  const t = useTime();
  const clip = useProject((p) => p.clips.find((c) => c.id === selectedId));
  const media = useProject((p) => (clip ? p.media.find((m) => m.id === clip.mediaId) : null));
  const T = tier();
  const tab = useUI((u) => u.inspTab || 'video');
  const multi = useUI((u) => u.multiSel?.length || 0);

  if (!clip) {
    return (
      <aside className="inspector">
        <PanelResizer side="right" />
        <Tabs tab={tab} />
        {multi > 1 && (
          <TabEmpty>
            {multi} clips selected. Press Delete to remove them, Ctrl+C to copy them, or drag any one on the timeline to move them all. Click a clip or press Esc to select just one.
          </TabEmpty>
        )}
        <ProjectInspector />
      </aside>
    );
  }

  const visual = ['video', 'image', 'generated', 'color', 'text'].includes(clip.kind);
  // Audio tab: audio clips, and video clips that really carry sound (and haven't had it detached).
  const hasAudio = clip.kind === 'audio' || (clip.kind === 'video' && media?.hasAudio === true && !clip.audioDetached);
  const dur = clipDuration(clip);
  const set = (fn, opts) => setClip(clip.id, fn, opts);
  const lockedAt = (f) => !canUse(T, f);

  return (
    <aside className="inspector">
        <PanelResizer side="right" />
      <Tabs tab={tab} />
      <div className="insp-body">
        {tab === 'video' && visual && (
          <>
            <TransformSection clip={clip} t={t} />
            <CompositeSection clip={clip} t={t} blends={BLENDS} blendLocked={lockedAt('blendModes')} />
            {clip.kind !== 'text' && <CropSection clip={clip} />}
            <V2VideoTools clip={clip} />
            <AiTools clip={clip} t={t} />
          </>
        )}
        {tab === 'video' && clip.kind === 'split' && <SplitInspector clip={clip} />}
        {tab === 'video' && clip.kind === 'audio' && <TabEmpty>This is an audio clip. Adjust its volume, fades and EQ in the Audio tab.</TabEmpty>}
        {tab === 'video' && (
          <>
        {clip.kind === 'effect' && clip.fx?.type === 'filter' && (
          <Section title="FILTER LAYER">
            <label className="select-row">
              Filter
              <select
                value={clip.filter?.id || ''}
                onChange={(e) => {
                  const def = filterById(e.target.value);
                  if (!def || !requireTier(def.tier || 1, `${def.name} filter`)) return;
                  set((c) => {
                    c.filter = { id: def.id, amount: c.filter?.amount ?? 1 };
                    c.name = def.name;
                  });
                }}
              >
                {FILTERS.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                    {(f.tier || 1) > T ? ' 🔒' : ''}
                  </option>
                ))}
              </select>
            </label>
            <Slider label="Strength" value={clip.filter?.amount ?? 1} min={0} max={1} step={0.01} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => set((c) => void (c.filter = { ...(c.filter || {}), amount: v }), live)} />
            <Slider label="Opacity" value={clip.transform.opacity} min={0} max={1} step={0.01} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => set((c) => void (c.transform.opacity = v), live)} />
            <p className="insp-hint">Colours everything below it while it plays. Drag it on the timeline to move it, drag its ends to trim.</p>
          </Section>
        )}
        {clip.kind === 'effect' && clip.fx && clip.fx.type !== 'filter' && (
          <Section title="EFFECT LAYER">
            <label className="select-row">
              Effect
              <select
                value={clip.fx.type}
                onChange={(e) => {
                  const def = effectById(e.target.value);
                  if (!requireTier(def.tier, def.name)) return;
                  set((c) => {
                    c.fx.type = def.id;
                    c.name = def.name;
                  });
                }}
              >
                {EFFECTS.filter((fx) => (fx.cat === 'Templates' && !fx.hidden) || fx.id === clip.fx?.type).map((fx) => (
                  <option key={fx.id} value={fx.id}>
                    {fx.name}
                    {fx.tier > T ? ' 🔒' : ''}
                  </option>
                ))}
              </select>
            </label>
            <Slider label="Strength" value={clip.fx.amount ?? 1} min={0} max={1} step={0.01} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => set((c) => void (c.fx.amount = v), live)} />
            <Slider label="Opacity" value={clip.transform.opacity} min={0} max={1} step={0.01} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => set((c) => void (c.transform.opacity = v), live)} />
            <Slider
              label="Fade in"
              value={clip.transitionIn?.duration || 0}
              min={0}
              max={Math.min(3, dur / 2)}
              step={0.05}
              format={(v) => `${v.toFixed(2)}s`}
              onChange={(v) => set((c) => void (c.transitionIn = v > 0 ? { type: 'fade', duration: v } : null), live)}
            />
            <Slider
              label="Fade out"
              value={clip.transitionOut?.duration || 0}
              min={0}
              max={Math.min(3, dur / 2)}
              step={0.05}
              format={(v) => `${v.toFixed(2)}s`}
              onChange={(v) => set((c) => void (c.transitionOut = v > 0 ? { type: 'fade', duration: v } : null), live)}
            />
            <p className="insp-hint">Applies to every layer below it in the Video section while it plays.</p>
          </Section>
        )}

        {clip.kind === 'mograph' && clip.mg && (
          <Section title="MOTION GRAPHIC">
            <label className="select-row">
              Graphic
              <select value={clip.mg.type} onChange={(e) => set((c) => void (c.mg = { ...c.mg, type: e.target.value }))}>
                {MOGRAPH_TYPES.map((m) => (
                  <option key={m} value={m}>
                    {m.replace('-', ' ')}
                  </option>
                ))}
              </select>
            </label>
            <Slider label="Opacity" value={clip.transform.opacity} min={0} max={1} step={0.01} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => set((c) => void (c.transform.opacity = v), live)} />
            <Slider label="Vertical position" value={clip.mg.y ?? 0.5} min={0} max={1} step={0.01} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => set((c) => void (c.mg = { ...c.mg, y: v }), live)} />
            <p className="insp-hint">Animated graphic layer created by FLARE 1.0 — it renders in the preview and in the exported video.</p>
          </Section>
        )}

        {clip.kind === 'text' && clip.name === 'Caption' && (
          <Section title="CAPTIONS · ALL">
            <CaptionControls compact />
          </Section>
        )}

        {clip.kind === 'text' && clip.text && (
          <Section title="TEXT">
            <label className="select-row">
              Kinetic motion
              <select value={clip.text.motion || ''} onChange={(e) => set((c) => void (c.text = { ...c.text, motion: e.target.value || null }))}>
                <option value="">None (use Animation)</option>
                {KINETIC.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </label>
            <textarea className="insp-text" rows={3} value={clip.text.content} onFocus={checkpoint} onChange={(e) => set((c) => void (c.text.content = e.target.value), live)} />
            <div className="row2">
              <select value={clip.text.font} onChange={(e) => set((c) => void (c.text.font = e.target.value))}>
                {FONTS.map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </select>
              <select value={clip.text.weight} onChange={(e) => set((c) => void (c.text.weight = +e.target.value))}>
                {[300, 400, 500, 600, 700, 800].map((w) => (
                  <option key={w} value={w}>
                    {w}
                  </option>
                ))}
              </select>
            </div>
            <Slider label="Size" value={clip.text.size} min={16} max={260} step={1} format={(v) => `${Math.round(v)}`} onChange={(v) => set((c) => void (c.text.size = v), live)} />
            <Slider label="Letter spacing" value={clip.text.letter || 0} min={0} max={40} step={1} format={(v) => `${v}`} onChange={(v) => set((c) => void (c.text.letter = v), live)} />
            <Slider label="Position X" value={clip.text.x} min={0} max={1} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => set((c) => void (c.text.x = v), live)} />
            <Slider label="Position Y" value={clip.text.y} min={0} max={1} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => set((c) => void (c.text.y = v), live)} />
            <div className="row2">
              <label className="color-row">
                Color
                <input type="color" value={clip.text.color} onPointerDown={checkpoint} onChange={(e) => set((c) => void (c.text.color = e.target.value), live)} />
              </label>
              <Seg value={clip.text.align} onChange={(v) => set((c) => void (c.text.align = v))} options={[{ value: 'left', label: 'L' }, { value: 'center', label: 'C' }, { value: 'right', label: 'R' }]} />
            </div>
            <Toggle label="Background box" on={!!clip.text.bg} onChange={(on) => set((c) => void (c.text.bg = on ? 'rgba(5,6,26,0.62)' : null))} />
            <Toggle label="Shadow" on={clip.text.shadow} onChange={(on) => set((c) => void (c.text.shadow = on))} />
            {clip.text.design && (
              <label className="color-row">
                Accent colour
                <input type="color" value={clip.text.accent || '#ffd23f'} onPointerDown={checkpoint} onChange={(e) => set((c) => void (c.text.accent = e.target.value), live)} />
              </label>
            )}
            {clip.text.design && <p className="insp-hint">Line 1 is the title, line 2 the subtitle. Size scales the whole design.</p>}
            <Toggle label="All caps" on={!!clip.text.upper} onChange={(on) => set((c) => void (c.text.upper = on))} />
            <Toggle label="Italic" on={!!clip.text.italic} onChange={(on) => set((c) => void (c.text.italic = on))} />
            <div className="row2">
              <Toggle label="Outline" on={!!clip.text.stroke} onChange={(on) => set((c) => void (c.text.stroke = on ? '#000000' : null))} />
              {clip.text.stroke && (
                <label className="color-row">
                  <input type="color" value={clip.text.stroke} onPointerDown={checkpoint} onChange={(e) => set((c) => void (c.text.stroke = e.target.value), live)} aria-label="Outline colour" />
                </label>
              )}
            </div>
            <Slider label="Duration" value={dur} min={0.5} max={30} step={0.1} format={(v) => `${v.toFixed(1)}s`} onChange={(v) => set((c) => void (c.out = (c.in || 0) + v * (c.speed || 1)), live)} />
            <label className="select-row">
              Animation
              <select
                value={clip.text.animation}
                onChange={(e) => {
                  const a = TITLE_ANIMATIONS.find((x) => x.id === e.target.value);
                  if (a.tier > T && !requireFeature('titleAnimations')) return;
                  set((c) => void (c.text.animation = a.id));
                }}
              >
                {TITLE_ANIMATIONS.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                    {a.tier > T ? ' 🔒' : ''}
                  </option>
                ))}
              </select>
            </label>
          </Section>
        )}
        {clip.kind === 'text' && clip.text && (
          <Section title="Title Effects">
            <TitleFxPicker text={clip.text} onSet={(k, v, isLive) => set((c) => void (c.text[k] = v), isLive ? live : undefined)} />
          </Section>
        )}

          </>
        )}

        {tab === 'speed' && !(clip.kind === 'video' || clip.kind === 'audio' || clip.kind === 'generated') && <TabEmpty>Speed applies to video, audio and generated clips.</TabEmpty>}
        {tab === 'speed' && (clip.kind === 'video' || clip.kind === 'audio' || clip.kind === 'generated') && (
          <div className="fz">
            <FSection title="Uniform speed">
              <FRow
                label="Speed"
                value={clip.speed}
                min={0.25}
                max={4}
                step={0.05}
                disabled={lockedAt('speed')}
                display={`${clip.speed.toFixed(2)}x`}
                onChange={(v) => requireFeature('speed') && set((c) => void (c.speed = v), live)}
              />
              <div className="fz-chips">
                {[0.25, 0.5, 1, 1.5, 2, 4].map((v) => (
                  <button key={v} className={Math.abs(clip.speed - v) < 0.001 ? 'is-on' : ''} onClick={() => requireFeature('speed') && set((c) => void (c.speed = v))}>
                    {v}x
                  </button>
                ))}
              </div>
              <div className="fz-kv">
                <span>Duration</span>
                <b>{formatTC(dur)}</b>
              </div>
            </FSection>
          </div>
        )}

        {tab === 'audio' && !hasAudio && (
          <TabEmpty>{clip.kind === 'split' ? 'Each frame plays its own video sound — turn a frame’s audio on or off in the Video tab.' : clip.kind === 'video' && media?.hasAudio === true && clip.audioDetached ? 'This clip’s audio is detached — select the audio clip on the audio track to edit it.' : 'This clip has no audio.'}</TabEmpty>
        )}
        {tab === 'audio' && hasAudio && <AudioInspector clip={clip} t={t} locked={lockedAt('proAudio')} />}

        {tab === 'color' && (visual && clip.kind !== 'text' ? <ColorModes clip={clip} /> : <TabEmpty>Colour grading applies to video, image and background clips.</TabEmpty>)}

        {tab === 'video' && (
          <>
        {visual && clip.kind !== 'text' && (
          <Section title="EFFECTS" right={<button className="link-btn" onClick={() => setUI({ panel: 'effects' })}>+ Add</button>}>
            {clip.effects.length === 0 && <p className="insp-hint">No effects yet — open Effects and click one.</p>}
            {clip.effects.map((fx) => {
              const def = effectById(fx.type);
              if (def?.vfx) return <VfxInspectorRow key={fx.id} clip={clip} fx={fx} dur={dur} onRemove={() => set((c) => void (c.effects = c.effects.filter((e) => e.id !== fx.id)))} />;
              return (
                <div key={fx.id} className="fx-row">
                  <span className="fx-row__sw" style={{ background: gradient(def.swatch, '135deg') }} />
                  <div className="fx-row__body">
                    <Slider label={def.name} value={fx.amount} min={0} max={1} step={0.01} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => set((c) => void (c.effects.find((e) => e.id === fx.id).amount = v), live)} />
                  </div>
                  <button className="fx-row__x" onClick={() => set((c) => void (c.effects = c.effects.filter((e) => e.id !== fx.id)))} title="Remove effect">
                    ×
                  </button>
                </div>
              );
            })}
          </Section>
        )}

        {visual && clip.kind !== 'text' && (
          <Section title="FILTER" right={<button className="link-btn" onClick={() => setUI({ panel: 'filters' })}>{clip.filter ? 'Change' : '+ Add'}</button>}>
            {!clip.filter || !filterById(clip.filter.id) ? (
              <p className="insp-hint">No filter yet — open Filters and click one.</p>
            ) : (
              <div className="fx-row">
                <span className="fx-row__sw fx-row__sw--photo" style={{ backgroundImage: `url(${filterById(clip.filter.id).photo})`, filter: filterCss(filterById(clip.filter.id), 1) || undefined }} />
                <div className="fx-row__body">
                  <Slider label={filterById(clip.filter.id).name} value={clip.filter.amount ?? 1} min={0} max={1} step={0.01} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => set((c) => void (c.filter.amount = v), live)} />
                </div>
                <button className="fx-row__x" onClick={() => set((c) => void (c.filter = null))} title="Remove filter">
                  ×
                </button>
              </div>
            )}
          </Section>
        )}

        {visual && (
          <Section title="TRANSITIONS">
            {['transitionIn', 'transitionOut'].map((k) => (
              <div key={k} className="tr-row">
                <span>{k === 'transitionIn' ? 'In' : 'Out'}</span>
                <select
                  value={clip[k]?.type || ''}
                  onChange={(e) => {
                    const v = e.target.value;
                    if (!v) return set((c) => void (c[k] = null));
                    const def = transitionById(v);
                    if (!requireTier(def.tier, def.name)) return;
                    const d = clip[k]?.duration || Math.min(0.8, dur / 2);
                    set((c) => void (c[k] = { ...(c[k] || {}), type: v, duration: d }));
                    showTransition(clip, k, d);
                  }}
                >
                  <option value="">None</option>
                  {TRANSITIONS.filter((tr) => (tr.fx && !tr.hidden) || tr.id === clip[k]?.type).map((tr) => (
                    <option key={tr.id} value={tr.id}>
                      {tr.name}
                      {tr.sfx ? ' (with sound)' : ''}
                      {tr.tier > T ? ' 🔒' : ''}
                    </option>
                  ))}
                </select>
                {clip[k] ? (
                  <TrDuration
                    value={clip[k].duration}
                    max={Math.max(0.1, dur / 2)}
                    onCommit={(v) => {
                      set((c) => void (c[k] && (c[k].duration = v)));
                      showTransition(clip, k, v);
                    }}
                  />
                ) : (
                  <span className="tr-dur tr-dur--off" aria-hidden="true">—</span>
                )}
              </div>
            ))}
          </Section>
        )}

        {visual && clip.kind !== 'text' && <MaskSettings clip={clip} locked={lockedAt('masks')} />}

          </>
        )}
      </div>
      <footer className="insp-foot">
        <Icon name="keyframe" size={10} fill color="#FFA35C" /> {Object.values(clip.keyframes || {}).reduce((n, a) => n + (a?.length || 0), 0)} keyframes · {clip.effects.length} effects
      </footer>
    </aside>
  );
}
