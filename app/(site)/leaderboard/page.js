import Link from 'next/link';
import { supabaseServer } from '@/lib/supabase/server';
import { fmtTime, BOARD_NAMES as CAR_NAMES } from '@/lib/game/format';

export const metadata = { title: 'Leaderboard' };
export const revalidate = 30;

export default async function Leaderboard({ searchParams }) {
  const sp = await searchParams, car = ['gt3', 'vy', 'tt', 'custom'].includes(sp?.car) ? sp.car : 'gt3';
  const sb = await supabaseServer();
  const { data } = sb ? await sb.from('leaderboard').select('*').eq('track', 'circuit').eq('car', car).order('time_ms').limit(100) : { data: [] };
  const top = data?.[0]?.time_ms;
  return (
    <div className="wrap section">
      <h1>Leaderboard</h1>
      <p className="mute">Best valid lap per driver on the circuit. A lap is invalid when all four wheels leave the asphalt and kerbs. Challenge results are on the <Link href="/challenges">challenges page</Link>.</p>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '0 0 16px' }}>
        {Object.entries(CAR_NAMES).map(([k, n]) => <Link key={k} href={`/leaderboard?car=${k}`} className={`btn ${k === car ? 'red' : ''}`}>{n}</Link>)}
      </div>
      <div className="card" style={{ padding: 0, overflowX: 'auto' }}>
        <table>
          <thead><tr><th>#</th><th>Driver</th><th>Lap</th><th>Gap</th><th>Splits</th><th></th></tr></thead>
          <tbody>
            {(data || []).map((r, i) => (
              <tr key={r.lap_id}><td>{i + 1}</td><td>{r.driver}{r.build_name ? <span className="mute"> · {r.build_name}</span> : null}</td><td><b>{fmtTime(r.time_ms / 1000)}</b></td>
                <td className="mute">{i ? '+' + ((r.time_ms - top) / 1000).toFixed(3) : ''}</td>
                <td className="mute">{(r.splits_ms || []).map((s) => (s / 1000).toFixed(2)).join(' · ')}</td>
                <td>{r.has_ghost && car !== 'custom' && <Link href={`/race/trial/${car}?ghost=${r.lap_id}`}>Race ghost</Link>}{car === 'custom' && r.build_id && <Link href={`/garage?build=${r.build_id}`}>Build</Link>}</td></tr>))}
            {!data?.length && <tr><td colSpan={6} className="mute">No laps yet for this car. {car === 'custom' ? <Link href="/garage">Build one in the garage.</Link> : <Link href={`/race/trial/${car}`}>Be the first.</Link>}</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
