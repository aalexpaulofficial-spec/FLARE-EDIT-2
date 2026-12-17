import { useEffect } from 'react';
import TopBar from './components/TopBar.jsx';
import ToolPanel from './components/Panels.jsx';
import V2Overlays from './components/V2Overlays.jsx';
import Viewer, { toggleFullscreen, isFullscreen } from './components/Viewer.jsx';
import SidePanel from './components/SidePanel.jsx';
import Timeline from './components/Timeline.jsx';
import { Modals, Toasts } from './components/Modals.jsx';
import { PlanGate } from './components/Pricing.jsx';
import AIEditor from './components/AIEditor.jsx';
import { restorePanelWidths } from './components/ui.jsx';
import { getProject, getUI, setUI, undo, redo, toast, useProject, useUI } from './store.js';
import { engine } from './engine/engine.js';
import { splitAtPlayhead, deleteClip, duplicateClip, copyClip, pasteClip, selectAll, deleteSelection, copySelection, tier, requireFeature, nudgeSelection, nudgeCanvas, jumpToEdit } from './actions.js';
import { timeStore, FPS, setFPS } from './timeStore.js';
import { editionById } from './features.js';
import { update } from './store.js';
import { loadSampleProject } from './sample.js';
import { BUILD, isNewerBuild, latestWebBuild } from '../lib/buildinfo.js';
import { isDesktop } from '../lib/platform.js';
import { startAutosave, restoreFromUrl, listProjects, isDirty, saveProject, flush, createProject } from './projects.js';

/** Start-up: reopen ?project=…, else show Recent Projects when there are any, else the sample project. */
async function bootProjects(e) {
  startAutosave();
  if (await restoreFromUrl()) return;
  const q = new URLSearchParams(location.search);
  if (q.has('new')) {
    // "+ New project" from the dashboard: an empty timeline, no sample.
    const u = new URL(location.href);
    u.searchParams.delete('new');
    history.replaceState(null, '', u);
    await createProject();
    return;
  }
  const list = await listProjects().catch(() => []);
  if (list.length && !getUI().modal) {
    setUI({ modal: { type: 'projects', home: true } });
    return;
  }
  toast(`Welcome to ${e.name}`, `${e.tagline}. A sample project is loaded — import your own media any time.`);
  loadSampleProject();
}

