/**
 * POST /api/account/welcome — sends the official welcome email once per account, after the email
 * address is verified (called by the account page on the first verified sign-in).
 */
import { preflight, handle, json } from '../_lib/http.js';
import { requireUser, getProfile, db, notify } from '../_lib/supabase.js';
import { sendEmail } from '../_lib/email.js';
import * as T from '../_lib/templates.js';

export const POST = handle(async (request) => {
  const user = await requireUser(request);
  if (!user.email_confirmed_at && !user.confirmed_at) return json({ ok: false, reason: 'unverified' });
  const profile = await getProfile(user.id);
  if (!profile || profile.welcome_email_sent_at) return json({ ok: true, already: true });

  // Claim first so two tabs can't both send it.
  const claimed = await db(`profiles?id=eq.${user.id}&welcome_email_sent_at=is.null`, {
    method: 'PATCH',
    body: { welcome_email_sent_at: new Date().toISOString() },
    prefer: 'return=representation',
  });
  if (!claimed?.length) return json({ ok: true, already: true });

  await notify(user.id, 'account', 'Welcome to FLARE EDIT', 'Your account is ready and the Free plan is active. Upgrade any time from ₹99 / $1.49 a month.', '/editor.html');
  const r = await sendEmail({ to: profile.email || user.email, userId: user.id, kind: 'welcome', template: T.welcome({ name: profile.full_name }) });
  return json({ ok: true, email: r.status });
});

// CORS preflight from the FLARE EDIT Windows app.
export const OPTIONS = preflight;
