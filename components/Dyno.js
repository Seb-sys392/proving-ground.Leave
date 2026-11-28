'use client';
import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import EngineViewer from './EngineViewer';

const CH = {
  lam: ['Lambda (λ)', (p) => p.lam, '#2f7fd8', (v) => v.toFixed(2)],
  spark: ['Ignition advance (° BTDC)', (p) => p.spark, '#e8a317', (v) => v.toFixed(0)],
  retard: ['Knock retard (°)', (p) => p.retard, '#e8251a', (v) => v.toFixed(0)],
  egt: ['Exhaust gas temperature (°C)', (p) => p.egt - 273, '#f2701d', (v) => v.toFixed(0)],
  boost: ['Manifold pressure (bar gauge)', (p) => p.boost, '#2fb35a', (v) => v.toFixed(2)],
  ve: ['Volumetric efficiency', (p) => p.ve, '#9aa4ad', (v) => v.toFixed(2)],
};

/** Chassis-free engine dyno: a full-throttle sweep from the ECU tables, played back as an inertia run with sound. */
export default function Dyno({ core, build, version }) {
  const [live, setLive] = useState(900), [run, setRun] = useState(null), [prev, setPrev] = useState(null), [shown, setShown] = useState(0), [busy, setBusy] = useState(false), [ch, setCh] = useState('lam'), [sound, setSound] = useState(true);
  const rpmRef = useRef(900), audio = useRef(null), anim = useRef(0);
  const [geoKey, setGeoKey] = useState(0);
  useEffect(() => { core.previewEngine(build); setGeoKey((k) => k + 1); }, [version]); // eslint-disable-line
  useEffect(() => () => { cancelAnimationFrame(anim.current); audio.current && audio.current.ctx.close().catch(() => {}); }, []);

  async function startAudio() {
    if (audio.current) { await audio.current.ctx.resume(); return audio.current; }
    const Ctx = window.AudioContext || window.webkitAudioContext; if (!Ctx) return null;
    const ctx = new Ctx(); await ctx.resume();
    const src = 'const E=(' + core.engSynth.toString() + ');class P extends AudioWorkletProcessor{constructor(){super();this.s=E(sampleRate);this.port.onmessage=e=>this.s.msg(e.data);}process(i,o){const L=o[0][0],R=o[0][1]||null;this.s.proc(L,R,L.length);return true;}}registerProcessor("dyno-synth",P);';
    await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([src], { type: 'application/javascript' })));
    const node = new AudioWorkletNode(ctx, 'dyno-synth', { numberOfInputs: 0, outputChannelCount: [2] }); node.connect(ctx.destination);
    audio.current = { ctx, post: (m) => node.port.postMessage(m) }; return audio.current;
  }

  async function go() {
    setBusy(true); cancelAnimationFrame(anim.current);
    await new Promise((r) => setTimeout(r, 20));
    const pts = core.dynoSweep(build); if (run) setPrev(run); setRun(pts); setShown(0);
    let au = null; if (sound) { try { au = await startAudio(); } catch { au = null; } }
    const cfg = core.buildSoundCfg(build);
    if (au) au.post({ type: 'ecfg', ...cfg, listen: 'chase', vol: 0.55 });
    // inertia dyno: the roller's inertia sets the sweep rate, dω/dt = T / I
    const maxT = Math.max(...pts.map((p) => p.tq)), I = Math.max(0.6, maxT / 120), r0 = pts[0].rpm, r1 = pts[pts.length - 1].rpm;
    let rpm = r0, last = performance.now(), hold = 0.6;
    const tqAt = (r) => { const i = Math.max(0, Math.min(pts.length - 2, Math.floor((r - r0) / (pts[1].rpm - r0)))), f = (r - pts[i].rpm) / (pts[i + 1].rpm - pts[i].rpm); return pts[i].tq + (pts[i + 1].tq - pts[i].tq) * Math.max(0, Math.min(1, f)); };
    const step = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (hold > 0) { hold -= dt; rpm = r0; } else rpm = Math.min(r1, rpm + (Math.max(5, tqAt(rpm)) / I) * dt * 30 / Math.PI);
      rpmRef.current = rpm; setShown(rpm); setLive(rpm);
      if (au) au.post({ type: 'eng', rpm, blow: 0.25 + 0.6 * Math.max(0, tqAt(rpm)) / maxT, thr: 1, cut: 0, listen: 'chase' });
      if (rpm < r1) anim.current = requestAnimationFrame(step);
      else { const t0 = performance.now(), down = (n) => { const k = Math.min(1, (n - t0) / 1500); rpmRef.current = r1 - (r1 - cfg.idle) * k; setLive(rpmRef.current);
          if (au) au.post({ type: 'eng', rpm: rpmRef.current, blow: 0.05, thr: 0, cut: 0, listen: 'chase' }); if (k < 1) anim.current = requestAnimationFrame(down); else setBusy(false); };
        anim.current = requestAnimationFrame(down); }
    };
    anim.current = requestAnimationFrame(step);
  }

  const vis = run ? run.filter((p) => p.rpm <= shown + 1) : [];
  const pk = (a, f) => a && a.length ? a.reduce((m, p) => (f(p) > f(m) ? p : m)) : null;
  const pT = pk(vis.length ? vis : null, (p) => p.tq), pP = pk(vis.length ? vis : null, (p) => p.kw);
  const done = run && shown >= run[run.length - 1].rpm - 1;
  return (
    <div className="card" style={{ display: 'grid', gap: 12 }}>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <h3 style={{ margin: 0, flex: 1 }}>Dyno</h3>
        <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 14 }}><input type="checkbox" checked={sound} onChange={(e) => setSound(e.target.checked)} style={{ width: 18, minHeight: 18 }} />Sound</label>
        <button className="btn red" onClick={go} disabled={busy}>{busy ? 'Running…' : run ? 'Run again' : 'Run the dyno'}</button>
      </div>
      <EngineViewer key={geoKey} engine="preview" rpmRef={rpmRef} slow={14} height={200} label={false} />
      <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', fontVariantNumeric: 'tabular-nums' }}>
        <span><span className="mute">Engine speed </span><b>{Math.round(live)} rpm</b></span>
        {pP && <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }}><span className="mute">Peak power </span><b>{pP.kw.toFixed(0)} kW</b> ({(pP.kw * 1.341).toFixed(0)} hp) at {pP.rpm}</motion.span>}
        {pT && <span><span className="mute">Peak torque </span><b>{pT.tq.toFixed(0)} N·m</b> at {pT.rpm}</span>}
        {done && prev && <span className="mute">Last run: {pk(prev, (p) => p.kw).kw.toFixed(0)} kW / {pk(prev, (p) => p.tq).tq.toFixed(0)} N·m</span>}
      </div>
      <Chart run={vis} prev={prev} full={run} />
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{Object.entries(CH).map(([k, v]) => <button key={k} className={`btn ${k === ch ? 'red' : ''}`} style={{ minHeight: 30, padding: '0 10px', fontSize: 13 }} onClick={() => setCh(k)}>{v[0].split(' (')[0]}</button>)}</div>
      <Channel run={vis} full={run} prev={prev} ch={CH[ch]} />
      {done && run.some((p) => p.retard > 0) && <p className="note" style={{ margin: 0 }}>Knock: the ECU pulled up to {Math.max(...run.map((p) => p.retard))}° of advance. Take advance out of those cells, run richer, add octane (E85 or methanol) or lower the compression.</p>}
      {done && run.some((p) => p.egt - 273 > 980) && <p className="note" style={{ margin: 0 }}>Exhaust gas above 980 °C: that is hard on turbines and valves. A richer mixture (lower λ) cools it.</p>}
    </div>
  );
}

