/**
 * Maintenance mode (Vercel Routing Middleware) — every website page shows a plain white
 * "Maintenance" screen. Left open on purpose:
 *   /api/*        payments, Razorpay webhooks, cron, the Windows app's account calls
 *   /desktop/*    Windows installer + auto-update files (installed apps keep working and updating)
 *   /assets, /brand, /fonts, favicon, version.json
 * Admin preview: open https://flareedit.com/?preview=<key> once — it sets a cookie so the real site
 * shows in that browser for 12 hours. Only the key's SHA-256 is stored here.
 * To end maintenance: set MAINTENANCE = false (or delete this file) and deploy.
 */
const MAINTENANCE = true;
const PREVIEW_SHA256 = '12fe7efa1ef81aa0099f0ee37ac10cb7e5144c29784af865f639825ee23e8ff4';
const COOKIE = 'fe_preview';

export const config = {
  matcher: ['/((?!api/|desktop/|assets/|brand/|fonts/|favicon\\.ico|version\\.json).*)'],
};

const sha256 = async (s) =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('');

const PAGE = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex">
<title>Maintenance — FLARE EDIT</title>
<link rel="icon" href="/favicon.ico">
<style>
  html,body{margin:0;height:100%;background:#fff;color:#212529;font-family:'Segoe UI',Inter,system-ui,-apple-system,Helvetica,Arial,sans-serif}
  main{min-height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:24px;text-align:center;box-sizing:border-box}
  img{width:64px;height:64px;border-radius:14px}
  h1{margin:6px 0 0;font-size:clamp(34px,6vw,56px);font-weight:600;letter-spacing:-.01em}
  p{margin:0;font-size:17px;line-height:1.6;color:#6c7783}
</style>
</head>
<body>
<main>
  <img src="/brand/flare-edit-icon-180.png" alt="FLARE EDIT">
  <h1>Maintenance</h1>
  <p>Admins on inspection and update.</p>
</main>
</body>
</html>`;

export default async function middleware(request) {
  if (!MAINTENANCE) return;
  const url = new URL(request.url);
  const cookies = request.headers.get('cookie') || '';
  const has = cookies.split(/;\s*/).find((c) => c.startsWith(COOKIE + '='));
  if (has && (await sha256(decodeURIComponent(has.slice(COOKIE.length + 1)))) === PREVIEW_SHA256) return; // admin preview → real site

  const key = url.searchParams.get('preview');
  if (key && (await sha256(key)) === PREVIEW_SHA256) {
    url.searchParams.delete('preview');
    return new Response(null, {
      status: 302,
      headers: { location: url.pathname + url.search, 'set-cookie': `${COOKIE}=${encodeURIComponent(key)}; Path=/; Max-Age=43200; Secure; HttpOnly; SameSite=Lax` },
    });
  }
  return new Response(PAGE, {
    status: 503,
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'retry-after': '3600' },
  });
}
