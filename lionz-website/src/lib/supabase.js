/**
 * Browser Supabase client — uses only the public URL + publishable (anon) key.
 * Row-level security (supabase/schema.sql) limits every query to the signed-in user's own rows.
 */
import { createClient } from '@supabase/supabase-js';

const URL = import.meta.env.VITE_SUPABASE_URL;
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const authConfigured = () => !!(URL && KEY);

let client;
export function supabase() {
  if (!authConfigured()) throw new Error('Sign-in is not configured yet (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY).');
  client ||= createClient(URL, KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce', storageKey: 'flare.auth' },
  });
  return client;
}

/** Supabase says this token's user is gone (deleted / banned / revoked), as opposed to a network hiccup. */
const userGone = (e) =>
  !!e && ((e.status >= 400 && e.status < 500) || /user.*(not.*exist|not found)|invalid.*(jwt|token|claim)|session.*(missing|not found)|refresh token/i.test(e.message || ''));

/**
 * The saved session, but only after Supabase Auth confirms the user still exists (`getUser()` asks the
 * server; `getSession()` alone only reads browser storage). A session whose Auth user was deleted, or
 * whose token was revoked, is cleared from this browser and null is returned. If Supabase can't be
 * reached at all the stored session is kept, and checked again next time.
 */
export async function verifiedSession() {
  if (!authConfigured()) return null;
  const sb = supabase();
  const { data, error } = await sb.auth.getSession();
  const session = data?.session || null;
  if (!session) {
    if (userGone(error)) await sb.auth.signOut({ scope: 'local' }).catch(() => {});
    return null;
  }
  const { data: u, error: ue } = await sb.auth.getUser();
  if (u?.user) return { ...session, user: u.user };
  if (userGone(ue)) {
    await sb.auth.signOut({ scope: 'local' }).catch(() => {});
    return null;
  }
  return session;
}

/**
 * Follow the verified auth state: calls `cb(session | null, event)` now, on every Supabase auth event,
 * when the tab comes back into view, and every minute while visible — so a sign-out in another tab,
 * an expired session or a deleted account updates the page straight away. Returns an unsubscribe.
 */
export function watchAuth(cb) {
  if (!authConfigured()) {
    cb(null, 'INITIAL_SESSION');
    return () => {};
  }
  const sb = supabase();
  let alive = true;
  let seq = 0;
  let last = 0;
  const check = async (event = 'CHECK') => {
    const n = ++seq;
    last = Date.now();
    const s = await verifiedSession();
    if (alive && n === seq) cb(s, event);
  };
  check('INITIAL_SESSION');
  // Supabase runs this callback while holding its auth lock — never await auth calls inside it.
  const { data } = sb.auth.onAuthStateChange((event, s) => {
    if (event === 'INITIAL_SESSION') return;
    if (!s) {
      seq++;
      cb(null, event);
      return;
    }
    setTimeout(() => check(event), 0);
  });
  const onShow = () => document.visibilityState === 'visible' && Date.now() - last > 5000 && check();
  const tick = setInterval(() => document.visibilityState === 'visible' && check(), 60000);
  window.addEventListener('focus', onShow);
  document.addEventListener('visibilitychange', onShow);
  return () => {
    alive = false;
    clearInterval(tick);
    window.removeEventListener('focus', onShow);
    document.removeEventListener('visibilitychange', onShow);
    data.subscription.unsubscribe();
  };
}
