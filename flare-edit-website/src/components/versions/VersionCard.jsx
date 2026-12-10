import Icon from '../Icon.jsx';
import PlanArt from '../PlanArt.jsx';
import { useToast } from '../Toast.jsx';
import { priceLabel, versionName } from '../../data/versions.js';
import './PlanCard.css';

/**
 * Premium plan card: abstract silk artwork on top, plan name, short description, clear price,
 * call to action, then what's included. ULTRA carries the "Best Value" tab and red accent.
 */
export default function VersionCard({ version: v }) {
  const price = priceLabel(v);
  const toast = useToast();

  // Free → straight into the editor (sign-in required there). Paid → dashboard checkout (sign-up first if needed).
  const start = () => {
    toast(`Opening ${versionName(v)}…`, price.free ? 'Free forever — sign in to start creating.' : `${v.edition} · ${price.amount} for ${price.per} — secure checkout by Razorpay.`);
    window.location.href = price.free ? '/editor.html' : `/account.html?view=checkout&plan=${v.id}&period=m48`;
  };

  return (
    <article className={`pcard pcard--${v.id} ${v.featured ? 'is-featured' : ''}`} aria-labelledby={`pcard-${v.id}`}>
      <div className="pcard__art">
        <PlanArt plan={v.id} />
        <span className="pcard__ver">{`V${Number(v.number)}`}</span>
      </div>
      {v.featured && (
        <span className="pcard__tab" aria-label="Best value">
          <small>Best</small>
          Value
        </span>
      )}

      <div className="pcard__body">
        <h3 className="pcard__name" id={`pcard-${v.id}`}>
          {v.base}
          {v.suffix && <span className="pcard__suffix"> {v.suffix}</span>}
        </h3>
        <p className="pcard__desc">{v.desc}</p>

        <div className="pcard__price">
          <span className="pcard__amount">{price.amount}</span>
          <span className="pcard__per">
            / {price.per}
            <b>{price.free ? 'No card needed' : 'UPI · cards'}</b>
          </span>
        </div>

        <button className="pcard__btn" onClick={start}>
          {price.free ? 'Start free' : `Get ${v.suffix}`}
          <Icon name="arrowRight" size={16} strokeWidth={1.8} className="arrow" />
        </button>

        <hr className="pcard__rule" />

        <h4 className="pcard__head">{v.edition}</h4>
        <p className="pcard__inc">{v.includes}…</p>
        <ul className="pcard__list">
          {v.features.map((f) => (
            <li key={f}>
              <span className="pcard__check" aria-hidden="true">
                <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="8" cy="8" r="6.4" />
                  <path d="M5.4 8.2 7.2 10l3.4-3.6" />
                </svg>
              </span>
              {f}
            </li>
          ))}
        </ul>
      </div>
    </article>
  );
}