let lastArea = 'timeline';
const arrowStep = (k, s) => [k === 'arrowleft' ? -s : k === 'arrowright' ? s : 0, k === 'arrowup' ? -s : k === 'arrowdown' ? s : 0];
function useShortcuts() {
  useEffect(() => {
    const onKey = (e) => {
      const tag = e.target.tagName;
      // Only real text entry blocks shortcuts. Sliders (scrubber, zoom, volume), checkboxes and
      // colour pickers keep focus after a click — Space must still play / pause from there.
      const NON_TEXT = ['range', 'checkbox', 'radio', 'button', 'color', 'submit', 'reset', 'file'];
      const typing = tag === 'TEXTAREA' || tag === 'SELECT' || e.target.isContentEditable || (tag === 'INPUT' && !NON_TEXT.includes(e.target.type));
      if (typing) return;
      if (tag === 'INPUT' && e.key !== ' ') return; // other keys keep their native slider / checkbox behaviour
      if (tag === 'INPUT') e.target.blur();
      if (!getUI().owned) return; // locked until a plan is bought or redeemed
      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      if (getUI().aiEditor) {
        // Inside the AI Editor only play/pause and Esc (back to the editor) apply.
        if (k === ' ') {
          e.preventDefault();
          if (!e.repeat) engine.toggle();
        } else if (k === 'escape' && !getUI().modal) {
          engine.pause();
          setUI({ aiEditor: false });
        }
        return;
      }
      if (k === ' ') {
        // Stop a focused button from also being "clicked" by the space bar.
        e.preventDefault();
        if (e.repeat) return;
        document.activeElement?.blur?.();
        engine.toggle();
      } else if (mod && k === 'z') {
        e.preventDefault();
        e.shiftKey ? redo() : undo();
      } else if (mod && k === 'y') {
        e.preventDefault();
        redo();
      } else if (mod && k === 'a') {
        e.preventDefault();
        selectAll();
      } else if (mod && k === 'c') {
        if ((!getUI().selectedId && !getUI().multiSel?.length) || window.getSelection()?.toString()) return; // let normal text copy through
        e.preventDefault();
        getUI().multiSel?.length ? copySelection() : copyClip();
      } else if (mod && k === 'v') {
        e.preventDefault();
        pasteClip();
      } else if (mod && k === 'd') {
        e.preventDefault();
        duplicateClip();
      } else if (mod && k === 'b') {
        // Split at playhead (S now picks the Cut tool, like C)
        e.preventDefault();
        splitAtPlayhead();
      } else if (k === 'delete' || k === 'backspace') {
        if (getUI().multiSel?.length) {
          e.preventDefault();
          deleteSelection();
          return;
        }
        if (!getUI().selectedId) return;
        e.preventDefault();
        if (e.shiftKey) requireFeature('enhancedTimeline', 'Ripple delete') && deleteClip(undefined, true);
        else deleteClip();
      } else if (k.startsWith('arrow') && !e.altKey && lastArea === 'canvas' && nudgeCanvas(...arrowStep(k, e.shiftKey ? 10 : 1))) {
        // picked on the preview → arrows moved it on screen: 1 px (Shift = 10 px)
        e.preventDefault();
      } else if (k === 'arrowup' || k === 'arrowdown') {
        // selected clip → the track above / below; nothing selected → previous / next edit point
        e.preventDefault();
        const dir = k === 'arrowup' ? -1 : 1;
        if (!nudgeSelection(0, dir)) jumpToEdit(dir);
      } else if (k === 'arrowleft' || k === 'arrowright') {
        e.preventDefault();
        const dir = k === 'arrowleft' ? -1 : 1;
        // selected clip → move it a frame (Shift = 10); Alt or nothing selected → move the playhead
        if (!e.altKey && nudgeSelection(dir * (e.shiftKey ? 10 : 1), 0)) return;
        if (tier() >= 3) engine.step(dir * (e.shiftKey ? 10 : 1));
        else engine.seek(timeStore.get().t + dir * (e.shiftKey ? 5 : 0.5));
      } else if (e.key === '?' || (k === '/' && e.shiftKey)) {
        e.preventDefault();
        setUI({ modal: getUI().modal?.type === 'shortcuts' ? null : { type: 'shortcuts' } });
      } else if (!mod && !e.altKey && !e.shiftKey && ['v', 'c', 's', 'b', 'h', 'z', 'a'].includes(k)) {
        // timeline tools: V select (default) · C/S cut · Z zoom · H hand · A arrow (track select forward)
        e.preventDefault();
        setUI({ tool: { v: 'select', c: 'blade', s: 'blade', b: 'blade', h: 'hand', z: 'zoom', a: 'trackfwd' }[k], toolMenu: false });
      } else if (k === 'f' && !mod) {
        e.preventDefault();
        toggleFullscreen();
      } else if (k === 'home') engine.seek(0);
      else if (k === 'end') engine.seek(engine.duration());
      else if (k === 'm' && !mod) {
        if (!requireFeature('enhancedTimeline', 'Timeline markers')) return;
        const t = timeStore.get().t;
        update((d) => void d.markers.push({ id: `m${Date.now()}`, t, name: `Marker ${d.markers.length + 1}`, color: '#5BE0FF' }));
      } else if (k === '+' || k === '=') setUI((u) => ({ zoom: Math.min(400, u.zoom * 1.25) }));
      else if (k === '-') setUI((u) => ({ zoom: Math.max(0.2, u.zoom / 1.25) }));
      else if (k === 'escape') {
        if (document.fullscreenElement) return; // browser handles Esc for real full screen
        if (isFullscreen()) toggleFullscreen();
        else if (getUI().maskEdit) setUI({ maskEdit: false }); // leave mask editing first, like Filmora
        else setUI({ selectedId: null, multiSel: [], modal: null });
      }
    };
    // Arrow keys follow where the clip was picked: the preview (move on screen) or the timeline (move in time / tracks).
    const onDown = (e) => {
      if (e.target.closest?.('.viewer__stage')) lastArea = 'canvas';
      else if (e.target.closest?.('.timeline, .tl-clip')) lastArea = 'timeline';
    };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onDown, true);
    };
  }, []);
}

