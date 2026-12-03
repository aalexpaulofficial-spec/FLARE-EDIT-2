import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';
import { existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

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

  return {
    plugins: [react(), vercelApiDev()],
    server: { port: 5173, open: false },
    optimizeDeps: { exclude: ['@huggingface/transformers'] },
    build: {
      rollupOptions: {
        input: {
          main: resolve(import.meta.dirname, 'index.html'),
          editor: resolve(import.meta.dirname, 'editor.html'),
          account: resolve(import.meta.dirname, 'account.html'),
          concept: resolve(import.meta.dirname, 'concept.html'),
          splash: resolve(import.meta.dirname, 'splash.html'), // Windows app startup (redirects home on the web)
        },
      },
    },
  };
});
