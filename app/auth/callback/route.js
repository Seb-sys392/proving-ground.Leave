import { NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabase/server';

// e-mail confirmation and magic links land here with ?code=…
export async function GET(request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code'), next = searchParams.get('next') || '/account';
  if (code) { const sb = await supabaseServer(); if (sb) await sb.auth.exchangeCodeForSession(code); }
  return NextResponse.redirect(`${origin}${next.startsWith('/') ? next : '/account'}`);
}
