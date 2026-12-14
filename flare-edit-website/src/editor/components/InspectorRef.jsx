/*
 * Reference-style inspector sections: Transform · Composting · Crop.
 * Section checkboxes really switch the section on/off in the renderer (clip.off),
 * ◇ diamonds add/remove a keyframe at the playhead.
 */
import { useRef, useState } from 'react';
import { checkpoint, ASPECTS, useProject } from '../store.js';
import { setClip, setTransform, toggleKeyframe, requireFeature } from '../actions.js';
import { kfValue } from '../engine/engine.js';
import { Stepper } from './ui.jsx';

const live = { history: false };

export function Check({ on, onChange, label }) {
  return (
    <button type="button" className={`ri-check ${on ? 'is-on' : ''}`} role="checkbox" aria-checked={on} aria-label={label} onClick={(e) => (e.stopPropagation(), onChange(!on))}>
      {on && (
        <svg viewBox="0 0 12 12" aria-hidden="true">
          <path d="M2.6 6.3l2.3 2.3 4.6-5" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
    </button>
  );
}

export function Diamond({ active, onClick, disabled, title = 'Add / remove keyframe at the playhead' }) {
  return (
    <button type="button" className={`ri-kf ${active ? 'is-on' : ''}`} onClick={onClick} disabled={disabled} title={disabled ? 'Not keyframable' : title} aria-label={title}>
      <svg viewBox="0 0 12 12" aria-hidden="true">
        <path d="M6 1.2 10.8 6 6 10.8 1.2 6z" fill={active ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.1" strokeLinejoin="round" />
      </svg>
    </button>
  );
}

/** Collapsible section with the reference's purple checkbox + chevron. */
export function RefSection({ title, on, onToggle, children, defaultOpen = true }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className={`ri-sec ${on === false ? 'is-off' : ''}`}>
      <header className="ri-sec__head" onClick={() => setOpen((o) => !o)}>
        {on !== undefined && <Check on={on} onChange={onToggle} label={`${title} on/off`} />}
        <span className="ri-sec__title">{title}</span>
        <svg className={`ri-sec__chev ${open ? 'is-open' : ''}`} viewBox="0 0 12 12" aria-hidden="true">
          <path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </header>
      {open && <div className="ri-sec__body">{children}</div>}
    </section>
  );
}

function NumField({ value, unit, onCommit, step = 1, decimals = 2 }) {
  const [v, setV] = useState(null);
  return (
    <label className="ri-num">
      <input
        type="number"
        step={step}
        value={v ?? value.toFixed(decimals)}
        onFocus={() => checkpoint()}
        onChange={(e) => {
          setV(e.target.value);
          const n = parseFloat(e.target.value);
          if (Number.isFinite(n)) onCommit(n);
        }}
        onBlur={() => setV(null)}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      />
      {unit && <span>{unit}</span>}
      <Stepper label={unit === 'px' ? 'position' : 'value'} onStep={(d) => (setV(null), onCommit(+(value + d * step).toFixed(decimals)))} />
    </label>
  );
}

export function RangeRow({ label, value, min, max, step, onChange, display, kf }) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <div className={`ri-range ${label?.length > 2 ? 'ri-range--named' : ''}`}>
      {label && <span className="ri-range__lab">{label}</span>}
      <input type="range" min={min} max={max} step={step} value={value} style={{ '--pct': `${pct}%` }} onPointerDown={() => checkpoint()} onChange={(e) => onChange(parseFloat(e.target.value))} />
      <span className="ri-range__val">{display}</span>
      {kf}
    </div>
  );
}

