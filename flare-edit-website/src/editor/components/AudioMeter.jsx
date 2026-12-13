import { useEffect, useRef } from 'react';
import { engine } from '../engine/engine.js';

/** Bottom of the scale; anything quieter shows as empty. */
const FLOOR = -60;
const TICKS = [0, -6, -12, -18, -24, -30, -36, -42, -48, -54];
const pct = (db) => Math.max(0, Math.min(1, (db - FLOOR) / -FLOOR));

/**
 * Stereo level meter (L / R) at the right end of the timeline, 0 to -54 dB.
 * The "−" button folds it into a thin strip; clicking the strip opens it again.
 */
export default function AudioMeter({ collapsed, onToggle }) {
  const bars = useRef([]);
  const holds = useRef([]);

  useEffect(() => {
    if (collapsed) return;
    let raf = 0;
    const level = [FLOOR, FLOOR];
    const hold = [{ db: FLOOR, at: 0 }, { db: FLOOR, at: 0 }];
    const tick = (now) => {
      const db = engine.meterLevels?.() || [-Infinity, -Infinity];
      for (let ch = 0; ch < 2; ch++) {
        const v = Math.max(FLOOR, db[ch]);
        // fast attack, smooth fall (about 24 dB per second)
        level[ch] = v >= level[ch] ? v : Math.max(v, level[ch] - 0.4);
        if (level[ch] >= hold[ch].db || now - hold[ch].at > 1200) hold[ch] = { db: level[ch], at: now };
        const bar = bars.current[ch];
        const pk = holds.current[ch];
        if (bar) bar.style.clipPath = `inset(${(1 - pct(level[ch])) * 100}% 0 0 0)`;
        if (pk) {
          pk.style.bottom = `${pct(hold[ch].db) * 100}%`;
          pk.style.opacity = hold[ch].db > FLOOR + 0.5 ? '1' : '0';
          pk.classList.toggle('is-clip', hold[ch].db > -0.5);
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [collapsed]);

  if (collapsed)
    return (
      <button type="button" className="tl-meter tl-meter--min" onClick={onToggle} title="Show the audio meter" aria-label="Show the audio meter">
        <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
          <path d="M4 13V7M8 13V3M12 13V9" />
        </svg>
        <span>Meter</span>
      </button>
    );

  return (
    <aside className="tl-meter" aria-label="Audio meter">
      <div className="tl-meter__head">
        <span>Meter</span>
        <button type="button" onClick={onToggle} title="Minimise the audio meter" aria-label="Minimise the audio meter">
          <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
            <path d="M3.5 8h9" />
          </svg>
        </button>
      </div>
      <div className="tl-meter__body">
        <div className="tl-meter__chans">
          {['L', 'R'].map((label, ch) => (
            <div className="tl-meter__ch" key={label}>
              <div className="tl-meter__track">
                <div className="tl-meter__fill" ref={(el) => (bars.current[ch] = el)} />
                <div className="tl-meter__peak" ref={(el) => (holds.current[ch] = el)} />
                {TICKS.slice(1).map((d) => (
                  <i key={d} style={{ bottom: `${pct(d) * 100}%` }} />
                ))}
              </div>
              <b>{label}</b>
            </div>
          ))}
        </div>
        <div className="tl-meter__scale" aria-hidden="true">
          {TICKS.map((d) => (
            <span key={d} style={{ bottom: `${pct(d) * 100}%` }}>
              {d}
            </span>
          ))}
          <em>dB</em>
        </div>
      </div>
    </aside>
  );
}
