/*
 * On-device project storage (IndexedDB), one database per signed-in account.
 * Shared by the editor (src/editor/projects.js) and the account dashboard's project list.
 * Dependency-free so the dashboard can use it without loading the editor.
 */
const VERSION = 1;
const dbs = new Map();

export const ownerKey = (account) => String(account?.id || account?.email || 'local').replace(/[^\w.@-]/g, '_');

export function openDb(owner) {
  if (!dbs.has(owner)) {
    dbs.set(
      owner,
      new Promise((resolve, reject) => {
        if (typeof indexedDB === 'undefined') return reject(new Error('Project storage is not available in this browser.'));
        const req = indexedDB.open(`flare-edit-projects:${owner}`, VERSION);
        req.onupgradeneeded = () => {
          const d = req.result;
          if (!d.objectStoreNames.contains('projects')) d.createObjectStore('projects', { keyPath: 'id' }).createIndex('updatedAt', 'updatedAt');
          if (!d.objectStoreNames.contains('media')) d.createObjectStore('media', { keyPath: 'id' });
        };
        req.onsuccess = () => {
          const d = req.result;
          // Another tab upgrading or deleting this database: let go so it isn't blocked.
          d.onversionchange = () => {
            d.close();
            dbs.delete(owner);
          };
          resolve(d);
        };
        req.onerror = () => {
          dbs.delete(owner);
          reject(req.error || new Error('Project storage is not available in this browser.'));
        };
      }),
    );
  }
  return dbs.get(owner);
}
export const txDone = (tx) => new Promise((res, rej) => ((tx.oncomplete = () => res()), (tx.onerror = tx.onabort = () => rej(tx.error || new Error('Saving failed')))));
export const reqP = (r) => new Promise((res, rej) => ((r.onsuccess = () => res(r.result)), (r.onerror = () => rej(r.error))));

/** Saved projects for an owner, newest first, without their heavy `data`. */
export async function listProjectsOf(owner) {
  const d = await openDb(owner);
  const all = await reqP(d.transaction('projects').objectStore('projects').getAll());
  return all.map(({ data, ...meta }) => ({ ...meta, clips: data?.clips?.length || 0 })).sort((a, b) => b.updatedAt - a.updatedAt);
}

/** Delete a project and the stored files no other project uses. */
export async function deleteProjectOf(owner, id) {
  const d = await openDb(owner);
  const all = await reqP(d.transaction('projects').objectStore('projects').getAll());
  const rec = all.find((r) => r.id === id);
  if (!rec) return false;
  const used = new Set(all.filter((r) => r.id !== id).flatMap((r) => r.mediaIds || []));
  const tx = d.transaction(['projects', 'media'], 'readwrite');
  tx.objectStore('projects').delete(id);
  for (const mid of rec.mediaIds || []) if (!used.has(mid)) tx.objectStore('media').delete(mid);
  await txDone(tx);
  return true;
}

export const RES_LABEL = { 480: '480p', 720: '720p HD', 1080: '1080p Full HD', 1440: '1440p 2K', 2160: '2160p 4K', 4320: '4320p 8K', 5760: '5760p 10K' };
export const resLabel = (r) => RES_LABEL[r] || (r ? `${r}p` : '1080p Full HD');
export const fmtDur = (s) => {
  s = Math.max(0, Math.round(s || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
export const fmtAgo = (t) => {
  if (!t) return '';
  const s = Math.max(0, (Date.now() - t) / 1000);
  if (s < 45) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  const d = new Date(t);
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
};
