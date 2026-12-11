/**
 * Plan access for the five creative libraries (Titles, Transitions, Split Screens, Effects, Filters).
 *
 * Inside every category the items are ranked (featured first), then split by plan:
 *   first 20 %  → FREE (FLARE EDIT)       tier 1   — a limited taste of every category
 *   next 25 %   → PLUS                    tier 2   — PLUS has 45 %
 *   next 30 %   → PRO                     tier 3   — PRO has 75 %
 *   last 25 %   → ULTRA                   tier 4   — ULTRA has everything
 * Every category keeps at least its first item free, and each paid plan adds a real selection.
 * Items outside the reference groups (newer packs: photo templates, frames, glow titles, transition
 * packs…) are ranked the same way inside their own pack, so new additions are never all free.
 *
 * Items keep their `tier`; actions.js checks it (requireTier) before anything is applied, and the
 * library cards show a lock with the plan that unlocks them. Clips already in a project keep
 * rendering whatever plan is active — only adding new items is gated.
 */
import { TRANSITION_REF_GROUPS, EFFECT_REF_GROUPS, TITLE_REF_GROUPS } from './refcats.js';
import { TRANSITIONS, EFFECTS, TITLE_TEMPLATES } from './library.js';
import { SPLIT_TEMPLATES } from './splits.js';
import { FILTERS, FILTER_CATS } from './engine/filters.js';

export const rankTier = (i, n) => {
  const f = n ? i / n : 0;
  return f < 0.2 ? 1 : f < 0.45 ? 2 : f < 0.75 ? 3 : 4;
};

/** Rank inside each reference group; items in no group are ranked inside their own pack / category. */
function byGroups(groups, list, packOf) {
  const byId = new Map(list.map((x) => [x.id, x]));
  const done = new Set();
  for (const [, ids] of groups) {
    const items = ids.map((id) => byId.get(id)).filter((it) => it && !done.has(it.id));
    items.forEach((it, i) => {
      it.tier = rankTier(i, items.length);
      done.add(it.id);
    });
  }
  byKey(
    list.filter((it) => !done.has(it.id)),
    packOf,
  );
}
function byKey(list, key) {
  const seen = new Map();
  for (const it of list) {
    const k = key(it);
    if (!seen.has(k)) seen.set(k, []);
    seen.get(k).push(it);
  }
  for (const items of seen.values()) items.forEach((it, i) => (it.tier = rankTier(i, items.length)));
}

const titlePack = (t) => (t.text?.design || t.id || '').replace(/^fl-ti-([a-z0-9]+)-.*/, '$1');
byGroups(TRANSITION_REF_GROUPS, TRANSITIONS, (t) => t.pack || t.cat || 'other');
byGroups(EFFECT_REF_GROUPS, EFFECTS, (e) => e.pack || e.cat || 'other');
byGroups(TITLE_REF_GROUPS, TITLE_TEMPLATES, titlePack);
byKey(SPLIT_TEMPLATES, (t) => t.slots.length);
byKey(FILTERS, (f) => f.cat);
void FILTER_CATS;

/** Count of items per plan, for the owner's review. */
export function tierSummary() {
  const sum = (list) => [1, 2, 3, 4].map((t) => list.filter((x) => (x.tier || 1) === t).length);
  return { transitions: sum(TRANSITIONS), effects: sum(EFFECTS), titles: sum(TITLE_TEMPLATES), splits: sum(SPLIT_TEMPLATES), filters: sum(FILTERS) };
}
