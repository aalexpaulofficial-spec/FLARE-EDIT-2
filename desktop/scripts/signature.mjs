// Shared Authenticode check for sign.mjs and release.mjs.
import { execFileSync } from 'node:child_process';

/** Windows' verdict on a file's signature: { status, subject, timestamped }. */
export function readSignature(file) {
  const ps = `$s = Get-AuthenticodeSignature -LiteralPath '${file.replace(/'/g, "''")}'; "$($s.Status)|$($s.SignerCertificate.Subject)|$([bool]$s.TimeStamperCertificate)"`;
  const [status, subject = '', stamped] = execFileSync('powershell', ['-NoProfile', '-Command', ps], { encoding: 'utf8' }).trim().split('|');
  return { status, subject, timestamped: stamped === 'True' };
}

/** True when the certificate subject's organisation (O=) or common name (CN=) is exactly `publisher`. */
export function issuedTo(subject, publisher) {
  return subject
    .split(/,\s*(?=[A-Za-z]+=)/)
    .map((part) => part.split('='))
    .some(([k, ...v]) => ['O', 'CN'].includes(k.trim().toUpperCase()) && v.join('=').trim().replace(/^"|"$/g, '').toLowerCase() === publisher.toLowerCase());
}

/** Valid chain to a trusted root + trusted timestamp + issued to our publisher. */
export const trustedFrom = (sig, publisher) => sig.status === 'Valid' && sig.timestamped && issuedTo(sig.subject, publisher);