function Chart({ run, prev, full }) {
  const W = 640, H = 260, L = 50, R = 50, T = 10, B = 30;
  const r0 = full ? full[0].rpm : 1000, r1 = full ? full[full.length - 1].rpm : 7000;
  const maxT = Math.max(100, ...(full || []).map((p) => p.tq), ...(prev || []).map((p) => p.tq)) * 1.1, maxP = Math.max(50, ...(full || []).map((p) => p.kw), ...(prev || []).map((p) => p.kw)) * 1.1;
  const X = (r) => L + ((r - r0) / Math.max(1, r1 - r0)) * (W - L - R), YT = (v) => H - B - (v / maxT) * (H - B - T), YP = (v) => H - B - (v / maxP) * (H - B - T);
  const line = (a, f, Y) => a.map((p) => `${X(p.rpm)},${Y(f(p))}`).join(' ');
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', background: 'var(--panel2)', borderRadius: 10 }} role="img" aria-label="Torque and power against engine speed">
      {[0, 0.25, 0.5, 0.75, 1].map((f) => <g key={f}><line x1={L} x2={W - R} y1={T + (H - B - T) * f} y2={T + (H - B - T) * f} stroke="#2c3237" />
        <text x={L - 6} y={T + (H - B - T) * f + 4} fill="#e8251a" fontSize="11" textAnchor="end">{Math.round(maxT * (1 - f))}</text>
        <text x={W - R + 6} y={T + (H - B - T) * f + 4} fill="#2f7fd8" fontSize="11">{Math.round(maxP * (1 - f))}</text></g>)}
      {full && [0, 0.25, 0.5, 0.75, 1].map((f) => <text key={'x' + f} x={L + (W - L - R) * f} y={H - 10} fill="#9aa4ad" fontSize="11" textAnchor="middle">{Math.round(r0 + (r1 - r0) * f)}</text>)}
      <text x={L} y={H - 0} fill="#e8251a" fontSize="11">N·m</text><text x={W - R} y={H - 0} fill="#2f7fd8" fontSize="11">kW</text>
      {prev && <><polyline fill="none" stroke="#e8251a" strokeOpacity=".3" strokeDasharray="4 4" strokeWidth="2" points={line(prev, (p) => p.tq, YT)} />
        <polyline fill="none" stroke="#2f7fd8" strokeOpacity=".3" strokeDasharray="4 4" strokeWidth="2" points={line(prev, (p) => p.kw, YP)} /></>}
      {run.length > 1 && <><polyline fill="none" stroke="#e8251a" strokeWidth="2.5" points={line(run, (p) => p.tq, YT)} /><polyline fill="none" stroke="#2f7fd8" strokeWidth="2.5" points={line(run, (p) => p.kw, YP)} /></>}
      {!full && <text x={W / 2} y={H / 2} fill="#9aa4ad" fontSize="14" textAnchor="middle">Run the dyno to see torque and power</text>}
    </svg>
  );
}

