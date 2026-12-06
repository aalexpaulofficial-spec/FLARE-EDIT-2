import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';
import { existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { execSync } from 'node:child_process';

/**
 * Build identity shared by the website and the Windows app's editor updates:
 *   build = "YYYYMMDD.HHMMSS-<commit>" (sortable — a later build always compares greater).
 * Exposed to the code as __FE_BUILD__ and published as /version.json (never cached).
 */
const SHELL_API = 1; // bump only when the editor needs a newer Windows app (native) to run
function buildInfo() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  const stamp = `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}.${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}`;
  let sha = (process.env.VERCEL_GIT_COMMIT_SHA || '').slice(0, 7);
  if (!sha) {
    try {
      sha = execSync('git rev-parse --short=7 HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
    } catch {
      sha = 'local';
    }
  }
  return { build: `${stamp}-${sha}`, time: d.toISOString(), shellApi: SHELL_API };
}
function versionFile(info) {
  return {
    name: 'flare-version-file',
    apply: 'build',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'version.json', source: `${JSON.stringify(info, null, 2)}\n` });
    },
  };
}

const API_DIR = resolve(import.meta.dirname, '..', 'api');

/**
 * Dev only: serve the Vercel functions in ../api (Web-standard `export async function POST(request)`)
 * at /api/* so `npm run dev` runs sign-up, checkout and webhooks end to end. Server secrets come from
 * .env.local (never exposed to the browser — only VITE_* variables are).
 */
function vercelApiDev() {
  return {
    name: 'flare-api-dev',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url.startsWith('/api/')) return next();
        const route = req.url.split('?')[0].replace(/^\/api\//, '').replace(/\/$/, '');
        const file = resolve(API_DIR, `${route}.js`);
        if (route.split('/').some((s) => s.startsWith('_') || s === '..') || !file.startsWith(API_DIR) || !existsSync(file)) {
          res.statusCode = 404;
          return res.end(JSON.stringify({ error: 'Not found' }));
        }
        try {
          const mod = await import(`${pathToFileURL(file).href}?t=${Date.now()}`);
          const handler = mod[req.method];
          if (!handler) {
            res.statusCode = 405;
            return res.end(JSON.stringify({ error: 'Method not allowed' }));
          }
          const chunks = [];
          for await (const c of req) chunks.push(c);
          const request = new Request(`http://${req.headers.host}${req.url}`, {
            method: req.method,
            headers: req.headers,
            body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks),
          });
          const response = await handler(request);
          res.statusCode = response.status;
          response.headers.forEach((v, k) => res.setHeader(k, v));
          res.end(Buffer.from(await response.arrayBuffer()));
        } catch (e) {
          console.error('[api dev]', e);
          res.statusCode = 500;
          res.end(JSON.stringify({ error: 'Dev API error' }));
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  // Make server-side variables from .env.local available to the dev API (process.env), without overriding real env.
  const all = loadEnv(mode, import.meta.dirname, '');
  for (const [k, v] of Object.entries(all)) if (process.env[k] === undefined) process.env[k] = v;

  const info = buildInfo();
  return {
    define: { __FE_BUILD__: JSON.stringify(info) },
    plugins: [react(), vercelApiDev(), versionFile(info)],
    server: { port: 5173, open: false },
    optimizeDeps: { exclude: ['@huggingface/transformers'] },
    build: {
      rollupOptions: {
        input: {
          main: resolve(import.meta.dirname, 'index.html'),
          editor: resolve(import.meta.dirname, 'editor.html'),
          account: resolve(import.meta.dirname, 'account.html'),
          legal: resolve(import.meta.dirname, 'legal.html'), // /legal/<doc> (Vercel rewrite)
          concept: resolve(import.meta.dirname, 'concept.html'),
        },
      },
    },
  };
});
