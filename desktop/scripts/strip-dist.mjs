// The app bundles flare-edit-website/dist; drop the website-only download files (installer, update
// manifest) so the app doesn't ship a copy of its own installer.
import { readdirSync, rmSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = resolve(dirname(fileURLToPath(import.meta.url)), '../../flare-edit-website/dist/desktop');
for (const f of readdirSync(dir)) {
  if (/\.(exe|sig|dmg)$/.test(f) || f === 'latest.json') rmSync(resolve(dir, f));
}
console.log('dist/desktop:', readdirSync(dir).join(', '));
