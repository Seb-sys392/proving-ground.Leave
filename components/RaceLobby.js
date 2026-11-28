'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'motion/react';
import { supabaseBrowser } from '@/lib/supabase/client';
import { useUser } from '@/lib/useUser';
import { CAR_NAMES } from '@/lib/game/format';

const code6 = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('');

export default function RaceLobby() {
  const { user, ready } = useUser(), router = useRouter(), sb = supabaseBrowser();
  const [laps, setLaps] = useState(3), [join, setJoin] = useState(''), [rooms, setRooms] = useState([]), [msg, setMsg] = useState(null);
  useEffect(() => { if (!sb || !user) return;
    sb.from('rooms').select('code,laps,status,created_at').eq('status', 'lobby').gt('created_at', new Date(Date.now() - 2 * 3600e3).toISOString()).order('created_at', { ascending: false }).limit(12).then(({ data }) => setRooms(data || []));
  }, [user]); // eslint-disable-line
  async function create() {
    setMsg(null); const code = code6();
    const { error } = await sb.from('rooms').insert({ code, host_id: user.id, laps });
    if (error) return setMsg(error.message); router.push(`/race/room/${code}`);
  }
  return (
    <div className="wrap section">
      <h1>Race</h1>
      <h2 style={{ marginTop: 24 }}>Time trial</h2>
      <p className="mute">Start from the grid, cross the line and set laps. Your best lap becomes a ghost to chase. Signed-in laps go on the leaderboard.</p>
      <div className="grid">
        {Object.entries(CAR_NAMES).map(([k, n], i) => (
          <motion.div key={k} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }}>
            <Link href={`/race/trial/${k}`} className="card" style={{ display: 'block', textDecoration: 'none' }}><h3>{n} →</h3><span className="mute">Circuit · ghost of your best lap</span></Link>
          </motion.div>))}
      </div>
      <h2 style={{ marginTop: 40 }}>Live race</h2>
      <p className="mute">Race friends in real time. Create a room and share its six-letter code. Everyone picks a car in the room; the host starts the race.</p>
      {!ready ? null : !user ? <p><Link href="/login" className="btn red">Sign in to race online</Link></p> : (
        <div className="grid">
          <div className="card" style={{ display: 'grid', gap: 12 }}><h3>Create a room</h3>
            <label>Laps<select value={laps} onChange={(e) => setLaps(+e.target.value)}>{[1, 2, 3, 5, 8, 10].map((n) => <option key={n}>{n}</option>)}</select></label>
            <button className="btn red" onClick={create}>Create room</button></div>
          <form className="card" style={{ display: 'grid', gap: 12 }} onSubmit={(e) => { e.preventDefault(); if (/^[A-Z0-9]{6}$/.test(join)) router.push(`/race/room/${join}`); else setMsg('A room code has six letters or numbers.'); }}>
            <h3>Join with a code</h3>
            <label>Room code<input value={join} onChange={(e) => setJoin(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))} placeholder="ABC123" /></label>
            <button className="btn">Join</button></form>
          <div className="card"><h3>Open rooms</h3>
            {rooms.length ? rooms.map((r) => <p key={r.code} style={{ margin: '0 0 .5em' }}><Link href={`/race/room/${r.code}`}>{r.code}</Link> <span className="mute">· {r.laps} laps</span></p>) : <p className="mute">None open right now.</p>}</div>
        </div>)}
      {msg && <p role="status">{msg}</p>}
    </div>
  );
}
