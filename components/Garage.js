'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'motion/react';
import { loadCore } from './SimHost';
import Dyno from './Dyno';
import { useUser } from '@/lib/useUser';
import { listBuilds, saveBuild, deleteBuild, loadBuild } from '@/lib/game/builds';

const TABS = [['chassis', 'Chassis'], ['engine', 'Engine'], ['ecu', 'ECU'], ['drive', 'Drivetrain'], ['susp', 'Suspension']];
const clone = (o) => JSON.parse(JSON.stringify(o));
const setIn = (o, path, v) => { const n = clone(o); let t = n; for (let i = 0; i < path.length - 1; i++) t = t[path[i]]; t[path[path.length - 1]] = v; return n; };

export default function Garage({ initialId }) {
  const { user, ready } = useUser();
  const [core, setCore] = useState(null), [list, setList] = useState(null), [cur, setCur] = useState(null), [msg, setMsg] = useState(null);
  useEffect(() => { loadCore().then(({ core }) => setCore(core)).catch((e) => setMsg(e.message)); }, []);
  const refresh = async () => setList(await listBuilds(user));
  useEffect(() => { if (ready) refresh(); }, [ready, user]); // eslint-disable-line
  useEffect(() => { if (initialId && core) loadBuild(initialId).then((b) => b && setCur({ id: b.id, data: b.data })); }, [initialId, core]);
  if (!core) return <div className="wrap section"><h1>Garage</h1><p className="mute">{msg || 'Loading the engine and vehicle models…'}</p></div>;
  if (cur) return <Editor core={core} cur={cur} user={user} onClose={() => { setCur(null); refresh(); }} />;
  return <BuildList core={core} list={list} user={user} onOpen={(b) => setCur({ id: b.id, data: b.data })} onNew={(chassis) => setCur({ id: null, data: core.newBuild(chassis) })} onDelete={async (id) => { await deleteBuild(id); refresh(); }} />;
}

function BuildList({ core, list, user, onOpen, onNew, onDelete }) {
  const [chassis, setChassis] = useState('gt3');
  const groups = useMemo(() => { const g = {}; for (const [k, c] of Object.entries(core.CARS)) if (c.group) (g[c.group] = g[c.group] || []).push([k, c.name]); return g; }, [core]);
  return (
    <div className="wrap section">
      <h1>Garage</h1>
      <p className="mute">Build a car: pick a chassis, rebuild its engine, write its fuel and ignition maps, set the gearing and the suspension. Test it on the dyno, then drive it or set a lap time.</p>
      <div className="card" style={{ display: 'flex', gap: 12, alignItems: 'end', flexWrap: 'wrap', marginTop: 20 }}>
        <label style={{ flex: '1 1 260px' }}>Start from this chassis
          <select value={chassis} onChange={(e) => setChassis(e.target.value)}>
            {Object.entries(groups).map(([g, a]) => <optgroup key={g} label={g}>{a.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</optgroup>)}
          </select></label>
        <button className="btn red" onClick={() => onNew(chassis)}>New build</button>
      </div>
      <h2 style={{ marginTop: 32 }}>Your builds</h2>
      {!user && <p className="mute">Builds are kept in this browser. <Link href="/login">Sign in</Link> to keep them in your account.</p>}
      {list === null ? <p className="mute">Loading…</p> : !list.length ? <p className="mute">No builds yet.</p> : (
        <div className="grid">{list.map((b, i) => (
          <motion.div key={b.id} className="card" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }} style={{ display: 'grid', gap: 8 }}>
            <h3 style={{ margin: 0 }}>{b.name}</h3>
            <span className="mute" style={{ fontSize: 14 }}>{core.CARS[b.data.chassis]?.name} · {core.LAB.ENGINES[b.data.engine.base]?.name.split('—').pop().trim()}{b.data.engine.turbo !== 'none' ? ' · turbo' : ''} · {b.where === 'account' ? 'account' : 'this browser'}</span>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button className="btn red" onClick={() => onOpen(b)}>Open</button>
              <Link className="btn" href={`/drive?build=${b.id}`}>Drive</Link>
              <Link className="btn" href={`/race/trial/custom?build=${b.id}`}>Time trial</Link>
              <button className="btn" onClick={() => { if (confirm(`Delete “${b.name}”?`)) onDelete(b.id); }}>Delete</button>
            </div>
          </motion.div>))}</div>)}
    </div>
  );
}

