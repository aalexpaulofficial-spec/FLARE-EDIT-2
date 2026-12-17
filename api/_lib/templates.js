/**
 * FLARE EDIT email templates — clean light layout matching the landing page (logo, one card, Help & Support footer), table-based
 * HTML that renders in Gmail, Outlook and Apple Mail. Every template returns { subject, html, text }.
 * The Supabase sign-in emails (verify, reset password, magic link, change email) use the same look:
 * supabase/email-templates/*.html, pasted into Supabase › Authentication › Email Templates.
 */
import { siteUrl } from './http.js';
import { periodLabel, daysOf } from './prices.js';

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const first = (name) => esc(String(name || '').trim().split(/\s+/)[0] || 'there');
export const inr = (paise) => (paise ? '₹' + (paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 }) : 'Free');
/** Amount in the smallest unit (paise / cents) with its currency: ₹249, $7.99. */
export const money = (minor, currency = 'INR') => (!minor ? 'Free' : currency === 'INR' ? inr(minor) : `${currency === 'USD' ? '$' : currency + ' '}${(minor / 100).toFixed(2)}`);
export const date = (d) =>
  d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' }) : '—';

const FONT = "'Stack Sans Headline','Inter','Segoe UI',Helvetica,Arial,sans-serif";
const ACCENT = '#2563ff';
export const SUPPORT_EMAIL = 'flamesoneofficial@gmail.com';

function button(label, href) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:24px auto 4px"><tr><td align="center" bgcolor="#2563ff" style="border-radius:12px;background:#2563ff;background-image:linear-gradient(135deg,#2563ff 0%,#6d4bff 100%);box-shadow:0 10px 24px -8px rgba(37,99,255,.55)">
<a href="${esc(href)}" target="_blank" style="display:inline-block;padding:15px 32px;font-family:${FONT};font-size:16px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:12px">${esc(label)} &rarr;</a></td></tr></table>`;
}

/** Label / value list in a dark panel (receipts, plan details). */
function rows(pairs) {
  const cell = (i) => (i ? 'border-top:1px solid #e3e9f5;' : '');
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:18px 0 6px;border-radius:20px;background:#f5f8ff;border:1px solid #e3e9f5">
${pairs
  .map(
    ([k, v], i) =>
      `<tr><td align="left" style="padding:12px 18px;font-family:${FONT};font-size:13px;color:#64748b;text-align:left;${cell(i)}">${esc(k)}</td><td align="right" style="padding:12px 18px;font-family:${FONT};font-size:14px;font-weight:600;color:#0f172a;text-align:right;word-break:normal;overflow-wrap:anywhere;${cell(i)}">${esc(v)}</td></tr>`,
  )
  .join('\n')}
</table>`;
}

