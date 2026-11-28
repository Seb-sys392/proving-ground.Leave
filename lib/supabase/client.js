'use client';
import { createBrowserClient } from '@supabase/ssr';

let client = null;
// One browser client per tab. Returns null when the project is not configured yet, so the sims still run.
export function supabaseBrowser() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  if (!client) client = createBrowserClient(url, key);
  return client;
}
