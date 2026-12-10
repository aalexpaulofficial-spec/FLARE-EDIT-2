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
const W = 'color:#212529';
const ACCENT = '#c054ff';
export const SUPPORT_EMAIL = 'flamesoneofficial@gmail.com';

function button(label, href) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:26px 0 6px"><tr><td style="border-radius:999px;background:${ACCENT};background-image:linear-gradient(90deg,#006adc 0%,#c054ff 61.5385%,#ff387b 100%)">
<a href="${esc(href)}" style="display:inline-block;padding:13px 28px;font-family:${FONT};font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:999px">${esc(label)} &rarr;</a></td></tr></table>`;
}

function rows(pairs) {
  const cell = (i) => (i ? 'border-top:1px solid #e9ecef;' : '');
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:20px 0 4px;border:1px solid #e9ecef;border-radius:14px;background:#f8f9fa">
${pairs
  .map(
    ([k, v], i) =>
      `<tr><td style="padding:12px 18px;font-family:${FONT};font-size:13px;color:#6c7783;${cell(i)}">${esc(k)}</td><td align="right" style="padding:12px 18px;font-family:${FONT};font-size:14px;font-weight:600;color:#212529;word-break:normal;overflow-wrap:anywhere;${cell(i)}">${esc(v)}</td></tr>`,
  )
  .join('\n')}
</table>`;
}

/**
 * Every FLARE EDIT email: logo, one card with a the landing page's light card and brand gradient button, and a Help & Support
 * footer. No banners or screenshots.
 */
