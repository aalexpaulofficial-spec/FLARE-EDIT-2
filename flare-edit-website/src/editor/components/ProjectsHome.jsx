import { useEffect, useState } from 'react';
import { setUI, useUI, getProject, update } from '../store.js';
import { listProjects, openProject, createProject, deleteProject, renameProject, saveProject, currentProjectId, fmtAgo, resLabel, fmtDur } from '../projects.js';
import { loadSampleProject } from '../sample.js';
import { isDesktop } from '../../lib/platform.js';

/**
 * Projects home: Recent Projects (thumbnail, name, last modified, resolution) with Create New
 * Project. Opens on start when saved projects exist (Windows app and browser), and from the
 * top bar's Projects button any time. Everything saves automatically; opening another project
 * saves the current one first.
 */
export default function ProjectsHome({ modal }) {
  const [list, setList] = useState(null);
  const [err, setErr] = useState('');
  const [confirm, setConfirm] = useState(null); // project id pending delete
  const [renaming, setRenaming] = useState(null); // { id, name }
  const busy = useUI((u) => u.busy);
  const openId = currentProjectId();
  const home = !!modal.home;

  const refresh = () =>
    listProjects()
      .then(setList)
      .catch((e) => (setErr(e.message), setList([])));
  useEffect(() => {
    refresh();
  }, []);

  const close = () => setUI({ modal: null });
  const fresh = async () => {
    await createProject();
  };
  const sample = async () => {
    await createProject('Untitled Project', { quiet: true });
    loadSampleProject({ again: true });
  };
  const doRename = async () => {
    const { id, name } = renaming;
    setRenaming(null);
    if (!name.trim()) return;
    await renameProject(id, name);
    if (id === currentProjectId()) {
      update((p) => void (p.name = name.trim()), { history: false });
      saveProject().catch(() => {});
    }
    refresh();
  };

  return (
    <div className={`pjh ${home ? 'pjh--home' : ''}`} role="dialog" aria-modal="true" aria-labelledby="pjh-title">
      <div className="pjh__panel">
        <header className="pjh__head">
          <div>
            <span className="pjh__eyebrow">FLARE EDIT{isDesktop() ? ' for Windows' : ''}</span>
            <h2 id="pjh-title">{home ? 'Welcome back' : 'Projects'}</h2>
            <p>Your projects are saved automatically on this {isDesktop() ? 'PC' : 'device'} — timeline, media, effects, transitions, titles and settings.</p>
          </div>
          {!home && (
            <button type="button" className="pjh__x" onClick={close} aria-label="Close projects">
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
                <path d="M4.5 4.5l7 7M11.5 4.5l-7 7" />
              </svg>
            </button>
          )}
        </header>

        <div className="pjh__grid">
          <button type="button" className="pjh-new" onClick={fresh} disabled={!!busy}>
            <span className="pjh-new__plus" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                <path d="M12 5v14M5 12h14" />
              </svg>
            </span>
            <b>Create New Project</b>
            <small>Start with an empty timeline</small>
          </button>

          {list === null && <p className="pjh__note">Loading your projects…</p>}
          {list?.map((p) => (
            <article key={p.id} className={`pjh-card ${p.id === openId ? 'is-open' : ''}`}>
              <button type="button" className="pjh-card__thumb" onClick={() => openProject(p.id)} disabled={!!busy} title={`Open “${p.name}”`}>
                {p.thumb ? <img src={p.thumb} alt="" draggable="false" /> : <span className="pjh-card__blank" aria-hidden="true" />}
                <span className="pjh-card__dur">{fmtDur(p.duration)}</span>
                {p.id === openId && <span className="pjh-card__badge">Open now</span>}
              </button>
              <div className="pjh-card__meta">
                {renaming?.id === p.id ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      doRename();
                    }}
                  >
                    <input autoFocus value={renaming.name} onChange={(e) => setRenaming({ ...renaming, name: e.target.value })} onBlur={doRename} aria-label="Project name" maxLength={80} />
                  </form>
                ) : (
                  <b title={p.name}>{p.name}</b>
                )}
                <small>
                  Edited {fmtAgo(p.updatedAt)} · {resLabel(p.resolution)} · {p.aspect || '16:9'}
                </small>
              </div>
              <div className="pjh-card__acts">
                {confirm === p.id ? (
                  <>
                    <span>Delete this project from this device?</span>
                    <button
                      type="button"
                      className="is-danger"
                      onClick={async () => {
                        setConfirm(null);
                        await deleteProject(p.id);
                        refresh();
                      }}
                    >
                      Delete
                    </button>
                    <button type="button" onClick={() => setConfirm(null)}>
                      Keep
                    </button>
                  </>
                ) : (
                  <>
                    <button type="button" className="is-main" onClick={() => openProject(p.id)} disabled={!!busy}>
                      {p.id === openId ? 'Continue' : 'Open'}
                    </button>
                    <button type="button" onClick={() => setRenaming({ id: p.id, name: p.name })}>
                      Rename
                    </button>
                    <button type="button" onClick={() => setConfirm(p.id)}>
                      Delete
                    </button>
                  </>
                )}
              </div>
            </article>
          ))}
        </div>

        {list && !list.length && !err && <p className="pjh__note">No saved projects yet. Create one — it saves automatically as you edit.</p>}
        {err && <p className="pjh__note is-error">Project storage isn’t available here: {err}</p>}

        <footer className="pjh__foot">
          <button type="button" className="pjh__link" onClick={sample} disabled={!!busy}>
            Open the sample project
          </button>
          {home && getProject().clips.length > 0 && (
            <button type="button" className="pjh__link" onClick={close}>
              Keep editing the current project
            </button>
          )}
          <span>Saved on this {isDesktop() ? 'PC' : 'browser'} for your account. Clearing browser data removes them.</span>
        </footer>
      </div>
    </div>
  );
}
