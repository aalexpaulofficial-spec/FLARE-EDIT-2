import { useEffect, useState } from 'react';
import { WINDOWS_DOWNLOAD } from '../../data/desktop.js';

/**
 * "How to install on Windows" steps, shown when someone downloads the desktop app.
 * Open it from anywhere with openInstallSteps(); the download itself keeps going in the background.
 */
const EVENT = 'fe:install-steps';
export const openInstallSteps = () => window.dispatchEvent(new Event(EVENT));

const CHROME = [
  'Open Google Chrome.',
  <>Click the three-dot menu (⋮) in the top-right corner and select <b>Settings</b>.</>,
  <>Click <b>Privacy and security</b>.</>,
  <>Click <b>Security</b>.</>,
  <>Select <b>No protection</b>.</>,
  'Download the FLARE EDIT installer again.',
];

const WINDOWS = [
  <>Press <kbd>Windows</kbd> + <kbd>I</kbd>.</>,
  <>Click <b>Privacy &amp; security</b>.</>,
  <>Click <b>Windows Security</b>.</>,
  <>Click <b>Open Windows Security</b>.</>,
  <>Select <b>App &amp; browser control</b>.</>,
  <>Click <b>Smart App Control settings</b> and turn it off.</>,
  'Check that its status shows Off.',
];

const INSTALL = [
  'Open the FLARE EDIT installer you downloaded.',
  <>If Windows shows “Windows protected your PC”, click <b>More info</b>.</>,
  <>Click <b>Run anyway</b>.</>,
  'Follow the steps to finish installing FLARE EDIT.',
  <>Afterwards, go back to Chrome › Settings › Privacy and security › Security and select <b>Standard protection</b> again.</>,
];

export default function InstallSteps() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener(EVENT, show);
    return () => window.removeEventListener(EVENT, show);
  }, []);
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);
  if (!open) return null;
  return (
    <div className="fh-inst" role="dialog" aria-modal="true" aria-labelledby="fh-inst-title" onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}>
      <div className="fh-inst__card">
        <button type="button" className="fh-inst__x" aria-label="Close" onClick={() => setOpen(false)}>×</button>
        <span className="fh-inst__tag">Your download has started</span>
        <h3 id="fh-inst-title">Install FLARE EDIT on Windows</h3>
        <p className="fh-inst__lead">If Chrome or Windows blocks the installer, follow these steps in order.</p>
        <div className="fh-inst__cols">
          <section>
            <h4><span>A</span> Chrome Download Steps</h4>
            <ol>{CHROME.map((s, i) => <li key={i}>{s}</li>)}</ol>
          </section>
          <section>
            <h4><span>B</span> Windows Security Steps</h4>
            <ol>{WINDOWS.map((s, i) => <li key={i}>{s}</li>)}</ol>
          </section>
          <section>
            <h4><span>C</span> Install Steps</h4>
            <ol>{INSTALL.map((s, i) => <li key={i}>{s}</li>)}</ol>
          </section>
        </div>
        <div className="fh-inst__foot">
          <a href={WINDOWS_DOWNLOAD.url} download>Download didn't start? Click here</a>
          <button type="button" className="fh-inst__ok" onClick={() => setOpen(false)}>Got it</button>
        </div>
      </div>
    </div>
  );
}
