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
const ACCENT = '#c054ff';
export const SUPPORT_EMAIL = 'flamesoneofficial@gmail.com';

function button(label, href) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:26px 0 4px"><tr><td align="center" bgcolor="#c054ff" style="border-radius:999px;background:#c054ff;background-image:linear-gradient(90deg,#006adc 0%,#c054ff 61.5%,#ff387b 100%)">
<a href="${esc(href)}" target="_blank" style="display:block;padding:16px 26px;font-family:${FONT};font-size:16px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:999px">${esc(label)} &rarr;</a></td></tr></table>`;
}

/** Label / value list in a dark panel (receipts, plan details). */
function rows(pairs) {
  const cell = (i) => (i ? 'border-top:1px solid #332d6e;' : '');
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:18px 0 6px;border-radius:20px;background:#221d52;border:1px solid #332d6e">
${pairs
  .map(
    ([k, v], i) =>
      `<tr><td align="left" style="padding:12px 18px;font-family:${FONT};font-size:13px;color:#a7a2c9;text-align:left;${cell(i)}">${esc(k)}</td><td align="right" style="padding:12px 18px;font-family:${FONT};font-size:14px;font-weight:600;color:#ffffff;text-align:right;word-break:normal;overflow-wrap:anywhere;${cell(i)}">${esc(v)}</td></tr>`,
  )
  .join('\n')}
</table>`;
}

