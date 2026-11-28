import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

// Server-side client bound to the request cookies (Server Components, Route Handlers, Server Actions).
export async function supabaseServer() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  const store = await cookies();
  return createServerClient(url, key, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => { try { list.forEach(({ name, value, options }) => store.set(name, value, options)); } catch { /* called from a Server Component: the middleware refreshes the session */ } },
    },
  });
}
