/**
 * Library category chips: All · Favorites · Trending · Popular · New + each panel's own categories.
 * Favorites (star on a card) and usage counts (Popular) live in this browser's localStorage.
 */
import { useSyncExternalStore } from 'react';

const FAV_KEY = 'fe.lib.favs';
const USE_KEY = 'fe.lib.uses';
const read = (k, d) => {
  try {
    return JSON.parse(localStorage.getItem(k)) ?? d;
  } catch {
    return d;
  }
};
let favs = new Set(read(FAV_KEY, []));
let uses = read(USE_KEY, {});
const subs = new Set();
const emit = () => subs.forEach((f) => f());
const subscribe = (f) => {
  subs.add(f);
  return () => subs.delete(f);
};
let version = 0;

// Panels say 'effects', cards say 'effect': one key space for both.
const norm = (k) => ({ titles: 'title', effects: 'effect', transitions: 'transition', 'split screens': 'split' })[k] || k;
export const isFav = (kind, id) => favs.has(`${norm(kind)}:${id}`);
export function toggleFav(kind, id) {
  const k = `${norm(kind)}:${id}`;
  if (favs.has(k)) favs.delete(k);
  else favs.add(k);
  favs = new Set(favs);
  localStorage.setItem(FAV_KEY, JSON.stringify([...favs]));
  version++;
  emit();
}
/** Count one use (apply / drag) of a library item — feeds the Popular chip. */
export function bumpUse(kind, id) {
  const k = `${norm(kind)}:${id}`;
  uses = { ...uses, [k]: (uses[k] || 0) + 1 };
  localStorage.setItem(USE_KEY, JSON.stringify(uses));
  version++;
  emit();
}
/** Re-render when favourites / usage change. */
export const useLibVersion = () => useSyncExternalStore(subscribe, () => version);

const interleave = (groups, from, per, max) => {
  const out = [];
  for (let r = from; r < from + per; r++) for (const [, ids] of groups) if (ids[r] && !out.includes(ids[r])) out.push(ids[r]);
  return out.slice(0, max);
};

/**
 * Chip list for a panel → [[label, ids | null(=All) | 'group']].
 * groups: [[head, ids]] (panel order, best first) · all: items in library order (newest last).
 */
export function buildChips(panelKind, groups, all, extra = []) {
  const kind = norm(panelKind);
  const valid = new Set(groups.flatMap(([, ids]) => ids));
  const own = groups.find(([h]) => /^trending$/i.test(h));
  const trending = own ? own[1] : interleave(groups, 0, 2, 16);
  const used = Object.entries(uses)
    .filter(([k, n]) => n > 0 && k.startsWith(`${kind}:`) && valid.has(k.slice(kind.length + 1)))
    .sort((a, b) => b[1] - a[1])
    .map(([k]) => k.slice(kind.length + 1));
  const popular = [...new Set([...used, ...interleave(groups, 2, 2, 16)])].slice(0, Math.max(16, used.length));
  const newest = all.filter((x) => valid.has(x.id)).slice(-18).reverse().map((x) => x.id);
  const fav = [...valid].filter((id) => isFav(kind, id));
  const chips = [
    ['All', null],
    ['Favorites', fav],
    ['Trending', trending],
    ['Popular', popular],
    ['New', newest],
    ...extra.filter(([, ids]) => ids.length >= 4),
    ...groups.filter(([h, ids]) => ids.length && !(own && h === own[0])).map(([h]) => [h, 'group']),
  ];
  return chips;
}