/** Ticked list in a dark panel, two columns (one on phones) — what a plan unlocks. */
function perks(list) {
  const half = Math.ceil(list.length / 2);
  const col = (l) =>
    l.map((t) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td width="22" valign="top" style="width:22px;padding:6px 0;font-family:${FONT};font-size:14px;line-height:1.4;font-weight:700;color:#7ee2b8">&#10003;</td><td valign="top" style="padding:6px 0;font-family:${FONT};font-size:14px;line-height:1.4;color:#ffffff;text-align:left">${esc(t)}</td></tr></table>`).join('');
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:6px 0 0;border-radius:20px;background:#221d52;border:1px solid #332d6e"><tr>
<td class="col col1" width="50%" valign="top" style="padding:14px 10px 14px 20px;text-align:left">${col(list.slice(0, half))}</td>
<td class="col col2" width="50%" valign="top" style="padding:14px 20px 14px 10px;text-align:left">${col(list.slice(half))}</td>
</tr></table>`;
}

/**
 * Every FLARE EDIT email — the same design as the "FLARE EDIT PLUS is yours" dialog on the website: a dark card with
 * a purple / pink glow, the logo, a small pink eyebrow line, a big lilac heading, optional pill, light text, a gradient
 * button and a quiet last line; Help & Support and the footer sit below on the light page.
 * Exported (as emailLayout) so the Supabase sign-in emails are generated from it too: scripts/build-email-templates.mjs.
 */
function layout({ preheader, eyebrow = '', heading, pill = '', body, fine = '', color = '#d9a3ff', footNote = 'You received this because you have a FLARE EDIT account.', dashLink = true }) {
  const site = siteUrl();
  const host = esc(site.replace(/^https?:\/\//, ''));
  const plainHeading = esc(String(heading).replace(/<[^>]+>/g, ''));
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="x-apple-disable-message-reformatting"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><link href="https://fonts.googleapis.com/css2?family=Stack+Sans+Headline:wght@400;500;600;700&display=swap" rel="stylesheet"><title>${plainHeading}</title><style>@media only screen and (max-width:620px){.pad{padding:32px 20px 26px !important}.col{display:block !important;width:auto !important;padding:0 20px !important}.col1{padding-top:14px !important}.col2{padding-bottom:14px !important}.sup td{display:block !important;text-align:left !important}}</style></head>
<body style="margin:0;padding:0;background:#f4f6f8">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f4f6f8"><tr><td align="center" style="padding:32px 14px">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:560px">
<tr><td bgcolor="#161238" style="background-color:#161238;background-image:radial-gradient(90% 60% at 50% 0%,rgba(192,84,255,.55),transparent 70%),radial-gradient(80% 60% at 100% 100%,rgba(255,56,123,.35),transparent 70%),linear-gradient(180deg,#1b1748 0%,#120f2e 100%);border-radius:32px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td class="pad" align="center" style="padding:40px 36px 30px;text-align:center">
<a href="${site}" style="text-decoration:none"><img src="https://flareedit.com/brand/flare-edit-icon-180.png" width="68" height="68" alt="FLARE EDIT" style="display:block;margin:0 auto 18px;width:68px;height:68px;border:0;border-radius:18px;font-family:Arial,sans-serif;font-size:12px;font-weight:700;color:#d9a3ff"></a>
${eyebrow ? `<div style="font-family:${FONT};font-size:13px;font-weight:600;letter-spacing:.14em;text-transform:uppercase;color:#ffb3d1">${esc(eyebrow)}</div>` : ''}
<h1 style="margin:10px 0 12px;font-family:${FONT};font-size:30px;line-height:1.15;font-weight:600;letter-spacing:-.01em;color:${color}">${heading}</h1>
${pill ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:0 auto 16px"><tr><td style="padding:7px 16px;border-radius:999px;background:#2a2560;border:1px solid #3d3780;font-family:${FONT};font-size:13px;font-weight:600;color:#ffffff">${esc(pill)}</td></tr></table>` : ''}
<div style="font-family:${FONT};font-size:15px;line-height:1.6;color:#d4d0ec">${body}</div>
${dashLink ? `<a href="${site}/account.html?view=dashboard" style="display:inline-block;margin-top:14px;font-family:${FONT};font-size:14px;color:#c8c3e6;text-decoration:none">Go to your dashboard</a>` : ''}
${fine ? `<p style="margin:16px 0 0;font-family:${FONT};font-size:12.5px;line-height:1.55;color:#a7a2c9">${fine}</p>` : ''}
</td></tr></table>
</td></tr>
<tr><td style="padding:20px 4px 0">
<table role="presentation" class="sup" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid #e9ecef;border-radius:14px"><tr>
<td style="padding:14px 18px;font-family:${FONT};font-size:13px;line-height:1.55;color:#495057"><b style="color:#212529">Help &amp; Support</b><br>Questions about your account, plan or a payment? Write to ${SUPPORT_EMAIL}.</td>
<td align="right" style="padding:14px 18px;white-space:nowrap"><a href="mailto:${SUPPORT_EMAIL}?subject=FLARE%20EDIT%20support" style="font-family:${FONT};font-size:13px;font-weight:600;color:#006adc;text-decoration:none">Contact Support &rarr;</a></td>
</tr></table>
</td></tr>
<tr><td style="padding:18px 10px 0;font-family:${FONT};font-size:12px;line-height:1.6;color:#8a939c;text-align:center">
FLARE EDIT by FLAMESONE &middot; <a href="${site}" style="color:#6c7783">${host}</a>${dashLink ? ` &middot; <a href="${site}/account.html?view=dashboard" style="color:#6c7783">Your dashboard</a>` : ''}<br>
${footNote}
</td></tr>
</table></td></tr></table></body></html>`;
}
export { layout as emailLayout };

/** Plain-text footer shared by every email. */
const TEXT_FOOT = `\n\nHelp & Support: ${SUPPORT_EMAIL}\n— FLAMESONE · FLARE EDIT`;

const p = (s) => `<p style="margin:0 auto 14px;max-width:440px">${s}</p>`;
const b = (s) => `<b style="color:#ffffff">${esc(s)}</b>`;
const link = (href, label) => `<a href="${esc(href)}" style="color:#c9b6ff;text-decoration:none">${esc(label)}</a>`;
const small = (t) => `<span style="font-size:13px;color:#a7a2c9">${t}</span>`;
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
      heading: 'Your studio is ready',
      pill: freeYearOffer ? 'Gift: PLUS free for 1 year' : '',
      body:
        p('Cut and arrange on the timeline, add cinematic transitions, titles, filters and music, and export — in your browser or in the FLARE EDIT app for Windows.') +
        (freeYearOffer ? p(`A gift for you: ${b('claim FLARE EDIT PLUS free for your first year')} from your dashboard. One click unlocks every PLUS tool for 365 days — no card, nothing is ever charged.`) + perks(PLAN_PERKS.plus) : '') +
        (freeYearOffer ? button('Claim PLUS free for 1 year', dash) : button('Start creating', `${site}/editor.html`)),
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
  pro: ['Everything in PLUS', 'Multi-layer compositing & blend modes', 'Cinematic filters & colour tools', 'Professional audio tools', '2K (1440p) export', '8 video + 8 audio tracks'],
  ultra: ['The complete creative library', 'Every AI tool unlocked', 'AI Object Remover', 'Intelligent captions & smart reframing', '4K, 8K & 10K export', 'Unlimited video & audio tracks'],
};
const PLAN_TITLE_COLOR = { plus: '#c9b6ff', pro: '#d9a3ff', ultra: '#ffa8c8' };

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
