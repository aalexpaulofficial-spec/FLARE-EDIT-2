/*
 * Video Watermark Remover — per-plan limits (tier 1 FREE … 4 ULTRA, see features.js).
 * Only PRO (20 videos a month) and ULTRA (unlimited) include it — AI_TOOL_TIER.watermark = 3.
 *
 * Processing runs entirely on the user's device, so these limits keep jobs to a size the plan
 * promises and the device can handle. Monthly usage is counted on this device per account
 * (localStorage) — it is NOT enforced on the server (no database change was made for it).
 */
import { getSession } from '../../lib/account.js';

export const WM_LIMITS = {
  1: { seconds: 0, bytes: 0, shortSide: 1080, qualities: [], monthly: 0 }, // FREE: not included (AI_TOOL_TIER.watermark = 3)
  2: { seconds: 0, bytes: 0, shortSide: 1080, qualities: [], monthly: 0 }, // PLUS: not included
  3: { seconds: 300, bytes: 2e9, shortSide: 1440, qualities: ['fast', 'balanced', 'ultra'], monthly: 20 },
  4: { seconds: 1200, bytes: 4e9, shortSide: 2160, qualities: ['fast', 'balanced', 'ultra'], monthly: Infinity },
};
export const limitsFor = (tier) => WM_LIMITS[Math.max(1, Math.min(4, tier || 1))];

const fmtSize = (b) => (b >= 1e9 ? `${(b / 1e9).toFixed(b % 1e9 ? 1 : 0)} GB` : `${Math.round(b / 1e6)} MB`);
const fmtDur = (s) => (s >= 60 ? `${Math.round(s / 60)} min` : `${s} s`);
export const resLabel = (short) => (short >= 2160 ? '4K' : `${short}p`);

/** Problems that stop this video on this plan → [{ key, text }] (empty = allowed). */
export function checkVideo(tier, info, size) {
  const L = limitsFor(tier);
  const out = [];
  if (info.duration > L.seconds + 0.5) out.push({ key: 'seconds', text: `Your plan allows videos up to ${fmtDur(L.seconds)} (this one is ${fmtDur(Math.round(info.duration))}). Trim it first, or upgrade.` });
  if (size > L.bytes) out.push({ key: 'bytes', text: `Your plan allows files up to ${fmtSize(L.bytes)} (this one is ${fmtSize(size)}).` });
  const short = Math.min(info.width, info.height);
  if (short > L.shortSide) out.push({ key: 'res', text: `Your plan allows up to ${resLabel(L.shortSide)} (this video is ${info.width}×${info.height}). FLARE EDIT never downscales silently — export a ${resLabel(L.shortSide)} copy first, or upgrade.` });
  return out;
}
export function limitsText(tier) {
  const L = limitsFor(tier);
  return `${fmtDur(L.seconds)} · ${fmtSize(L.bytes)} · up to ${resLabel(L.shortSide)} · ${L.monthly === Infinity ? 'unlimited' : `${L.monthly} ${L.monthly === 1 ? 'video' : 'videos'}`} a month`;
}

/* -------------------------------- monthly usage (this device) -------------------------------- */
let who = 'local';
getSession()
  .then((s) => (who = s?.user?.id || 'local'))
  .catch(() => {});
const key = () => {
  const d = new Date();
  return `flare-wm-usage:${who}:${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};
export function usedThisMonth() {
  try {
    return Number(localStorage.getItem(key())) || 0;
  } catch {
    return 0;
  }
}
export const remaining = (tier) => Math.max(0, limitsFor(tier).monthly - usedThisMonth());
/** Counted only after a video was really processed and encoded. */
export function countUse() {
  try {
    localStorage.setItem(key(), String(usedThisMonth() + 1));
  } catch {
    /* storage unavailable */
  }
}
