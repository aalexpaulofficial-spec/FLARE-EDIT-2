import { useId } from 'react';
import Reveal from '../Reveal.jsx';
import Icon from '../Icon.jsx';
import { useToast } from '../Toast.jsx';
import { scrollToId } from '../../lib/scroll.js';
import { svgId } from '../../lib/color.js';

const STARS = Array.from({ length: 120 }, (_, i) => ({
  x: (i * 131) % 1560,
  y: (i * 71) % 500,
  r: 0.5 + (i % 3) * 0.35,
  o: 0.12 + (i % 6) / 14,
}));

export default function FinalCTA() {
  const u = svgId(useId());
  const toast = useToast();

  const start = () => {
    toast('Opening FLARE EDIT…', 'Start free — PLUS from $1.49, PRO from $2.99 and ULTRA from $6.99 a month (48-month plans), with 1 extra year free on PLUS and PRO.');
    window.location.href = '/editor.html';
  };

  return (
    <Reveal className="cta-wrap">
      <span className="cta-halo" aria-hidden="true" />
      <div className="cta" aria-labelledby="cta-title">
        <div className="cta__atmosphere" aria-hidden="true">
          <span className="cta__glow cta__glow--blue" />
          <span className="cta__glow cta__glow--magenta" />
          <span className="cta__glow cta__glow--violet" />
          <svg className="cta__ribbons" viewBox="0 0 1560 300" preserveAspectRatio="none">
            <defs>
              <linearGradient id={`${u}a`} x1="0" y1="0" x2="1" y2="0">
                <stop offset="0" stopColor="#5BE0FF" stopOpacity="0" />
                <stop offset="0.25" stopColor="#7FA2FF" stopOpacity="0.35" />
                <stop offset="0.55" stopColor="#C4B5FD" stopOpacity="0.3" />
                <stop offset="0.8" stopColor="#FF7FC8" stopOpacity="0.3" />
                <stop offset="1" stopColor="#FF7FC8" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path d="M0 220 C 300 80, 560 260, 820 150 S 1300 40, 1560 140 L 1560 190 C 1260 110, 1080 250, 820 210 S 280 150, 0 270 Z" fill={`url(#${u}a)`} />
            <path d="M0 160 C 340 40, 620 180, 900 100 S 1340 30, 1560 80 L 1560 104 C 1300 70, 1120 150, 900 136 S 360 90, 0 190 Z" fill={`url(#${u}a)`} fillOpacity="0.6" />
          </svg>
          <span className="cta__ring cta__ring--1" />
          <span className="cta__ring cta__ring--2" />
          <span className="cta__ring cta__ring--3" />
          <svg className="cta__stars" viewBox="0 0 1560 500" preserveAspectRatio="xMidYMid slice">
            {STARS.map((s, i) => (
              <circle key={i} cx={s.x} cy={s.y} r={s.r} fill="#fff" fillOpacity={s.o} className={i % 9 === 0 ? 'twinkle' : undefined} style={{ animationDelay: `${(i % 6) * 0.5}s` }} />
            ))}
          </svg>
          <span className="cta__beam cta__beam--l" />
          <span className="cta__beam cta__beam--r" />
          <span className="cta__watermark">FLARE EDIT</span>
          <span className="cta__edge" />
        </div>

        <div className="cta__content">
          <span className="chip cta__chip">
            <span className="cta__chip-dot" />
            FLAMESONE &nbsp;·&nbsp; FLARE EDIT
          </span>
          <h2 id="cta-title" className="display cta__title">
            Your Creativity. Your Power. <em>Your FLARE EDIT.</em>
          </h2>
          <p className="lede cta__lede">Everything you need to create. Nothing holding you back.</p>
          <div className="cta__action">
            <span className="cta__btn-halo" aria-hidden="true" />
            <button className="btn btn--primary btn--lg" onClick={start}>
              Start Editing — Free
              <Icon name="arrowRight" size={18} strokeWidth={1.8} className="arrow" />
            </button>
          </div>
          <p className="cta__foot">FLARE EDIT Free &nbsp;·&nbsp; PLUS from $1.49 &nbsp;·&nbsp; PRO from $2.99 &nbsp;·&nbsp; ULTRA from $6.99 a month &nbsp;—&nbsp; save 33% yearly, secure checkout by Razorpay.</p>
        </div>
      </div>
    </Reveal>
  );
}
