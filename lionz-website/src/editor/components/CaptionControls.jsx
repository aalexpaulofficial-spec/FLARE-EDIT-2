import { useState } from 'react';
import { useProject, checkpoint } from '../store.js';
import { engine } from '../engine/engine.js';
import { CAPTION_FONTS, CAPTION_MOTIONS, captionGroups, setCaptionSettings, setCaptionsEnabled, editCaption, deleteCaption, resetCaptionEdits } from '../ai/shorts/captions.js';

const toHex = (c) => {
  const m = String(c).match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  return m ? `#${[m[1], m[2], m[3]].map((x) => (+x).toString(16).padStart(2, '0')).join('')}` : String(c).slice(0, 7);
};
const hexA = (hex, a) => `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${a})`;
const fmt = (s) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;

function Range({ label, value, min, max, step, format, onChange }) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <label className="cc-range">
      <span>
        {label}
        <b>{format ? format(value) : value}</b>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        style={{ '--pct': `${pct}%` }}
        onPointerDown={() => checkpoint()}
        onChange={(e) => onChange(parseFloat(e.target.value))}
      />
    </label>
  );
}

function TimeInput({ value, onCommit }) {
  const [v, setV] = useState(null);
  return (
    <input
      className="cc-time"
      type="number"
      step="0.05"
      min="0"
      value={v ?? value.toFixed(2)}
      onChange={(e) => setV(e.target.value)}
      onBlur={(e) => {
        const n = parseFloat(e.target.value);
        if (Number.isFinite(n) && Math.abs(n - value) > 0.001) onCommit(n);
        setV(null);
      }}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
    />
  );
}

/**
 * Editable captions: style for all captions + a list to fix words and timing.
 * `compact` = Inspector layout.
 */
