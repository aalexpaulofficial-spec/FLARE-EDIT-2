/**
 * FLAMESONE / FLARE EDIT email templates — dark, premium, table-based HTML that renders in Gmail,
 * Outlook and Apple Mail. Every template returns { subject, html, text }.
 */
import { siteUrl } from './http.js';

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const first = (name) => esc(String(name || '').trim().split(/\s+/)[0] || 'there');
export const inr = (paise) => (paise ? '₹' + (paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 }) : 'Free');
/** Amount in the smallest unit (paise / cents) with its currency: ₹249, $7.99. */
export const money = (minor, currency = 'INR') => (!minor ? 'Free' : currency === 'INR' ? inr(minor) : `${currency === 'USD' ? '$' : currency + ' '}${(minor / 100).toFixed(2)}`);
export const date = (d) =>
  d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' }) : '—';

const FONT = "'Inter','Segoe UI',Helvetica,Arial,sans-serif";
const W = 'color:#ffffff';

function button(label, href) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:28px 0 8px"><tr><td style="border-radius:999px;background:#7b4dff;background-image:linear-gradient(90deg,#3d6bff,#7b4dff 55%,#c44bd8)">
<a href="${esc(href)}" style="display:inline-block;padding:14px 30px;font-family:${FONT};font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:999px">${esc(label)} &rarr;</a></td></tr></table>`;
}

function rows(pairs) {
  const cell = (i) => (i ? 'border-top:1px solid #1c1f3d;' : '');
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:22px 0 4px;border:1px solid #23264a;border-radius:14px;background:#0c0f24">
${pairs
  .map(
    ([k, v], i) =>
      `<tr><td style="padding:13px 18px;font-family:${FONT};font-size:13px;color:#8d92b8;${cell(i)}">${esc(k)}</td><td align="right" style="padding:13px 18px;font-family:${FONT};font-size:14px;font-weight:600;color:#ffffff;word-break:break-all;${cell(i)}">${esc(v)}</td></tr>`,
  )
  .join('\n')}
</table>`;
}

function layout({ preheader, hero, heading, body }) {
  const site = siteUrl();
  const top = hero
    ? `<img src="${esc(hero)}" width="600" alt="FLARE EDIT by FLAMESONE" style="display:block;width:100%;max-width:600px;height:auto;border:0;border-radius:22px 22px 0 0">`
    : `<div style="height:6px;line-height:6px;font-size:0;background:#7b4dff;background-image:linear-gradient(90deg,#3d6bff,#7b4dff 55%,#c44bd8);border-radius:22px 22px 0 0">&nbsp;</div>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark"><meta name="supported-color-schemes" content="dark"><title>${esc(heading)}</title></head>
<body style="margin:0;padding:0;background:#04050c">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#04050c"><tr><td align="center" style="padding:32px 14px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px">
<tr><td style="padding:0 6px 18px;font-family:'Sora',${FONT};font-size:15px;font-weight:700;letter-spacing:.14em;color:#ffffff">FLAMESONE <span style="color:#5b5f8a;font-weight:400">|</span> <span style="color:#c4b5fd;font-weight:600;letter-spacing:.08em">FLARE EDIT</span></td></tr>
<tr><td style="background:#0a0c1a;border:1px solid #1d2042;border-radius:22px">
${top}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="padding:34px 36px 38px">
<h1 style="margin:0 0 14px;font-family:'Sora',${FONT};font-size:26px;line-height:1.25;font-weight:700;color:#ffffff">${heading}</h1>
<div style="font-family:${FONT};font-size:15px;line-height:1.65;color:#b7bad6">${body}</div>
</td></tr></table>
</td></tr>
<tr><td style="padding:24px 10px 0;font-family:${FONT};font-size:12px;line-height:1.6;color:#5f6388;text-align:center">
FLARE EDIT by FLAMESONE &middot; <a href="${site}" style="color:#8d92b8">${esc(site.replace(/^https?:\/\//, ''))}</a><br>
<a href="${site}/account.html?view=dashboard" style="color:#8d92b8">Your dashboard</a> &middot; You received this because you have a FLARE EDIT account.
</td></tr>
</table></td></tr></table></body></html>`;
}

const p = (s) => `<p style="margin:0 0 14px">${s}</p>`;
const b = (s) => `<b style="${W}">${esc(s)}</b>`;

export function welcome({ name }) {
  const site = siteUrl();
  return {
    subject: 'Welcome to FLARE EDIT — your creative studio is ready',
    text: `Hi ${name || 'there'},\n\nWelcome to FLARE EDIT by FLAMESONE. Your account is ready and the Free plan is active.\nOpen the editor: ${site}/editor.html\nYour dashboard: ${site}/account.html?view=dashboard\n\nUpgrade to PLUS ($7.99), PRO ($14.99) or ULTRA ($29.99) a month any time — or pay yearly and save 33%.\n\n— FLAMESONE`,
    html: layout({
      preheader: 'Your FLARE EDIT account is ready. Start creating in seconds.',
      hero: `${site}/email/welcome-banner.png`,
      heading: `Welcome to FLARE EDIT, ${first(name)}.`,
      body:
        p(`Your account is ready and the ${b('FLARE EDIT Free')} plan is active — timeline editing, titles, transitions, effects, audio and 1080p export, right in your browser.`) +
        p(`When you want more creative power, upgrade to ${b('PLUS')}, ${b('PRO')} or ${b('ULTRA')} with FLARE 1.0 AI — from ${b('$7.99')} a month, or save 33% yearly.`) +
        button('Open FLARE EDIT', `${site}/editor.html`) +
        p(`<span style="font-size:13px;color:#8d92b8">Manage your plan, payments and notifications in <a href="${site}/account.html?view=dashboard" style="color:#c4b5fd">your dashboard</a>.</span>`),
    }),
  };
}

