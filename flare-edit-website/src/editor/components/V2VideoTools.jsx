import { useState } from 'react';
import { setClip } from '../actions.js';
import { FSection, FRow } from './FilmoraColor.jsx';
import { freezeFrame, stabilizeClip, FREEZE_DEFAULT, STAB_DEFAULT } from '../v2/actions2.js';

const live = { history: false };

/** V2 video tools in the Video tab: Freeze Frame (free) and Video Stabilization (PLUS). */
export default function V2VideoTools({ clip }) {
  const [hold, setHold] = useState(FREEZE_DEFAULT);
  if (clip.kind !== 'video') return null;
  const st = clip.stab;
  const set = (fn, opts) => setClip(clip.id, fn, opts);
  return (
    <div className="fz v2-video">
      <div id="fe-freeze-frame" data-search-target="freeze">
        <FSection title="Freeze Frame">
          <div className="v2-banner" style={{ backgroundImage: 'url(/fx-demo/dancer-studio.jpg)' }}>
            <em>Free</em>
            <b>Hold the moment</b>
            <small>The frame under the playhead becomes a still</small>
          </div>
          <div className="v2-freeze">
            <div className="fz-chips" role="group" aria-label="Freeze length">
              {[1, 2, 3, 5].map((s) => (
                <button key={s} type="button" className={hold === s ? 'is-on' : ''} onClick={() => setHold(s)}>
                  {s} s
                </button>
              ))}
            </div>
            <button type="button" className="v2-tool v2-tool--primary" onClick={() => freezeFrame(clip.id, hold)}>
              <b>Freeze at playhead</b>
              <small>Holds the frame under the playhead, then the clip carries on</small>
            </button>
          </div>
        </FSection>
      </div>
      <div id="fe-stabilize" data-search-target="stabilize">
        <FSection
          title="Stabilization"
          on={!!st?.on}
          onToggle={(on) => (st?.pts ? set((c) => void (c.stab = { ...c.stab, on })) : on && stabilizeClip(clip.id))}
        >
          <div className="v2-banner" style={{ backgroundImage: 'url(/fx-demo/skate-air.jpg)' }}>
            <em>On device</em>
            <b>Smooth shaky footage</b>
            <small>Handheld shots look like a gimbal</small>
          </div>
          {st?.pts ? (
            <>
              <FRow
                label="Smoothness"
                value={st.strength ?? STAB_DEFAULT}
                min={0}
                max={100}
                step={1}
                disabled={!st.on}
                display={`${Math.round(st.strength ?? STAB_DEFAULT)}`}
                onChange={(v) => set((c) => void (c.stab = { ...c.stab, strength: Math.round(v) }), live)}
              />
              <p className="insp-hint">Higher = steadier, like a tripod. The picture zooms in slightly to hide the moving edges.</p>
              <button type="button" className="v2-tool v2-tool--sm" onClick={() => stabilizeClip(clip.id, st.strength ?? STAB_DEFAULT)}>
                Analyse again
              </button>
            </>
          ) : (
            <button type="button" className="v2-tool v2-tool--primary" onClick={() => stabilizeClip(clip.id)}>
              <b>Stabilize this clip</b>
              <small>Smooths shaky handheld footage — runs on your device</small>
            </button>
          )}
        </FSection>
      </div>
    </div>
  );
}
