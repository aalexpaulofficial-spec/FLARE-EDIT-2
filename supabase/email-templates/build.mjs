/**
 * Builds the Supabase sign-in emails in this folder (verify email, reset password, magic link, change email) from the
 * same white layout as every other FLARE EDIT email (api/_lib/templates.js). Run:
 *   node supabase/email-templates/build.mjs
 * then paste each .html file into Supabase › Authentication › Email Templates.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

process.env.SITE_URL ||= 'https://flareedit.com';
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const { emailLayout } = await import(pathToFileURL(path.join(root, 'api/_lib/templates.js')).href);

const F = "'Stack Sans Headline','Inter','Segoe UI',Helvetica,Arial,sans-serif";
const p = (s) => `<p style="margin:0 auto 14px;max-width:440px">${s}</p>`;
const b = (s) => `<b style="color:#0f172a">${s}</b>`;
const button = (label) => `<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:24px auto 4px"><tr><td align="center" bgcolor="#2563ff" style="border-radius:12px;background:#2563ff;background-image:linear-gradient(135deg,#2563ff 0%,#6d4bff 100%);box-shadow:0 10px 24px -8px rgba(37,99,255,.55)">
<a href="{{ .ConfirmationURL }}" target="_blank" style="display:inline-block;padding:15px 32px;font-family:${F};font-size:16px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:12px">${label} &rarr;</a></td></tr></table>`;
const footNote = 'You received this because this email address was used on FLARE EDIT.';
// Logo copy in the project's public "email-assets" bucket: the Supabase dashboard preview only loads images from *.supabase.co.
const LOGO = 'https://oceiogqooyhgubborjys.supabase.co/storage/v1/object/public/email-assets/flare-edit-logo.png';

const T = {
  'confirm-signup': {
    preheader: 'One click to activate your FLARE EDIT account.',
    eyebrow: 'Welcome to FLARE EDIT!',
    heading: 'Verify your email',
    pill: 'One click to activate',
    body: p(`Confirm ${b('{{ .Email }}')} to activate your account and open your studio.`) + p('Edit in your browser or in the FLARE EDIT app for Windows — your footage always stays on your device.') + button('Verify my email'),
    fine: 'Didn’t create a FLARE EDIT account? You can ignore this email.',
  },
  'reset-password': {
    preheader: 'Choose a new password for your FLARE EDIT account.',
    eyebrow: 'Account security',
    heading: 'Reset your password',
    pill: 'Link works once · expires soon',
    body: p(`We received a request to reset the password for ${b('{{ .Email }}')}.`) + p('Choose a new password with the button below.') + button('Choose a new password'),
    fine: 'Didn’t ask for this? Your password hasn’t changed — you can ignore this email.',
  },
  'magic-link': {
    preheader: 'Your one-time sign-in link for FLARE EDIT.',
    eyebrow: 'Welcome back!',
    heading: 'Sign in to FLARE EDIT',
    pill: 'Link works once · expires soon',
    body: p(`Use the button below to sign in as ${b('{{ .Email }}')} and jump straight back into your studio.`) + button('Sign in'),
    fine: 'Didn’t try to sign in? You can ignore this email.',
  },
  'change-email': {
    preheader: 'Confirm the new email address for your FLARE EDIT account.',
    eyebrow: 'Account security',
    heading: 'Confirm your new email',
    pill: 'Your plan and projects stay the same',
    body: p(`Confirm ${b('{{ .NewEmail }}')} as the new email address for your FLARE EDIT account.`) + button('Confirm new email'),
    fine: 'Didn’t ask for this? Contact support so we can secure your account.',
  },
};

/** The four sign-in emails as HTML, keyed by file name (also used by the email preview page). */
export const signInEmails = () => Object.fromEntries(Object.entries(T).map(([name, t]) => [name, emailLayout({ ...t, dashLink: false, footNote })]));

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  for (const [name, html] of Object.entries(signInEmails())) {
    fs.writeFileSync(path.join(here, `${name}.html`), html.replace('https://flareedit.com/brand/flare-edit-icon-180.png', LOGO).replace(/\r?\n/g, '\r\n'));
    console.log('wrote', `${name}.html`);
  }
}
