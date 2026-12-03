/**
 * POST /api/account/exists { email } → { exists, google, password, confirmed }
 *
 * Lets Sign In tell "no account with this email — create one" apart from "wrong password", and lets
 * Sign Up stop before creating a duplicate. Looks up Supabase Auth itself (the source of truth), so an
 * account whose profile row was deleted still counts as existing, and a deleted Auth user does not.
 */
import { preflight, handle, json, readJson, HttpError } from '../_lib/http.js';
import { findAuthUserByEmail } from '../_lib/supabase.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const POST = handle(async (request) => {
  const { email } = await readJson(request);
  const e = String(email || '').trim().toLowerCase();
  if (!EMAIL_RE.test(e) || e.length > 254) throw new HttpError(400, 'Enter a valid email address.');
  const user = await findAuthUserByEmail(e);
  if (!user) return json({ exists: false });
  const providers = new Set([...(user.app_metadata?.providers || []), ...(user.identities || []).map((i) => i.provider)]);
  return json({
    exists: true,
    google: providers.has('google'),
    password: providers.has('email'),
    confirmed: !!(user.email_confirmed_at || user.confirmed_at),
  });
});

// CORS preflight from the FLARE EDIT Windows app.
export const OPTIONS = preflight;