function layout({ preheader, heading, body }) {
  const site = siteUrl();
  const host = esc(site.replace(/^https?:\/\//, ''));
  const plainHeading = esc(String(heading).replace(/<[^>]+>/g, ''));
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><link href="https://fonts.googleapis.com/css2?family=Stack+Sans+Headline:wght@400;500;600;700&display=swap" rel="stylesheet"><title>${plainHeading}</title><style>@media only screen and (max-width:620px){.pad{padding:24px 20px 26px !important}}</style></head>
<body style="margin:0;padding:0;background:#f4f6f8">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f4f6f8"><tr><td align="center" style="padding:32px 14px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px">
<tr><td style="padding:0 4px 20px"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="vertical-align:middle"><a href="${site}" style="text-decoration:none"><img src="https://flareedit.com/brand/flare-edit-icon-180.png" width="40" height="40" alt="FLARE EDIT" style="display:block;width:40px;height:40px;border:0;outline:none;text-decoration:none;border-radius:9px;font-family:Arial,sans-serif;font-size:11px;font-weight:700;color:#c054ff"></a></td>
<td style="vertical-align:middle;padding-left:12px;font-family:${FONT};font-size:16px;line-height:1.2;font-weight:700;letter-spacing:.06em;color:#212529">FLARE EDIT<br><span style="font-size:11px;font-weight:500;letter-spacing:.14em;color:#6c7783">BY FLAMESONE</span></td>
</tr></table></td></tr>
<tr><td style="background:#ffffff;border:1px solid #e9ecef;border-radius:28px;box-shadow:0 24px 50px -38px rgba(33,37,41,.35)">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td class="pad" style="padding:30px 34px 34px">
<h1 style="margin:0 0 14px;font-family:${FONT};font-size:24px;line-height:1.3;font-weight:600;letter-spacing:-.01em;color:#212529">${heading}</h1>
<div style="font-family:${FONT};font-size:15px;line-height:1.65;color:#495057">${body}</div>
</td></tr></table>
</td></tr>
<tr><td style="padding:20px 4px 0">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid #e9ecef;border-radius:14px"><tr>
<td style="padding:14px 18px;font-family:${FONT};font-size:13px;line-height:1.55;color:#495057"><b style="color:#212529">Help &amp; Support</b><br>Questions about your account, plan or a payment? Write to ${SUPPORT_EMAIL}.</td>
<td align="right" style="padding:14px 18px;white-space:nowrap"><a href="mailto:${SUPPORT_EMAIL}?subject=FLARE%20EDIT%20support" style="font-family:${FONT};font-size:13px;font-weight:600;color:#006adc;text-decoration:none">Contact Support &rarr;</a></td>
</tr></table>
</td></tr>
<tr><td style="padding:18px 10px 0;font-family:${FONT};font-size:12px;line-height:1.6;color:#8a939c;text-align:center">
FLARE EDIT by FLAMESONE &middot; <a href="${site}" style="color:#6c7783">${host}</a> &middot; <a href="${site}/account.html?view=dashboard" style="color:#6c7783">Your dashboard</a><br>
You received this because you have a FLARE EDIT account.
</td></tr>
</table></td></tr></table></body></html>`;
}

/** Plain-text footer shared by every email. */
const TEXT_FOOT = `\n\nHelp & Support: ${SUPPORT_EMAIL}\n— FLAMESONE · FLARE EDIT`;

const p = (s) => `<p style="margin:0 0 14px">${s}</p>`;
const b = (s) => `<b style="${W}">${esc(s)}</b>`;
const link = (href, label) => `<a href="${esc(href)}" style="color:#006adc;text-decoration:none">${esc(label)}</a>`;
const small = (t) => `<span style="font-size:13px;color:#6c7783">${t}</span>`;

export function welcome({ name, freeYearUntil = null }) {
  const site = siteUrl();
  const gift = freeYearUntil
    ? `Your gift: ${b('FLARE EDIT PLUS is free for your first year')} — every PLUS feature is unlocked until ${b(date(freeYearUntil))}. No card, nothing to pay, and nothing is ever charged automatically.`
    : '';
  return {
    subject: freeYearUntil ? 'Welcome to FLARE EDIT — PLUS is free for your first year' : 'Welcome to FLARE EDIT — your studio is ready',
    text: `Hi ${name || 'there'},\n\nWelcome to FLARE EDIT by FLAMESONE. Your account is ready.${freeYearUntil ? `\nFLARE EDIT PLUS is free for your first year — unlocked until ${date(freeYearUntil)}. Nothing is charged.` : ''}\nOpen the editor: ${site}/editor.html\nYour dashboard: ${site}/account.html?view=dashboard\n\nEdit in your browser or in the FLARE EDIT app for Windows. PRO and ULTRA are available for 1, 10, 20 or 48 months, paid once upfront. Plans never renew automatically.${TEXT_FOOT}`,
    html: layout({
      preheader: freeYearUntil ? 'Your account is ready — and FLARE EDIT PLUS is free for your first year.' : 'Your FLARE EDIT account is ready. Start creating in seconds.',
      heading: `Welcome to FLARE EDIT, ${first(name)}`,
      body:
        p('Your account is ready. Cut and arrange on the timeline, add cinematic transitions, titles, filters and music, and export — in your browser or in the FLARE EDIT app for Windows.') +
        (gift ? p(gift) : '') +
        p(`Your footage stays on your device. When you want more, ${b('PRO')} and ${b('ULTRA')} are available for 1, 10, 20 or 48 months — the longer, the lower the monthly price. Plans never renew automatically.`) +
        button('Open FLARE EDIT', `${site}/editor.html`) +
        p(small(`Manage your plan, payments and notifications in ${link(`${site}/account.html?view=dashboard`, 'your dashboard')}.`)),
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
      heading: 'Thank you for your payment',
      body:
        p(`Hi ${first(name)}, thank you — your payment for ${b(planName)} went through. Here is your receipt.`) +
        rows(pairs) +
        p(small('One-time payment, processed securely by Razorpay. Nothing renews automatically.')) +
        button('View payment history', `${site}/account.html?view=dashboard`),
    }),
  };
}

export function planActivated({ name, planName, expiresAt, renewal }) {
  const site = siteUrl();
  const until = expiresAt ? date(expiresAt) : 'No expiry';
  const thanks = renewal ? `Thank you for renewing ${planName}` : `Thank you for purchasing ${planName}`;
  return {
    subject: `${thanks} 🎉`,
    text: `Hi ${name || 'there'},\n\n${thanks}! ${renewal ? 'The new time was added on top of the time you had left.' : 'Every feature in your plan is now unlocked.'}\nValid until: ${until}\n\nOpen the editor: ${site}/editor.html\nYour dashboard: ${site}/account.html?view=dashboard\n\nThank you for supporting FLARE EDIT — we can't wait to see what you create.${TEXT_FOOT}`,
    html: layout({
      preheader: `${planName} is ${renewal ? 'renewed' : 'unlocked'} — valid until ${until}. Thank you for your purchase!`,
      heading: `${esc(thanks)}!`,
      body:
        p(`Hi ${first(name)}, thank you for choosing FLARE EDIT. ${renewal ? 'Your plan is renewed — the new time was added on top of the time you had left.' : `Your purchase is complete and every feature in ${b(planName)} is now unlocked — on the website and in the FLARE EDIT app for Windows.`}`) +
        rows([
          ['Plan', planName],
          ['Status', renewal ? 'Renewed' : 'Active'],
          ['Valid until', until],
          ['Renewal', 'Never automatic — we remind you before it ends'],
        ]) +
        p('Your receipt is in a separate email. Thank you for supporting FLARE EDIT — we can’t wait to see what you create.') +
        button('Start editing', `${site}/editor.html`),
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
      heading: 'Your plan ends soon',
      body:
        p(`Hi ${first(name)}, your ${b(planName)} plan ends on ${b(date(expiresAt))}. Plans don’t renew automatically, so nothing will be charged.`) +
        p('Renew now to keep every feature — choose 1, 10, 20 or 48 months; the new time is added on top of the time you have left. Nothing renews automatically.') +
        button('Renew my plan', `${site}/account.html?view=dashboard`),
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
      heading: 'Your plan has ended',
      body:
        p(`Hi ${first(name)}, your ${b(planName)} plan has ended and your account is now on ${b('FLARE EDIT')} (free). Your projects are untouched.`) +
        p('Renew any time to get every feature back.') +
        button('Renew now', `${site}/account.html?view=dashboard`),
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
      heading: 'Payment didn’t go through',
      body:
        p(`Hi ${first(name)}, your payment of ${b(money(amountPaise, currency))} for ${b(planName)} didn’t go through${reason ? ` — <i>${esc(reason)}</i>` : ''}. No plan change was made.`) +
        p('If any amount was debited, your bank or Razorpay reverses it automatically, usually within 5–7 working days.') +
        button('Try again', `${site}/account.html?view=dashboard`),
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
      heading: `Free ${esc(planName)} ends ${esc(date(endsAt))}`,
      body:
        p(`Hi ${first(name)}, ${b(title)} ends on ${b(date(endsAt))}. After that your account returns to ${b('FLARE EDIT')} (free) — your projects stay exactly as they are.`) +
        p(`To keep every ${b(planName)} feature, choose a 1, 10, 20 or 48-month plan — the 48-month plan has the lowest monthly price, and PLUS and PRO come with a free extra year. Nothing is charged unless you choose a plan.`) +
        button(`Keep ${planName}`, `${site}/account.html?view=dashboard`),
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
      heading: esc(title),
      body:
        p(`Hi ${first(name)},`) +
        p(esc(body || '').replace(/\n/g, '<br>')) +
        button('See what’s new', href) +
        p(small(`You can turn product-update emails off in ${link(`${site}/account.html?view=dashboard`, 'Account → Settings')}.`)),
    }),
  };
}