export default function EditorApp() {
  useShortcuts();
  // Settings › Frame Rate drives timecodes and frame stepping everywhere (set before children render).
  setFPS(useProject((p) => p.fps) || 30);

  useEffect(() => {
    restorePanelWidths();
    const e = editionById(getUI().version);
    document.title = `${e.name} — FLAMESONE`;
    if (getUI().owned) bootProjects(e);
    // Ctrl+S saves the project from anywhere (even while typing in a field).
    const onSave = (ev) => {
      if ((ev.ctrlKey || ev.metaKey) && !ev.shiftKey && !ev.altKey && ev.key.toLowerCase() === 's') {
        ev.preventDefault();
        if (getUI().owned && (getProject().clips.length || getProject().media.length)) saveProject({ quiet: false, force: true }).catch(() => {});
      }
    };
    window.addEventListener('keydown', onSave, true);
    // Website: when a newer editor is deployed while this tab is open, offer a reload (projects are
    // saved first). The Windows app gets editor updates through its own signed update channel.
    let webUpdateIv = 0;
    let offered = '';
    const checkWeb = () =>
      latestWebBuild().then((v) => {
        if (!v || !isNewerBuild(v.build, BUILD.build) || offered === v.build) return;
        offered = v.build;
        toast('A new version of FLARE EDIT is ready', 'Reload to get the latest tools and fixes — your project is saved first.', 'info', {
          duration: 60000,
          action: { label: 'Reload', run: () => flush().then(() => location.reload()) },
        });
      });
    if (!isDesktop() && !import.meta.env.DEV) {
      setTimeout(checkWeb, 8000); // also right after opening (a tab restored from cache may be old)
      webUpdateIv = setInterval(checkWeb, 10 * 60 * 1000);
      window.addEventListener('focus', checkWeb);
    }
    const wanted = editionById(new URLSearchParams(location.search).get('v') || '');
    if (new URLSearchParams(location.search).get('v') && wanted.tier > (getUI().owned || 0)) setUI({ modal: { type: 'upgrade', label: wanted.name, edition: wanted.id } });
    // In-app notifications: surface the newest unread announcement / new feature.
    import('../lib/account.js').then(({ latestUnreadAnnouncement }) =>
      latestUnreadAnnouncement().then((n) => {
        if (n) setTimeout(() => toast(n.title, n.body || 'See what’s new in your dashboard.'), 2600);
      }),
    );
    // Leaving with edits that are not stored yet: save straight away and ask the browser to confirm.
    const warn = (ev) => {
      if (isDirty()) {
        flush();
        ev.preventDefault();
        ev.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', warn);
    // Re-check the account when the tab regains focus (and every minute): signed out → sign in again;
    // a plan that expired or was bought in another tab is reflected without a reload.
    let warnedMissing = false;
    const recheck = () =>
      !(import.meta.env.DEV && window.__FE_PREVIEW) &&
      Promise.all([import('./billing.js'), import('../lib/account.js')]).then(async ([{ refreshAccess }, { verifiedSession }]) => {
        // Verified with Supabase Auth; when the session is gone, main.jsx covers the editor with a sign-in prompt.
        if (!(await verifiedSession())) return;
        const before = getUI().owned || 0;
        const acc = await refreshAccess().catch(() => undefined);
        if (acc === null) {
          if (!warnedMissing) toast('Your profile is missing', 'Restore it from your dashboard to keep your plan and settings.', 'error');
          warnedMissing = true;
        } else if (acc && acc.tier < before) toast('Your plan has ended', `You’re on ${acc.plan_name} now. Renew from Plans or your dashboard.`, 'error');
      });
    recheck();
    window.addEventListener('focus', recheck);
    const iv = setInterval(recheck, 60000);
    return () => {
      window.removeEventListener('beforeunload', warn);
      window.removeEventListener('keydown', onSave, true);
      clearInterval(webUpdateIv);
      window.removeEventListener('focus', checkWeb);
      window.removeEventListener('focus', recheck);
      clearInterval(iv);
    };
  }, []);

  const mPane = useUI((u) => u.mPane);
  return (
    <div className="ed-app" data-mpane={mPane || 'none'}>
      <TopBar />
      <div className="ed-main">
        <ToolPanel />
        <Viewer />
        <SidePanel />
      </div>
      <Timeline />
      <MobileNav />
      <AIEditor />
      <Modals />
      <PlanGate />
      <V2Overlays />
      <Toasts />
    </div>
  );
}

/**
 * Phones (≤ 760 px wide): the library and the properties panel open as sheets from the bottom
 * (CSS: editor-mobile.css); this bar switches between them. Hidden on wider screens.
 */
function MobileNav() {
  const pane = useUI((u) => u.mPane);
  const btn = (id, label, icon) => (
    <button type="button" className={`ed-mnav__btn ${pane === id ? 'is-on' : ''}`} onClick={() => setUI({ mPane: pane === id ? null : id })} aria-pressed={pane === id}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {icon}
      </svg>
      {label}
    </button>
  );
  return (
    <nav className="ed-mnav" aria-label="Panels">
      {btn('lib', 'Library', <path d="M4 5h6v6H4zM14 5h6v6h-6zM4 15h6v4H4zM14 15h6v4h-6z" />)}
      {btn('insp', 'Properties', <path d="M4 7h10M18 7h2M4 17h4M12 17h8M14 5v4M8 15v4" />)}
      <button type="button" className={`ed-mnav__btn ${!pane ? 'is-on' : ''}`} onClick={() => setUI({ mPane: null })} aria-pressed={!pane}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3 8h18M3 16h18M8 5v6M15 13v6" />
        </svg>
        Timeline
      </button>
    </nav>
  );
}

export { FPS };
