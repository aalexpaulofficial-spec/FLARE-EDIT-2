import { useMemo, useRef, useState } from 'react';
import { useProject, useUI, update, checkpoint, clipEnd, toast } from '../store.js';
import { select, seek, tier, requireFeature } from '../actions.js';
import { autoCaptions, isCaptionClip, captionsToSrt, importSrt, CAPTION_STYLE } from '../ai/runtime.js';
import { LANGS } from '../ai/translate.js';
import { TITLE_ANIMATIONS, FONTS } from '../library.js';

/*
 * Auto Captions (free on every plan): speech → timed caption clips, transcribed on this device.
 * Generate for the selected clip or the whole timeline, in English or another spoken language, then
 * fix words and timestamps, restyle every caption at once, and import / export SRT.
 * Captions are ordinary title clips, so the preview and the export draw exactly the same thing.
 */

// The spoken languages offered first (as asked by users), then the rest Whisper understands.
const FIRST = ['English (US)', 'Hindi', 'Kannada', 'Telugu', 'Tamil', 'Malayalam'];
const SPOKEN = [...FIRST, ...LANGS.map(([l]) => l).filter((l) => !FIRST.includes(l))];

const live = { history: false };
const fmt = (s) => `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, '0')}`;

function TimeField({ value, onCommit, label }) {
  const [v, setV] = useState(null);
  return (
    <input
      className="acx-time"
      type="number"
      step="0.05"
      min="0"
      aria-label={label}
      title={`${label} (seconds on the timeline) — ${fmt(value)}`}
      value={v ?? value.toFixed(2)}
      onChange={(e) => setV(e.target.value)}
      onBlur={(e) => {
        const n = parseFloat(e.target.value);
        if (Number.isFinite(n) && Math.abs(n - value) > 0.001) onCommit(Math.max(0, n));
        setV(null);
      }}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
    />
  );
}

/** Apply a text-style patch to every caption clip. */
const styleAll = (patch, opts) =>
  update((d) => {
    for (const c of d.clips) if (isCaptionClip(c)) c.text = { ...c.text, ...patch };
  }, opts);

const setCap = (id, fn) =>
  update((d) => {
    const c = d.clips.find((x) => x.id === id);
    if (c) fn(c);
  });

