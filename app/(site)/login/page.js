'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabaseBrowser } from '@/lib/supabase/client';

export default function Login() {
  const [mode, setMode] = useState('in'), [email, setEmail] = useState(''), [pw, setPw] = useState(''), [name, setName] = useState('');
  const [msg, setMsg] = useState(null), [busy, setBusy] = useState(false), router = useRouter(), sb = supabaseBrowser();
  if (!sb) return <div className="wrap section"><h1>Sign in</h1><p className="mute">Accounts are not configured on this deployment yet (Supabase keys missing).</p></div>;
  const site = typeof window !== 'undefined' ? window.location.origin : '';
  async function submit(e) {
    e.preventDefault(); setBusy(true); setMsg(null);
    try {
      if (mode === 'up') {
        if (!/^[A-Za-z0-9_]{3,20}$/.test(name)) throw new Error('Driver name: 3 to 20 letters, numbers or _.');
        const { error } = await sb.auth.signUp({ email, password: pw, options: { data: { username: name }, emailRedirectTo: `${site}/auth/callback` } });
        if (error) throw error; setMsg('Check your e-mail to confirm the account, then sign in.');
      } else if (mode === 'link') {
        const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: `${site}/auth/callback` } });
        if (error) throw error; setMsg('Sign-in link sent. Open it on this device.');
      } else {
        const { error } = await sb.auth.signInWithPassword({ email, password: pw });
        if (error) throw error; router.push('/account'); router.refresh();
      }
    } catch (err) { setMsg(err.message); } finally { setBusy(false); }
  }
  return (
    <div className="wrap section" style={{ maxWidth: 460 }}>
      <h1>{mode === 'up' ? 'Create an account' : 'Sign in'}</h1>
      <p className="mute">An account saves your lap times, ghost replays, race results and learning progress.</p>
      <form onSubmit={submit} className="card" style={{ display: 'grid', gap: 14 }}>
        {mode === 'up' && <label>Driver name<input value={name} onChange={(e) => setName(e.target.value)} autoComplete="nickname" required /></label>}
        <label>E-mail<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required /></label>
        {mode !== 'link' && <label>Password<input type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete={mode === 'up' ? 'new-password' : 'current-password'} minLength={8} required /></label>}
        <button className="btn red" disabled={busy}>{busy ? 'Working…' : mode === 'up' ? 'Create account' : mode === 'link' ? 'Send sign-in link' : 'Sign in'}</button>
        {msg && <p role="status" style={{ margin: 0 }}>{msg}</p>}
      </form>
      <div style={{ display: 'flex', gap: 14, marginTop: 14, flexWrap: 'wrap' }}>
        {mode !== 'in' && <button className="btn" onClick={() => setMode('in')}>Sign in with password</button>}
        {mode !== 'up' && <button className="btn" onClick={() => setMode('up')}>Create an account</button>}
        {mode !== 'link' && <button className="btn" onClick={() => setMode('link')}>E-mail me a link</button>}
      </div>
    </div>
  );
}