function Channel({ run, full, prev, ch }) {
  if (!full) return null;
  const [name, f, col, fmt] = ch, W = 640, H = 130, L = 50, R = 12, T = 8, B = 22, r0 = full[0].rpm, r1 = full[full.length - 1].rpm;
  const vals = [...full, ...(prev || [])].map(f).filter((v) => isFinite(v)), lo = Math.min(...vals), hi = Math.max(...vals), pad = (hi - lo) * 0.1 || 1;
  const X = (r) => L + ((r - r0) / Math.max(1, r1 - r0)) * (W - L - R), Y = (v) => H - B - ((v - lo + pad) / (hi - lo + 2 * pad)) * (H - B - T);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', background: 'var(--panel2)', borderRadius: 10 }} role="img" aria-label={name}>
      <text x={L} y={14} fill="#9aa4ad" fontSize="12">{name}</text>
      <text x={L - 6} y={Y(hi) + 4} fill="#9aa4ad" fontSize="11" textAnchor="end">{fmt(hi)}</text><text x={L - 6} y={Y(lo) + 4} fill="#9aa4ad" fontSize="11" textAnchor="end">{fmt(lo)}</text>
      {prev && <polyline fill="none" stroke={col} strokeOpacity=".3" strokeDasharray="4 4" strokeWidth="2" points={prev.map((p) => `${X(p.rpm)},${Y(f(p))}`).join(' ')} />}
      {run.length > 1 && <polyline fill="none" stroke={col} strokeWidth="2.5" points={run.map((p) => `${X(p.rpm)},${Y(f(p))}`).join(' ')} />}
    </svg>
  );
}
