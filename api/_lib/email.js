/**
 * Transactional email through Gmail SMTP (Google App Password). Sender name: FLAMESONE.
 *   SMTP_HOST=smtp.gmail.com   SMTP_PORT=465 (SSL)
 *   SMTP_USER=<gmail address>  SMTP_PASS=<16-character App Password>
 *   EMAIL_FROM="FLAMESONE <same gmail address>"   (Gmail replaces any other From address)
 *   EMAIL_REPLY_TO — optional.
 * Without SMTP_USER / SMTP_PASS emails are logged as "skipped". Every attempt is written to public.email_log.
 */
import { db } from './supabase.js';
import { smtpSend, parseAddress } from './smtp.js';

const FROM = () => parseAddress(process.env.EMAIL_FROM || `FLAMESONE <${process.env.SMTP_USER}>`);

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
  const { SMTP_USER: user, SMTP_PASS: pass } = process.env;
  if (!user || !pass) {
    await log({ user_id: userId, kind, to_email: to, subject, status: 'skipped', error: 'SMTP_USER / SMTP_PASS not set' });
    return { status: 'skipped' };
  }
  try {
    const port = Number(process.env.SMTP_PORT || 465);
    const r = await smtpSend({
      host: process.env.SMTP_HOST || 'smtp.gmail.com',
      port,
      secure: process.env.SMTP_SECURE ? process.env.SMTP_SECURE === 'true' : port === 465,
      insecurePlain: process.env.SMTP_INSECURE_PLAIN === 'true', // local tests only
      user,
      pass: pass.replace(/\s+/g, ''),
      from: FROM(),
      to,
      replyTo: process.env.EMAIL_REPLY_TO,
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
