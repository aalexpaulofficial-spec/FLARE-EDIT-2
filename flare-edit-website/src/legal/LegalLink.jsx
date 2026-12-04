import { docBySlug, legalHref } from './docs.js';
import { isDesktop, openLegal } from '../lib/platform.js';

/**
 * Link to a FLARE EDIT legal page. Website: new tab (keeps forms and checkout open). Windows app: a
 * separate window with the bundled page (works offline, leaves the main window as it is).
 */
export function LegalLink({ slug, children, className }) {
  const doc = docBySlug(slug);
  return (
    <a
      className={className}
      href={legalHref(slug)}
      target="_blank"
      rel="noopener"
      onClick={(e) => {
        e.stopPropagation(); // e.g. inside the sign-up checkbox label
        if (!isDesktop()) return;
        e.preventDefault();
        openLegal(slug);
      }}
    >
      {children || doc?.title}
    </a>
  );
}

/** "Terms · Privacy · …" row. */
export function LegalLinks({ slugs = ['terms', 'privacy', 'eula', 'refunds', 'billing', 'cookies', 'acceptable-use', 'copyright'], className = 'legal-links' }) {
  return (
    <span className={className}>
      {slugs.map((s, i) => (
        <span key={s}>
          {i > 0 && ' · '}
          <LegalLink slug={s}>{docBySlug(s).short === 'EULA' ? 'EULA' : docBySlug(s).title}</LegalLink>
        </span>
      ))}
    </span>
  );
}
