import Icon from '../Icon.jsx';
import { useToast } from '../Toast.jsx';
import { priceLabel, versionName } from '../../data/versions.js';
import { gradient, rgba } from '../../lib/color.js';

/**
 * Edition card. Default and hover states follow the Figma
 * "Version Card — States" component: on hover the card lifts 12px,
 * the edition border and top glow intensify and the CTA fills with
 * the edition gradient. ULTRA ships in its featured treatment.
 */
export default function VersionCard({ version: v }) {
  const price = priceLabel(v);
  const toast = useToast();
  const last = v.colors[v.colors.length - 1];
  const mid = v.colors[Math.floor(v.colors.length / 2)];
  const suffixGrad = v.colors.length > 2 ? v.colors.slice(1) : [v.colors[0], v.accent];

  const style = {
    '--grad': gradient(v.colors),
    '--grad-diag': gradient(v.colors, '135deg'),
    '--grad-soft': gradient(v.colors, '90deg', 0.14),
    '--grad-pill': gradient(v.colors, '90deg', 0.25),
    '--border': `linear-gradient(135deg, ${rgba(v.colors[0], v.featured ? 0.85 : 0.42)}, ${rgba(last, v.featured ? 0.5 : 0.25)} 50%, rgba(255,255,255,0.05))`,
    '--border-hover': `linear-gradient(135deg, ${rgba(v.colors[0], 0.95)}, ${rgba(last, 0.6)} 50%, rgba(255,255,255,0.12))`,
    '--btn-border': `linear-gradient(90deg, ${rgba(v.colors[0], 0.7)}, ${rgba(last, 0.5)})`,
    '--glow': rgba(mid, v.featured ? 0.38 : 0.14),
    '--glow-hover': rgba(mid, 0.5),
    '--top-glow': `radial-gradient(ellipse closest-side, ${rgba(mid, v.featured ? 0.55 : 0.32)}, ${rgba(v.colors[0], v.featured ? 0.18 : 0.1)} 50%, ${rgba(v.colors[0], 0)})`,
    '--top-glow-hover': `radial-gradient(ellipse closest-side, ${rgba(mid, 0.62)}, ${rgba(v.colors[0], 0.22)} 50%, ${rgba(v.colors[0], 0)})`,
    '--edge': `linear-gradient(90deg, ${rgba(v.colors[0], 0)}, rgba(255,255,255,${v.featured ? 0.9 : 0.55}), ${rgba(last, 0)})`,
    '--acc': v.accent,
    '--btn-glow': rgba(mid, 0.55),
  };

  const start = () => {
    toast(`Opening ${versionName(v)}…`, `${v.edition} · ${price.usd} · ${price.inr} — choose your plan in FLARE EDIT.`);
    window.location.href = `/editor.html?v=${v.id}`;
  };

  return (
    <article className={`vcard ${v.featured ? 'vcard--featured' : ''}`} style={style} aria-labelledby={`vcard-${v.id}`}>
      <span className="vcard__border" aria-hidden="true" />
      <span className="vcard__border vcard__border--hover" aria-hidden="true" />
      <span className="vcard__glow" aria-hidden="true" />
      <span className="vcard__edge" aria-hidden="true" />
      {v.featured && <span className="vcard__bloom" aria-hidden="true" />}

      <div className="vcard__top">
        <span className="vcard__emblem" style={{ boxShadow: `0 8px 24px -4px ${rgba(mid, 0.55)}, inset 0 1px 0 rgba(255,255,255,0.35)` }}>
          <Icon name={v.icon} size={22} strokeWidth={1.5} />
        </span>
        <span className="vcard__meta">
          {v.featured && <span className="vcard__ai">✦ AI POWERED</span>}
          <span className="vcard__num">{v.number} / 04</span>
        </span>
      </div>

      <h3 className="vcard__name" id={`vcard-${v.id}`}>
        {v.base}
        {v.suffix && (
          <>
            {' '}
            <span style={{ background: gradient(suffixGrad), WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' }}>{v.suffix}</span>
          </>
        )}
      </h3>
      <p className="vcard__edition">{v.edition}</p>

      <hr className="vcard__divider" />

      <ul className="vcard__features">
        {v.features.map((f) => (
          <li key={f}>
            <span className="vcard__check" aria-hidden="true">
              <Icon name="check" size={12} color={v.accent} strokeWidth={2} />
            </span>
            {f}
          </li>
        ))}
      </ul>

      <div className="vcard__price">
        <span className="vcard__amount">{price.usd}</span>
        <span className="vcard__price-meta">
          <span className="vcard__free">{price.inr}</span>
          <span>One-time unlock · Full access</span>
        </span>
      </div>

      <button className="vcard__btn" onClick={start}>
        Start Creating
        <Icon name="arrowRight" size={18} strokeWidth={1.8} className="arrow" />
      </button>
    </article>
  );
}
