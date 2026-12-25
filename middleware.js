import { NextResponse } from 'next/server';
import { createServerClient } from '@supabase/ssr';

// Keeps the Supabase session fresh on every navigation. The page never waits for it: visitors without a login cookie skip it,
// and if the auth server does not answer in time (a paused project, an outage) the page loads anyway, as a signed-out view at worst.
const AUTH_WAIT_MS = 2500;
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
export async function middleware(request) {
  let response = NextResponse.next({ request });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return response;
  if (!request.cookies.getAll().some((c) => /^sb-.+-auth-token/.test(c.name))) return response;
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  try { await Promise.race([supabase.auth.getUser().catch(() => null), wait(AUTH_WAIT_MS)]); } catch { /* the page still loads */ }
  return response;
}

export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico|engine-lab.html|.*\\.(?:png|jpg|svg|webp|ico|glb|json)$).*)'] };
