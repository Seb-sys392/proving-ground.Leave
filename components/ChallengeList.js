'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { motion } from 'motion/react';
import { CHALLENGES, MEDALS, MEDAL_COL, medalFor } from '@/lib/game/challenges';
import { supabaseBrowser } from '@/lib/supabase/client';

const KIND = { car: 'Drive', bike: 'Ride', plane: 'Fly' };

export default function ChallengeList() {
  const [best, setBest] = useState({}), [board, setBoard] = useState({});
  useEffect(() => {
    try { setBest(JSON.parse(localStorage.getItem('pg-challenges') || '{}')); } catch (e) {}
    const sb = supabaseBrowser(); if (!sb) return;
    sb.from('challenge_board').select('challenge,score,driver').limit(1000).then(({ data }) => {
      const b = {}; for (const r of data || []) (b[r.challenge] = b[r.challenge] || []).push(r);
      for (const c of CHALLENGES) if (b[c.id]) b[c.id].sort((p, q) => (c.better === 'min' ? p.score - q.score : q.score - p.score));
      setBoard(b);
    });
  }, []);
  return (
    <div className="wrap section">
      <h1>Challenges</h1>
      <p className="mute">One objective each, on the same physics as free play. Every challenge uses the same world, so results compare fairly. Your best stays in this browser; sign in to put it on the board.</p>
      {(() => { const n = { gold: 0, silver: 0, bronze: 0 }; for (const c of CHALLENGES) { const m = medalFor(c, best[c.id]); if (m) n[m]++; } return <p style={{ marginTop: 8 }}><b>Your medals:</b> {n.gold} gold · {n.silver} silver · {n.bronze} bronze of {CHALLENGES.length} challenges</p>; })()}
      <div className="grid" style={{ marginTop: 20 }}>
        {CHALLENGES.map((c, i) => (
          <motion.div key={c.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="card" style={{ display: 'grid', gap: 8, alignContent: 'start' }}>
            <span className="tag">{KIND[c.kind]} · {c.vehicle}</span>
            <h3 style={{ margin: 0 }}>{c.title}</h3>
            <p className="mute" style={{ margin: 0, fontSize: 15 }}>{c.blurb}</p>
            <p style={{ margin: 0, fontSize: 14 }}><span className="mute">Your best:</span> <b>{best[c.id] != null ? c.fmt(best[c.id]) : '—'}</b>{medalFor(c, best[c.id]) && <span className="medal" style={{ background: MEDAL_COL[medalFor(c, best[c.id])] }}>{medalFor(c, best[c.id])}</span>}</p>
            <p className="mute" style={{ margin: 0, fontSize: 13 }}>{MEDALS.map((m, k) => <span key={m}>{k ? ' · ' : ''}<span style={{ color: MEDAL_COL[m] === '#c9ced6' ? undefined : MEDAL_COL[m], fontWeight: 600 }}>{m[0].toUpperCase() + m.slice(1)}</span> {c.fmt(c.medals[k])}</span>)}</p>
            {board[c.id]?.length ? <ol style={{ margin: 0, paddingLeft: 20, fontSize: 14 }}>{board[c.id].slice(0, 3).map((r, k) => <li key={k}>{r.driver} <span className="mute">{c.fmt(r.score)}</span></li>)}</ol> : <p className="mute" style={{ margin: 0, fontSize: 14 }}>No results on the board yet.</p>}
            <Link href={`/challenge/${c.id}`} className="btn red" style={{ marginTop: 4 }}>Start</Link>
          </motion.div>))}
      </div>
    </div>
  );
}
