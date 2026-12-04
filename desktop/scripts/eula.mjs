// Builds src-tauri/windows/EULA.rtf — the licence page of the Windows installer — from the same EULA
// text as https://flareedit.com/legal/eula (flare-edit-website/src/legal/docs.js), stamped with the app
// version. Runs before every app build (tauri.conf.json → beforeBuildCommand).
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const conf = JSON.parse(readFileSync(resolve(here, '../src-tauri/tauri.conf.json'), 'utf8'));
const legal = await import(pathToFileURL(resolve(here, '../../flare-edit-website/src/legal/docs.js')).href);
const eula = legal.docBySlug('eula');

/** RTF-escape; non-ASCII as \uN? so “quotes”, — and ₹ survive. "To confirm" markers stay visible. */
const esc = (t) =>
  String(t)
    .replace(/\[\[(.+?)\]\]/g, '[To be confirmed by FLAMESONE: $1]')
    .replace(/[\\{}]/g, (c) => `\\${c}`)
    .replace(/[^\x00-\x7f]/g, (c) => `\\u${c.charCodeAt(0) > 32767 ? c.charCodeAt(0) - 65536 : c.charCodeAt(0)}?`);
const para = (t, fmt = '') => `{\\pard\\sa120${fmt} ${esc(t)}\\par}\n`;

let body = '';
body += para('FLARE EDIT — End User License Agreement', '\\b\\fs30');
body += para(`Product: FLARE EDIT\\line Publisher: ${legal.OWNER}\\line Version: ${conf.version}\\line ${conf.bundle.copyright}. All rights reserved.\\line Official website: https://flareedit.com/`.replace(/\\line/g, ' '), '\\fs18').replace(/\\u8232\?/g, '\\line ');
body += para(`Effective ${legal.EFFECTIVE} · Last updated ${legal.UPDATED}. Read the complete EULA online: ${legal.SITE}/legal/eula — together with the Terms & Conditions (${legal.SITE}/legal/terms) and the Privacy Policy (${legal.SITE}/legal/privacy).`, '\\fs18');
body += para(eula.intro, '\\fs18');
for (const s of eula.sections) {
  body += para(s.h, '\\b\\fs20\\sb120');
  for (const b of s.body) {
    if (typeof b === 'string') body += para(b, '\\fs18');
    else for (const li of b.list) body += para(`• ${li}`, '\\fs18\\li280');
  }
}
body += para(`To install FLARE EDIT, tick "I accept the License Agreement" below. If you do not accept, click Cancel.`, '\\b\\fs18\\sb120');

const rtf = `{\\rtf1\\ansi\\ansicpg1252\\deff0\\uc1{\\fonttbl{\\f0\\fswiss Segoe UI;}}\\f0\\fs18\n${body}}\n`;
const out = resolve(here, '../src-tauri/windows/EULA.rtf');
writeFileSync(out, rtf);
console.log(`EULA.rtf for FLARE EDIT ${conf.version} (${eula.sections.length} sections)`);
