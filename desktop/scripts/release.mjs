// Publish a built + tested Windows installer to the website so the desktop updater (and the
// "Download for Windows" button) can serve it.
//
//   node scripts/release.mjs "What's new in this version" [--allow-unsigned]
//
// Copies src-tauri/target/release/bundle/nsis/FLARE EDIT_<v>_x64-setup.exe(.sig) to
// flare-edit-website/public/desktop/, writes latest.json for tauri-plugin-updater, and updates
// flare-edit-website/src/data/desktop.js so the website shows the download button.
// Run it only after installing and testing that exact installer.
import { readFileSync, writeFileSync, copyFileSync, statSync, existsSync, readdirSync, rmSync } from 'node:fs';
import { resolve, dirname, basename } from 'node:path';
import { readSignature, trustedFrom } from './signature.mjs';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const conf = JSON.parse(readFileSync(resolve(here, '../src-tauri/tauri.conf.json'), 'utf8'));
const v = conf.version;
const built = resolve(here, `../src-tauri/target/release/bundle/nsis/${conf.productName}_${v}_x64-setup.exe`);
if (!existsSync(built) || !existsSync(`${built}.sig`)) {
  console.error(`Missing ${built}(.sig) — build with the signing key set first (see README).`);
  process.exit(1);
}

// Authenticode: the installer must carry a valid, timestamped signature from our publisher (the same
// identity on every release). --allow-unsigned exists only for the period before the certificate.
const { publisher } = JSON.parse(readFileSync(resolve(here, '../signing.json'), 'utf8'));
const exe = resolve(here, `../src-tauri/target/release/${conf.mainBinaryName}.exe`);
const notes = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const allowUnsigned = process.argv.includes('--allow-unsigned');
for (const f of [built, exe]) {
  const sig = readSignature(f);
  const ok = trustedFrom(sig, publisher);
  console.log(`signature ${basename(f)}: ${sig.status}${sig.subject ? ` — ${sig.subject}` : ''}${ok ? '' : '  ✗'}`);
  if (!ok && !allowUnsigned) {
    console.error(`Refusing to publish: not validly signed by ${publisher}. Set up code signing (README → Code signing), or pass --allow-unsigned knowingly.`);
    process.exit(1);
  }
}
if (allowUnsigned) console.warn('⚠  Publishing WITHOUT a valid publisher signature — Windows will show "Unknown publisher".');

const site = resolve(here, '../../flare-edit-website');
const name = `FLARE-EDIT_${v}_x64-setup.exe`;
// Only the current installer is deployed (older ones stay in git history).
for (const f of readdirSync(resolve(site, 'public/desktop'))) {
  if (/^FLARE-EDIT_.*_x64-setup\.exe$/.test(f) && f !== name) rmSync(resolve(site, 'public/desktop', f));
}
copyFileSync(built, resolve(site, 'public/desktop', name));
const mb = Math.round(statSync(built).size / 1048576);

const latest = {
  version: v,
  notes: notes[0] || `FLARE EDIT ${v}`,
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
console.log(`Published ${name} (${mb} MB) + latest.json. Commit flare-edit-website and deploy.`);
