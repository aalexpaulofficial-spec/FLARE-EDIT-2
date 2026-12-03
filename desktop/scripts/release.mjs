// Publish a built + tested Windows installer to the website so the desktop updater (and the
// "Download for Windows" button) can serve it.
//
//   node scripts/release.mjs "What's new in this version"
//
// Copies src-tauri/target/release/bundle/nsis/FLARE EDIT_<v>_x64-setup.exe(.sig) to
// lionz-website/public/desktop/, writes latest.json for tauri-plugin-updater, and updates
// lionz-website/src/data/desktop.js so the website shows the download button.
// Run it only after installing and testing that exact installer.
import { readFileSync, writeFileSync, copyFileSync, statSync, existsSync, readdirSync, rmSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const conf = JSON.parse(readFileSync(resolve(here, '../src-tauri/tauri.conf.json'), 'utf8'));
const v = conf.version;
const built = resolve(here, `../src-tauri/target/release/bundle/nsis/${conf.productName}_${v}_x64-setup.exe`);
if (!existsSync(built) || !existsSync(`${built}.sig`)) {
  console.error(`Missing ${built}(.sig) — build with the signing key set first (see README).`);
  process.exit(1);
}
const site = resolve(here, '../../lionz-website');
const name = `FLARE-EDIT_${v}_x64-setup.exe`;
// Only the current installer is deployed (older ones stay in git history).
for (const f of readdirSync(resolve(site, 'public/desktop'))) {
  if (/^FLARE-EDIT_.*_x64-setup\.exe$/.test(f) && f !== name) rmSync(resolve(site, 'public/desktop', f));
}
copyFileSync(built, resolve(site, 'public/desktop', name));
const mb = Math.round(statSync(built).size / 1048576);

const latest = {
  version: v,
  notes: process.argv[2] || `FLARE EDIT ${v}`,
  pub_date: new Date().toISOString(),
  platforms: {
    'windows-x86_64': { signature: readFileSync(`${built}.sig`, 'utf8').trim(), url: `https://flareedit.com/desktop/${name}` },
  },
};
writeFileSync(resolve(site, 'public/desktop/latest.json'), JSON.stringify(latest, null, 2) + '\n');

const data = resolve(site, 'src/data/desktop.js');
const src = readFileSync(data, 'utf8')
  .replace(/url: [^,]+,/, `url: '/desktop/${name}',`)
  .replace(/version: [^,]+,/, `version: '${v}',`)
  .replace(/size: [^,]+,/, `size: '${mb} MB',`);
writeFileSync(data, src);
console.log(`Published ${name} (${mb} MB) + latest.json. Commit lionz-website and deploy.`);
