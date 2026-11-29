'use client';
import { useState, useCallback } from 'react';
import Link from 'next/link';
import World from './World';
import { challengeById, isBetter, medalFor, MEDALS, MEDAL_COL } from '@/lib/game/challenges';
import { supabaseBrowser } from '@/lib/supabase/client';
import { useUser } from '@/lib/useUser';

const LS = 'pg-challenges';
const loadBest = () => { try { return JSON.parse(localStorage.getItem(LS) || '{}'); } catch (e) { return {}; } };

/** Runs one challenge in the world and saves the result (in this browser, and online when signed in). */
export default function ChallengePlay({ id }) {
  const c = challengeById(id), { user } = useUser(), [res, setRes] = useState(null);
  const onChallenge = useCallback(async (r) => {
    if (r.fail) { setRes({ fail: r.fail }); return; }
    const best = loadBest(), prev = best[id], pb = prev == null || isBetter(c, r.score, prev);
    if (pb) { best[id] = r.score; try { localStorage.setItem(LS, JSON.stringify(best)); } catch (e) {} }
    let saved = null; const sb = supabaseBrowser();
    if (sb && user) { const { error } = await sb.from('challenge_scores').insert({ user_id: user.id, challenge: id, score: r.score, detail: (r.text || '').slice(0, 300) }); saved = error ? 'Could not save online: ' + error.message : 'Saved to the leaderboard.'; }
    setRes({ score: r.score, text: r.text, pb, prev, saved });
  }, [c, id, user]);
  if (!c) return <div className="wrap section"><h1>Challenge not found</h1><Link href="/challenges">All challenges</Link></div>;
  const opts = { mode: 'challenge', challenge: id, kind: c.kind, car: c.car, ride: c.ride };
  return (
    <World opts={opts} hooks={{ onChallenge }} title={`Challenge · ${c.title}`}>
      {res && (
        <div className="ov-panel" style={{ right: 16, bottom: 16, maxWidth: 360 }} role="status">
          {res.fail ? <><b>{res.fail}</b><div>Press R to try again.</div></> : <>
            <div style={{ fontSize: 22, fontWeight: 700 }}>{c.fmt(res.score)}{medalFor(c, res.score) && <span className="medal" style={{ background: MEDAL_COL[medalFor(c, res.score)] }}>{medalFor(c, res.score)}</span>}</div>
            {(() => { const m = medalFor(c, res.score), i = m ? MEDALS.indexOf(m) + 1 : 0; return i < 3 ? <div style={{ opacity: 0.85, fontSize: 13 }}>{MEDALS[i][0].toUpperCase() + MEDALS[i].slice(1)} needs {c.fmt(c.medals[i])}</div> : null; })()}
            {res.pb && <div style={{ color: '#8fe39a' }}>Personal best{res.prev != null ? ` (was ${c.fmt(res.prev)})` : ''}</div>}
            <div style={{ opacity: 0.85, fontSize: 13 }}>{res.saved || (user ? '' : <><Link href="/login" style={{ color: '#fff' }}>Sign in</Link> to put results on the leaderboard.</>)}</div>
            <div style={{ marginTop: 6 }}>R tries again · <Link href="/challenges" style={{ color: '#fff' }}>All challenges</Link></div></>}
        </div>)}
    </World>
  );
}
