'use client';
import { useCallback, useEffect, useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase/client';
import { useUser } from '@/lib/useUser';

const LS = 'pg-progress';
/** Completed lessons as a Set of "module/lesson". Stored in Supabase when signed in, else in this browser. */
export function useProgress() {
  const { user, ready } = useUser(), [done, setDone] = useState(new Set());
  useEffect(() => {
    if (!ready) return;
    const local = (() => { try { return new Set(JSON.parse(localStorage.getItem(LS) || '[]')); } catch { return new Set(); } })();
    const sb = supabaseBrowser();
    if (!user || !sb) { setDone(local); return; }
    sb.from('lesson_progress').select('module,lesson').then(async ({ data }) => {
      const remote = new Set((data || []).map((r) => `${r.module}/${r.lesson}`));
      // carry over anything finished before signing in
      const add = [...local].filter((k) => !remote.has(k)).map((k) => { const [module, lesson] = k.split('/'); return { user_id: user.id, module, lesson }; });
      if (add.length) { await sb.from('lesson_progress').upsert(add); add.forEach((r) => remote.add(`${r.module}/${r.lesson}`)); try { localStorage.removeItem(LS); } catch {} }
      setDone(remote);
    });
  }, [user, ready]);
  const complete = useCallback(async (module, lesson) => {
    const k = `${module}/${lesson}`; setDone((d) => new Set(d).add(k));
    const sb = supabaseBrowser();
    if (user && sb) await sb.from('lesson_progress').upsert({ user_id: user.id, module, lesson });
    else try { const s = new Set(JSON.parse(localStorage.getItem(LS) || '[]')); s.add(k); localStorage.setItem(LS, JSON.stringify([...s])); } catch {}
  }, [user]);
  return { done, complete, user };
}