export default function CaptionControls({ compact = false }) {
  const p = useProject();
  const cap = p.captions;
  const [showList, setShowList] = useState(!compact);
  if (!cap) {
    return <p className="cc-empty">No captions yet — create an edit with FLARE 1.0 on a clip with speech.</p>;
  }
  const s = cap.settings;
  const groups = captionGroups(p);
  const set = (patch, live = false) => setCaptionSettings(patch, { live });
  const on = cap.enabled !== false;
  return (
    <div className={`cc ${compact ? 'cc--compact' : ''}`}>
      <div className="cc-head">
        <span>
          {groups.length} captions · synced to each spoken word{cap.edits ? ' · edited' : ''}
        </span>
        <button className={`cc-switch ${on ? 'is-on' : ''}`} onClick={() => setCaptionsEnabled(!on)} aria-pressed={on} title="Show / hide captions">
          <i />
        </button>
      </div>
      {on && (
        <>
          <div className="cc-grid">
            <label className="cc-field">
              Font
              <select value={s.font} onChange={(e) => set({ font: e.target.value })}>
                {CAPTION_FONTS.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </label>
            <label className="cc-field">
              Animation
              <select value={s.motion} onChange={(e) => set({ motion: e.target.value })}>
                {CAPTION_MOTIONS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="cc-seg">
            {[
              [500, 'Regular'],
              [700, 'Bold'],
              [800, 'Black'],
            ].map(([w, n]) => (
              <button key={w} className={s.weight === w ? 'is-on' : ''} onClick={() => set({ weight: w })}>
                {n}
              </button>
            ))}
          </div>
          <Range label="Size" value={s.size} min={28} max={130} step={1} format={(v) => `${Math.round(v)}`} onChange={(v) => set({ size: v }, true)} />
          <div className="cc-colors">
            <label>
              <input type="color" value={s.color.startsWith('#') ? s.color.slice(0, 7) : '#ffffff'} onFocus={() => checkpoint()} onChange={(e) => set({ color: e.target.value, gradient: null }, true)} />
              Text
            </label>
            <label>
              <input type="color" value={(s.emphasisColor || '#ffe27a').slice(0, 7)} onFocus={() => checkpoint()} onChange={(e) => set({ emphasisColor: e.target.value, highlight: e.target.value }, true)} />
              Key word
            </label>
            <button className={`cc-chip ${s.emphasis ? 'is-on' : ''}`} onClick={() => set({ emphasis: !s.emphasis })} title="Highlight the word FLARE 1.0 rated most important in each caption">
              Highlight key words
            </button>
          </div>
          <div className="cc-pos">
            <span>Position</span>
            {[
              ['Top', 0.16],
              ['Middle', 0.5],
              ['Lower', 0.74],
              ['Bottom', 0.86],
            ].map(([n, y]) => (
              <button key={n} className={Math.abs(s.y - y) < 0.03 ? 'is-on' : ''} onClick={() => set({ y })}>
                {n}
              </button>
            ))}
          </div>
          <Range label="Vertical" value={s.y} min={0.08} max={0.94} step={0.01} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => set({ y: v }, true)} />
          <div className="cc-seg">
            {[
              ['as-is', 'As spoken'],
              ['lower', 'lowercase'],
              ['upper', 'UPPERCASE'],
            ].map(([m, n]) => (
              <button key={m} className={s.caseMode === m ? 'is-on' : ''} onClick={() => set({ caseMode: m })}>
                {n}
              </button>
            ))}
          </div>
          <div className="cc-seg">
            <button className={s.stroke ? 'is-on' : ''} onClick={() => set({ stroke: s.stroke ? null : 'rgba(0,0,0,0.85)' })}>
              Outline
            </button>
            <button className={s.bg ? 'is-on' : ''} onClick={() => set({ bg: s.bg ? null : 'rgba(8,8,16,0.55)' })}>
              Background
            </button>
            <button className={s.shadow ? 'is-on' : ''} onClick={() => set({ shadow: !s.shadow })}>
              Shadow
            </button>
            <button className={s.trackBox ? 'is-on' : ''} onClick={() => set({ trackBox: s.trackBox ? null : 'rgba(123,77,255,0.85)' })} title="A highlight box glides under each word as it is spoken">
              Track word
            </button>
          </div>
          {s.trackBox && (
            <div className="cc-colors">
              <label>
                <input type="color" value={toHex(s.trackBox)} onFocus={() => checkpoint()} onChange={(e) => set({ trackBox: hexA(e.target.value, 0.85) }, true)} />
                Highlight box
              </label>
            </div>
          )}
          <Range label="Words per caption" value={s.maxWords} min={1} max={7} step={1} onChange={(v) => set({ maxWords: v })} />
          <Range label="Timing offset" value={s.offset} min={-0.6} max={0.6} step={0.02} format={(v) => `${v > 0 ? '+' : ''}${v.toFixed(2)}s`} onChange={(v) => set({ offset: v }, true)} />

          <button className="cc-toggle" onClick={() => setShowList((x) => !x)}>
            {showList ? '▾' : '▸'} Edit text & timing
          </button>
          {showList && (
            <div className="cc-list">
              {groups.map((g, i) => (
                <div key={`${i}:${g.start}`} className="cc-row">
                  <button className="cc-row__time" onClick={() => engine.seek(g.start + 0.01)} title="Jump to this caption">
                    {fmt(g.start)}
                  </button>
                  <input
                    className="cc-row__text"
                    defaultValue={g.text}
                    onBlur={(e) => e.target.value.trim() && e.target.value !== g.text && editCaption(i, { text: e.target.value.trim() })}
                    onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                  />
                  <TimeInput value={g.start} onCommit={(v) => editCaption(i, { start: v })} />
                  <TimeInput value={g.end} onCommit={(v) => editCaption(i, { end: v })} />
                  <button className="cc-row__del" onClick={() => deleteCaption(i)} aria-label="Delete caption">
                    ×
                  </button>
                </div>
              ))}
              {cap.edits && (
                <button className="cc-reset" onClick={resetCaptionEdits}>
                  Reset to FLARE 1.0 word timing
                </button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
