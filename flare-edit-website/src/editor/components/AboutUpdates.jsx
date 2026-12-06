import { useEffect, useState } from 'react';
import { setUI } from '../store.js';
import { isDesktop } from '../../lib/platform.js';
import { BUILD, buildDate, isNewerBuild, latestWebBuild } from '../../lib/buildinfo.js';
import { flush } from '../projects.js';

/**
 * Settings › About & Updates: installed version, latest available version, Check for Updates,
 * and the update history (Windows app). The website always serves its newest build; this panel
 * shows which one is open and offers a reload when a newer one is live.
 */
const RESULT = { installed: 'Installed', running: 'Running', 'rolled-back': 'Rolled back', failed: 'Failed', downloading: 'Started' };
const fmtAt = (t) => (t ? new Date(t).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');
const shortBuild = (b) => (b && b !== '0' ? b.replace(/^(\d{4})(\d{2})(\d{2})\.(\d{2})(\d{2})\d{2}-/, '$1-$2-$3 $4:$5 · ') : '—');

export default function AboutUpdates() {
  const desktop = isDesktop();
  const [st, setSt] = useState(null); // desktop status
  const [web, setWeb] = useState(null); // website latest build
  const [app, setApp] = useState(undefined); // undefined = not checked, null = up to date, object = update
  const [ed, setEd] = useState(null); // editor check result
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [pct, setPct] = useState(0);
  const close = () => setUI({ modal: null });
  const U = () => import('../../desktop/updates.js');

  const refresh = async () => {
    if (desktop) setSt(await (await U()).updateStatus().catch(() => null));
  };
  useEffect(() => {
    refresh();
  }, []);

  const check = async () => {
    setBusy('check');
    setMsg('');
    try {
      if (desktop) {
        const u = await U();
        const a = await u.checkApp().catch((e) => {
          setMsg(`Couldn’t reach the update server: ${e?.message || e}`);
          return null;
        });
        setApp(a);
        if (!a) {
          const r = await u.checkEditor(false).catch((e) => ({ error: String(e?.message || e) }));
          setEd(r);
          if (r?.error) setMsg(`Editor updates: ${r.error}`);
        }
      } else {
        const v = await latestWebBuild();
        setWeb(v || { error: true });
      }
    } finally {
      setBusy('');
    }
  };

  const updateApp = async () => {
    setBusy('app');
    setMsg('');
    try {
      await flush();
      await (await U()).installApp(app, setPct);
    } catch (e) {
      setMsg(`The update couldn’t be installed: ${e?.message || e}. You’re still on the current version — try again.`);
      setBusy('');
      refresh();
    }
  };
  const updateEditor = async () => {
    setBusy('editor');
    setMsg('');
    try {
      const r = await (await U()).checkEditor(true);
      setEd(r);
      await refresh();
      if (r?.installed) setMsg('Downloaded and verified. Reload to use the new version — your project is saved first.');
    } catch (e) {
      setMsg(`The editor update couldn’t be installed: ${e?.message || e}. Nothing was changed — try again.`);
      refresh();
    } finally {
      setBusy('');
    }
  };
  const rollback = async () => {
    setBusy('rollback');
    try {
      await (await U()).rollbackEditor();
      await flush();
      location.reload();
    } finally {
      setBusy('');
    }
  };
  const reload = async () => {
    await flush();
    location.reload();
  };

  const webNewer = web && !web.error && isNewerBuild(web.build, BUILD.build);
  const edReady = ed?.installed;

  return (
    <div className="modal-scrim abu-scrim" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="abu" role="dialog" aria-modal="true" aria-labelledby="abu-h">
        <header className="abu__head">
          <img src="/brand/flare-edit-icon-64.png" alt="" width="40" height="40" />
          <div>
            <h3 id="abu-h">About FLARE EDIT</h3>
            <p>by FLAMESONE · {desktop ? 'Windows app' : 'Web editor'}</p>
          </div>
          <button type="button" className="abu__x" onClick={close} aria-label="Close">
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
              <path d="M4.5 4.5l7 7M11.5 4.5l-7 7" />
            </svg>
          </button>
        </header>

        <dl className="abu__rows">
          {desktop && (
            <>
              <dt>App version</dt>
              <dd>
                <b>{st?.appVersion || '…'}</b>
                {app === null && <em className="is-ok">Up to date</em>}
                {app && <em className="is-new">{app.version} available</em>}
              </dd>
            </>
          )}
          <dt>Editor version</dt>
          <dd>
            <b>{shortBuild(desktop ? st?.editorBuild : BUILD.build)}</b>
            {!desktop && buildDate(BUILD) && <small>{buildDate(BUILD)}</small>}
            {desktop && ed && !ed.error && !ed.available && !ed.installed && ed.reason !== 'needs-app-update' && <em className="is-ok">Up to date</em>}
            {desktop && ed?.available && !ed.installed && <em className="is-new">{shortBuild(ed.latest)} available</em>}
            {desktop && ed?.reason === 'needs-app-update' && <em className="is-new">Newer editor needs app {ed.minShell || 'update'}</em>}
            {!desktop && web && !web.error && (webNewer ? <em className="is-new">Newer version live</em> : <em className="is-ok">Up to date</em>)}
          </dd>
          {desktop && st?.builtInBuild && st.builtInBuild !== st.editorBuild && (
            <>
              <dt>Built into the app</dt>
              <dd>
                <small>{shortBuild(st.builtInBuild)}</small>
              </dd>
            </>
          )}
        </dl>

        {busy === 'app' && (
          <div className="abu__bar" aria-label="Update progress">
            <i style={{ width: `${pct * 100}%` }} />
          </div>
        )}
        {msg && <p className="abu__msg">{msg}</p>}

        <div className="abu__acts">
          {app ? (
            <button type="button" className="abu__main" onClick={updateApp} disabled={!!busy}>
              {busy === 'app' ? (pct >= 1 ? 'Installing…' : 'Downloading…') : `Update now to ${app.version}`}
            </button>
          ) : desktop && edReady ? (
            <button type="button" className="abu__main" onClick={reload}>
              Reload to finish updating
            </button>
          ) : desktop && ed?.available ? (
            <button type="button" className="abu__main" onClick={updateEditor} disabled={!!busy}>
              {busy === 'editor' ? 'Downloading & verifying…' : 'Update editor now'}
            </button>
          ) : webNewer ? (
            <button type="button" className="abu__main" onClick={reload}>
              Reload to update
            </button>
          ) : (
            <button type="button" className="abu__main" onClick={check} disabled={!!busy}>
              {busy === 'check' ? 'Checking…' : 'Check for Updates'}
            </button>
          )}
          {desktop && st?.canRollBack && (
            <button type="button" className="abu__ghost" onClick={rollback} disabled={!!busy}>
              Restore previous editor version
            </button>
          )}
        </div>
        <p className="abu__fine">
          {desktop
            ? 'Updates are checked automatically and only installed when their signature verifies. Your projects, account, settings and plan are kept through every update.'
            : 'The web editor always loads the newest version. Your projects, account, settings and plan are kept.'}
        </p>

        {desktop && (
          <section className="abu__hist">
            <h4>Update history</h4>
            {st?.history?.length ? (
              <ul>
                {st.history.slice(0, 12).map((h, i) => (
                  <li key={i}>
                    <span className={`abu__tag is-${h.result}`}>{RESULT[h.result] || h.result}</span>
                    <b>{h.kind === 'app' ? `App ${h.build}` : `Editor ${shortBuild(h.build)}`}</b>
                    <small>
                      {fmtAt(h.at)}
                      {h.detail ? ` · ${h.detail}` : ''}
                    </small>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="abu__empty">No updates installed yet.</p>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