/** Rotation dial: drag around the knob to rotate. */
function Dial({ value, onChange }) {
  const ref = useRef(null);
  const start = (e) => {
    e.preventDefault();
    checkpoint();
    const r = ref.current.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const move = (ev) => {
      const a = (Math.atan2(ev.clientY - cy, ev.clientX - cx) * 180) / Math.PI + 90;
      let d = Math.round(((a + 540) % 360) - 180);
      if (ev.shiftKey) d = Math.round(d / 15) * 15;
      onChange(d);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    move(e);
  };
  return (
    <span ref={ref} className="ri-dial" onPointerDown={start} title="Drag to rotate (Shift = 15° steps)">
      <i style={{ transform: `rotate(${value}deg)` }} />
    </span>
  );
}

const Btn = ({ title, onClick, children, on }) => (
  <button type="button" className={`ri-iconbtn ${on ? 'is-on' : ''}`} title={title} aria-label={title} onClick={onClick}>
    {children}
  </button>
);

export function TransformSection({ clip, t }) {
  const aspect = useProject((p) => p.aspect);
  const [PW, PH] = ASPECTS[aspect] || ASPECTS['16:9'];
  const tr = clip.transform;
  const kf = clip.keyframes || {};
  const local = t - clip.start;
  const val = (p) => kfValue(kf[p], local, tr[p]);
  const isKf = (p) => kf[p]?.some((f) => Math.abs(f.t - local) < 0.05);
  const on = !clip.off?.transform;
  const setOff = (v) => setClip(clip.id, (c) => void (c.off = { ...c.off, transform: !v }));
  const scale = val('scale');
  const sx = tr.sx ?? 1;
  const sy = tr.sy ?? 1;
  // Quarter-turn rotation, normalised to (-180°, 180°] so the dial and keyframes stay tidy.
  const rotate90 = (deg) => {
    let r = (Math.round(val('rotation')) + deg) % 360;
    if (r > 180) r -= 360;
    if (r <= -180) r += 360;
    setTransform(clip.id, 'rotation', r);
  };
  return (
    <RefSection title="Transform" on={on} onToggle={setOff}>
      <div className="ri-row ri-row--head">
        <span className="ri-lab">Position</span>
        <Diamond
          active={isKf('x') || isKf('y')}
          onClick={() => {
            toggleKeyframe(clip.id, 'x');
            toggleKeyframe(clip.id, 'y');
          }}
        />
      </div>
      <div className="ri-row">
        <span className="ri-axis">X</span>
        <NumField value={val('x') * PW} unit="px" onCommit={(n) => setTransform(clip.id, 'x', n / PW, live)} />
      </div>
      <div className="ri-row">
        <span className="ri-axis">Y</span>
        <NumField value={val('y') * PH} unit="px" onCommit={(n) => setTransform(clip.id, 'y', n / PH, live)} />
      </div>

      <div className="ri-row ri-row--head">
        <span className="ri-lab">Rotate</span>
      </div>
      <div className="ri-row">
        <Dial value={val('rotation')} onChange={(d) => setTransform(clip.id, 'rotation', d, live)} />
        <NumField value={val('rotation')} unit="" decimals={0} onCommit={(n) => setTransform(clip.id, 'rotation', Math.max(-360, Math.min(360, n)), live)} />
        <span className="ri-deg">°</span>
        <Diamond active={isKf('rotation')} onClick={() => toggleKeyframe(clip.id, 'rotation')} />
      </div>

      <div className="ri-row ri-row--head">
        <span className="ri-lab">Scale</span>
      </div>
      <RangeRow
        label="X"
        value={scale * sx}
        min={0.1}
        max={3}
        step={0.01}
        display={`${Math.round(scale * sx * 100)}%`}
        onChange={(v) => setClip(clip.id, (c) => void (c.transform.sx = +(v / Math.max(0.01, scale)).toFixed(4)), live)}
        kf={<Diamond active={isKf('scale')} onClick={() => toggleKeyframe(clip.id, 'scale')} />}
      />
      <RangeRow
        label="Y"
        value={scale * sy}
        min={0.1}
        max={3}
        step={0.01}
        display={`${Math.round(scale * sy * 100)}%`}
        onChange={(v) => setClip(clip.id, (c) => void (c.transform.sy = +(v / Math.max(0.01, scale)).toFixed(4)), live)}
        kf={<Diamond active={isKf('scale')} onClick={() => toggleKeyframe(clip.id, 'scale')} />}
      />

      <div className="ri-row ri-flip">
        <span className="ri-lab">Flip</span>
        <div className="ri-flip__group" role="group" aria-label="Flip and rotate">
          <Btn title="Flip horizontal" on={tr.flipX} onClick={() => setClip(clip.id, (c) => void (c.transform.flipX = !c.transform.flipX))}>
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round">
              <path d="M10 3v14" />
              <path d="M8 5 3 15h5z" />
              <path d="M12 5l5 10h-5z" />
            </svg>
          </Btn>
          <Btn title="Flip vertical" on={tr.flipY} onClick={() => setClip(clip.id, (c) => void (c.transform.flipY = !c.transform.flipY))}>
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round">
              <path d="M3 10h14" />
              <path d="M5 8 15 3v5z" />
              <path d="M5 12l10 5v-5z" />
            </svg>
          </Btn>
          <Btn title="Rotate 90° clockwise" onClick={() => rotate90(90)}>
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
              <rect x="4" y="8" width="9" height="9" rx="2" />
              <path d="M9 4.5h3.5a3 3 0 0 1 3 3V11" />
              <path d="M13.5 9.2 15.5 11l2-1.8" />
            </svg>
          </Btn>
          <Btn title="Rotate 90° counter-clockwise" onClick={() => rotate90(-90)}>
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
              <rect x="7" y="8" width="9" height="9" rx="2" />
              <path d="M11 4.5H7.5a3 3 0 0 0-3 3V11" />
              <path d="M6.5 9.2 4.5 11l-2-1.8" />
            </svg>
          </Btn>
        </div>
      </div>
      {clip.kind !== 'text' && (
        <div className="ri-seg">
          {[
            ['cover', 'Fill frame'],
            ['contain', 'Fit'],
          ].map(([v, l]) => (
            <button key={v} className={clip.fit === v ? 'is-on' : ''} onClick={() => setClip(clip.id, (c) => void (c.fit = v))}>
              {l}
            </button>
          ))}
        </div>
      )}
    </RefSection>
  );
}

export function CompositeSection({ clip, t, blends, blendLocked }) {
  const kf = clip.keyframes || {};
  const local = t - clip.start;
  const op = kfValue(kf.opacity, local, clip.transform.opacity);
  const isKf = kf.opacity?.some((f) => Math.abs(f.t - local) < 0.05);
  const on = !clip.off?.composite;
  return (
    <RefSection title="Composting" on={on} onToggle={(v) => setClip(clip.id, (c) => void (c.off = { ...c.off, composite: !v }))}>
      <div className="ri-row ri-row--head">
        <span className="ri-lab">Blend Mode</span>
        <Diamond disabled />
      </div>
      <div className="ri-select" id="fe-blend-mode" data-search-target="blend">
        <select
          value={clip.blend || 'source-over'}
          aria-label="Blend mode"
          onChange={(e) => {
            const adv = blends.find(([v]) => v === e.target.value)?.[2];
            if (adv && blendLocked && !requireFeature('blendModes')) return;
            setClip(clip.id, (c) => void (c.blend = e.target.value));
          }}
        >
          <optgroup label="Basic">
            {blends.filter((b) => !b[2]).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </optgroup>
          <optgroup label={blendLocked ? 'Advanced · PRO' : 'Advanced'}>
            {blends.filter((b) => b[2]).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
                {blendLocked ? ' 🔒' : ''}
              </option>
            ))}
          </optgroup>
        </select>
      </div>
      <div className="ri-row ri-row--head">
        <span className="ri-lab">Opacity</span>
        <Diamond active={isKf} onClick={() => toggleKeyframe(clip.id, 'opacity')} />
      </div>
      <RangeRow value={op} min={0} max={1} step={0.01} display={`${Math.round(op * 100)}%`} onChange={(v) => setTransform(clip.id, 'opacity', v, live)} />
      {clip.rect && (
        <button className="ri-link" onClick={() => setClip(clip.id, (c) => void (c.rect = null))}>
          Remove from split-screen layout
        </button>
      )}
    </RefSection>
  );
}