export default function AutoCaptions({ disabled }) {
  const selectedId = useUI((u) => u.selectedId);
  const busy = useUI((u) => !!u.busy);
  useUI((u) => u.version);
  const clips = useProject((p) => p.clips); // stable reference — derive the list below
  const caps = useMemo(() => clips.filter(isCaptionClip).sort((a, b) => a.start - b.start), [clips]);
  const selected = useProject((p) => p.clips.find((c) => c.id === selectedId));
  const [scope, setScope] = useState('selected');
  const [lang, setLang] = useState('English (US)');
  const [list, setList] = useState(true);
  const file = useRef(null);
  const T = tier();
  const s = { ...CAPTION_STYLE, ...(caps[0]?.text || {}) };
  const hasSpeechClip = selected && (selected.kind === 'video' || selected.kind === 'audio');
  const bgOn = !!s.bg && s.bg !== 'transparent';

  const exportSrt = () => {
    const blob = new Blob([captionsToSrt()], { type: 'application/x-subrip' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'captions.srt';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    toast('Captions exported', 'Saved as captions.srt — works in YouTube, players and other editors.');
  };
  const onFile = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (f) importSrt(await f.text());
  };

  return (
    <div className="acx" id="fe-auto-captions" data-search-target="captions">
      <div className="aix-tr__hero">
        <b>Auto Captions</b>
        <span>
          Turns speech into timed captions on your device — nothing is uploaded. Edit the words and timing, style them, and
          export SRT. Included on every plan.
        </span>
      </div>
      <label className="aix-tr__field">
        <span>Caption</span>
        <select value={scope} onChange={(e) => setScope(e.target.value)}>
          <option value="selected">Selected clip{hasSpeechClip ? ` (${(selected.name || selected.kind).replace(/\.[a-z0-9]{2,4}$/i, '')})` : ''}</option>
          <option value="timeline">The entire timeline</option>
        </select>
      </label>
      <label className="aix-tr__field">
        <span>Spoken language</span>
        <select value={lang} onChange={(e) => setLang(e.target.value)}>
          {SPOKEN.map((l) => (
            <option key={l}>{l}</option>
          ))}
        </select>
      </label>
      {!/^English/.test(lang) && (
        <p className="aix-note">Other languages use the larger multilingual speech model (downloads once). Accuracy depends on clear audio; fix any words below.</p>
      )}
      <button className="aix-go" disabled={disabled || busy} onClick={() => autoCaptions(selectedId, { scope, lang })}>
        Generate captions
      </button>
      <div className="acx-io">
        <button type="button" className="acx-btn" onClick={() => file.current?.click()} disabled={busy}>
          Import SRT
        </button>
        <button type="button" className="acx-btn" onClick={exportSrt} disabled={!caps.length}>
          Export SRT
        </button>
        <input ref={file} type="file" accept=".srt,.vtt,text/plain" hidden onChange={onFile} />
      </div>

      {caps.length > 0 && (
        <>
          <div className="acx-sec">Style · all {caps.length} captions</div>
          <div className="acx-grid">
            <label className="aix-tr__field">
              <span>Font</span>
              <select value={s.font} onChange={(e) => styleAll({ font: e.target.value })}>
                {FONTS.map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </select>
            </label>
            <label className="aix-tr__field">
              <span>Animation</span>
              <select
                value={s.animation || 'none'}
                onChange={(e) => {
                  const a = TITLE_ANIMATIONS.find((x) => x.id === e.target.value);
                  if (a.tier > T && !requireFeature('titleAnimations')) return;
                  styleAll({ animation: a.id });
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
          </div>
          <div className="acx-seg" role="group" aria-label="Weight">
            {[
              [500, 'Regular'],
              [700, 'Bold'],
              [800, 'Black'],
            ].map(([w, n]) => (
              <button key={w} type="button" className={s.weight === w ? 'is-on' : ''} onClick={() => styleAll({ weight: w })}>
                {n}
              </button>
            ))}
          </div>
          <label className="acx-range">
            <span>
              Size <b>{Math.round(s.size)}</b>
            </span>
            <input type="range" min={20} max={120} step={1} value={s.size} style={{ '--pct': `${((s.size - 20) / 100) * 100}%` }} onPointerDown={() => checkpoint()} onChange={(e) => styleAll({ size: +e.target.value }, live)} />
          </label>
          <label className="acx-range">
            <span>
              Position <b>{Math.round(s.y * 100)}%</b>
            </span>
            <input type="range" min={0.05} max={0.95} step={0.01} value={s.y} style={{ '--pct': `${((s.y - 0.05) / 0.9) * 100}%` }} onPointerDown={() => checkpoint()} onChange={(e) => styleAll({ y: +e.target.value }, live)} />
          </label>
          <div className="acx-colors">
            <label>
              <input type="color" value={String(s.color).slice(0, 7)} onFocus={() => checkpoint()} onChange={(e) => styleAll({ color: e.target.value }, live)} />
              Text
            </label>
            <label>
              <input type="checkbox" checked={bgOn} onChange={(e) => styleAll({ bg: e.target.checked ? 'rgba(5,6,26,0.62)' : 'transparent' })} />
              Background box
            </label>
            <label>
              <input type="checkbox" checked={!!s.shadow} onChange={(e) => styleAll({ shadow: e.target.checked })} />
              Shadow
            </label>
          </div>

          <button type="button" className="acx-sec acx-sec--btn" onClick={() => setList((o) => !o)} aria-expanded={list}>
            Edit text & timing ({caps.length}) <span aria-hidden="true">{list ? '▴' : '▾'}</span>
          </button>
          {list && (
            <ol className="acx-list">
              {caps.map((c) => {
                const end = clipEnd(c);
                return (
                  <li key={c.id} className={c.id === selectedId ? 'is-sel' : ''}>
                    <div className="acx-times">
                      <TimeField
                        label="Start"
                        value={c.start}
                        onCommit={(v) => setCap(c.id, (x) => {
                          const e2 = clipEnd(x);
                          x.start = Math.min(v, e2 - 0.2);
                          x.in = 0;
                          x.out = (e2 - x.start) * (x.speed || 1);
                        })}
                      />
                      <span aria-hidden="true">→</span>
                      <TimeField label="End" value={end} onCommit={(v) => setCap(c.id, (x) => void ((x.in = 0), (x.out = Math.max(0.2, v - x.start) * (x.speed || 1))))} />
                      <button
                        type="button"
                        className="acx-icon"
                        title="Go to this caption"
                        aria-label="Go to this caption"
                        onClick={() => {
                          seek(c.start + 0.01);
                          select(c.id);
                        }}
                      >
                        ▶
                      </button>
                      <button type="button" className="acx-icon" title="Delete caption" aria-label="Delete caption" onClick={() => update((d) => void (d.clips = d.clips.filter((x) => x.id !== c.id)))}>
                        ×
                      </button>
                    </div>
                    <textarea
                      className="acx-text"
                      rows={2}
                      defaultValue={c.text?.content || ''}
                      key={`${c.id}:${c.text?.content}`}
                      aria-label="Caption text"
                      onBlur={(e) => e.target.value !== c.text?.content && setCap(c.id, (x) => void (x.text = { ...x.text, content: e.target.value }))}
                    />
                  </li>
                );
              })}
            </ol>
          )}
        </>
      )}
    </div>
  );
}