function Editor({ core, cur, user, onClose }) {
  const [b, setB] = useState(cur.data), [id, setId] = useState(cur.id), [tab, setTab] = useState('engine'), [ver, setVer] = useState(0), [saved, setSaved] = useState(null), [dirtyEcu, setDirtyEcu] = useState(false);
  const E = core.LAB.ENGINES[b.engine.base], e = useMemo(() => core.buildEngineDef(b), [b, core]);
  const set = (path, v, engineChange) => { setB((o) => setIn(o, path, v)); setSaved(null); if (engineChange) { setDirtyEcu(true); setVer((x) => x + 1); } };
  const resetEcu = () => { setB((o) => ({ ...o, ecu: core.ecuDefaults(o) })); setDirtyEcu(false); };
  async function save() { try { const nid = await saveBuild(user, b, id); setId(nid); setSaved('Saved'); } catch (err) { setSaved('Not saved: ' + err.message); } }
  const litres = e.type === 'rotary' ? (e.cc * e.rotors) / 1000 : (Math.PI / 4 * e.bore * e.bore * e.stroke * e.cyl) / 1e6, pistonSpeed = e.stroke ? (2 * e.stroke / 1000 * e.redline) / 60 : null;
  return (
    <div className="wrap section" style={{ paddingTop: 24 }}>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <button className="btn" onClick={onClose}>← Builds</button>
        <input value={b.name} onChange={(ev) => set(['name'], ev.target.value)} aria-label="Build name" style={{ flex: '1 1 220px', font: '600 20px var(--display)' }} />
        <button className="btn red" onClick={save}>Save</button>
        {id && <><Link className="btn" href={`/drive?build=${id}`}>Drive</Link><Link className="btn" href={`/race/trial/custom?build=${id}`}>Time trial</Link></>}
        {saved && <span className="mute" role="status">{saved}</span>}
      </div>
      <p className="mute" style={{ margin: '8px 0 16px' }}>{core.CARS[b.chassis].name} · {E.name} · {litres.toFixed(2)} L{e.turbo ? ` · ${e.turbo.boost.toFixed(1)} bar turbo` : ''}{!id ? ' · not saved yet: save before you drive it' : ''}</p>
      <div style={{ display: 'grid', gap: 16, gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,460px),1fr))', alignItems: 'start' }}>
        <div className="card" style={{ display: 'grid', gap: 14 }}>
          <div role="tablist" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{TABS.map(([k, t]) => <button key={k} role="tab" aria-selected={tab === k} className={`btn ${tab === k ? 'red' : ''}`} style={{ minHeight: 34 }} onClick={() => setTab(k)}>{t}</button>)}</div>
          <AnimatePresence mode="wait"><motion.div key={tab} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }} style={{ display: 'grid', gap: 14 }}>
            {tab === 'chassis' && <ChassisTab core={core} b={b} set={set} />}
            {tab === 'engine' && <EngineTab core={core} b={b} e={e} E={E} set={set} litres={litres} pistonSpeed={pistonSpeed} />}
            {tab === 'ecu' && <EcuTab b={b} e={e} set={set} reset={resetEcu} dirty={dirtyEcu} />}
            {tab === 'drive' && <DriveTab core={core} b={b} e={e} set={set} />}
            {tab === 'susp' && <SuspTab b={b} set={set} />}
          </motion.div></AnimatePresence>
          {dirtyEcu && tab !== 'ecu' && <p className="note" style={{ margin: 0 }}>The engine changed. The ECU still has the old maps. <button className="btn" style={{ minHeight: 30 }} onClick={resetEcu}>Load a new base map</button> or tune the ECU tab by hand.</p>}
        </div>
        <Dyno core={core} build={b} version={ver} />
      </div>
    </div>
  );
}

const Num = ({ label, v, set, min, max, step, unit, hint }) => (
  <label>{label}{hint && <span style={{ fontSize: 12 }}>{hint}</span>}
    <span style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
      <input type="range" min={min} max={max} step={step} value={v ?? min} onChange={(e) => set(+e.target.value)} style={{ padding: 0, minHeight: 30, flex: 1 }} />
      <input type="number" min={min} max={max} step={step} value={v ?? ''} onChange={(e) => set(+e.target.value)} style={{ width: 96, minHeight: 36, padding: '4px 8px' }} /><span style={{ minWidth: 38 }}>{unit}</span>
    </span></label>);