export function CropSection({ clip }) {
  const aspect = useProject((p) => p.aspect);
  const [PW, PH] = ASPECTS[aspect] || ASPECTS['16:9'];
  const cr = clip.crop || { type: 'trim', l: 0, r: 0, t: 0, b: 0 };
  const on = !clip.off?.crop;
  const setCrop = (patch, opts) => setClip(clip.id, (c) => void (c.crop = { type: 'trim', l: 0, r: 0, t: 0, b: 0, ...c.crop, ...patch }), opts);
  const edge = (k, label, full) => (
    <RangeRow key={k} label={label} value={cr[k] || 0} min={0} max={0.45} step={0.005} display={`${Math.round((cr[k] || 0) * full)} px`} onChange={(v) => setCrop({ [k]: v }, live)} kf={<Diamond disabled />} />
  );
  return (
    <RefSection title="Crop" on={on} onToggle={(v) => setClip(clip.id, (c) => void (c.off = { ...c.off, crop: !v }))}>
      <div className="ri-row ri-row--head">
        <span className="ri-lab">Type</span>
        <Diamond disabled />
      </div>
      <div className="ri-select">
        <select value={cr.type || 'trim'} onChange={(e) => setCrop({ type: e.target.value })}>
          <option value="trim">Trim</option>
          <option value="fill">Fill</option>
        </select>
      </div>
      <div className="ri-row ri-row--head">
        <span className="ri-lab">Edges</span>
      </div>
      {edge('l', 'Left', PW)}
      {edge('r', 'Right', PW)}
      {edge('t', 'Top', PH)}
      {edge('b', 'Bottom', PH)}
      {(cr.l || cr.r || cr.t || cr.b) > 0 && (
        <button className="ri-link" onClick={() => setCrop({ l: 0, r: 0, t: 0, b: 0 })}>
          Reset crop
        </button>
      )}
    </RefSection>
  );
}
