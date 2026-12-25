import Link from 'next/link';
import { redirect } from 'next/navigation';
import { supabaseServer } from '@/lib/supabase/server';
import { MODULES } from '@/lib/learn/modules';
import { fmtTime, CAR_NAMES } from '@/lib/game/format';
import SignOut from '@/components/SignOut';
import { CHALLENGES, medalFor, MEDAL_COL } from '@/lib/game/challenges';

export const metadata = { title: 'Account' };

export default async function Account() {
  const sb = await supabaseServer(); if (!sb) redirect('/login');
  const { data: { user } } = await Promise.race([sb.auth.getUser(), new Promise((ok) => setTimeout(() => ok({ data: { user: null } }), 6000))]); if (!user) redirect('/login');
  const [{ data: profile }, { data: best }, { data: prog }, { data: quiz }, { data: races }, { data: chal }] = await Promise.all([
    sb.from('profiles').select('*').eq('id', user.id).maybeSingle(),
    sb.from('leaderboard').select('car,time_ms,created_at').eq('user_id', user.id),
    sb.from('lesson_progress').select('module,lesson').eq('user_id', user.id),
    sb.from('quiz_attempts').select('module,score,total,created_at').eq('user_id', user.id).order('created_at', { ascending: false }).limit(20),
    sb.from('race_results').select('position,total_ms,car,created_at').eq('user_id', user.id).order('created_at', { ascending: false }).limit(10),
    sb.from('challenge_board').select('challenge,score').eq('user_id', user.id),
  ]);
  const done = new Set((prog || []).map((p) => p.module + '/' + p.lesson));
  return (
    <div className="wrap section">
      <h1>{profile?.display_name || 'Your account'}</h1>
      <p className="mute">{user.email}</p>
      <div className="grid">
        <div className="card"><h3>Personal bests</h3>
          {best?.length ? <table><tbody>{best.map((b) => <tr key={b.car}><td>{CAR_NAMES[b.car]}</td><td><b>{fmtTime(b.time_ms / 1000)}</b></td></tr>)}</tbody></table> : <p className="mute">No timed laps yet. <Link href="/race">Set one</Link>.</p>}
        </div>
        <div className="card"><h3>Learning</h3>
          {MODULES.map((m) => { const n = m.lessons.filter((l) => done.has(m.id + '/' + l.id)).length; const q = (quiz || []).find((a) => a.module === m.id);
            return <p key={m.id} style={{ margin: '0 0 .6em' }}><Link href={`/learn/${m.id}`}>{m.title}</Link><br /><span className="mute">{n} of {m.lessons.length} lessons{q ? ` · last quiz ${q.score}/${q.total}` : ''}</span></p>; })}
        </div>
        <div className="card"><h3>Challenges</h3>
          {chal?.length ? <table><tbody>{CHALLENGES.map((c) => { const r = chal.find((x) => x.challenge === c.id); return r ? <tr key={c.id}><td><Link href={`/challenge/${c.id}`}>{c.title}</Link></td><td><b>{c.fmt(r.score)}</b>{medalFor(c, r.score) && <span className="medal" style={{ background: MEDAL_COL[medalFor(c, r.score)] }}>{medalFor(c, r.score)}</span>}</td></tr> : null; })}</tbody></table> : <p className="mute">No challenge results yet. <Link href="/challenges">Try one</Link>.</p>}
        </div>
        <div className="card"><h3>Recent races</h3>
          {races?.length ? <table><tbody>{races.map((r, i) => <tr key={i}><td>P{r.position ?? '–'}</td><td>{CAR_NAMES[r.car]}</td><td>{fmtTime(r.total_ms / 1000)}</td></tr>)}</tbody></table> : <p className="mute">No races yet.</p>}
        </div>
      </div>
      <div style={{ marginTop: 20 }}><SignOut /></div>
    </div>
  );
}
