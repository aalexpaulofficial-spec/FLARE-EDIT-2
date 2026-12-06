/*
 * Saved projects — browser and the FLARE EDIT Windows app.
 *
 * Every project is stored on this device in IndexedDB (kept across restarts in the browser and
 * in the Windows app's WebView2 profile), in a database that belongs to the signed-in account:
 *   projects : { id, name, createdAt, updatedAt, aspect, resolution, fps, duration, thumb, mediaIds, data }
 *              `data` is the full project (timeline, tracks, clips, effects, transitions, titles,
 *              split screens, keyframes, markers, settings) without its temporary blob: URLs.
 *   media    : { id, file } — the original imported files, so a project reopens exactly as it was.
 *
 * Saving is automatic (a moment after every edit) and also on Save / Ctrl+S. Opening another
 * project or starting a new one saves the current one first, so nothing is lost.
 */
import { getProject, getUI, setUI, subscribe, replaceProject, freshProject, toast } from './store.js';
import { mediaFiles } from './engine/media.js';
import { engine } from './engine/engine.js';
import { getAccess } from '../lib/access.js';
import { openDb, ownerKey, txDone, reqP, listProjectsOf, deleteProjectOf } from '../lib/projectstore.js';
export { fmtAgo, resLabel, fmtDur } from '../lib/projectstore.js';
import { isUntouchedSample, sampleLoading } from './sample.js';

const AUTOSAVE_MS = 1500;

const owner = () => ownerKey(getAccess().account);
const db = () => openDb(owner());
const done = txDone;

/* ------------------------------------------------------------------ */
/* State: which saved project is open, and is it saved?               */
/* ------------------------------------------------------------------ */
let currentId = null;
let savedRef = null; // the project object last written (identity → unchanged since)
let saving = null;
let timer = 0;

