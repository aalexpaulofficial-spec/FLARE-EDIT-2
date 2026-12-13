/**
 * Transactional email through Resend SMTP, from an @flareedit.com address. Vercel settings (Production):
 *   SMTP_HOSTRESEND=smtp.resend.com   SMTP_PORTRESEND=465   SMTP_SECURERESEND=true
 *   SMTP_USERRESEND=resend            SMTP_PASSRESEND=<Resend API key>
 *   EMAIL_FROMRESEND="FLARE EDIT <no-reply@flareedit.com>"   EMAIL_REPLY_TO — optional.
 * (The plain SMTP_HOST / SMTP_USER / … names are read only as a fallback, for local tests.)
 * Gmail is never used: a Gmail host or sender is refused and logged as "failed", because Gmail mail lands in spam.
 * Without a user / password emails are logged as "skipped". Every attempt is written to public.email_log.
 */
import { db } from './supabase.js';
import { smtpSend, parseAddress } from './smtp.js';

/** Resend setting first (NAMERESEND), then the plain name; trimmed (a stray tab broke the host once). */
const env = (name) => String(process.env[`${name}RESEND`] ?? process.env[name] ?? '').trim();
const FROM = () => parseAddress(env('EMAIL_FROM') || 'FLARE EDIT <no-reply@flareedit.com>');

async function log(row) {
  try {
    await db('email_log', { method: 'POST', body: row, prefer: 'return=minimal' });
  } catch (e) {
    console.error('[email_log]', e.message);
  }
}

/** Send one email. Never throws — failures are logged so payments/sign-ups are never blocked by email. */
export async function sendEmail({ to, kind, userId = null, template }) {
  const { subject, html, text } = template;
  if (!to) return { status: 'skipped' };
  const user = env('SMTP_USER');
  const pass = env('SMTP_PASS');
  const host = env('SMTP_HOST') || 'smtp.resend.com';
  if (!user || !pass) {
    await log({ user_id: userId, kind, to_email: to, subject, status: 'skipped', error: 'SMTP_USERRESEND / SMTP_PASSRESEND not set' });
    return { status: 'skipped' };
  }
  if (/gmail/i.test(host) || /gmail\.com/i.test(env('EMAIL_FROM'))) {
    await log({ user_id: userId, kind, to_email: to, subject, status: 'failed', error: 'Gmail sending is turned off — set the Resend SMTP settings' });
    return { status: 'failed' };
  }
  try {
    const port = Number(env('SMTP_PORT') || 465);
    const r = await smtpSend({
      host,
      port,
      secure: env('SMTP_SECURE') ? env('SMTP_SECURE') === 'true' : port === 465,
      insecurePlain: process.env.SMTP_INSECURE_PLAIN === 'true', // local tests only
      user,
      pass: pass.replace(/\s+/g, ''),
      from: FROM(),
      to,
      replyTo: env('EMAIL_REPLY_TO') || undefined,
      subject,
      text,
      html,
    });
    await log({ user_id: userId, kind, to_email: to, subject, status: 'sent', provider_id: r.id });
    return { status: 'sent' };
  } catch (e) {
    console.error('[email]', kind, e.message);
    await log({ user_id: userId, kind, to_email: to, subject, status: 'failed', error: String(e.message).slice(0, 500) });
    return { status: 'failed' };
  }
}