const Sel = ({ label, v, set, opts }) => <label>{label}<select value={v} onChange={(e) => set(e.target.value)}>{opts.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>;

function ChassisTab({ core, b, set }) {
  const c = core.CARS[b.chassis];
  return <>
    <p className="mute" style={{ margin: 0 }}>Chassis: <b style={{ color: 'var(--ink)' }}>{c.name}</b>. {c.note}</p>
    <Sel label="Tyres" v={b.tune.tyre} set={(v) => set(['tune', 'tyre'], v)} opts={Object.entries(core.TYRES).map(([k, t]) => [k, `${t.label} (grip ×${t.mu})`])} />
    <Num label="Ballast" v={b.tune.ballast} set={(v) => set(['tune', 'ballast'], v)} min={-150} max={400} step={5} unit="kg" hint={`Mass ${(c.m + (+b.tune.ballast || 0)).toFixed(0)} kg. Negative ballast is a lightweight build.`} />
  </>;
}

function EngineTab({ core, b, e, E, set, litres, pistonSpeed }) {
  const g = b.engine, rot = E.type === 'rotary', dsl = !!E.diesel;
  const groups = {}; for (const [k, x] of Object.entries(core.LAB.ENGINES)) (groups[x.group || 'Other'] = groups[x.group || 'Other'] || []).push([k, x.name]);
  const pickBase = (k) => { const x = core.LAB.ENGINES[k]; set(['engine'], { base: k, bore: x.bore || null, stroke: x.stroke || null, rod: x.rod || null, cr: x.cr, cam: 'stock', fuel: x.diesel ? 'diesel' : 'gasoline', turbo: x.turbo ? 'stock' : 'none', boost: x.turbo ? x.turbo.boost : 0.8, redline: x.redline, cc: x.cc || null, muffler: (x.exhaust && x.exhaust.muf) || 'stock' }, true); };
  return <>
    <label>Base engine<select value={g.base} onChange={(ev) => pickBase(ev.target.value)}>{Object.entries(groups).map(([gr, a]) => <optgroup key={gr} label={gr}>{a.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</optgroup>)}</select></label>
    <p className="mute" style={{ margin: 0, fontSize: 14 }}>{E.note}</p>
    {!rot && <>
      <Num label="Bore" v={g.bore} set={(v) => set(['engine', 'bore'], v, true)} min={+(E.bore * 0.85).toFixed(1)} max={+(E.bore * 1.15).toFixed(1)} step={0.5} unit="mm" />
      <Num label="Stroke" v={g.stroke} set={(v) => set(['engine', 'stroke'], v, true)} min={+(E.stroke * 0.8).toFixed(1)} max={+(E.stroke * 1.25).toFixed(1)} step={0.5} unit="mm" hint={pistonSpeed ? `Mean piston speed at the limiter: ${pistonSpeed.toFixed(1)} m/s${pistonSpeed > 25 ? ' — above about 25 m/s, rods and bearings are at risk' : ''}` : null} />
      <Num label="Con-rod length" v={g.rod} set={(v) => set(['engine', 'rod'], v, true)} min={+(E.rod * 0.85).toFixed(0)} max={+(E.rod * 1.2).toFixed(0)} step={1} unit="mm" hint={`Rod ratio ${(e.rod / e.stroke).toFixed(2)} (longer = less side load on the piston)`} />
    </>}
    {rot && <Num label="Chamber volume per rotor" v={g.cc} set={(v) => set(['engine', 'cc'], v, true)} min={Math.round(E.cc * 0.7)} max={Math.round(E.cc * 1.5)} step={1} unit="cc" />}
    <Num label="Compression ratio" v={g.cr} set={(v) => set(['engine', 'cr'], v, true)} min={6} max={dsl ? 23 : 15.5} step={0.1} unit=": 1" hint="Higher gives more power per litre until knock. Turbo engines usually run lower." />
    {E.type === '4T' && !dsl && <Sel label="Camshafts" v={g.cam} set={(v) => set(['engine', 'cam'], v, true)} opts={Object.entries(core.LAB.CAMS).map(([k, c]) => [k, c.name])} />}
    {!dsl && <Sel label="Fuel" v={g.fuel} set={(v) => set(['engine', 'fuel'], v, true)} opts={Object.entries(core.LAB.FUELS).filter(([k]) => k !== 'diesel').map(([k, f]) => [k, `${f.name} (octane ${f.ON}, stoich ${f.AFR}:1)`])} />}
    {!dsl && <Sel label="Turbocharger" v={g.turbo} set={(v) => set(['engine', 'turbo'], v, true)} opts={[['none', 'None (naturally aspirated)'], ...(E.turbo ? [['stock', 'Stock turbo']] : []), ...Object.entries(core.TURBOS).filter(([k]) => k !== 'none').map(([k, t]) => [k, t.label])]} />}
    {!dsl && g.turbo !== 'none' && <Num label="Maximum boost" v={g.boost} set={(v) => set(['engine', 'boost'], v, true)} min={0.2} max={3} step={0.05} unit="bar" hint="The ECU boost table asks for up to this; the turbo also limits it at low rpm." />}
    <Num label="Rev limit" v={g.redline} set={(v) => set(['engine', 'redline'], v, true)} min={Math.round((E.idle || 800) * 3)} max={Math.round(E.redline * 1.3)} step={50} unit="rpm" />
    <Sel label="Exhaust" v={g.muffler} set={(v) => set(['engine', 'muffler'], v)} opts={core.MUFFLERS.map((m) => [m, m[0].toUpperCase() + m.slice(1)])} />
    <p className="mute" style={{ margin: 0 }}>Displacement {litres.toFixed(2)} L{!rot ? ` · bore ÷ stroke ${(e.bore / e.stroke).toFixed(2)}` : ''}</p>
  </>;
}

function heat(v, lo, hi) { const f = Math.max(0, Math.min(1, (v - lo) / Math.max(1e-6, hi - lo))); return `hsl(${220 - f * 220} 65% ${22 + f * 10}%)`; }
function Table({ title, rows, cols, tab, onCell, lo, hi, step, fmt }) {
  return <div style={{ overflowX: 'auto' }}>
    <div style={{ fontWeight: 600, margin: '4px 0' }}>{title}</div>
    <table style={{ fontSize: 13, minWidth: 420 }}><thead><tr><th>rpm \ load</th>{cols.map((c) => <th key={c}>{Math.round(c * 100)}%</th>)}</tr></thead>
      <tbody>{rows.map((r, i) => <tr key={r}><th>{r}</th>{cols.map((c, j) => { const v = tab[i][j]; return <td key={j} style={{ padding: 2, background: v == null ? 'transparent' : heat(v, lo, hi) }}>
        {v == null ? <span className="mute">—</span> : <input type="number" step={step} value={fmt(v)} onChange={(e) => onCell(i, j, +e.target.value)} aria-label={`${title} at ${r} rpm, ${Math.round(c * 100)}% load`} style={{ width: 58, minHeight: 30, padding: '2px 4px', background: 'transparent', border: 0, color: '#fff', textAlign: 'center' }} />}</td>; })}</tr>)}</tbody></table></div>;
}
function EcuTab({ b, e, set, reset, dirty }) {
  const u = b.ecu, cell = (name) => (i, j, v) => { const t = u[name].map((r) => r.slice()); t[i][j] = v; set(['ecu', name], t); };
  const hasSpark = u.spark.some((r) => r.some((v) => v != null));
  return <>
    <p className="mute" style={{ margin: 0 }}>Load is throttle opening. The engine model reads these tables at every point: lambda sets fuel (λ 1.00 is stoichiometric; below 1 is rich), advance sets when the spark fires. Run the dyno after each change.</p>
    {dirty && <p className="note" style={{ margin: 0 }}>The engine changed since this map was made.</p>}
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}><button className="btn" onClick={reset}>Load the base map</button>
      <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}><input type="checkbox" checked={u.knock !== false} onChange={(ev) => set(['ecu', 'knock'], ev.target.checked)} style={{ width: 18, minHeight: 18 }} />Knock control (retards the spark when it detects knock)</label></div>
    <Table title="Fuel: target lambda (λ)" rows={u.rpm} cols={u.load} tab={u.lambda} onCell={cell('lambda')} lo={0.72} hi={1.25} step={0.01} fmt={(v) => v.toFixed(2)} />
    {hasSpark && <Table title="Ignition advance (° before TDC)" rows={u.rpm} cols={u.load} tab={u.spark} onCell={cell('spark')} lo={0} hi={45} step={1} fmt={(v) => Math.round(v)} />}
    {e.turbo && <div><div style={{ fontWeight: 600, margin: '4px 0' }}>Boost target (bar gauge)</div><div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>{u.rpm.map((r, i) => <label key={r} style={{ width: 70, fontSize: 12 }}>{r}<input type="number" step={0.05} min={0} max={3} value={u.boost[i]} onChange={(ev) => { const t = u.boost.slice(); t[i] = +ev.target.value; set(['ecu', 'boost'], t); }} style={{ minHeight: 32, padding: '2px 6px' }} /></label>)}</div></div>}
  </>;
}

