'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'motion/react';
import World from './World';
import LapHud from './LapHud';
import { supabaseBrowser } from '@/lib/supabase/client';
import { useUser } from '@/lib/useUser';
import { fmtTime, CAR_NAMES } from '@/lib/game/format';

const SEND_MS = 66; // ≈15 position updates per second per driver

/**
 * Live race over Supabase Realtime. Each browser runs its own car's physics and broadcasts its state;
 * other drivers are drawn 120 ms behind their newest state, interpolated. Presence keeps the roster.
 */
export default function RaceRoom({ code }) {
  const { user, profile, ready } = useUser(), sb = supabaseBrowser();
  const [room, setRoom] = useState(undefined), [car, setCar] = useState('gt3'), [peers, setPeers] = useState({}), [info, setInfo] = useState(null);
  const [phase, setPhase] = useState('lobby'), [count, setCount] = useState(null), [prog, setProg] = useState({}), [fin, setFin] = useState({});
  const api = useRef(null), chan = useRef(null), carRef = useRef(car); carRef.current = car;
  const name = profile?.display_name || profile?.username || 'driver';

  useEffect(() => { if (!sb || !user) return; sb.from('rooms').select('*').eq('code', code).maybeSingle().then(({ data }) => setRoom(data || null)); }, [sb, user, code]);

  // realtime channel: presence for the roster, broadcast for states, start and finish
  useEffect(() => {
    if (!sb || !user || !room) return;
    const ch = sb.channel(`room:${code}`, { config: { broadcast: { self: false }, presence: { key: user.id } } });
    ch.on('presence', { event: 'sync' }, () => {
      const st = ch.presenceState(), next = {};
      for (const [id, metas] of Object.entries(st)) { const m = metas[metas.length - 1]; next[id] = { name: m.name, car: m.car }; }
      setPeers(next);
    });
    ch.on('broadcast', { event: 'st' }, ({ payload }) => { if (api.current && payload.id !== user.id) { api.current.pushState(payload.id, payload.s); setProg((p) => ({ ...p, [payload.id]: payload.s.prog })); } });
    ch.on('broadcast', { event: 'start' }, ({ payload }) => startRace(payload));
    ch.on('broadcast', { event: 'fin' }, ({ payload }) => setFin((f) => ({ ...f, [payload.id]: payload })));
    ch.subscribe(async (s) => { if (s === 'SUBSCRIBED') await ch.track({ name, car: carRef.current }); });
    chan.current = ch;
    return () => { sb.removeChannel(ch); chan.current = null; };
  }, [sb, user, room, code]); // eslint-disable-line

  // keep the 3D puppets in step with the roster
  useEffect(() => {
    const a = api.current; if (!a || !user) return;
    for (const [id, p] of Object.entries(peers)) if (id !== user.id) { const it = shown.current[id]; if (it !== p.car) { a.addOther(id, p.car, { label: p.name }); shown.current[id] = p.car; } }
    for (const id of Object.keys(shown.current)) if (!peers[id]) { a.removeOther(id); delete shown.current[id]; }
  }, [peers, user]);
  const shown = useRef({});

  // send my state
  useEffect(() => { const t = setInterval(() => { const a = api.current, ch = chan.current; if (!a || !ch || !user) return; const s = a.snapshot(); if (s) ch.send({ type: 'broadcast', event: 'st', payload: { id: user.id, s } }); }, SEND_MS); return () => clearInterval(t); }, [user]);

  async function pickCar(k) { setCar(k); api.current && api.current.setCar(k); chan.current && await chan.current.track({ name, car: k }); shown.current = { ...shown.current }; }

  function startRace({ grid, delay }) {
    const a = api.current; if (!a || !user) return;
    a.respawn(grid[user.id] ?? Object.keys(grid).length); a.freeze(); setFin({}); setPhase('countdown');
    const t0 = performance.now() + delay;
    const tick = () => { const left = Math.ceil((t0 - performance.now()) / 1000); if (left > 0) { setCount(left); setTimeout(tick, 100); } else { setCount('GO'); a.release(); setPhase('racing'); setTimeout(() => setCount(null), 900); } };
    tick();
  }
  async function hostStart() {
    const ids = Object.keys(peers); for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
    const grid = Object.fromEntries(ids.map((id, i) => [id, i])), payload = { grid, delay: 5000 };
    await chan.current.send({ type: 'broadcast', event: 'start', payload }); startRace(payload);
    await sb.from('rooms').update({ status: 'racing' }).eq('id', room.id);
  }
  async function onFinish(r) {
    const best = Math.min(...r.laps.map((l) => l.time)), me = { id: user.id, name, car: carRef.current, total: r.total, best };
    setFin((f) => ({ ...f, [user.id]: me })); setPhase('done');
    chan.current && chan.current.send({ type: 'broadcast', event: 'fin', payload: me });
    const position = Object.values({ ...fin, [user.id]: me }).filter((x) => x.total <= r.total).length;
    await sb.from('race_results').upsert({ room_id: room.id, user_id: user.id, car: carRef.current, position, total_ms: Math.round(r.total * 1000), best_lap_ms: Math.round(best * 1000) }, { onConflict: 'room_id,user_id' });
    if (room.host_id === user.id) await sb.from('rooms').update({ status: 'finished' }).eq('id', room.id);
  }

  const standings = useMemo(() => {
    const rows = Object.entries(peers).map(([id, p]) => ({ id, name: p.name, car: p.car, prog: id === user?.id ? info?.progress ?? 0 : prog[id] ?? 0, fin: fin[id] }));
    return rows.sort((a, b) => (a.fin && b.fin ? a.fin.total - b.fin.total : a.fin ? -1 : b.fin ? 1 : b.prog - a.prog));
  }, [peers, prog, fin, info, user]);

  if (!ready) return null;
  if (!sb || !user) return <div className="wrap section"><h1>Race room</h1><p><Link href="/login" className="btn red">Sign in to race online</Link></p></div>;
  if (room === undefined) return <div className="wrap section"><p className="mute">Opening room {code}…</p></div>;
  if (room === null) return <div className="wrap section"><h1>No room {code}</h1><p><Link href="/race" className="btn">Back to the race menu</Link></p></div>;
  const host = room.host_id === user.id;
  return (
    <World opts={{ mode: 'race', car, laps: room.laps, grid: 0 }} hooks={{ onTick: setInfo, onFinish }} onReady={(a) => { api.current = a; shown.current = {}; setPeers((p) => ({ ...p })); }} title={`Room ${code} · ${room.laps} laps`}>
      {phase !== 'lobby' && <LapHud info={info} laps={room.laps} />}
      <div className="ov-panel" style={{ left: 12, top: 140, width: 250 }}>
        <div style={{ fontWeight: 700, marginBottom: 6 }}>{phase === 'lobby' ? `Room ${code}` : 'Standings'}</div>
        <ol style={{ margin: 0, paddingLeft: 18 }}>
          {standings.map((r) => <li key={r.id} style={{ margin: '2px 0' }}>{r.name}{r.id === user.id ? ' (you)' : ''} <span className="mute">· {CAR_NAMES[r.car]?.split(' ').slice(-1)[0]}</span>
            {r.fin ? <b> {fmtTime(r.fin.total)}</b> : phase !== 'lobby' ? <span className="mute"> · lap {Math.max(1, Math.floor(r.prog))}</span> : null}</li>)}
        </ol>
        {phase === 'lobby' && <>
          <p className="mute" style={{ fontSize: 12, margin: '8px 0 6px' }}>Practise until the host starts. Choose your car:</p>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{Object.keys(CAR_NAMES).map((k) => <button key={k} className={`btn ${k === car ? 'red' : ''}`} style={{ minHeight: 32, padding: '0 10px', fontSize: 13 }} onClick={() => pickCar(k)}>{k.toUpperCase()}</button>)}</div>
          {host ? <button className="btn red" style={{ marginTop: 10, width: '100%' }} onClick={hostStart}>Start the race</button> : <p className="mute" style={{ fontSize: 12, marginTop: 8 }}>Waiting for the host to start.</p>}
          <p className="mute" style={{ fontSize: 12, marginBottom: 0 }}>Share the code <b>{code}</b> to invite drivers.</p>
        </>}
        {phase === 'done' && <Link href="/race" className="btn" style={{ marginTop: 10, width: '100%' }}>Back to the race menu</Link>}
      </div>
      <AnimatePresence>{count != null && (
        <motion.div key={String(count)} initial={{ opacity: 0, scale: 1.6 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.7 }} transition={{ duration: 0.35 }}
          style={{ position: 'fixed', inset: 0, display: 'grid', placeItems: 'center', zIndex: 45, pointerEvents: 'none', font: '800 120px/1 "Inter Tight",Inter,sans-serif', color: count === 'GO' ? '#2fb35a' : '#fff', textShadow: '0 4px 24px rgba(0,0,0,.6)' }}>{count}</motion.div>)}
      </AnimatePresence>
    </World>
  );
}
