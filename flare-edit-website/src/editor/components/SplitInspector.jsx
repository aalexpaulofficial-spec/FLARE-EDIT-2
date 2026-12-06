import { useEffect, useRef, useState } from 'react';
import { useProject, useUI, setUI, update } from '../store.js';
import { setSlot, fillSlot, clearSlot } from '../actions.js';
import { importFiles } from '../engine/media.js';
import { splitById, polyLabel } from '../splits.js';
import { FSection, FRow } from './FilmoraColor.jsx';
import { ASPECTS } from '../store.js';

const live = { history: false };
const pct = (v) => `${Math.round(v * 100)}%`;
const tc = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}.${Math.floor((s % 1) * 10)}`;

/** Pick a project video / image (or import one) for a slot. */
function MediaPicker({ onPick, onClose }) {
  const all = useProject((p) => p.media); // select the stable array, filter after (a new array per read loops React)
  const media = all.filter((m) => m.type === 'video' || m.type === 'image');
  const ref = useRef(null);
  const file = useRef(null);
  useEffect(() => {
    const out = (e) => !ref.current?.contains(e.target) && !e.target.closest('.spi-add') && onClose();
    const esc = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('pointerdown', out, true);
    window.addEventListener('keydown', esc);
    return () => {
      window.removeEventListener('pointerdown', out, true);
      window.removeEventListener('keydown', esc);
    };
  }, [onClose]);
  return (
    <div className="spi-pick" ref={ref} role="dialog" aria-label="Choose media for this frame">
      <input
        ref={file}
        type="file"
        accept="video/*,image/*"
        hidden
        onChange={async (e) => {
          const made = await importFiles(e.target.files);
          e.target.value = '';
          if (made[0]) onPick(made[0].id);
        }}
      />
      <div className="spi-pick__head">
        <span>Choose media</span>
        <button type="button" onClick={() => file.current.click()}>
          Import…
        </button>
      </div>
      {media.length ? (
        <div className="spi-pick__grid">
          {media.map((m) => (
            <button key={m.id} type="button" className="spi-pick__item" onClick={() => onPick(m.id)} title={m.name}>
              <span style={m.thumb ? { backgroundImage: `url(${m.thumb})` } : undefined}>
                <em>{m.type === 'image' ? 'IMG' : tc(m.duration || 0)}</em>
              </span>
              <b>{m.name.replace(/\.[^.]+$/, '')}</b>
            </button>
          ))}
        </div>
      ) : (
        <p className="spi-pick__empty">No videos or images in this project yet — click Import… to add one.</p>
      )}
    </div>
  );
}

/** Inspector for a Split Screen clip: choose a numbered frame, fill it, then crop / position / scale it. */
export default function SplitInspector({ clip }) {
  const tpl = splitById(clip.split?.tpl);
  const media = useProject((p) => p.media);
  const aspect = useProject((p) => p.aspect);
  const sel = Math.min(useUI((u) => u.splitSlot) ?? 0, (tpl?.slots.length || 1) - 1);
  const [picking, setPicking] = useState(false);
  if (!tpl) return null;
  const [aw, ah] = ASPECTS[aspect] || ASPECTS['16:9'];
  const VW = 160;
  const VH = (VW * ah) / aw;
  const slot = clip.split.slots?.[sel] || {};
  const m = media.find((x) => x.id === slot.mediaId);
  const set = (patch, opts) => setSlot(clip.id, sel, patch, opts);
  const crop = slot.crop || {};
  const setCrop = (k, v, opts) => set((s) => ({ crop: { ...(s.crop || {}), [k]: v } }), opts);
  const pick = (id) => {
    fillSlot(clip.id, sel, id);
    setPicking(false);
  };

  return (
    <div className="fz spi">
      <FSection title={tpl.name}>
        <p className="spi-hint">Click a frame to select it, then add a video or image. You can also drop media from the library onto a frame in the preview.</p>
        <div className="spi-map" style={{ aspectRatio: `${aw} / ${ah}` }}>
          <svg viewBox={`0 0 ${VW} ${VH}`} preserveAspectRatio="none">
            <defs>
              {tpl.slots.map((poly, i) => (
                <clipPath key={i} id={`spi-${clip.id}-${i}`}>
                  <polygon points={poly.map(([x, y]) => `${x * VW},${y * VH}`).join(' ')} />
                </clipPath>
              ))}
            </defs>
            {tpl.slots.map((poly, i) => {
              const mm = media.find((x) => x.id === clip.split.slots?.[i]?.mediaId);
              const pts = poly.map(([x, y]) => `${x * VW},${y * VH}`).join(' ');
              const [lx, ly] = polyLabel(poly);
              return (
                <g key={i} className={`spi-slot ${i === sel ? 'is-sel' : ''}`} onClick={() => setUI({ splitSlot: i })} role="button" aria-label={`Frame ${i + 1}${mm ? `: ${mm.name}` : ' (empty)'}`}>
                  <polygon points={pts} className="spi-slot__bg" />
                  {mm?.thumb && <image href={mm.thumb} x="0" y="0" width={VW} height={VH} preserveAspectRatio="xMidYMid slice" clipPath={`url(#spi-${clip.id}-${i})`} />}
                  <polygon points={pts} className="spi-slot__edge" />
                  <circle cx={lx * VW} cy={ly * VH} r="7" className="spi-slot__badge" />
                  <text x={lx * VW} y={ly * VH + 3.2} textAnchor="middle" className="spi-slot__num">
                    {i + 1}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        <div className="spi-cur">
          <span className="spi-cur__num">{sel + 1}</span>
          <div className="spi-cur__txt">
            <b>Frame {sel + 1}</b>
            <span>{m ? m.name.replace(/\.[^.]+$/, '') : 'Empty'}</span>
          </div>
          <button type="button" className={`spi-add ${picking ? 'is-on' : ''}`} onClick={() => setPicking((v) => !v)}>
            {m ? 'Replace' : '+ Add Media'}
          </button>
          {m && (
            <button type="button" className="spi-clear" onClick={() => clearSlot(clip.id, sel)} title="Empty this frame">
              Remove
            </button>
          )}
        </div>
        {picking && <MediaPicker onPick={pick} onClose={() => setPicking(false)} />}
      </FSection>

      {m && (
        <FSection title={`Frame ${sel + 1} · Position & Scale`}>
          <FRow label="Position X" value={slot.x || 0} min={-1} max={1} step={0.005} display={pct(slot.x || 0)} onChange={(v) => set({ x: +v.toFixed(3) }, live)} />
          <FRow label="Position Y" value={slot.y || 0} min={-1} max={1} step={0.005} display={pct(slot.y || 0)} onChange={(v) => set({ y: +v.toFixed(3) }, live)} />
          <FRow label="Scale" value={slot.scale || 1} min={0.5} max={3} step={0.01} display={pct(slot.scale || 1)} onChange={(v) => set({ scale: +v.toFixed(3) }, live)} />
          {m.type === 'video' && (
            <FRow
              label="Start at"
              value={Math.min(slot.in || 0, Math.max(0, (m.duration || 0) - 0.1))}
              min={0}
              max={Math.max(0.1, (m.duration || 0) - 0.1)}
              step={0.05}
              display={tc(slot.in || 0)}
              onChange={(v) => set({ in: +v.toFixed(2) }, live)}
            />
          )}
          {m.type === 'video' && (
            <button type="button" className="spi-row-btn" onClick={() => set({ muted: !slot.muted })} aria-pressed={!!slot.muted}>
              Frame audio <i className={`stg__switch ${slot.muted ? '' : 'is-on'}`} />
            </button>
          )}
          <button type="button" className="spi-reset" onClick={() => set({ x: 0, y: 0, scale: 1, in: 0, crop: { l: 0, r: 0, t: 0, b: 0 } })}>
            Reset framing
          </button>
        </FSection>
      )}

      {m && (
        <FSection title={`Frame ${sel + 1} · Crop`}>
          {[
            ['l', 'Left'],
            ['r', 'Right'],
            ['t', 'Top'],
            ['b', 'Bottom'],
          ].map(([k, label]) => (
            <FRow key={k} label={label} value={crop[k] || 0} min={0} max={0.45} step={0.005} display={pct(crop[k] || 0)} onChange={(v) => setCrop(k, +v.toFixed(3), live)} />
          ))}
        </FSection>
      )}

      {tpl.anim && (
        <FSection title="Slideshow motion">
          <FRow
            label="Motion speed"
            value={clip.split.speed || 1}
            min={0.5}
            max={2}
            step={0.05}
            display={`${(clip.split.speed || 1).toFixed(2)}×`}
            onChange={(v) => update((d) => void (d.clips.find((c) => c.id === clip.id).split.speed = +v.toFixed(2)), live)}
          />
          <p className="spi-hint">Clip length sets the slideshow duration — trim the clip on the timeline to make it longer or shorter.</p>
        </FSection>
      )}

      <FSection title="Border">
        <FRow
          label="Width"
          value={clip.split.border || 0}
          min={0}
          max={40}
          step={1}
          display={`${clip.split.border || 0} px`}
          onChange={(v) => update((d) => void (d.clips.find((c) => c.id === clip.id).split.border = v), live)}
        />
        <div className="fz-row fz-row--field">
          <span className="fz-row__lab">Color</span>
          <input
            className="fz-color"
            type="color"
            value={clip.split.borderColor || '#ffffff'}
            onChange={(e) => update((d) => void (d.clips.find((c) => c.id === clip.id).split.borderColor = e.target.value), live)}
            aria-label="Border colour"
          />
        </div>
      </FSection>
    </div>
  );
}
