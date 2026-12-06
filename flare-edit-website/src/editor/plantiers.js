/**
 * Plan access for the five creative libraries (Titles, Transitions, Split Screens, Effects, Filters).
 *
 * Inside every category the items are ranked (featured first), then split by plan:
 *   first 40 %  → FREE (FLARE EDIT)       tier 1
 *   next 25 %   → PLUS                    tier 2
 *   next 20 %   → PRO                     tier 3
 *   last 15 %   → ULTRA (everything)      tier 4
 * so every plan gets a real selection in every category, and ULTRA unlocks all of it.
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
  return f < 0.4 ? 1 : f < 0.65 ? 2 : f < 0.85 ? 3 : 4;
};

function byGroups(groups, list) {
  const byId = new Map(list.map((x) => [x.id, x]));
  for (const [, ids] of groups) {
    const items = ids.map((id) => byId.get(id)).filter(Boolean);
    items.forEach((it, i) => (it.tier = rankTier(i, items.length)));
  }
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

byGroups(TRANSITION_REF_GROUPS, TRANSITIONS);
byGroups(EFFECT_REF_GROUPS, EFFECTS);
byGroups(TITLE_REF_GROUPS, TITLE_TEMPLATES);
byKey(SPLIT_TEMPLATES, (t) => t.slots.length);
byKey(FILTERS, (f) => f.cat);
void FILTER_CATS;

/** Count of items per plan, for the owner's review. */
export function tierSummary() {
  const sum = (list) => [1, 2, 3, 4].map((t) => list.filter((x) => (x.tier || 1) === t).length);
  return { transitions: sum(TRANSITIONS), effects: sum(EFFECTS), titles: sum(TITLE_TEMPLATES), splits: sum(SPLIT_TEMPLATES), filters: sum(FILTERS) };
}