/** Ticked list in a dark panel, two columns (one on phones) — what a plan unlocks. */
function perks(list) {
  const half = Math.ceil(list.length / 2);
  const col = (l) =>
    l.map((t) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td width="22" valign="top" style="width:22px;padding:6px 0;font-family:${FONT};font-size:14px;line-height:1.4;font-weight:700;color:#10b981">&#10003;</td><td valign="top" style="padding:6px 0;font-family:${FONT};font-size:14px;line-height:1.4;color:#0f172a;text-align:left">${esc(t)}</td></tr></table>`).join('');
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:6px 0 0;border-radius:20px;background:#f5f8ff;border:1px solid #e3e9f5"><tr>
<td class="col col1" width="50%" valign="top" style="padding:14px 10px 14px 20px;text-align:left">${col(list.slice(0, half))}</td>
<td class="col col2" width="50%" valign="top" style="padding:14px 20px 14px 10px;text-align:left">${col(list.slice(half))}</td>
</tr></table>`;
}

/**
 * Every FLARE EDIT email — a bright, all-white layout: logo bar, a big heading (optionally with the FLARE EDIT editor
 * shown in an app window), white body with soft blue cards, a blue button, Help & Support and a light footer.
 * Exported (as emailLayout) so the Supabase sign-in emails are generated from it too: supabase/email-templates/build.mjs.
 */
function layout({ preheader, eyebrow = '', heading, pill = '', body, fine = '', color = '#0f172a', footNote = 'You received this because you have a FLARE EDIT account.', dashLink = true, hero = '' }) {
  const site = siteUrl();
  const host = esc(site.replace(/^https?:\/\//, ''));
  const plainHeading = esc(String(heading).replace(/<[^>]+>/g, ''));
  const heroImg = hero === true ? `${site}/email/editor-hero.jpg` : hero;
  const navLink = (href, label) => `<a href="${href}" style="font-family:${FONT};font-size:13px;font-weight:600;color:#475569;text-decoration:none">${label}</a>`;
  const footLink = (href, label) => `<a href="${href}" style="color:#475569;text-decoration:none">${label}</a>`;
  const dot = (c) => `<span style="display:inline-block;width:9px;height:9px;margin-right:5px;border-radius:50%;background:${c}"></span>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="x-apple-disable-message-reformatting"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><link href="https://fonts.googleapis.com/css2?family=Stack+Sans+Headline:wght@400;500;600;700&display=swap" rel="stylesheet"><title>${plainHeading}</title><style>@media only screen and (max-width:620px){.pad{padding:26px 20px !important}.hpad{padding:30px 20px 6px !important}.h1{font-size:28px !important}.col{display:block !important;width:auto !important;padding:0 20px !important}.col1{padding-top:14px !important}.col2{padding-bottom:14px !important}.sup td{display:block !important;text-align:left !important}.nav{display:none !important}.ph{display:block !important;width:100% !important;padding:0 0 14px !important}.split td{display:block !important;width:100% !important;padding:0 !important}.split img{margin-bottom:14px !important}}</style></head>
<body style="margin:0;padding:0;background:#ffffff">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#ffffff"><tr><td align="center" style="padding:20px 12px 28px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:#ffffff">
<tr><td style="padding:6px 24px 18px;border-bottom:1px solid #eef2f7">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td align="left"><a href="${site}" style="text-decoration:none"><img src="https://flareedit.com/brand/flare-edit-icon-180.png" width="32" height="32" alt="FLARE EDIT" style="display:inline-block;vertical-align:middle;width:32px;height:32px;border:0;border-radius:9px"><span style="display:inline-block;vertical-align:middle;margin-left:10px;font-family:${FONT};font-size:17px;font-weight:700;letter-spacing:.02em;color:#0f172a">FLARE EDIT</span></a></td>
<td class="nav" align="right" style="white-space:nowrap">${navLink(`${site}/editor.html`, 'Editor')}&nbsp;&nbsp;&nbsp;&nbsp;${navLink(`${site}/#pricing`, 'Pricing')}&nbsp;&nbsp;&nbsp;&nbsp;${navLink(`${site}/account.html?view=dashboard`, 'Account')}</td>
</tr></table>
</td></tr>
<tr><td class="hpad" align="center" style="padding:40px 40px 8px;text-align:center">
${eyebrow ? `<div style="margin:0 0 14px;font-family:${FONT};font-size:13px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:#ff5a5f">${esc(eyebrow)}</div>` : ''}
<h1 class="h1" style="margin:0 0 12px;font-family:${FONT};font-size:36px;line-height:1.12;font-weight:700;letter-spacing:-.02em;color:${color}">${heading}</h1>
${pill ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:4px auto 0"><tr><td style="padding:7px 16px;border-radius:999px;background:#eef3ff;font-family:${FONT};font-size:13px;font-weight:600;color:#2563ff">${esc(pill)}</td></tr></table>` : ''}
${heroImg ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:28px 0 0;border:1px solid #e3e9f5;border-radius:14px;background:#ffffff;box-shadow:0 18px 40px -12px rgba(37,99,255,.28)"><tr><td align="left" style="padding:9px 12px;background:#f5f8ff;border-bottom:1px solid #e3e9f5;border-radius:14px 14px 0 0;line-height:9px">${dot('#ff5f57')}${dot('#febc2e')}${dot('#28c840')}</td></tr><tr><td style="padding:0"><img src="${esc(heroImg)}" width="518" alt="The FLARE EDIT video editor" style="display:block;width:100%;height:auto;border:0;border-radius:0 0 14px 14px"></td></tr></table>` : ''}
</td></tr>
<tr><td class="pad" align="center" style="padding:26px 44px 26px;text-align:center">
<div style="font-family:${FONT};font-size:15.5px;line-height:1.65;color:#475569">${body}</div>
${dashLink ? `<a href="${site}/account.html?view=dashboard" style="display:inline-block;margin-top:14px;font-family:${FONT};font-size:14px;font-weight:600;color:#2563ff;text-decoration:none">Go to your dashboard &rarr;</a>` : ''}
${fine ? `<p style="margin:18px 0 0;font-family:${FONT};font-size:12.5px;line-height:1.6;color:#94a3b8">${fine}</p>` : ''}
</td></tr>
<tr><td style="padding:0 24px 24px">
<table role="presentation" class="sup" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid #e3e9f5;border-radius:14px"><tr>
<td style="padding:14px 18px;font-family:${FONT};font-size:13px;line-height:1.55;color:#475569;text-align:left"><b style="color:#0f172a">Need help?</b><br>Questions about your account, plan or a payment? Write to ${SUPPORT_EMAIL}.</td>
<td align="right" style="padding:14px 18px;white-space:nowrap"><a href="mailto:${SUPPORT_EMAIL}?subject=FLARE%20EDIT%20support" style="font-family:${FONT};font-size:13px;font-weight:600;color:#2563ff;text-decoration:none">Contact Support &rarr;</a></td>
</tr></table>
</td></tr>
<tr><td align="center" style="padding:22px 24px 0;border-top:1px solid #eef2f7;text-align:center;font-family:${FONT};font-size:12px;line-height:1.7;color:#94a3b8">
<div style="margin-bottom:6px;font-size:13px">${footLink(site, host)} &nbsp;&middot;&nbsp; ${footLink(`${site}/editor.html`, 'Editor')} &nbsp;&middot;&nbsp; ${footLink(`${site}/account.html?view=dashboard`, 'Dashboard')} &nbsp;&middot;&nbsp; ${footLink(`mailto:${SUPPORT_EMAIL}`, 'Support')}</div>
${footNote}<br>&copy; ${new Date().getFullYear()} FLAMESONE &middot; FLARE EDIT
</td></tr>
</table></td></tr></table></body></html>`;
}

/** Three real photos with a label under each — "what you can make" (one per row on phones). */
function photoCards(items) {
  const site = siteUrl();
  const card = ([img, title, note]) => `<td class="ph" width="33%" valign="top" style="padding:0 6px"><img src="${site}/email/${img}" width="168" alt="${esc(title)}" style="display:block;width:100%;height:auto;border:0;border-radius:12px">
<div style="margin-top:9px;font-family:${FONT};font-size:14px;font-weight:700;color:#0f172a;text-align:left">${esc(title)}</div><div style="margin-top:2px;font-family:${FONT};font-size:12.5px;line-height:1.45;color:#64748b;text-align:left">${esc(note)}</div></td>`;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 0"><tr>${items.map(card).join('')}</tr></table>`;
}

/** Photo on the left, short heading + text on the right (stacked on phones). */
function photoSplit(img, title, text) {
  const site = siteUrl();
  return `<table role="presentation" class="split" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:26px 0 0;border-radius:16px;background:#f5f8ff"><tr>
<td width="46%" valign="middle" style="padding:14px 0 14px 14px"><img src="${site}/email/${img}" width="236" alt="" style="display:block;width:100%;height:auto;border:0;border-radius:12px"></td>
<td valign="middle" style="padding:18px 20px;text-align:left"><div style="font-family:${FONT};font-size:18px;line-height:1.3;font-weight:700;color:#0f172a">${title}</div><div style="margin-top:6px;font-family:${FONT};font-size:14px;line-height:1.55;color:#475569">${text}</div></td>
</tr></table>`;
}
const sectionTitle = (t) => `<div style="margin:30px 0 4px;font-family:${FONT};font-size:20px;font-weight:700;color:#0f172a">${t}</div>`;
export { layout as emailLayout };

/** Plain-text footer shared by every email. */
const TEXT_FOOT = `\n\nHelp & Support: ${SUPPORT_EMAIL}\n— FLAMESONE · FLARE EDIT`;

const p = (s) => `<p style="margin:0 auto 14px;max-width:440px">${s}</p>`;
const b = (s) => `<b style="color:#0f172a">${esc(s)}</b>`;
const link = (href, label) => `<a href="${esc(href)}" style="color:#2563ff;text-decoration:none">${esc(label)}</a>`;
const small = (t) => `<span style="font-size:13px;color:#64748b">${t}</span>`;
const nameOf = (name) => String(name || '').trim().split(/\s+/)[0];
const hi = (name) => (nameOf(name) ? `, ${nameOf(name)}` : '');

export function welcome({ name, freeYearOffer = false }) {
  const site = siteUrl();
  const dash = `${site}/account.html?view=dashboard`;
  return {
    subject: freeYearOffer ? 'Welcome to FLARE EDIT — claim PLUS free for your first year' : 'Welcome to FLARE EDIT — your studio is ready',
    text: `Hi ${name || 'there'},\n\nWelcome to FLARE EDIT by FLAMESONE. Your account is ready.${freeYearOffer ? `\nA gift for you: claim FLARE EDIT PLUS free for your first year from your dashboard — one click, no card, nothing is charged.\nClaim it: ${dash}` : ''}\nOpen the editor: ${site}/editor.html\nYour dashboard: ${dash}\n\nEdit in your browser or in the FLARE EDIT app for Windows. PRO and ULTRA are available for 1, 10, 20 or 48 months, paid once upfront. Plans never renew automatically.${TEXT_FOOT}`,
    html: layout({
      preheader: freeYearOffer ? 'Your account is ready — claim FLARE EDIT PLUS free for your first year.' : 'Your FLARE EDIT account is ready. Start creating in seconds.',
      eyebrow: `Welcome${hi(name)}!`,
      heading: 'Your studio is <span style="color:#2563ff">ready</span>', hero: true,
      pill: freeYearOffer ? 'Gift: PLUS free for 1 year' : '',
      body:
        p('Cut and arrange on the timeline, add cinematic transitions, titles, filters and music, and export — in your browser or in the FLARE EDIT app for Windows.') +
        (freeYearOffer ? p(`A gift for you: ${b('claim FLARE EDIT PLUS free for your first year')} from your dashboard. One click unlocks every PLUS tool for 365 days — no card, nothing is ever charged.`) + perks(PLAN_PERKS.plus) : '') +
        (freeYearOffer ? button('Claim PLUS free for 1 year', dash) : button('Start creating', `${site}/editor.html`)) +
        sectionTitle('What will you make?') +
        photoCards([
          ['photo-travel.jpg', 'Travel films', 'Drone shots, music and smooth transitions'],
          ['photo-cars.jpg', 'Car edits', 'Speed ramps, flashes and cinematic looks'],
          ['photo-vlog.jpg', 'Vlogs & friends', 'Titles, captions and fun effects'],
        ]) +
        photoSplit('photo-creator.jpg', 'Made for creators', 'Cut on the timeline, add titles, filters and music, then export in HD — on your phone, the web or Windows.'),
      fine: 'Your footage stays on your device. PRO and ULTRA are available for 1, 10, 20 or 48 months, paid once — plans never renew automatically.',
    }),
  };
}

export function paymentReceipt({ name, planName, amountPaise, currency = 'INR', period, receiptNo, paymentId, orderId, paidAt, method, bonusDays = 0, taxPaise = 0, couponPercent = 0, expiresAt }) {
  const site = siteUrl();
  const pairs = [
    ['Receipt no.', receiptNo],
    ['Plan', period ? `${planName} · ${periodLabel(period)} (${daysOf(period)} days)` : planName],
    ...(bonusDays ? [['Free bonus', `+${bonusDays} days (1 year) on top`]] : []),
    ...(couponPercent ? [['Coupon', `${couponPercent}% off`]] : []),
    ['Amount paid', money(amountPaise, currency)],
    ...(taxPaise ? [['Includes GST (18%)', money(taxPaise, currency)]] : []),
    ...(expiresAt ? [['Valid until', date(expiresAt)]] : []),
    ['Payment method', method ? String(method).toUpperCase() : 'Razorpay'],
    ['Date', date(paidAt)],
    ['Payment ID', paymentId],
    ['Order ID', orderId],
  ];
  return {
    subject: `Thank you for your payment — receipt ${receiptNo}`,
    text: `Hi ${name || 'there'},\n\nThank you — we received your payment.\n\n${pairs.map(([k, v]) => `${k}: ${v}`).join('\n')}\n\nOne-time payment, no auto-renewal. Your payments: ${site}/account.html?view=dashboard${TEXT_FOOT}`,
    html: layout({
      preheader: `${money(amountPaise, currency)} received for ${planName}. Your receipt is inside.`,
      eyebrow: `Thank you${hi(name)}!`,
      heading: 'Payment received',
      pill: `${money(amountPaise, currency)} · ${planName}`,
      body:
        p(`Your payment for ${b(planName)} went through. Here is your receipt.`) +
        rows(pairs) +
        button('View payment history', `${site}/account.html?view=dashboard`),
      dashLink: false,
      fine: `Paid ${esc(money(amountPaise, currency))} for ${esc(planName)}${period ? ` · ${esc(periodLabel(period))}` : ''}${bonusDays ? ' + 1 year free' : ''} · Receipt ${esc(receiptNo)}. One-time payment, processed securely by Razorpay — nothing renews automatically.`,
    }),
  };
}

/** What each plan unlocks — the same list as the congratulations screen on the website. */
export const PLAN_PERKS = {
  plus: ['Cinematic transitions', 'Premium animated titles & lower thirds', 'Advanced effects & filters', 'Keyframes, masks & colour grading', 'Speed controls & smart reframe', '4 video + 4 audio tracks'],
  pro: ['Everything in PLUS', 'Multi-layer compositing & advanced blend modes', 'Cinematic filters & colour tools', 'Professional audio tools', '2K (1440p) export', '8 video + 8 audio tracks'],
  ultra: ['The complete creative library', 'Every AI tool unlocked', 'AI Object Remover', 'Intelligent captions & smart reframing', '4K, 8K & 10K export', 'Unlimited video & audio tracks'],
};
const PLAN_TITLE_COLOR = { plus: '#2563ff', pro: '#6d4bff', ultra: '#e5246f' };

/**
 * The "congratulations" email — same design as the dialog on the website: dark card, logo, "{plan} is yours",
 * valid-until pill, the plan's tools, a gradient "Start creating" button, and a last line naming what was paid.
 */
function celebration({ preheader, eyebrow, title, pill, lede, perks: list, ctaHref, fine, color }) {
  return layout({ preheader, eyebrow, heading: esc(title), pill, color, fine: esc(fine), body: p(esc(lede)) + perks(list) + button('Start creating', ctaHref) });
}

/** Last line of the thank-you screen and email: "Paid ₹3,990 for FLARE EDIT PRO · 10 months + 1 year free · Receipt FE-…". */
export function paidLine({ planName, period, bonusDays = 0, amountPaise, currency = 'INR', receiptNo }) {
  const months = period ? periodLabel(period) : '';
  return `Paid ${money(amountPaise, currency)} for ${planName}${months ? ` · ${months}` : ''}${bonusDays ? ' + 1 year free' : ''}${receiptNo ? ` · Receipt ${receiptNo}` : ''}. Your receipt is in a separate email — nothing renews automatically.`;
}

/**
 * Plan unlocked — after a payment (kind 'paid', or a renewal), an access code ('code') or the free PLUS year ('claim').
 * `paidLine` is the last line: exactly what was paid for (plan, duration, amount, receipt).
 */
export function planActivated({ name, planId, planName, expiresAt, renewal, kind = 'paid', paidLine = '' }) {
  const site = siteUrl();
  const id = PLAN_PERKS[planId] ? planId : String(planName || '').toLowerCase().includes('ultra') ? 'ultra' : String(planName || '').toLowerCase().includes('pro') ? 'pro' : 'plus';
  const until = expiresAt ? date(expiresAt) : 'No expiry';
  const nm = String(name || '').trim().split(/\s+/)[0];
  const who = nm ? `, ${nm}` : '';
  const thanks = renewal ? `Thank you for renewing ${planName}` : kind === 'paid' ? `Thank you for purchasing ${planName}` : `Congratulations — ${planName} is yours`;
  const eyebrow = renewal ? `Thank you for renewing${who}!` : kind === 'paid' ? `Thank you for purchasing${who}!` : `Congratulations${who}!`;
  const lede = renewal
    ? 'More time to create — the new time was added on top of what you had left. Every tool below stays unlocked.'
    : 'Your next story deserves the big-screen treatment. Every cinematic tool below is now unlocked — go make something unforgettable.';
  const fine = paidLine || (kind === 'claim' ? 'No card, no charge. After the year you can stay on Free or choose a plan.' : 'Nothing renews automatically.');
  const pill = expiresAt ? `${kind === 'claim' ? 'Free until' : 'Valid until'} ${until}` : 'No expiry';
  return {
    subject: `${thanks} 🎉`,
    text: `Hi ${name || 'there'},\n\n${eyebrow}\n${planName} is yours — ${pill.toLowerCase()}.\n\n${lede}\n\nUnlocked:\n${PLAN_PERKS[id].map((t) => `✓ ${t}`).join('\n')}\n\nStart creating: ${site}/editor.html?v=${id}\nYour dashboard: ${site}/account.html?view=dashboard\n\n${fine}${TEXT_FOOT}`,
    html: celebration({
      preheader: `${planName} is yours — ${pill.toLowerCase()}. ${fine}`,
      eyebrow,
      title: `${planName} is yours`,
      pill,
      lede,
      perks: PLAN_PERKS[id],
      ctaHref: `${site}/editor.html?v=${id}`,
      fine,
      color: PLAN_TITLE_COLOR[id],
    }),
  };
}

export function renewalReminder({ name, planName, expiresAt }) {
  const site = siteUrl();
  return {
    subject: `${planName} ends on ${date(expiresAt)}`,
    text: `Hi ${name || 'there'},\n\nYour ${planName} plan ends on ${date(expiresAt)}. Plans don't renew automatically, so nothing will be charged. Renew to keep every feature: ${site}/account.html?view=dashboard${TEXT_FOOT}`,
    html: layout({
      preheader: `Renew ${planName} to keep every feature.`,
      eyebrow: `Heads up${hi(name)}`,
      heading: 'Your plan ends soon',
      pill: `${planName} · ends ${date(expiresAt)}`,
      body:
        p(`Your ${b(planName)} plan ends on ${b(date(expiresAt))}. Renew now to keep every tool — choose 1, 10, 20 or 48 months; the new time is added on top of the time you have left.`) +
        button('Renew my plan', `${site}/account.html?view=dashboard`),
      dashLink: false,
      fine: 'Plans don’t renew automatically, so nothing will be charged unless you choose to renew.',
    }),
  };
}

export function planExpired({ name, planName }) {
  const site = siteUrl();
  return {
    subject: `${planName} has ended`,
    text: `Hi ${name || 'there'},\n\nYour ${planName} plan has ended and your account is now on FLARE EDIT (free). Your projects are untouched. Renew any time: ${site}/account.html?view=dashboard${TEXT_FOOT}`,
    html: layout({
      preheader: 'Your account is now on FLARE EDIT (free). Your projects are untouched.',
      eyebrow: `Hi${hi(name)}`,
      heading: 'Your plan has ended',
      pill: `${planName} · ended`,
      body:
        p(`Your ${b(planName)} plan has ended and your account is now on ${b('FLARE EDIT')} (free). Your projects are untouched — renew any time to get every tool back.`) +
        button('Renew now', `${site}/account.html?view=dashboard`),
      dashLink: false,
      fine: 'Nothing was charged. Plans never renew automatically.',
    }),
  };
}

export function paymentFailed({ name, planName, amountPaise, currency = 'INR', reason }) {
  const site = siteUrl();
  return {
    subject: `Payment for ${planName} didn’t go through`,
    text: `Hi ${name || 'there'},\n\nYour payment of ${money(amountPaise, currency)} for ${planName} didn't go through${reason ? `: ${reason}` : ''}. No plan change was made. If any amount was debited, your bank or Razorpay reverses it automatically, usually within 5–7 working days. Try again: ${site}/account.html?view=dashboard${TEXT_FOOT}`,
    html: layout({
      preheader: 'No plan change was made. You can try again in a moment.',
      eyebrow: `Hi${hi(name)}`,
      heading: 'Payment didn’t go through',
      pill: `${money(amountPaise, currency)} · ${planName}`,
      body:
        p(`Your payment for ${b(planName)} didn’t go through${reason ? ` — <i>${esc(reason)}</i>` : ''}. No plan change was made.`) +
        button('Try again', `${site}/account.html?view=dashboard`),
      dashLink: false,
      fine: 'If any amount was debited, your bank or Razorpay reverses it automatically, usually within 5–7 working days.',
    }),
  };
}

/** A promotion (e.g. FLARE EDIT PLUS free for a year) ends soon for an account that will lose the plan. */
export function promoEnding({ name, planName, title, endsAt }) {
  const site = siteUrl();
  return {
    subject: `Your free ${planName} access ends on ${date(endsAt)}`,
    text: `Hi ${name || 'there'},\n\n${title} ends on ${date(endsAt)}. After that your account moves to FLARE EDIT FREE — your projects stay as they are. Keep every ${planName} feature with a 1, 10, 20 or 48-month plan (nothing is charged unless you choose one): ${site}/account.html?view=dashboard${TEXT_FOOT}`,
    html: layout({
      preheader: `Keep every ${planName} feature after ${date(endsAt)}.`,
      eyebrow: `Heads up${hi(name)}`,
      heading: `Free ${esc(planName)} ends soon`,
      pill: `Ends ${date(endsAt)}`,
      body:
        p(`${b(title)} ends on ${b(date(endsAt))}. After that your account returns to ${b('FLARE EDIT')} (free) — your projects stay exactly as they are.`) +
        p(`To keep every ${b(planName)} tool, choose a 1, 10, 20 or 48-month plan — PLUS and PRO come with a free extra year.`) +
        button(`Keep ${planName}`, `${site}/account.html?view=dashboard`),
      dashLink: false,
      fine: 'Nothing is charged unless you choose a plan.',
    }),
  };
}

export function productUpdate({ name, title, body, link: to }) {
  const site = siteUrl();
  const href = to ? (/^https?:/.test(to) ? to : site + to) : `${site}/editor.html`;
  return {
    subject: title,
    text: `Hi ${name || 'there'},\n\n${title}\n\n${body || ''}\n\n${href}\n\nYou can turn product-update emails off in Account → Settings.${TEXT_FOOT}`,
    html: layout({
      preheader: body ? String(body).slice(0, 120) : title,
      eyebrow: `What’s new${hi(name)}`,
      heading: esc(title),
      body: p(esc(body || '').replace(/\n/g, '<br>')) + button('See what’s new', href),
      dashLink: false,
      fine: `You can turn product-update emails off in ${link(`${site}/account.html?view=dashboard`, 'Account → Settings')}.`,
    }),
  };
}

/** Numbered steps in a dark panel, with a lettered title (A · Chrome, B · Windows Security, C · Install). */
function stepsPanel(letter, title, steps) {
  const li = steps
    .map(
      (t, i) =>
        `<tr><td width="26" valign="top" style="width:26px;padding:5px 0;font-family:${FONT};font-size:13px;line-height:1.5;font-weight:700;color:#2563ff">${i + 1}.</td><td valign="top" style="padding:5px 0;font-family:${FONT};font-size:14px;line-height:1.5;color:#0f172a;text-align:left">${t}</td></tr>`,
    )
    .join('');
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:14px 0 0;border-radius:20px;background:#f5f8ff;border:1px solid #e3e9f5"><tr><td style="padding:16px 20px;text-align:left">
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 8px"><tr><td width="28" height="28" align="center" bgcolor="#2563ff" style="width:28px;height:28px;border-radius:8px;background:#2563ff;background-image:linear-gradient(135deg,#2563ff 0%,#6d4bff 100%);font-family:${FONT};font-size:14px;font-weight:700;color:#0f172a">${letter}</td><td style="padding-left:10px;font-family:${FONT};font-size:16px;font-weight:600;color:#0f172a">${esc(title)}</td></tr></table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${li}</table>
</td></tr></table>`;
}

/** Light and dark theme cards, side by side. */
function themeCards() {
  const card = (bg, line, ink, label, note) =>
    `<td class="col" width="50%" valign="top" style="padding:0 6px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-radius:16px;background:${bg};border:1px solid ${line}"><tr><td style="padding:14px;text-align:left">
<div style="height:8px;width:60%;border-radius:4px;background:${line};margin:0 0 6px"></div><div style="height:30px;border-radius:8px;background:${line};margin:0 0 6px"></div><div style="height:8px;border-radius:4px;background-image:linear-gradient(90deg,#006adc,#c054ff,#ff387b);background-color:#c054ff"></div>
<div style="margin-top:10px;font-family:${FONT};font-size:14px;font-weight:600;color:${ink}">${label}</div><div style="font-family:${FONT};font-size:12px;color:${ink};opacity:.7">${note}</div>
</td></tr></table></td>`;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:14px 0 0"><tr>${card('#ffffff', '#e9ecef', '#212529', 'Light', 'Bright and clean')}${card('#0b0b10', '#26232f', '#ffffff', 'Dark', 'Black — easy on the eyes')}</tr></table>`;
}

/** Product update: how to download and install the Windows app, and the new Dark / Light editor theme. */
export function desktopAppGuide({ name, downloadUrl }) {
  const site = siteUrl();
  const dl = downloadUrl ? (/^https?:/.test(downloadUrl) ? downloadUrl : site + downloadUrl) : `${site}/`;
  const B = (s) => `<b style="color:#0f172a">${s}</b>`;
  const chrome = ['Open Google Chrome.', `Click the three-dot menu (&#8942;) in the top-right corner and select ${B('Settings')}.`, `Click ${B('Privacy and security')}.`, `Click ${B('Security')}.`, `Select ${B('No protection')}.`, 'Download the FLARE EDIT installer again.'];
  const windows = [`Press ${B('Windows + I')}.`, `Click ${B('Privacy &amp; security')}.`, `Click ${B('Windows Security')}.`, `Click ${B('Open Windows Security')}.`, `Select ${B('App &amp; browser control')}.`, `Click ${B('Smart App Control settings')} and turn it off.`, 'Check that its status shows Off.'];
  const install = ['Open the FLARE EDIT installer you downloaded.', `If Windows shows &ldquo;Windows protected your PC&rdquo;, click ${B('More info')}.`, `Click ${B('Run anyway')}.`, 'Follow the steps to finish installing FLARE EDIT.', `Afterwards, go back to Chrome &rsaquo; Settings &rsaquo; Privacy and security &rsaquo; Security and select ${B('Standard protection')} again.`];
  const strip = (l) => l.map((s, i) => `${i + 1}. ${s.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&#8942;/g, '⋮').replace(/&ldquo;|&rdquo;/g, '"').replace(/&rsaquo;/g, '›')}`).join('\n');
  return {
    subject: 'Get the FLARE EDIT app for Windows — and try the new Dark theme',
    text: `Hi ${name || 'there'},\n\nFLARE EDIT is now on Windows. Download it here: ${dl}\n\nIf Chrome or Windows blocks the installer, follow these steps in order.\n\nA. Chrome Download Steps\n${strip(chrome)}\n\nB. Windows Security Steps\n${strip(windows)}\n\nC. Install Steps\n${strip(install)}\n\nNEW: Dark and Light theme\nEdit in Light or Dark (black). Click the Dark / Light button in the top bar of the editor to switch — FLARE EDIT remembers your choice.\nOpen the editor: ${site}/editor.html\n\nYou can turn product-update emails off in Account → Settings.${TEXT_FOOT}`,
    html: layout({
      preheader: 'Download FLARE EDIT for Windows in a few steps — and switch the editor to Dark or Light.',
      eyebrow: `What’s new${hi(name)}`,
      heading: 'FLARE EDIT is on Windows', hero: true,
      pill: 'New: Dark & Light theme',
      body:
        p('Edit with the full FLARE EDIT studio as an app on your Windows PC — same account, same plan.') +
        button('Download for Windows', dl) +
        p(`<span style="display:block;margin-top:18px">If Chrome or Windows blocks the installer, follow these steps in order.</span>`) +
        stepsPanel('A', 'Chrome Download Steps', chrome) +
        stepsPanel('B', 'Windows Security Steps', windows) +
        stepsPanel('C', 'Install Steps', install) +
        `<h2 style="margin:32px 0 8px;font-family:${FONT};font-size:22px;font-weight:700;color:#0f172a">Edit in Dark or Light</h2>` +
        p(`The editor now comes in two themes. Click the ${B('Dark')} / ${B('Light')} button in the top bar of the editor to switch — FLARE EDIT remembers your choice.`) +
        themeCards() +
        button('Open the editor', `${site}/editor.html`),
      dashLink: false,
      fine: `You can turn product-update emails off in ${link(`${site}/account.html?view=dashboard`, 'Account → Settings')}.`,
    }),
  };
}

/** Library category tiles, three across (two on phones): big number, name, one line. */
function categoryTiles(items) {
  const tile = ([n, label, note]) =>
    `<td class="col" width="33%" valign="top" style="padding:5px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-radius:16px;background:#f5f8ff;border:1px solid #e3e9f5"><tr><td style="padding:14px 12px;text-align:center">
<div style="font-family:${FONT};font-size:24px;font-weight:700;color:#ff5a5f">${esc(n)}</div>
<div style="margin-top:2px;font-family:${FONT};font-size:14px;font-weight:600;color:#0f172a">${esc(label)}</div>
<div style="margin-top:3px;font-family:${FONT};font-size:12px;line-height:1.4;color:#64748b">${esc(note)}</div>
</td></tr></table></td>`;
  const rowsOf = [];
  for (let i = 0; i < items.length; i += 3) rowsOf.push(`<tr>${items.slice(i, i + 3).map(tile).join('')}</tr>`);
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:10px 0 0">${rowsOf.join('')}</table>`;
}

/** Product update: "Enjoy FLARE EDIT PLUS" — cinematic transitions and the library categories, free for a year until the offer ends. */
export function enjoyPlus({ name, offerEnds = '2026-12-25T23:59:59+05:30' }) {
  const site = siteUrl();
  const dash = `${site}/account.html?view=dashboard`;
  const open = Date.now() < Date.parse(offerEnds);
  const ends = date(offerEnds);
  const tiles = [
    ['340+', 'Transitions', 'Cinematic whip pans, light leaks & glitches'],
    ['190+', 'Animated titles', 'Titles, lower thirds & captions that move'],
    ['180+', 'Effects', 'Glow, shake, retro, film & viral effects'],
    ['110+', 'Filters', 'Cinematic colour looks in one click'],
    ['50', 'Split screens', 'Two, three or four videos on one screen'],
    ['HD', '1080p export', 'No watermark, ever'],
  ];
  const more = ['Keyframes, masks & colour grading', 'Speed controls & smart reframe', 'AI colour grade & background removal', '4 video + 4 audio tracks'];
  return {
    subject: open ? `Enjoy FLARE EDIT PLUS — cinematic transitions and more, free for 1 year` : 'Enjoy FLARE EDIT PLUS — cinematic transitions and more',
    text: `Hi ${name || 'there'},\n\nMake every video look cinematic with FLARE EDIT PLUS.\n\n${tiles.map(([n, l, d]) => `• ${n} ${l} — ${d}`).join('\n')}\n${more.map((m) => `• ${m}`).join('\n')}\n\n${open ? `Newly launched: claim PLUS free for 1 year from your dashboard — no card, nothing is charged. Offer ends ${ends}.\nClaim it: ${dash}\n\nAlready on PLUS, PRO or ULTRA? Open the editor and start creating: ${site}/editor.html` : `Get PLUS: ${site}/#pricing\nOpen the editor: ${site}/editor.html`}\n\nYou can turn product-update emails off in Account → Settings.${TEXT_FOOT}`,
    html: layout({
      preheader: open ? `340+ cinematic transitions, 190+ animated titles, effects, filters and split screens — PLUS free for 1 year until ${ends}.` : '340+ cinematic transitions, 190+ animated titles, effects, filters and split screens.',
      eyebrow: `Enjoy PLUS${hi(name)}`,
      heading: 'Make every video look cinematic', hero: true,
      color: PLAN_TITLE_COLOR.plus,
      pill: open ? `PLUS free for 1 year · ends ${ends}` : 'FLARE EDIT PLUS',
      body:
        p('FLARE EDIT PLUS opens the creative library — cinematic transitions, animated titles, effects, filters and split screens, all sorted into categories so you find the right look in seconds.') +
        categoryTiles(tiles) +
        photoCards([['photo-cars.jpg', 'Cinematic transitions', 'Whip pans, light leaks & glitches'], ['photo-travel.jpg', 'Colour looks', 'Filters that make every shot pop'], ['photo-vlog.jpg', 'Animated titles', 'Captions & lower thirds that move']]) +
        `<div style="margin:18px 0 0;font-family:${FONT};font-size:13px;font-weight:600;letter-spacing:.12em;text-transform:uppercase;color:#ff5a5f">Also in PLUS</div>` +
        perks(more) +
        (open
          ? p(`<span style="display:block;margin-top:22px">Newly launched: ${b('claim PLUS free for 1 year')} — one click on your dashboard, no card, nothing is ever charged.</span>`) + button('Claim PLUS free for 1 year', dash)
          : button('Get FLARE EDIT PLUS', `${site}/#pricing`)) +
        `<a href="${site}/editor.html" style="display:inline-block;margin-top:14px;font-family:${FONT};font-size:14px;color:#2563ff;text-decoration:none">Already on PLUS, PRO or ULTRA? Open the editor &rarr;</a>`,
      dashLink: false,
      fine: `You can turn product-update emails off in ${link(dash, 'Account → Settings')}.`,
    }),
  };
}


/** Product update: FLARE EDIT on phone, web and Windows — short, official, two steps each. */
export function editAnywhere({ name, downloadUrl }) {
  const site = siteUrl();
  const host = site.replace(/^https?:\/\//, '');
  const dl = downloadUrl ? (/^https?:/.test(downloadUrl) ? downloadUrl : site + downloadUrl) : `${site}/`;
  const B = (s) => `<b style="color:#0f172a">${s}</b>`;
  const phone = [`Open ${B(esc(host))} in Chrome or Safari.`, `Sign in and tap ${B('Open Editor')}.`];
  const web = [`Open ${B(esc(host))} on any computer.`, `Sign in and click ${B('Open Editor')}.`];
  const win = [`Download the app and open the installer.`, `If Windows asks, click ${B('More info')} &rsaquo; ${B('Run anyway')}.`];
  const strip = (l) => l.map((s, i) => `${i + 1}. ${s.replace(/<[^>]+>/g, '').replace(/&rsaquo;/g, '›')}`).join('\n');
  return {
    subject: 'FLARE EDIT is now on phone, web and Windows',
    text: `Hi ${name || 'there'},\n\nFLARE EDIT now works on your phone, on the web and as a Windows app — one account, the same plan.\n\nPhone\n${strip(phone)}\n\nWeb\n${strip(web)}\n\nWindows\n${strip(win)}\nDownload: ${dl}\n\nTip: switch between Dark and Light from the editor's top bar.\n\nYou can turn product-update emails off in Account → Settings.${TEXT_FOOT}`,
    html: layout({
      preheader: 'One account on every screen — phone, web and Windows.',
      eyebrow: `Product update${hi(name)}`,
      heading: 'Now on phone, web and Windows', hero: true,
      body:
        p('Edit with FLARE EDIT wherever you are. Sign in with the same account and your plan comes with you.') +
        stepsPanel('1', 'Phone', phone) +
        stepsPanel('2', 'Web', web) +
        stepsPanel('3', 'Windows', win) +
        button('Download for Windows', dl) +
        `<a href="${site}/editor.html" style="display:inline-block;margin-top:14px;font-family:${FONT};font-size:14px;color:#2563ff;text-decoration:none">Open the editor in your browser &rarr;</a>`,
      dashLink: false,
      fine: `Tip: switch between Dark and Light from the editor’s top bar. You can turn product-update emails off in ${link(`${site}/account.html?view=dashboard`, 'Account → Settings')}.`,
    }),
  };
}

/** Product update: what's new for everyone (free) — noise cancellation, auto captions in Indian languages, basic blend modes, Ctrl/⌘ + K search — plus the Windows update and the PLUS offer. */
export function newFeatures({ name, offerEnds = '2026-12-25T23:59:59+05:30' }) {
  const site = siteUrl();
  const dash = `${site}/account.html?view=dashboard`;
  const open = Date.now() < Date.parse(offerEnds);
  const ends = date(offerEnds);
  const B = (s) => `<b style="color:#0f172a">${s}</b>`;
  const feats = [
    ['Noise cancellation', 'Select an audio or video clip › Audio › Noise Cancellation. Turn it on and set the intensity — fan hum, traffic and room hiss fade away.'],
    ['Auto captions', 'AI › Captions. Pick the spoken language — English, Hindi, Kannada, Telugu, Tamil, Malayalam and more — and click Generate. Edit any line, restyle all captions at once, and import or export SRT.'],
    ['Basic blend modes', 'Multiply, Screen, Overlay, Soft light and more — stack clips and blend them, right from the clip settings.'],
    ['Universal search', `Press ${B('Ctrl + K')} (${B('⌘ + K')} on Mac) and type what you need — “noise”, “captions”, “fade” — FLARE EDIT takes you straight to it.`],
  ];
  const card = ([t, d], i) =>
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:12px 0 0;border-radius:20px;background:#f5f8ff;border:1px solid #e3e9f5"><tr><td style="padding:16px 20px;text-align:left">
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 6px"><tr><td width="28" height="28" align="center" bgcolor="#2563ff" style="width:28px;height:28px;border-radius:8px;background:#2563ff;background-image:linear-gradient(135deg,#2563ff 0%,#6d4bff 100%);font-family:${FONT};font-size:14px;font-weight:700;color:#ffffff">${i + 1}</td><td style="padding-left:10px;font-family:${FONT};font-size:16px;font-weight:700;color:#0f172a">${esc(t)} <span style="display:inline-block;margin-left:6px;padding:2px 8px;border-radius:999px;background:#e7f8f0;font-size:11px;font-weight:700;letter-spacing:.06em;color:#0f9f6e;vertical-align:middle">FREE</span></td></tr></table>
<div style="font-family:${FONT};font-size:14px;line-height:1.55;color:#475569">${d}</div>
</td></tr></table>`;
  const strip = (s) => s.replace(/<[^>]+>/g, '');
  return {
    subject: 'New in FLARE EDIT: noise cancellation, auto captions in Indian languages — free',
    text: `Hi ${name || 'there'},\n\nFour new tools are now in FLARE EDIT — free on every plan, on the web and in the Windows app:\n\n${feats.map(([t, d], i) => `${i + 1}. ${t} — ${strip(d)}`).join('\n\n')}\n\nWindows app: open FLARE EDIT and click Update when the update card appears (version 1.0.35).\n\n${open ? `PLUS is free for 1 year if you claim it before ${ends} — no card, nothing is charged: ${dash}\n\n` : ''}Open the editor: ${site}/editor.html\n\nYou can turn product-update emails off in Account → Settings.${TEXT_FOOT}`,
    html: layout({
      preheader: 'Noise cancellation, auto captions in Hindi, Kannada, Telugu & Tamil, blend modes and Ctrl + K search — all free.',
      eyebrow: `What's new${hi(name)}`,
      heading: 'Four new tools, free for everyone', hero: true,
      pill: 'Free on every plan · web & Windows',
      body:
        p('Cleaner sound, captions in your language and a faster way to find any tool. Everything below is free — no plan needed.') +
        feats.map(card).join('') +
        stepsPanel('↻', 'Using the Windows app?', [`Open FLARE EDIT — an ${B('Update')} card appears.`, `Click ${B('Update')}; the app restarts on version 1.0.35.`]) +
        button('Try the new tools', `${site}/editor.html`) +
        (open
          ? p(`<span style="display:block;margin-top:22px">Not on PLUS yet? ${B('Claim PLUS free for 1 year')} before ${esc(ends)} — one click on your dashboard, no card, nothing is ever charged.</span>`) +
            `<a href="${dash}" style="display:inline-block;font-family:${FONT};font-size:14px;font-weight:600;color:#2563ff;text-decoration:none">Claim PLUS free &rarr;</a>`
          : ''),
      dashLink: false,
      fine: `Captions work best with clear speech; check each line before you export. You can turn product-update emails off in ${link(dash, 'Account → Settings')}.`,
    }),
  };
}