const newId = () => `prj_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
export const currentProjectId = () => currentId;
/** True when the open project has edits that are not stored yet. */
export const isDirty = () => !!getProject() && getProject() !== savedRef && hasContent(getProject()) && !isUntouchedSample() && !sampleLoading();
const hasContent = (p) => p.clips.length > 0 || p.media.length > 0;

function setStatus(patch) {
  setUI((u) => ({ save: { ...(u.save || {}), ...patch } }));
}
function setUrl(id) {
  try {
    const u = new URL(location.href);
    if (id) u.searchParams.set('project', id);
    else u.searchParams.delete('project');
    history.replaceState(null, '', u);
  } catch {
    /* ignore */
  }
}

/** A small JPEG of the current preview frame for the project card. */
function thumbnail() {
  try {
    const src = engine.canvas;
    if (!src || !src.width) return null;
    const c = document.createElement('canvas');
    c.width = 320;
    c.height = Math.max(1, Math.round((320 * src.height) / src.width));
    const g = c.getContext('2d');
    g.fillStyle = '#000';
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(src, 0, 0, c.width, c.height);
    // A black / empty frame (e.g. the playhead before the first clip) makes a poor card: skip it.
    const px = g.getImageData(0, 0, c.width, c.height).data;
    let lum = 0;
    for (let i = 0; i < px.length; i += 64) lum += px[i] + px[i + 1] + px[i + 2];
    if (lum / (px.length / 64) < 24) return null;
    return c.toDataURL('image/jpeg', 0.72);
  } catch {
    return null;
  }
}
const firstMediaThumb = (p) => p.media.find((m) => m.thumb)?.thumb || null;
const durationOf = (p) => p.clips.reduce((m, c) => Math.max(m, (c.start || 0) + Math.max(0, ((c.out || 0) - (c.in || 0)) / (c.speed || 1))), 0);

/** Write the open project (and any media files not stored yet). */
export async function saveProject({ quiet = true, force = false } = {}) {
  clearTimeout(timer);
  timer = 0;
  const p = getProject();
  if (!hasContent(p) && !force) return null;
  if (!force && (p === savedRef || isUntouchedSample() || sampleLoading())) return currentId;
  if (saving) await saving.catch(() => {});
  const run = (async () => {
    setStatus({ state: 'saving' });
    const d = await db();
    if (!currentId) {
      currentId = newId();
      setUrl(currentId);
    }
    const id = currentId;
    const old = await reqP(d.transaction('projects').objectStore('projects').get(id));
    const data = structuredClone(p);
    for (const m of data.media) delete m.url; // blob: URLs only live for this session
    const mediaIds = data.media.map((m) => m.id);
    // Store the original files once (shared by every project that uses them).
    const have = new Set(await reqP(d.transaction('media').objectStore('media').getAllKeys()));
    const tx = d.transaction(['projects', 'media'], 'readwrite');
    for (const mid of mediaIds) {
      const file = mediaFiles.get(mid);
      if (file && !have.has(mid)) tx.objectStore('media').put({ id: mid, file });
    }
    const rec = {
      id,
      name: (p.name || 'Untitled Project').trim() || 'Untitled Project',
      createdAt: old?.createdAt || Date.now(),
      updatedAt: Date.now(),
      aspect: p.aspect,
      resolution: p.resolution,
      fps: p.fps,
      duration: durationOf(p),
      thumb: (p.clips.length && thumbnail()) || old?.thumb || firstMediaThumb(p),
      mediaIds,
      data,
    };
    tx.objectStore('projects').put(rec);
    await done(tx);
    savedRef = p;
    setStatus({ state: 'saved', at: rec.updatedAt, id });
    if (!quiet) toast('Project saved', `“${rec.name}” is saved on this device — reopen it any time from Projects.`);
    return id;
  })();
  saving = run;
  try {
    return await run;
  } catch (e) {
    setStatus({ state: 'error', error: e.message });
    if (!quiet || !getUI().save?.warned) toast('Couldn’t save the project', e.message || 'Storage is full or unavailable.', 'error');
    setUI((u) => ({ save: { ...(u.save || {}), warned: true } }));
    throw e;
  } finally {
    if (saving === run) saving = null;
  }
}

/** Saved projects, newest first (without their heavy `data`). */
export const listProjects = () => listProjectsOf(owner());

/** Replace the editor's project (no undo across projects). */
function install(p, id) {
  engine.pause?.();
  engine.resetEmpty();
  engine.images?.clear?.();
  for (const m of getProject().media) if (m.url?.startsWith('blob:')) URL.revokeObjectURL(m.url);
  mediaFiles.clear();
  replaceProject(p);
  currentId = id;
  savedRef = id ? getProject() : null;
  setUrl(id);
  setUI({ selectedId: null, multiSel: [], modal: null, save: id ? { state: 'saved', at: Date.now(), id } : { state: 'new' } });
}

/** Open a saved project (the current one is saved first). */
export async function openProject(id) {
  if (id === currentId && getProject() === savedRef) return setUI({ modal: null });
  await flush();
  setUI({ busy: { label: 'Opening project…', progress: 0.2 } });
  try {
    const d = await db();
    const rec = await reqP(d.transaction('projects').objectStore('projects').get(id));
    if (!rec) throw new Error('This project is no longer on this device.');
    const p = structuredClone(rec.data);
    const files = await Promise.all(p.media.map((m) => reqP(d.transaction('media').objectStore('media').get(m.id))));
    const missing = [];
    p.media.forEach((m, i) => {
      const file = files[i]?.file;
      if (file) {
        mediaFiles.set(m.id, file);
        m.url = URL.createObjectURL(file);
        delete m.missing;
      } else {
        m.missing = true;
        missing.push(m.name);
      }
    });
    install(p, rec.id);
    savedRef = getProject();
    if (missing.length) toast('Some media is missing', `${missing.length} file${missing.length > 1 ? 's' : ''} could not be found on this device: ${missing.slice(0, 3).join(', ')}${missing.length > 3 ? '…' : ''}`, 'error');
    else toast(`Opened “${rec.name}”`, 'Everything is as you left it. Changes save automatically.');
    return true;
  } catch (e) {
    toast('Couldn’t open the project', e.message, 'error');
    return false;
  } finally {
    setUI({ busy: null });
  }
}

/** Start a new, empty project (the current one is saved first). */
export async function createProject(name = 'Untitled Project', { quiet = false } = {}) {
  await flush();
  const p = freshProject();
  p.name = name;
  install(p, null);
  if (!quiet) toast('New project', 'Import media to begin — it saves automatically as you edit.');
}

/** Delete a saved project, and stored files no other project uses. */
export async function deleteProject(id) {
  await deleteProjectOf(owner(), id);
  if (id === currentId) {
    currentId = null;
    savedRef = null;
    setUrl(null);
    setStatus({ state: 'new' });
  }
}

export async function renameProject(id, name) {
  const d = await db();
  const tx = d.transaction('projects', 'readwrite');
  const st = tx.objectStore('projects');
  const rec = await reqP(st.get(id));
  if (!rec) return;
  rec.name = name.trim() || rec.name;
  rec.data.name = rec.name;
  st.put(rec);
  await done(tx);
}

/** Save now if anything changed (before switching projects, closing, or going to the dashboard). */
export async function flush() {
  if (isDirty()) await saveProject().catch(() => {});
}

/* ------------------------------------------------------------------ */
/* Autosave                                                           */
/* ------------------------------------------------------------------ */
let started = false;
export function startAutosave() {
  if (started) return;
  started = true;
  let last = getProject();
  subscribe(() => {
    const p = getProject();
    if (p === last) return;
    last = p;
    if (!isDirty()) return;
    setStatus({ state: 'dirty' });
    clearTimeout(timer);
    // Don't save in the middle of playback/export work; the next edit or the interval catches up.
    timer = setTimeout(() => saveProject().catch(() => {}), AUTOSAVE_MS);
  });
  // Safety net: save anything still pending every 20 s and when the tab is hidden.
  setInterval(() => isDirty() && !timer && saveProject().catch(() => {}), 20000);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && flush());
  window.addEventListener('pagehide', () => flush());
}

/** Reopen the project named in the URL (?project=…) after a reload or restart. */
export async function restoreFromUrl() {
  const id = new URLSearchParams(location.search).get('project');
  if (!id) return false;
  try {
    const d = await db();
    const rec = await reqP(d.transaction('projects').objectStore('projects').get(id));
    if (!rec) {
      setUrl(null);
      return false;
    }
  } catch {
    return false;
  }
  return openProject(id);
}

