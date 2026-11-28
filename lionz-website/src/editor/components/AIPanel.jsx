import { useState } from 'react';
import Icon from '../../components/Icon.jsx';
import { useProject, useUI } from '../store.js';
import { tier, setVersion, selectedClip } from '../actions.js';
import { autoCaptions, setBackground, smartReframe, aiGenerate, sceneDetect, autoEnhance } from '../ai/runtime.js';
import { Seg } from './ui.jsx';

function Card({ icon, title, desc, children }) {
  return (
    <section className="ai-card">
      <header className="ai-card__head">
        <span className="ai-card__icon">
          <Icon name={icon} size={16} />
        </span>
        <div className="ai-card__text">
          <strong>{title}</strong>
          <span>{desc}</span>
        </div>
      </header>
      <div className="ai-card__body">{children}</div>
    </section>
  );
}

export default function AIPanel() {
  useProject();
  const version = useUI((u) => u.version);
  const busy = useUI((u) => u.busy);
  useUI((u) => u.selectedId);
  const aspect = useProject((p) => p.aspect);
  const [prompt, setPrompt] = useState('Slow aurora over snowy mountains at night, 6s');
  const [bgColor, setBgColor] = useState('#00C853');
  const clip = selectedClip();

  if (tier() < 4) {
    return (
      <div className="panel">
        <header className="panel__head">
          <h2>AI Studio</h2>
        </header>
        <div className="ai-locked">
          <span className="ai-locked__orb">✦</span>
          <strong>AI tools are part of FLARE EDIT ULTRA</strong>
          <p>Auto captions, background removal, smart reframing, scene detection, auto enhance and AI generation — all on-device.</p>
          <button className="unlock-btn unlock-btn--ultra" onClick={() => setVersion('ultra')}>
            Unlock FLARE EDIT ULTRA — $50 · ₹4,400
          </button>
          <span className="ai-locked__cur">Current edition: {version.toUpperCase()}</span>
        </div>
      </div>
    );
  }

  const visual = clip && ['video', 'image'].includes(clip.kind);
  const disabled = !!busy;

  return (
    <div className="panel panel--ai">
      <header className="panel__head">
        <h2>
          <span className="ai-title">AI Studio</span>
        </h2>
        <span className="ai-ondevice">On-device</span>
      </header>
      <Card icon="sparkle" title="AI Generate" desc="Describe a shot — FLARE EDIT creates it">
        <textarea className="ai-prompt" value={prompt} onChange={(e) => setPrompt(e.target.value)} rows={3} />
        <button className="ai-btn" disabled={disabled} onClick={() => aiGenerate(prompt)}>
          ✦ Generate scene
        </button>
        <p className="ai-note">Generates animated motion scenes on-device from your prompt (palette, motion, pace and length).</p>
      </Card>

      <div className={`ai-context ${clip ? 'is-on' : ''}`}>
        <span className="ai-context__dot" />
        {clip ? (
          <span>
            Working on <b>{(clip.name || clip.kind).replace(/\.[a-z0-9]{2,4}$/i, '')}</b>
          </span>
        ) : (
          <span>Select a clip on the timeline to use clip-based tools.</span>
        )}
      </div>

      <Card icon="captions" title="Auto Captions" desc="Whisper speech-to-text → timed captions">
        <button className="ai-btn" disabled={disabled} onClick={() => autoCaptions(clip?.id)}>
          Generate captions
        </button>
      </Card>

      <Card icon="eraser" title="Background Removal" desc="Isolate people · remove, blur or replace">
        <Seg
          value={visual ? clip.ai?.bg || 'none' : 'none'}
          onChange={(v) => visual && setBackground(clip.id, v === 'none' ? null : v, v === 'color' ? bgColor : undefined)}
          options={[
            { value: 'none', label: 'Off', disabled: !visual || disabled },
            { value: 'remove', label: 'Remove', disabled: !visual || disabled },
            { value: 'blur', label: 'Blur', disabled: !visual || disabled },
            { value: 'color', label: 'Color', disabled: !visual || disabled },
          ]}
        />
        {visual && clip.ai?.bg === 'color' && (
          <label className="color-row">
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
        {!visual && <p className="ai-note">Select a video or image clip.</p>}
      </Card>

      <Card icon="reframe" title="Smart Reframe" desc="Track the subject for vertical & square">
        <Seg
          value={aspect}
          onChange={(v) => !disabled && smartReframe(v)}
          options={[
            { value: '16:9', label: '16:9' },
            { value: '9:16', label: '9:16' },
            { value: '1:1', label: '1:1' },
            { value: '4:5', label: '4:5' },
          ]}
        />
      </Card>


      <Card icon="film" title="Scene Detect" desc="Split a clip at every shot change">
        <button className="ai-btn ai-btn--ghost" disabled={disabled || clip?.kind !== 'video'} onClick={() => sceneDetect(clip.id)}>
          Detect & split scenes
        </button>
        {clip?.kind !== 'video' && <p className="ai-note">Select a video clip.</p>}
      </Card>

      <Card icon="color" title="Auto Enhance" desc="Balance exposure, contrast & color">
        <button className="ai-btn ai-btn--ghost" disabled={disabled || !visual} onClick={() => autoEnhance(clip.id)}>
          Enhance selected clip
        </button>
        {!visual && <p className="ai-note">Select a video or image clip.</p>}
      </Card>
    </div>
  );
}
