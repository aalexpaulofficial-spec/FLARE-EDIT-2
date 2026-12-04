import './HeroShot.css';

/**
 * Landing-page hero visual: the real FLARE EDIT editor screenshot, framed as a premium app window
 * with a soft brand glow and a one-time cinematic tilt-in. Shown at (never above) its native
 * 1307 × 917 size so it stays sharp; scales down cleanly on tablet and mobile.
 */
export default function HeroShot() {
  return (
    <figure className="hero-shot">
      <div className="hero-shot__glow" aria-hidden="true" />
      <div className="hero-shot__window">
        <div className="hero-shot__bar" aria-hidden="true">
          <span className="hero-shot__lights">
            <i style={{ background: '#FF5F57' }} />
            <i style={{ background: '#FEBC2E' }} />
            <i style={{ background: '#28C840' }} />
          </span>
          <span className="hero-shot__title">FLARE EDIT</span>
          <span className="hero-shot__lights hero-shot__lights--ghost" />
        </div>
        <img
          className="hero-shot__img"
          src="/hero/flare-edit-editor.webp"
          width="1307"
          height="917"
          alt="The FLARE EDIT video editor: media library, live preview, inspector and a multi-track timeline with titles, filters, video and music."
          fetchPriority="high"
          decoding="async"
          draggable={false}
        />
      </div>
      <div className="hero-shot__floor" aria-hidden="true" />
    </figure>
  );
}