function DriveTab({ core, b, e, set }) {
  const d = b.drive, rt = core.CARS[b.chassis].rt * 0.97, kmh = (g) => (e.redline * 2 * Math.PI / 60) * rt / (g * d.final) * 3.6;
  return <>
    <Sel label="Driven wheels" v={d.layout} set={(v) => set(['drive', 'layout'], v)} opts={[['RWD', 'Rear-wheel drive'], ['FWD', 'Front-wheel drive'], ['AWD', 'All-wheel drive']]} />
    {d.layout === 'AWD' && <Num label="Front share of drive torque" v={d.split} set={(v) => set(['drive', 'split'], v)} min={0.1} max={0.9} step={0.05} unit="" />}
    <Sel label="Differential" v={d.diff} set={(v) => set(['drive', 'diff'], v)} opts={[['open', 'Open'], ['lsd', 'Limited-slip'], ['locked', 'Locked (spool)']]} />
    <Num label="Final drive ratio" v={d.final} set={(v) => set(['drive', 'final'], v)} min={1.5} max={8} step={0.01} unit=": 1" />
    <div><div style={{ fontWeight: 600, marginBottom: 6 }}>Gear ratios</div>
      <table style={{ fontSize: 14 }}><thead><tr><th>Gear</th><th>Ratio</th><th>Speed at the limiter</th></tr></thead><tbody>
        {d.gears.map((g, i) => <tr key={i}><td>{i + 1}</td><td><input type="number" step={0.01} min={0.4} max={6} value={g} onChange={(ev) => { const a = d.gears.slice(); a[i] = +ev.target.value; set(['drive', 'gears'], a); }} style={{ width: 90, minHeight: 32, padding: '2px 6px' }} /></td><td>{kmh(g).toFixed(0)} km/h</td></tr>)}
      </tbody></table>
      <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
        <button className="btn" disabled={d.gears.length >= 8} onClick={() => set(['drive', 'gears'], [...d.gears, +(d.gears[d.gears.length - 1] * 0.82).toFixed(2)])}>Add a gear</button>
        <button className="btn" disabled={d.gears.length <= 2} onClick={() => set(['drive', 'gears'], d.gears.slice(0, -1))}>Remove the top gear</button></div></div>
  </>;
}

