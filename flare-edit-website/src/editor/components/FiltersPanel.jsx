import { useEffect, useRef, useState } from 'react';
import { useUI, useProject } from '../store.js';
import { engine } from '../engine/engine.js';
import { FILTERS, FILTER_CATS, filterById, paintFilterThumb } from '../engine/filters.js';
import { applyFilter, applyFilterToAll, setFilterAmount, removeFilter } from '../actions.js';
import { loadImg } from './FxLibrary.jsx';
import { Slider, PlanTag } from './ui.jsx';

const FILTERABLE = new Set(['video', 'image', 'generated', 'color']);

/** Hovering a tile previews the look on the selected clip in the player (never saved, never exported). */
function previewOn(clipId, id) {
  engine.filterPreview = clipId ? { clipId, id } : null;
  engine.requestDraw();
}
function previewOff() {
  if (!engine.filterPreview) return;
  engine.filterPreview = null;
  engine.requestDraw();
}

/** One filter tile: the category photo graded with the look; hover = before/after wipe + live preview on the clip. */
function FilterTile({ f, on, clipId, onApply, onDragStart }) {
  const ref = useRef(null);
  const [img, setImg] = useState(null);
  const hover = useRef(false);
  useEffect(() => {
    let live = true;
    loadImg(f.photo).then((i) => live && setImg(i));
    return () => {
      live = false;
    };
  }, [f.photo]);
  useEffect(() => {
    const c = ref.current;
    if (!c || !img) return undefined;
    // The graded still, painted once the tile scrolls into view.
    const graded = document.createElement('canvas');
    graded.width = c.width;
    graded.height = c.height;
    const plain = document.createElement('canvas');
    plain.width = c.width;
    plain.height = c.height;
    let ready = false;
    const prep = () => {
      if (ready) return;
      ready = true;
      paintFilterThumb(graded, img, f, 1);
      paintFilterThumb(plain, img, null);
    };
    const g = c.getContext('2d');
    const still = () => {
      prep();
      g.clearRect(0, 0, c.width, c.height);
      g.drawImage(graded, 0, 0);
    };
    let raf = 0;
    let t0 = 0;
    const loop = (now) => {
      if (!hover.current) return still();
      t0 ||= now;
      // Before / after wipe: original on the left of the line, the look on the right.
      const ph = ((now - t0) / 1800) % 2;
      const x = Math.round(c.width * (0.12 + 0.76 * (ph < 1 ? ph : 2 - ph)));
      g.clearRect(0, 0, c.width, c.height);
      g.drawImage(graded, 0, 0);
      g.drawImage(plain, 0, 0, x, c.height, 0, 0, x, c.height);
      g.fillStyle = 'rgba(255,255,255,0.9)';
      g.fillRect(x - 1, 0, 2, c.height);
      raf = requestAnimationFrame(loop);
    };
    let io = null;
    if (typeof IntersectionObserver === 'function') {
      io = new IntersectionObserver((ents) => {
        if (ents.some((e) => e.isIntersecting)) {
          io.disconnect();
          if (!hover.current) still();
        }
      });
      io.observe(c);
    } else still();
    const el = c.parentElement;
    const enter = () => {
      hover.current = true;
      prep();
      t0 = 0;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(loop);
    };
    const leave = () => {
      hover.current = false;
    };
    el.addEventListener('pointerenter', enter);
    el.addEventListener('pointerleave', leave);
    return () => {
      io?.disconnect();
      cancelAnimationFrame(raf);
      el.removeEventListener('pointerenter', enter);
      el.removeEventListener('pointerleave', leave);
    };
  }, [img, f]);

  return (
    <div className={`fxc flt-tile${on ? ' is-on' : ''}`} title={`${f.name} — click to apply${clipId ? '' : ' (select a clip first)'}, or drag onto a clip`}>
      <div
        className="fxc__thumb"
        draggable
        onDragStart={(e) => onDragStart(e, { type: 'filter', id: f.id })}
        onClick={onApply}
        onPointerEnter={() => clipId && previewOn(clipId, f.id)}
        onPointerLeave={previewOff}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => e.key === 'Enter' && onApply()}
        aria-pressed={on}
        aria-label={`Apply filter ${f.name}`}
      >
        <canvas ref={ref} width={240} height={136} />
        <PlanTag tier={f.tier || 1} />
        {on && <i className="flt-tile__check" aria-hidden="true">✓</i>}
      </div>
      <span className="fxc__name">{f.name}</span>
    </div>
  );
}

