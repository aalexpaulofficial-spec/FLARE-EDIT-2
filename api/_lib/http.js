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

/** Wrap a handler: HttpError → its status, anything else → 500 without leaking internals. */
export const handle = (fn) => async (request) => {
  try {
    return await fn(request);
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status);
    console.error('[api]', e);
    return json({ error: 'Something went wrong on our side. Please try again.' }, 500);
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
