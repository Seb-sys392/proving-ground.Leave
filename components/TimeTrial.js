'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import World from './World';
import { prepareBuild } from './Drive';
import { loadBuild } from '@/lib/game/builds';
import LapHud from './LapHud';
import { supabaseBrowser } from '@/lib/supabase/client';
import { useUser } from '@/lib/useUser';
import { fmtTime, CAR_NAMES } from '@/lib/game/format';

/** Circuit time trial: laps saved per account, ghost of the reference lap (your best, or a chosen leaderboard lap). */
export default function TimeTrial({ car, ghostId, buildId }) {
  const { user } = useUser(), sb = supabaseBrowser();
  const api = useRef(null), [info, setInfo] = useState(null), [ref, setRef] = useState(null), [flash, setFlash] = useState(null), [saved, setSaved] = useState(null);
  const pbRef = useRef(null), keyRef = useRef(car), [bname, setBname] = useState(null);
  const isUuid = buildId && !String(buildId).startsWith('local-');
  useEffect(() => { if (buildId) loadBuild(buildId).then((b) => b && setBname(b.name)); }, [buildId]);
  const scope = (q) => (car === 'custom' ? (isUuid ? q.eq('build_id', buildId) : q.eq('build_id', '00000000-0000-0000-0000-000000000000')) : q);
  // reference lap: the requested ghost, else this driver's best, else the leaderboard best
  const loadRef = useCallback(async () => {
    if (!sb) return;
    let own = null;
    if (user) own = (await scope(sb.from('leaderboard').select('lap_id,time_ms,splits_ms').eq('car', car).eq('user_id', user.id)).order('time_ms').limit(1).maybeSingle()).data;
    pbRef.current = own ? own.time_ms / 1000 : null;
    let row = null;
    if (ghostId) { const r = (await sb.from('laps').select('id,time_ms,splits_ms').eq('id', ghostId).maybeSingle()).data; if (r) row = { lap_id: r.id, time_ms: r.time_ms, splits_ms: r.splits_ms }; }
    if (!row) row = own;
    if (!row) row = (await scope(sb.from('leaderboard').select('lap_id,time_ms,splits_ms').eq('car', car).eq('has_ghost', true)).order('time_ms').limit(1).maybeSingle()).data;
    if (!row) return;
    const g = (await sb.from('ghosts').select('samples').eq('lap_id', row.lap_id).maybeSingle()).data;
    setRef({ id: row.lap_id, time: row.time_ms / 1000, splits: row.splits_ms.map((s) => s / 1000), samples: g?.samples || null });
  }, [sb, user, car, ghostId]);
  useEffect(() => { loadRef(); }, [loadRef]);
  useEffect(() => { if (api.current && ref?.samples) api.current.addOther('ghost', keyRef.current, { ghost: ref.samples }); }, [ref, car]);
  const onReady = (a) => { api.current = a; keyRef.current = a.car(); if (ref?.samples) a.addOther('ghost', keyRef.current, { ghost: ref.samples }); };
  const onLap = async (lap) => {
    const pb = lap.valid && (pbRef.current == null || lap.time < pbRef.current);
    setFlash({ id: lap.lap, text: !lap.valid ? `Lap ${lap.lap} invalid` : pb ? `Personal best ${fmtTime(lap.time)}` : `Lap ${fmtTime(lap.time)}`, color: !lap.valid ? '#e8a317' : pb ? '#2fb35a' : '#fff' });
    if (!sb || !user || !lap.valid) return;
    if (car === 'custom' && !isUuid) return setSaved('Save the build to your account to record its laps.');
    const { data, error } = await sb.from('laps').insert({ user_id: user.id, car, build_id: isUuid ? buildId : null, build_name: car === 'custom' ? bname : null, time_ms: Math.round(lap.time * 1000), splits_ms: lap.splits.map((s) => Math.round(s * 1000)), valid: true, mode: 'trial' }).select('id').single();
    if (error) return setSaved('Lap not saved: ' + error.message);
    if (pb) { pbRef.current = lap.time; await sb.from('ghosts').insert({ lap_id: data.id, user_id: user.id, samples: lap.samples });
      setRef({ id: data.id, time: lap.time, splits: lap.splits, samples: lap.samples }); setSaved('New personal best saved with its ghost.'); }
    else setSaved('Lap saved.');
  };
  return (
    <World opts={{ mode: 'trial', car: car === 'custom' ? undefined : car, grid: 0 }} prepare={car === 'custom' ? prepareBuild(buildId) : undefined} hooks={{ onTick: setInfo, onLap }} onReady={onReady} title={`Time trial · ${car === 'custom' ? bname || 'garage build' : CAR_NAMES[car]}`}>
      <LapHud info={info} refSplits={ref?.splits} flash={flash} />
      <div className="ov-panel" style={{ left: 12, top: 140, maxWidth: 260, fontSize: 13 }}>
        {ref ? <>Ghost: <b>{fmtTime(ref.time)}</b>{ref.samples ? '' : ' (no replay)'}</> : 'No ghost yet: your first valid lap becomes one.'}
        {!user && <><br /><Link href="/login" style={{ color: '#fff' }}>Sign in</Link> to save laps.</>}
        {saved && <><br /><span className="mute">{saved}</span></>}
      </div>
    </World>
  );
}
