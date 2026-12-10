/**
 * The promotion running now (Supabase › promotions — e.g. "FLARE EDIT PLUS free for 1 year"), or null.
 * The website shows a promotion only when Supabase confirms it is running, so it never advertises
 * access the account system doesn't actually give. Accounts get the plan through get_my_account().
 * Promotions only for existing accounts (eligible_before set) are never advertised to visitors.
 */
import { useEffect, useState } from 'react';
import { supabase, authConfigured } from './supabase.js';

const TIER = { free: 1, lionz: 1, plus: 2, pro: 3, ultra: 4 };
let pending = null;

export function fetchPromotion() {
  if (pending) return pending;
  pending = (async () => {
    if (!authConfigured()) return null;
    try {
      const now = new Date().toISOString();
      const q = (cols) => supabase().from('promotions').select(cols).eq('active', true).lte('starts_at', now).gt('ends_at', now);
      let { data, error } = await q('id,plan_id,title,starts_at,ends_at,eligible_before');
      if (error) ({ data, error } = await q('id,plan_id,title,starts_at,ends_at')); // before 2026-12-10-pricing-v3.sql
      if (error || !data?.length) return null;
      // A promotion closed to new sign-ups (eligible_before set) is not advertised — the accounts that keep it see it in their dashboard.
      data = data.filter((p) => !p.eligible_before);
      if (!data.length) return null;
      for (const p of data) if (p.plan_id === 'lionz') p.plan_id = 'free';
      return data.sort((a, b) => (TIER[b.plan_id] || 0) - (TIER[a.plan_id] || 0))[0];
    } catch {
      return null;
    }
  })();
  return pending;
}

export function usePromotion() {
  const [promo, setPromo] = useState(null);
  useEffect(() => {
    let live = true;
    fetchPromotion().then((p) => live && setPromo(p));
    return () => {
      live = false;
    };
  }, []);
  return promo;
}

/** "7 December 2027" */
export const promoDate = (iso) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' });
