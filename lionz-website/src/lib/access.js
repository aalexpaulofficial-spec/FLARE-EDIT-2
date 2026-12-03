/**
 * The editor's plan access, loaded from the signed-in user's Supabase account before the editor
 * mounts (see src/editor/main.jsx). Kept dependency-free so store.js can read it without a cycle.
 */
let state = { tier: 0, account: null };
export const getAccess = () => state;
export const getAccessTier = () => state.tier;
export function setAccess(account) {
  state = { tier: account?.tier || 0, account: account || null };
  return state;
}
