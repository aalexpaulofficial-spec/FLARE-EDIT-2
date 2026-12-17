import { useState } from 'react';
import { checkpoint, clipDuration, useProject } from '../store.js';
import { setClip, setAudioValue, toggleKeyframe, requireFeature } from '../actions.js';
import { Diamond } from './InspectorRef.jsx';
import { FSection } from './FilmoraColor.jsx';
import {
  EQ_PRESETS, EQ_LABELS, EQ_MIN, EQ_MAX, CHANNEL_MODES, eqGains, dbToGain, gainToDb, volumeAt, panAt, DENOISE_DEFAULT,
  VOICE_PRESETS, VOICE_MIX_DEFAULT,
} from '../engine/audiofx.js';
import { DUCK_DEFAULT } from '../v2/analysis.js';
import { cutSilences, addBeatMarkers, cutOnBeats, clearBeatMarkers } from '../v2/actions2.js';

const live = { history: false };
const VOL_MIN = -60;
const VOL_MAX = 10;

/** label · [L] slider [R] · value · unit · ◇ — the Filmora audio row. */
function ARow({ label, value, min, max, step, onChange, display, unit, kf, kfOn, disabled, ends, reset = 0, help }) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <div className={`au-row ${disabled ? 'is-disabled' : ''}`}>
      <span className="au-row__lab">
        {label}
        {help && (
          <i className="au-help" title={help} aria-label={help}>
            ?
          </i>
        )}
      </span>
      <span className="au-row__ctl">
        {ends && <em>{ends[0]}</em>}
        <input
          className="fz-range"
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          disabled={disabled}
          style={{ '--pct': `${pct}%` }}
          onPointerDown={() => checkpoint()}
          onChange={(e) => onChange(parseFloat(e.target.value), live)}
          onDoubleClick={() => onChange(reset)}
          aria-label={label}
          title="Double-click to reset"
        />
        {ends && <em>{ends[1]}</em>}
      </span>
      <span className="au-row__val">{display}</span>
      <span className="au-row__unit">{unit}</span>
      {kf ? <Diamond active={kfOn} onClick={kf} disabled={disabled} /> : <span className="au-row__pad" />}
    </div>
  );
}

