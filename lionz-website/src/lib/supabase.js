/**
 * Browser Supabase client — uses only the public URL + publishable (anon) key.
 * Row-level security (supabase/schema.sql) limits every query to the signed-in user's own rows.
 */
import { createClient } from '@supabase/supabase-js';

const URL = import.meta.env.VITE_SUPABASE_URL;
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const authConfigured = () => !!(URL && KEY);

let client;
export function supabase() {
  if (!authConfigured()) throw new Error('Sign-in is not configured yet (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY).');
  client ||= createClient(URL, KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce', storageKey: 'flare.auth' },
  });
  return client;
}