function SuspTab({ b, set }) {
  const t = b.tune, ax = ['Front', 'Rear'];
  return <>
    <p className="mute" style={{ margin: 0 }}>These scale the chassis' own settings. A spring factor of 1.5 is 50% stiffer; ride frequency rises with its square root. Clicks: 0 is softest, 20 is firmest; 10 is the base valving.</p>
    {[0, 1].map((a) => <div key={a} style={{ display: 'grid', gap: 10 }}><div style={{ fontWeight: 600 }}>{ax[a]}</div>
      <Num label="Spring rate factor" v={t.spring[a]} set={(v) => { const s = t.spring.slice(); s[a] = v; set(['tune', 'spring'], s); }} min={0.5} max={2.5} step={0.05} unit="×" />
      <Num label="Anti-roll bar factor" v={t.arb[a]} set={(v) => { const s = t.arb.slice(); s[a] = v; set(['tune', 'arb'], s); }} min={0} max={2.5} step={0.05} unit="×" />
      <Num label="Compression clicks" v={t.comp[a]} set={(v) => { const s = t.comp.slice(); s[a] = v; set(['tune', 'comp'], s); }} min={0} max={20} step={1} unit="" />
      <Num label="Rebound clicks" v={t.reb[a]} set={(v) => { const s = t.reb.slice(); s[a] = v; set(['tune', 'reb'], s); }} min={0} max={20} step={1} unit="" /></div>)}
    <Num label="Brake bias (front share)" v={t.bias} set={(v) => set(['tune', 'bias'], v)} min={0.45} max={0.8} step={0.01} unit="" />
  </>;
}
