'use client';
import { useEffect, useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase/client';

/** Current user and profile; `ready` turns true after the first check. Works without Supabase configured. */
export function useUser() {
  const [st, set] = useState({ user: null, profile: null, ready: false });
  useEffect(() => {
    const sb = supabaseBrowser(); if (!sb) { set({ user: null, profile: null, ready: true }); return; }
    let live = true;
    const load = async (user) => {
      let profile = null;
      if (user) { const { data } = await sb.from('profiles').select('*').eq('id', user.id).maybeSingle(); profile = data; }
      if (live) set({ user, profile, ready: true });
    };
    sb.auth.getUser().then(({ data }) => load(data.user || null));
    const { data: sub } = sb.auth.onAuthStateChange((_e, session) => load(session?.user || null));
    return () => { live = false; sub.subscription.unsubscribe(); };
  }, []);
  return st;
}
