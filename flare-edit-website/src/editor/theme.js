/**
 * Editor theme: light (default, landing-page look) or dark (black).
 * The editor's base stylesheets are dark; the light theme is a set of override sheets
 * (editor-light.css, ai-editor-light.css, editor-light-fixes.css). They are loaded as text and put in
 * <style> tags only while the light theme is on, and kept last in <head> so they still override
 * stylesheets that load later (lazy panels).
 */
import { useSyncExternalStore } from 'react';
import editorLight from './editor-light.css?inline';
import aiLight from './ai-editor-light.css?inline';
import lightFixes from './editor-light-fixes.css?inline';

const KEY = 'fe-editor-theme';
const SHEETS = [editorLight, aiLight, lightFixes];
let theme = (() => {
  try {
    return localStorage.getItem(KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
})();
const subs = new Set();
let tags = [];
let observer = null;

function keepLast() {
  const head = document.head;
  // Already last (or another copy of the light sheets is last, e.g. after a hot reload) — nothing to do,
  // so two copies can never keep moving each other forever.
  if (!tags.length || head.lastElementChild?.dataset?.edLight != null) return;
  observer?.disconnect();
  for (const t of tags) head.appendChild(t);
  observer?.observe(head, { childList: true });
}

function apply() {
  document.documentElement.dataset.edTheme = theme;
  if (theme === 'light' && !tags.length) {
    tags = SHEETS.map((css, i) => {
      const s = document.createElement('style');
      s.dataset.edLight = String(i);
      s.textContent = css;
      return s;
    });
    observer = new MutationObserver(keepLast);
    observer.observe(document.head, { childList: true });
    keepLast();
  } else if (theme === 'dark' && tags.length) {
    observer?.disconnect();
    observer = null;
    for (const t of tags) t.remove();
    tags = [];
  }
}

export function initTheme() {
  apply();
}

export const getTheme = () => theme;

export function setTheme(next) {
  theme = next === 'dark' ? 'dark' : 'light';
  try {
    localStorage.setItem(KEY, theme);
  } catch {}
  apply();
  subs.forEach((f) => f());
}

export const toggleTheme = () => setTheme(theme === 'dark' ? 'light' : 'dark');

export function useTheme() {
  return useSyncExternalStore(
    (f) => (subs.add(f), () => subs.delete(f)),
    () => theme,
  );
}
