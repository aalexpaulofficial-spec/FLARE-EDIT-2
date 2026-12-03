/** Small helpers for Web-standard Vercel functions (export async function POST(request) { … }). */

export const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers },
  });

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/**
 * Cross-origin access for the FLARE EDIT Windows app only. Its pages are served from the app's own
 * origin (Tauri on Windows: http://tauri.localhost) and call this API with the browser engine's fetch,
 * so they need CORS. Auth is still the Supabase bearer token — CORS only lets the app read responses.
 */
const APP_ORIGINS = new Set(['http://tauri.localhost', 'https://tauri.localhost', 'tauri://localhost']);
function withCors(request, response) {
  const origin = request.headers.get('origin');
  if (!origin || !APP_ORIGINS.has(origin)) return response;
  const r = new Response(response.body, response);
  r.headers.set('Access-Control-Allow-Origin', origin);
  r.headers.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
  r.headers.set('Access-Control-Allow-Headers', 'authorization, content-type');
  r.headers.set('Access-Control-Max-Age', '600');
  r.headers.append('Vary', 'Origin');
  return r;
}

/** CORS preflight for the desktop app — export as `OPTIONS` next to `POST`. */
export const preflight = async (request) => withCors(request, new Response(null, { status: 204 }));

/** Wrap a handler: HttpError → its status, anything else → 500 without leaking internals. */
export const handle = (fn) => async (request) => {
  try {
    return withCors(request, await fn(request));
  } catch (e) {
    if (e instanceof HttpError) return withCors(request, json({ error: e.message }, e.status));
    console.error('[api]', e);
    return withCors(request, json({ error: 'Something went wrong on our side. Please try again.' }, 500));
  }
};

export async function readJson(request) {
  try {
    return await request.json();
  } catch {
    throw new HttpError(400, 'Invalid request body.');
  }
}

export function env(name, fallback) {
  const v = process.env[name] ?? (fallback ? process.env[fallback] : undefined);
  if (!v) throw new Error(`Missing environment variable ${name}`);
  return v;
}

export const siteUrl = () => (process.env.SITE_URL || 'https://flareedit.com').replace(/\/$/, '');