export function paymentReceipt({ name, planName, amountPaise, currency = 'INR', period, receiptNo, paymentId, orderId, paidAt, method }) {
  const site = siteUrl();
  const pairs = [
    ['Receipt no.', receiptNo],
    ['Plan', period ? `${planName} (${period === 'yearly' ? 'Yearly, 365 days' : 'Monthly, 30 days'})` : planName],
    ['Amount paid', money(amountPaise, currency)],
    ['Payment method', method ? String(method).toUpperCase() : 'Razorpay'],
    ['Date', date(paidAt)],
    ['Payment ID', paymentId],
    ['Order ID', orderId],
  ];
  return {
    subject: `Payment received — receipt ${receiptNo}`,
    text: `Hi ${name || 'there'},\n\nWe received your payment. Thank you!\n\n${pairs.map(([k, v]) => `${k}: ${v}`).join('\n')}\n\nView your payments: ${site}/account.html?view=dashboard\n\n— FLAMESONE`,
    html: layout({
      preheader: `${money(amountPaise, currency)} received for ${planName}. Your receipt is inside.`,
      heading: 'Payment successful',
      body: p(`Hi ${first(name)}, thank you — we received your payment for ${b(planName)}. Here is your receipt.`) + rows(pairs) + button('View payment history', `${site}/account.html?view=dashboard`),
    }),
  };
}

export function planActivated({ name, planName, expiresAt, renewal }) {
  const site = siteUrl();
  return {
    subject: renewal ? `${planName} renewed` : `${planName} is now active`,
    text: `Hi ${name || 'there'},\n\n${planName} is ${renewal ? 'renewed' : 'active'}${expiresAt ? ` until ${date(expiresAt)}` : ''}.\nOpen the editor: ${site}/editor.html\n\n— FLAMESONE`,
    html: layout({
      preheader: `${planName} is ${renewal ? 'renewed' : 'unlocked'}${expiresAt ? ` until ${date(expiresAt)}` : ''}.`,
      heading: renewal ? `${esc(planName)} renewed` : `${esc(planName)} unlocked`,
      body:
        p(`Hi ${first(name)}, ${renewal ? 'your plan has been renewed — the new 30 days were added on top of your remaining time' : 'every feature in your new plan is ready to use'}.`) +
        rows([
          ['Plan', planName],
          ['Status', renewal ? 'Renewed' : 'Active'],
          ['Valid until', expiresAt ? date(expiresAt) : 'No expiry'],
        ]) +
        button('Start editing', `${site}/editor.html`),
    }),
  };
}

export function renewalReminder({ name, planName, expiresAt }) {
  const site = siteUrl();
  return {
    subject: `${planName} expires on ${date(expiresAt)}`,
    text: `Hi ${name || 'there'},\n\nYour ${planName} plan expires on ${date(expiresAt)}. Renew to keep every feature: ${site}/account.html?view=dashboard\n\n— FLAMESONE`,
    html: layout({
      preheader: `Renew ${planName} to keep every feature.`,
      heading: 'Your plan is about to expire',
      body:
        p(`Hi ${first(name)}, your ${b(planName)} plan expires on ${b(date(expiresAt))}. Renew now — the new 30 days are added on top of your remaining time.`) +
        button('Renew my plan', `${site}/account.html?view=dashboard`),
    }),
  };
}

export function planExpired({ name, planName }) {
  const site = siteUrl();
  return {
    subject: `${planName} has expired`,
    text: `Hi ${name || 'there'},\n\nYour ${planName} plan has expired and your account is now on the Free plan. Your projects are untouched. Renew any time: ${site}/account.html?view=dashboard\n\n— FLAMESONE`,
    html: layout({
      preheader: 'Your account is now on the Free plan. Renew any time.',
      heading: 'Your plan has expired',
      body:
        p(`Hi ${first(name)}, your ${b(planName)} plan has ended and your account is now on ${b('FLARE EDIT Free')}. Nothing else changes — renew any time to get every feature back.`) +
        button('Renew now', `${site}/account.html?view=dashboard`),
    }),
  };
}

export function paymentFailed({ name, planName, amountPaise, currency = 'INR', reason }) {
  const site = siteUrl();
  return {
    subject: `Payment for ${planName} didn’t go through`,
    text: `Hi ${name || 'there'},\n\nYour payment of ${money(amountPaise, currency)} for ${planName} failed${reason ? `: ${reason}` : ''}. If any amount was debited, your bank reverses it automatically. Try again: ${site}/account.html?view=dashboard\n\n— FLAMESONE`,
    html: layout({
      preheader: 'No plan change was made. You can try again in a moment.',
      heading: 'Payment failed',
      body:
        p(`Hi ${first(name)}, your payment of ${b(money(amountPaise, currency))} for ${b(planName)} didn’t go through${reason ? ` — <i>${esc(reason)}</i>` : ''}.`) +
        p('If any amount was debited, your bank reverses it automatically within 5–7 working days.') +
        button('Try again', `${site}/account.html?view=dashboard`),
    }),
  };
}

export function productUpdate({ name, title, body, link }) {
  const site = siteUrl();
  const href = link ? (/^https?:/.test(link) ? link : site + link) : `${site}/editor.html`;
  return {
    subject: title,
    text: `Hi ${name || 'there'},\n\n${title}\n\n${body || ''}\n\n${href}\n\n— FLAMESONE`,
    html: layout({
      preheader: body ? String(body).slice(0, 120) : title,
      heading: esc(title),
      body: p(`Hi ${first(name)},`) + p(esc(body || '').replace(/\n/g, '<br>')) + button('See what’s new', href),
    }),
  };
}