/** Filmora-style Audio inspector: Volume · Audio Channels · Sound Balance · Fades · Pitch · Equalizer. */
export default function AudioInspector({ clip, t, locked }) {
  const [eqOpen, setEqOpen] = useState(false);
  const set = (fn, opts) => setClip(clip.id, fn, opts);
  const dur = clipDuration(clip);
  const local = t - clip.start;
  const kfs = clip.keyframes || {};
  const isKf = (p) => kfs[p]?.some((f) => Math.abs(f.t - local) < 0.05);
  const off = !!clip.muted;
  const vol = gainToDb(volumeAt(clip, local));
  const pan = panAt(clip, local);
  const fadeMax = Math.max(0.1, Math.min(10, dur / 2));
  const preset = clip.eq?.preset || 'default';
  const gains = eqGains(clip);
  const pro = (fn) => (locked ? () => requireFeature('proAudio') : fn);
  const markers = useProject((p) => p.markers);
  const hasBeats = markers?.some((m) => m.beatOf === clip.id);

  const setBand = (i, v, opts) =>
    set((c) => {
      const g = [...eqGains(c)];
      g[i] = v;
      c.eq = { preset: 'custom', gains: g };
    }, opts);

  return (
    <div className="fz au">
      <FSection title="Adjustment" on={!off} onToggle={(on) => set((c) => void (c.muted = !on))}>
        <ARow
          label="Volume"
          value={Math.max(VOL_MIN, Math.min(VOL_MAX, vol))}
          min={VOL_MIN}
          max={VOL_MAX}
          step={0.1}
          display={vol <= VOL_MIN ? '−∞' : vol.toFixed(2)}
          unit="dB"
          disabled={off}
          onChange={(db, opts) => setAudioValue(clip.id, 'volume', db <= VOL_MIN ? 0 : +dbToGain(db).toFixed(5), opts)}
          kf={() => toggleKeyframe(clip.id, 'audio.volume')}
          kfOn={isKf('audio.volume')}
        />
        <div className={`au-row au-row--field ${off ? 'is-disabled' : ''}`}>
          <span className="au-row__lab">
            Audio Channels
            <i className="au-help" title="Route the left / right channels: mix to mono, use one side on both speakers, or swap them.">
              ?
            </i>
          </span>
          <select className="au-select" value={clip.channels || 'none'} disabled={off} onChange={(e) => set((c) => void (c.channels = e.target.value))}>
            {CHANNEL_MODES.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </div>
        <ARow
          label="Sound Balance"
          value={pan}
          min={-100}
          max={100}
          step={1}
          ends={['L', 'R']}
          display={pan.toFixed(2)}
          disabled={off}
          onChange={(v, opts) => setAudioValue(clip.id, 'pan', Math.abs(v) < 2 ? 0 : v, opts)}
          kf={() => toggleKeyframe(clip.id, 'audio.pan')}
          kfOn={isKf('audio.pan')}
        />
        <ARow
          label="Fade In"
          value={Math.min(clip.fadeIn || 0, fadeMax)}
          min={0}
          max={fadeMax}
          step={0.05}
          display={(clip.fadeIn || 0).toFixed(2)}
          unit="s"
          disabled={off || locked}
          onChange={(v, opts) => set((c) => void (c.fadeIn = v), opts)}
        />
        <ARow
          label="Fade Out"
          value={Math.min(clip.fadeOut || 0, fadeMax)}
          min={0}
          max={fadeMax}
          step={0.05}
          display={(clip.fadeOut || 0).toFixed(2)}
          unit="s"
          disabled={off || locked}
          onChange={(v, opts) => set((c) => void (c.fadeOut = v), opts)}
        />
        <ARow
          label="Pitch"
          value={clip.pitch || 0}
          min={-12}
          max={12}
          step={0.1}
          display={(clip.pitch || 0).toFixed(1)}
          unit="st"
          disabled={off || locked}
          onChange={(v, opts) => set((c) => void (c.pitch = Math.abs(v) < 0.05 ? 0 : +v.toFixed(1)), opts)}
        />
        <div className={`au-row au-row--eq ${off ? 'is-disabled' : ''}`}>
          <span className="au-row__lab">Equalizer</span>
          <select
            className="au-select"
            value={preset}
            disabled={off}
            onChange={pro((e) => set((c) => void (c.eq = { preset: e.target.value })))}
          >
            {EQ_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
            {preset === 'custom' && <option value="custom">Custom</option>}
          </select>
          <button type="button" className={`au-btn ${eqOpen ? 'is-on' : ''}`} disabled={off} onClick={pro(() => setEqOpen((o) => !o))} aria-expanded={eqOpen}>
            Setting
          </button>
        </div>
        {eqOpen && !off && (
          <div className="au-eq" role="group" aria-label="10-band equalizer">
            <div className="au-eq__head">
              <span>{preset === 'custom' ? 'Custom' : EQ_PRESETS.find((p) => p.id === preset)?.name} · 10-band EQ</span>
              <button type="button" onClick={() => set((c) => void (c.eq = { preset: 'default' }))}>
                Reset
              </button>
            </div>
            <div className="au-eq__scale" aria-hidden="true">
              <span>+12</span>
              <span>0</span>
              <span>−12</span>
            </div>
            <div className="au-eq__bands">
              {EQ_LABELS.map((lab, i) => (
                <label key={lab} className="au-eq__band" title={`${lab} Hz: ${gains[i] > 0 ? '+' : ''}${gains[i]} dB`}>
                  <b>{gains[i] > 0 ? `+${gains[i]}` : gains[i]}</b>
                  <input
                    type="range"
                    min={EQ_MIN}
                    max={EQ_MAX}
                    step={1}
                    value={gains[i]}
                    style={{ '--pct': `${((gains[i] - EQ_MIN) / (EQ_MAX - EQ_MIN)) * 100}%` }}
                    onPointerDown={() => checkpoint()}
                    onChange={(e) => setBand(i, +e.target.value, live)}
                    onDoubleClick={() => setBand(i, 0)}
                    aria-label={`${lab} Hz`}
                  />
                  <span>{lab}</span>
                </label>
              ))}
            </div>
          </div>
        )}
        {locked && (
          <button className="fz-btn au-unlock" onClick={() => requireFeature('proAudio')}>
            Unlock fades, pitch & EQ
          </button>
        )}
      </FSection>
      {/* Basic Noise Cancellation — included on every plan (FREE too). Same processing in preview and export. */}
      <div id="fe-noise-cancel" data-search-target="noise">
        <FSection
          title="Noise Cancellation"
          on={!!clip.denoise?.on}
          onToggle={(on) => set((c) => void (c.denoise = { amount: c.denoise?.amount ?? DENOISE_DEFAULT, on }))}
        >
          <ARow
            label="Intensity"
            value={clip.denoise?.amount ?? DENOISE_DEFAULT}
            min={0}
            max={100}
            step={1}
            reset={DENOISE_DEFAULT}
            display={String(Math.round(clip.denoise?.amount ?? DENOISE_DEFAULT))}
            unit="%"
            disabled={off || !clip.denoise?.on}
            help="Removes steady background noise (hiss, hum, fan, wind, room noise). Plays live in the preview and is applied in the export."
            onChange={(v, opts) => set((c) => void (c.denoise = { on: true, amount: Math.round(v) }), opts)}
          />
          <p className="au-note">{clip.denoise?.on ? 'On — listen in the preview; the export uses the same setting.' : 'Tick the box to remove background noise from this clip.'}</p>
        </FSection>
      </div>
      {/* V2 · Voice Changer — free on every plan. */}
      <div id="fe-voice-changer" data-search-target="voice">
        <FSection
          title="Voice Changer"
          on={!!clip.voice?.on}
          onToggle={(on) => set((c) => void (c.voice = { preset: c.voice?.preset || 'deep', mix: c.voice?.mix ?? VOICE_MIX_DEFAULT, on }))}
        >
          <div className="v2-banner" style={{ backgroundImage: 'url(/fx-demo/concert-stage.jpg)' }}>
            <em>12 voices</em>
            <b>Voice Changer</b>
            <small>Same sound in the preview and the export</small>
          </div>
          <div className={`v2-voices ${off ? 'is-disabled' : ''}`} role="radiogroup" aria-label="Voice">
            {VOICE_PRESETS.map((v) => {
              const on = clip.voice?.on && clip.voice.preset === v.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  role="radio"
                  aria-checked={!!on}
                  className={`v2-voice ${on ? 'is-on' : ''}`}
                  disabled={off}
                  title={v.desc}
                  onClick={() => set((c) => void (c.voice = on ? { ...c.voice, on: false } : { on: true, preset: v.id, mix: c.voice?.mix ?? VOICE_MIX_DEFAULT }))}
                >
                  <b>{v.name}</b>
                  <small>{v.desc}</small>
                </button>
              );
            })}
          </div>
          <ARow
            label="Mix"
            value={clip.voice?.mix ?? VOICE_MIX_DEFAULT}
            min={0}
            max={100}
            step={1}
            reset={VOICE_MIX_DEFAULT}
            display={String(Math.round(clip.voice?.mix ?? VOICE_MIX_DEFAULT))}
            unit="%"
            disabled={off || !clip.voice?.on}
            help="How much of the changed voice you hear. 100 % = only the effect."
            onChange={(v, opts) => set((c) => void (c.voice = { ...(c.voice || { preset: 'deep' }), on: true, mix: Math.round(v) }), opts)}
          />
        </FSection>
      </div>
      {/* V2 · Auto-Ducking — music dips by itself while someone talks. Free. */}
      <div id="fe-auto-duck" data-search-target="duck">
        <FSection
          title="Auto-Ducking"
          on={!!clip.duck?.on}
          onToggle={(on) => set((c) => void (c.duck = { amount: c.duck?.amount ?? DUCK_DEFAULT, on }))}
        >
          <ARow
            label="Lower by"
            value={clip.duck?.amount ?? DUCK_DEFAULT}
            min={-30}
            max={-3}
            step={1}
            reset={DUCK_DEFAULT}
            display={String(Math.round(clip.duck?.amount ?? DUCK_DEFAULT))}
            unit="dB"
            disabled={off || !clip.duck?.on}
            help="Turn this on for the MUSIC clip. It gets quieter automatically whenever a voice clip plays, then comes back up."
            onChange={(v, opts) => set((c) => void (c.duck = { on: true, amount: Math.round(v) }), opts)}
          />
          <p className="au-note">{clip.duck?.on ? 'This clip dips whenever another clip has speech.' : 'Use on background music so voices stay clear.'}</p>
        </FSection>
      </div>
      {/* V2 · Smart cutting — Auto-cut Silences and Beat Sync (PLUS). */}
      <div className="v2-tools" id="fe-smart-cut" data-search-target="autocut">
        <div className="v2-tools__head">Smart Cut</div>
        <button type="button" className="v2-tool" disabled={off} onClick={() => cutSilences(clip.id)}>
          <b>Auto-cut Silences</b>
          <small>Removes pauses and closes the gaps</small>
        </button>
        <button type="button" className="v2-tool" onClick={() => addBeatMarkers(clip.id)}>
          <b>Find the Beat</b>
          <small>Purple markers on every beat — clips snap to them</small>
        </button>
        {hasBeats && (
          <div className="v2-tools__row">
            <button type="button" className="v2-tool v2-tool--sm" onClick={() => cutOnBeats(clip.id)}>
              Cut video on beats
            </button>
            <button type="button" className="v2-tool v2-tool--sm" onClick={() => clearBeatMarkers(clip.id)}>
              Clear beats
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
