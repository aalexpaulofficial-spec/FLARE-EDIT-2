/**
 * Plan access for the AI tools (everything except FLARE VISION / FLARE MOTION generation,
 * which stays FLARE EDIT ULTRA). Every tool is visible on every plan; tools above the
 * active plan show LOCKED with the plan that unlocks them.
 *
 * The same table lives on the server (api/ai/flare.js › AI_TOOL_TIER). The editor asks the
 * server which tools the signed-in account may use (action 'tools', checked against the
 * account's subscription in Supabase) and never unlocks more than the server allows, even
 * if the plan switcher or local state says otherwise.
 */
import { getUI, setUI } from '../store.js';
import { editionById, editionByTier } from '../features.js';
import { getAccessTier } from '../../lib/access.js';

export const AI_TOOL_TIER = {
  enhance: 1, // Auto enhance
  captions: 1, // Auto captions
  scenes: 1, // Scene detect
  reframe: 2, // Smart reframe
  grade: 2, // Prompt colour grade
  background: 2, // Background removal
  mosaic: 3, // AI Face Mosaic
  relight: 3, // Relight
  portrait: 3, // AI Portrait Cutout
  erase: 4, // AI Object Remover
  watermark: 3, // Video Watermark Remover (PRO and ULTRA only; per-plan limits in wm/limits.js)
};
export const AI_TOOL_LABEL = {
  enhance: 'Auto enhance',
  captions: 'Auto captions',
  scenes: 'Scene detect',
  reframe: 'Smart reframe',
  grade: 'AI colour grade',
  background: 'Background removal',
  mosaic: 'AI Face Mosaic',
  relight: 'Relight',
  portrait: 'AI Portrait Cutout',
  erase: 'AI Object Remover',
  watermark: 'Video Watermark Remover',
};

/** Tier the server confirmed for this account (null until it answers). */
let serverTier = null;
let pending = null;

/** Ask the server once per session which plan the account really has. */
export function syncAiAccess() {
  if (pending) return pending;
  if (typeof window !== 'undefined' && window.__FE_PREVIEW) {
    serverTier = getAccessTier();
    return (pending = Promise.resolve(serverTier));
  }
  pending = import('../../lib/account.js')
    .then(({ api }) => api('/ai/flare', { action: 'tools' }))
    .then((r) => {
      serverTier = Math.max(1, Math.min(4, Number(r?.tier) || 1));
      // Image / video generation: needs paid PLUS, PRO or ULTRA time with credits (decided on the server).
      setUI({ aiAccess: serverTier, aiGen: !!r?.generation, aiCredits: r?.credits || null });
      return serverTier;
    })
    .catch(() => {
      pending = null;
      // Offline / unreachable: fall back to the plan loaded from the account at start-up.
      serverTier = null;
      return getAccessTier() || 1;
    });
  return pending;
}

/** Plan tier the AI tools use: the active edition, capped by what the server allows. */
export function aiTier(ui = getUI()) {
  const active = editionById(ui.version).tier;
  const cap = ui.aiAccess ?? serverTier ?? getAccessTier() ?? 1;
  return Math.min(active, cap || 1);
}
export const aiToolLocked = (id, ui) => aiTier(ui) < (AI_TOOL_TIER[id] || 1);

/** true when the tool may run; otherwise opens the plan screen for the plan that unlocks it. */
export function requireAiTool(id) {
  if (!aiToolLocked(id)) return true;
  const need = editionByTier(AI_TOOL_TIER[id]);
  setUI({ modal: { type: 'upgrade', label: AI_TOOL_LABEL[id] || 'This AI tool', edition: need.id } });
  return false;
}
