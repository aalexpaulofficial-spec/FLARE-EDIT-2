import { useEffect, useRef, useState } from 'react';
import { TEXT_FX, paintTextFxTile } from '../engine/textfx.js';
import { Slider } from './ui.jsx';

const PHASES = [
  ['in', 'In', 'fxIn'],
  ['out', 'Out', 'fxOut'],
  ['loop', 'Loop', 'fxLoop'],
];

/** One animated preview tile ("ABCD" on black). Still until hovered, like the library cards. */
function FxTile({ phase, item, on, onPick }) {
  const ref = useRef(null);
  const [hover, setHover] = useState(false);
  useEffect(() => {
    const c = ref.current;
    if (!c) return undefined;
    const g = c.getContext('2d');
    if (!hover) {
      paintTextFxTile(g, c.width, c.height, phase, item.id, 0, true);
      return undefined;
    }
    let raf = 0;
    const t0 = performance.now();
    const loop = (now) => {
      paintTextFxTile(g, c.width, c.height, phase, item.id, (now - t0) / 1000);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [hover, phase, item.id]);
  return (
    <button
      type="button"
      className={`tfx-tile${on ? ' is-on' : ''}`}
      title={item.name}
      onClick={onPick}
      onPointerEnter={() => setHover(true)}
      onPointerLeave={() => setHover(false)}
    >
      <canvas ref={ref} width={144} height={144} aria-hidden="true" />
      <span>{item.name}</span>
    </button>
  );
}

/**
 * Title Effects — In / Out / Loop text animations for the selected title clip.
 * `text` is clip.text; `onSet(key, value, live?)` writes one field.
 */
export default function TitleFxPicker({ text, onSet }) {
  const [phase, setPhase] = useState('in');
  const [cat, setCat] = useState({ in: 'Trending', out: 'Trending', loop: 'Trending' });
  const def = TEXT_FX[phase];
  const key = PHASES.find((p) => p[0] === phase)[2];
  const current = text[key] || 'none';
  const items = def.items.filter((x) => x.cat === cat[phase]);
  const pick = (id) => onSet(key, id === 'none' ? null : id);
  return (
    <div className="tfx">
      <div className="tfx-tabs" role="tablist">
        {PHASES.map(([id, label, k]) => (
          <button key={id} role="tab" aria-selected={phase === id} className={phase === id ? 'is-on' : ''} onClick={() => setPhase(id)}>
            {label}
            {text[k] ? <i className="tfx-dot" /> : null}
          </button>
        ))}
      </div>
      <div className="tfx-chips">
        {def.cats.map((c) => (
          <button key={c} className={cat[phase] === c ? 'is-on' : ''} onClick={() => setCat((s) => ({ ...s, [phase]: c }))}>
            {c}
          </button>
        ))}
      </div>
      <div className="tfx-grid">
        <FxTile phase={phase} item={{ id: 'none', name: 'None' }} on={current === 'none'} onPick={() => pick('none')} />
        {items.map((it) => (
          <FxTile key={it.id} phase={phase} item={it} on={current === it.id} onPick={() => pick(it.id)} />
        ))}
      </div>
      {phase === 'in' && text.fxIn && <Slider label="In duration" value={text.fxInDur || 1} min={0.2} max={3} step={0.1} format={(v) => `${v.toFixed(1)}s`} onChange={(v) => onSet('fxInDur', v, true)} />}
      {phase === 'out' && text.fxOut && <Slider label="Out duration" value={text.fxOutDur || 0.8} min={0.2} max={3} step={0.1} format={(v) => `${v.toFixed(1)}s`} onChange={(v) => onSet('fxOutDur', v, true)} />}
      {phase === 'loop' && text.fxLoop && <Slider label="Loop speed" value={text.fxLoopSpeed || 1} min={0.25} max={3} step={0.05} format={(v) => `${v.toFixed(2)}×`} onChange={(v) => onSet('fxLoopSpeed', v, true)} />}
    </div>
  );
}
