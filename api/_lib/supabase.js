/** Supabase access from the server with the service-role (secret) key — bypasses RLS, never sent to browsers. */
import { env, HttpError } from './http.js';

const base = () => env('SUPABASE_URL', 'VITE_SUPABASE_URL').replace(/\/$/, '');
const key = () => env('SUPABASE_SERVICE_ROLE_KEY');

/** PostgREST call. `path` like "profiles?id=eq.123". Returns parsed JSON (or null for empty bodies). */
export async function db(path, { method = 'GET', body, prefer, signal } = {}) {
  const r = await fetch(`${base()}/rest/v1/${path}`, {
    method,
    headers: {
      apikey: key(),
      Authorization: `Bearer ${key()}`,
      'Content-Type': 'application/json',
      ...(prefer ? { Prefer: prefer } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal,
  });
  const text = await r.text();
  const data = text ? JSON.parse(text) : null;
  if (!r.ok) throw new Error(`Supabase ${method} ${path.split('?')[0]} failed (${r.status}): ${data?.message || text}`);
  return data;
}

export const rpc = (fn, args = {}) => db(`rpc/${fn}`, { method: 'POST', body: args });
export const one = async (path) => (await db(path))?.[0] || null;

/** The signed-in user behind the request's "Authorization: Bearer <access token>", or a 401. */
export async function requireUser(request) {
  const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim();
  if (!token) throw new HttpError(401, 'Please sign in to continue.');
  const r = await fetch(`${base()}/auth/v1/user`, { headers: { apikey: key(), Authorization: `Bearer ${token}` } });
  if (!r.ok) throw new HttpError(401, 'Your session has expired. Please sign in again.');
  const user = await r.json();
  if (!user?.id) throw new HttpError(401, 'Please sign in to continue.');
  return user;
}

/**
 * The Supabase Auth user with this email (admin API), or null. Auth — not the profiles table — is the
 * source of truth for whether an account exists: a profile row can be missing while the user exists.
 */
export async function findAuthUserByEmail(email) {
  const want = String(email || '').trim().toLowerCase();
  if (!want) return null;
  const PER = 1000;
  for (let page = 1; page <= 50; page++) {
    const r = await fetch(`${base()}/auth/v1/admin/users?page=${page}&per_page=${PER}`, { headers: { apikey: key(), Authorization: `Bearer ${key()}` } });
    if (!r.ok) throw new Error(`Supabase admin users lookup failed (${r.status})`);
    const users = (await r.json())?.users || [];
    const hit = users.find((u) => String(u.email || '').toLowerCase() === want);
    if (hit) return hit;
    if (users.length < PER) return null;
  }
  return null;
}

export async function getProfile(userId) {
  return one(`profiles?id=eq.${encodeURIComponent(userId)}&select=*`);
}

export async function getPlan(planId) {
  return one(`plans?id=eq.${encodeURIComponent(planId)}&is_active=is.true&select=*`);
}

/**
 * The promotion running now (Supabase › promotions, e.g. FLARE EDIT PLUS free for a year), or null.
 * → { id, plan_id, title, ends_at, eligible_before, tier }. Cached for a minute; a missing table means no promotion.
 * eligible_before (optional): only accounts created before it get the promotion (new sign-ups don't).
 */
let promoCache = { at: 0, value: null };
export async function activePromotion() {
  if (Date.now() - promoCache.at < 60e3) return promoCache.value;
  let value = null;
  try {
    const now = encodeURIComponent(new Date().toISOString());
    const q = `promotions?active=is.true&starts_at=lte.${now}&ends_at=gt.${now}&select=id,plan_id,title,ends_at`;
    const rows = await db(q + ',eligible_before').catch(() => db(q)); // column added by 2026-12-10-pricing-v3.sql
    for (const r of rows) {
      const tier = (await getPlan(r.plan_id))?.tier || 0;
      if (!value || tier > value.tier) value = { ...r, tier };
    }
  } catch (e) {
    if (!/\(404\)|PGRST205|Could not find the table/.test(e.message)) console.warn('[promotions]', e.message);
  }
  promoCache = { at: Date.now(), value };
  return value;
}

/** The running promotion if this account qualifies for it (created before its eligible_before), else null. */
export async function promotionFor(profile) {
  const promo = await activePromotion();
  if (!promo) return null;
  if (promo.eligible_before && !(profile?.created_at && new Date(profile.created_at) < new Date(promo.eligible_before))) return null;
  return promo;
}

/** Effective tier: an expired paid plan counts as Free (tier 1); a running promotion the account qualifies for lifts it. */
export async function effectiveTier(profile) {
  let tier = 1;
  if (profile && !(profile.plan_expires_at && new Date(profile.plan_expires_at) <= new Date())) tier = (await getPlan(profile.plan_id))?.tier || 1;
  const promo = await promotionFor(profile);
  return promo && promo.tier > tier ? promo.tier : tier;
}

export async function notify(userId, kind, title, body, link = '/account.html?view=dashboard') {
  try {
    await db('notifications', { method: 'POST', body: { user_id: userId, kind, title, body, link }, prefer: 'return=minimal' });
  } catch (e) {
    console.error('[notify]', e.message);
  }
}
