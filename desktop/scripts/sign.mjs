// Authenticode-sign one file for the FLARE EDIT Windows build (called by Tauri for the app exe, the
// uninstaller and the installer — see bundle.windows.signCommand in src-tauri/tauri.conf.json).
//
// SHA-256 file digest + RFC 3161 SHA-256 timestamp, then the signature is verified and must chain to a
// trusted root with the publisher in desktop/signing.json ("FLAMESONE"). Never self-signed: a
// certificate Windows doesn't trust fails verification and fails the build.
//
// Configure ONE of these (environment variables on the build machine — never commit them):
//   A) Certificate in the Windows certificate store / hardware token (OV or EV from a public CA):
//        FLARE_SIGN_THUMBPRINT=<SHA-1 thumbprint of the code-signing certificate>
//   B) Microsoft Artifact Signing (Azure Trusted Signing), via trusted-signing-cli:
//        FLARE_SIGN_AZURE_ENDPOINT, FLARE_SIGN_AZURE_ACCOUNT, FLARE_SIGN_AZURE_PROFILE
//        (+ AZURE_TENANT_ID, AZURE_CLIENT_ID, AZURE_CLIENT_SECRET for the signing identity)
//   C) Any other signer (e.g. a cloud HSM tool): FLARE_SIGN_COMMAND, with {file} for the path.
//
// With none configured the build is left UNSIGNED and says so loudly (release.mjs then refuses to
// publish it unless told --allow-unsigned). Set FLARE_REQUIRE_SIGNING=1 to make that a build error.
import { execFileSync, execSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readSignature, trustedFrom } from './signature.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const { publisher, timestampUrl, description, url } = JSON.parse(readFileSync(resolve(here, '../signing.json'), 'utf8'));
const file = process.argv[2];
if (!file || !existsSync(file)) {
  console.error(`sign: file not found: ${file}`);
  process.exit(1);
}
const env = process.env;
const name = basename(file);

function signtool() {
  if (env.SIGNTOOL && existsSync(env.SIGNTOOL)) return env.SIGNTOOL;
  const kits = 'C:/Program Files (x86)/Windows Kits/10/bin';
  const cands = [`${kits}/x64/signtool.exe`];
  if (existsSync(kits))
    for (const v of readdirSync(kits).filter((d) => /^10\./.test(d)).sort().reverse()) cands.push(`${kits}/${v}/x64/signtool.exe`);
  const hit = cands.find((p) => existsSync(p));
  if (!hit) throw new Error('signtool.exe not found — install the Windows 10/11 SDK (Signing Tools) or set SIGNTOOL.');
  return hit;
}

let mode = null;
if (env.FLARE_SIGN_THUMBPRINT) {
  mode = 'certificate';
  execFileSync(
    signtool(),
    ['sign', '/sha1', env.FLARE_SIGN_THUMBPRINT, '/fd', 'sha256', '/tr', timestampUrl, '/td', 'sha256', '/d', description, '/du', url, file],
    { stdio: 'inherit' },
  );
} else if (env.FLARE_SIGN_AZURE_ENDPOINT) {
  mode = 'artifact-signing';
  execFileSync(
    'trusted-signing-cli',
    ['-e', env.FLARE_SIGN_AZURE_ENDPOINT, '-a', env.FLARE_SIGN_AZURE_ACCOUNT, '-c', env.FLARE_SIGN_AZURE_PROFILE, '-d', description, file],
    { stdio: 'inherit' },
  );
} else if (env.FLARE_SIGN_COMMAND) {
  mode = 'custom';
  execSync(env.FLARE_SIGN_COMMAND.replaceAll('{file}', `"${file}"`), { stdio: 'inherit' });
}

if (!mode) {
  const msg = `sign: ${name} left UNSIGNED — no code-signing certificate configured (see desktop/README.md → Code signing).`;
  if (env.FLARE_REQUIRE_SIGNING === '1') {
    console.error(msg);
    process.exit(1);
  }
  console.warn(`\n⚠  ${msg}\n`);
  process.exit(0);
}

// Verify: valid chain to a trusted root, timestamped, and issued to our publisher.
const sig = readSignature(file);
console.log(`sign: ${name} [${mode}] → ${sig.status}; ${sig.subject}; timestamped=${sig.timestamped}`);
if (!trustedFrom(sig, publisher)) {
  console.error(`sign: ${name} failed verification (needs Valid + timestamp + publisher "${publisher}").`);
  process.exit(1);
}