/** Filters — colour looks for whole clips (separate from Effects). */
export default function FiltersPanel({ onDragStart }) {
  useProject();
  const selId = useUI((u) => u.selectedId);
  const clip = useProject((p) => p.clips.find((c) => c.id === selId));
  const target = clip && FILTERABLE.has(clip.kind) ? clip : null;
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('All');
  // Universal Search (Ctrl/Cmd+K) opens Filters on one filter.
  const focus = useUI((u) => u.libFocus);
  useEffect(() => {
    if (focus?.kind !== 'filters') return;
    setQ(focus.q);
    setCat('All');
  }, [focus?.n, focus?.kind, focus?.q]);
  useEffect(() => previewOff, []); // leaving the panel ends any hover preview
  const applied = target?.filter ? filterById(target.filter.id) : null;
  const needle = q.trim().toLowerCase();
  const sections = FILTER_CATS.map(([c]) => c)
    .filter((c) => cat === 'All' || c === cat)
    .map((c) => [c, FILTERS.filter((f) => f.cat === c && (!needle || f.name.toLowerCase().includes(needle) || c.toLowerCase().includes(needle)))])
    .filter(([, list]) => list.length);

  const apply = (id) => {
    previewOff();
    applyFilter(selId, id);
  };

  return (
    <div className="panel flt-panel">
      <header className="panel__head">
        <h2>Filters</h2>
      </header>
      {applied ? (
        <div className="flt-applied">
          <div className="flt-applied__row">
            <span>
              Applied: <b>{applied.name}</b>
            </span>
            <button type="button" className="flt-link" onClick={() => removeFilter(target.id)} title="Remove the filter from this clip">
              Remove
            </button>
          </div>
          <Slider label="Intensity" value={Math.round((target.filter.amount ?? 1) * 100)} min={0} max={100} step={1} format={(v) => `${Math.round(v)}%`} onChange={(v) => setFilterAmount(target.id, v / 100, { history: false })} />
          <button type="button" className="flt-link" onClick={() => applyFilterToAll(applied.id)} title="Use this filter on every video and image clip">
            Apply to all clips
          </button>
        </div>
      ) : (
        <p className="panel__hint">
          {target ? 'Hover a filter to preview it on the selected clip; click to apply. You can also drag a filter onto any clip.' : 'Select a video or image clip on the timeline, then click a filter — or drag a filter onto a clip.'}
        </p>
      )}
      <input className="panel__search" type="search" placeholder="Search filters" aria-label="Search filters" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.stopPropagation()} />
      <div className="tfx-chips flt-chips" role="tablist" aria-label="Filter categories">
        {['All', ...FILTER_CATS.map(([c]) => c)].map((c) => (
          <button key={c} type="button" role="tab" aria-selected={cat === c} className={cat === c ? 'is-on' : ''} onClick={() => setCat(c)}>
            {c}
          </button>
        ))}
      </div>
      {!sections.length && <p className="panel__hint">No filters match “{q}”.</p>}
      {sections.map(([c, list]) => (
        <div key={c}>
          <h3 className="panel__sub">
            {c} <span className="panel__count">{list.length}</span>
          </h3>
          <div className="fxc-grid">
            {list.map((f) => (
              <FilterTile key={f.id} f={f} on={applied?.id === f.id} clipId={target?.id} onApply={() => apply(f.id)} onDragStart={onDragStart} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
