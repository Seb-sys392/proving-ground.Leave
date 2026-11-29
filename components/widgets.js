'use client';
import { useMemo, useState } from 'react';

// small SVG plot: series = [{pts:[[x,y]…], col}], axes in data units
function Plot({ series, xr, yr, xl, yl, marks = [] }) {
  const Wd = 640, Ht = 300, L = 56, B = 40, T = 12, R = 12, X = (x) => L + ((x - xr[0]) / (xr[1] - xr[0])) * (Wd - L - R), Y = (y) => Ht - B - ((y - yr[0]) / (yr[1] - yr[0])) * (Ht - B - T);
  const ticks = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
  return (
    <svg viewBox={`0 0 ${Wd} ${Ht}`} style={{ width: '100%', height: 'auto', background: 'var(--panel)', border: '1px solid var(--line)', borderRadius: 12 }} role="img" aria-label={`${yl} against ${xl}`}>
      {ticks(xr[0], xr[1], 6).map((t) => <g key={'x' + t}><line x1={X(t)} x2={X(t)} y1={T} y2={Ht - B} stroke="#2c3237" /><text x={X(t)} y={Ht - B + 16} fill="#9aa4ad" fontSize="11" textAnchor="middle">{+t.toFixed(2)}</text></g>)}
      {ticks(yr[0], yr[1], 5).map((t) => <g key={'y' + t}><line x1={L} x2={Wd - R} y1={Y(t)} y2={Y(t)} stroke="#2c3237" /><text x={L - 6} y={Y(t) + 4} fill="#9aa4ad" fontSize="11" textAnchor="end">{+t.toFixed(1)}</text></g>)}
      <text x={(L + Wd - R) / 2} y={Ht - 6} fill="#9aa4ad" fontSize="12" textAnchor="middle">{xl}</text>
      <text x={14} y={(T + Ht - B) / 2} fill="#9aa4ad" fontSize="12" textAnchor="middle" transform={`rotate(-90 14 ${(T + Ht - B) / 2})`}>{yl}</text>
      {series.map((s, i) => <polyline key={i} fill="none" stroke={s.col} strokeWidth="2.5" points={s.pts.map(([x, y]) => `${X(x)},${Y(y)}`).join(' ')} />)}
      {marks.map((m, i) => <g key={i}><circle cx={X(m[0])} cy={Y(m[1])} r="5" fill={m[2] || '#fff'} />{m[3] && <text x={X(m[0]) + 8} y={Y(m[1]) - 8} fill="#eef1f3" fontSize="12">{m[3]}</text>}</g>)}
    </svg>
  );
}
const Slider = ({ label, v, set, min, max, step, unit }) => (
  <label style={{ display: 'grid', gap: 2 }}><span style={{ display: 'flex', justifyContent: 'space-between' }}><span>{label}</span><b style={{ color: 'var(--ink)' }}>{v}{unit}</b></span>
    <input type="range" min={min} max={max} step={step} value={v} onChange={(e) => set(+e.target.value)} style={{ padding: 0, minHeight: 32 }} /></label>);
const Box = ({ children }) => <div className="card" style={{ margin: '0 0 1em', display: 'grid', gap: 12 }}>{children}</div>;

/** Side force against slip angle for two loads, with load sensitivity: μ falls as Fz rises. */
export function MagicFormula() {
  const [fz, setFz] = useState(4000), [mu0, setMu] = useState(1.1);
  const curve = (Fz) => { const mu = mu0 * (1 - 0.08 * (Fz - 4000) / 4000), D = mu * Fz, C = 1.3, BCD = 18 * 4000 * Math.pow(Fz / 4000, 0.8), B = BCD / (C * D), E = -0.6;
    return Array.from({ length: 121 }, (_, i) => { const a = (i / 120) * 15 * Math.PI / 180, x = B * a; return [i / 8, (D * Math.sin(C * Math.atan(x - E * (x - Math.atan(x))))) / 1000]; }); };
  const a = curve(fz), b = curve(fz * 1.5), pk = a.reduce((m, p) => (p[1] > m[1] ? p : m));
  return <Box><Plot series={[{ pts: a, col: '#e8251a' }, { pts: b, col: '#2f7fd8' }]} xr={[0, 15]} yr={[0, Math.ceil(Math.max(...b.map((p) => p[1])) + 0.5)]} xl="slip angle α (°)" yl="side force Fy (kN)" marks={[[pk[0], pk[1], '#e8251a', `peak ${pk[1].toFixed(2)} kN at ${pk[0].toFixed(1)}°`]]} />
    <span className="mute" style={{ fontSize: 14 }}>Red: load {fz} N. Blue: 1.5 × that load. The blue peak is less than 1.5 × the red peak: that is load sensitivity.</span>
    <Slider label="Vertical load Fz" v={fz} set={setFz} min={1000} max={8000} step={100} unit=" N" /><Slider label="Friction μ at 4 kN" v={mu0} set={setMu} min={0.5} max={1.6} step={0.05} unit="" /></Box>;
}

/** Damper force against shaft speed: bleed (∝ v²) up to the shim knee, then the shim stack (∝ v). */
export function DamperCurve() {
  const [clicks, setClicks] = useState(10), [knee, setKnee] = useState(0.15);
  const pts = useMemo(() => { const kb = 9000 * Math.pow(2, (clicks - 10) / 6), Fk = kb * knee * knee, ks = (2 * Fk / knee) * 0.35;
    return Array.from({ length: 101 }, (_, i) => { const v = i / 100 * 1.0; return [v, (v < knee ? kb * v * v : Fk + ks * (v - knee)) / 1000]; }); }, [clicks, knee]);
  return <Box><Plot series={[{ pts, col: '#e8a317' }]} xr={[0, 1]} yr={[0, Math.ceil(pts[100][1] + 0.5)]} xl="shaft speed (m/s)" yl="damping force (kN)" marks={[[knee, pts[Math.round(knee * 100)][1], '#fff', 'shims start to open']]} />
    <Slider label="Bleed clicker (more clicks = smaller bleed)" v={clicks} set={setClicks} min={0} max={20} step={1} unit="" /><Slider label="Shim knee speed" v={knee} set={setKnee} min={0.05} max={0.4} step={0.01} unit=" m/s" /></Box>;
}

/** Lateral load transfer on one axle pair: ΔFz = m × ay × h ÷ track. */
export function LoadTransfer() {
  const [m, setM] = useState(1500), [g, setG] = useState(1.0), [h, setH] = useState(0.5), [t, setT] = useState(1.55);
  const dF = m * g * 9.81 * h / t, st = m * 9.81 / 2, out = st + dF, inn = Math.max(0, st - dF);
  return <Box>
    <div className="eq">ΔFz = {m} × {(g * 9.81).toFixed(2)} × {h} ÷ {t} = {Math.round(dF)} N{'\n'}outside wheels {Math.round(out)} N · inside wheels {Math.round(inn)} N{inn === 0 ? '  → inside wheels lift: the car rolls over or slides first' : ''}</div>
    <div style={{ display: 'flex', height: 26, borderRadius: 6, overflow: 'hidden' }}><div style={{ width: `${(inn / (2 * st)) * 100}%`, background: '#2f7fd8' }} /><div style={{ flex: 1, background: '#e8251a' }} /></div>
    <span className="mute" style={{ fontSize: 13 }}>Blue: inside share. Red: outside share.</span>
    <Slider label="Mass" v={m} set={setM} min={300} max={3500} step={50} unit=" kg" /><Slider label="Lateral acceleration" v={g} set={setG} min={0} max={1.6} step={0.05} unit=" g" />
    <Slider label="CG height" v={h} set={setH} min={0.25} max={1.2} step={0.01} unit=" m" /><Slider label="Track" v={t} set={setT} min={1.2} max={2.2} step={0.01} unit=" m" /></Box>;
}

/** Cantilever tube: bending stress at the root and the safety factor against yield. */
export function BeamStress() {
  const [F, setF] = useState(3000), [L, setL] = useState(300), [D, setD] = useState(25), [wall, setWall] = useState(1.6), [Sy, setSy] = useState(435);
  const d = Math.max(0, D - 2 * wall), I = (Math.PI / 64) * (D ** 4 - d ** 4), M = F * L, s = M * (D / 2) / I, sf = Sy / s, kg = (Math.PI / 4) * (D * D - d * d) * L * 7.85e-6;
  return <Box>
    <div className="eq">M = F × L = {F} × {L} = {M.toLocaleString()} N·mm{'\n'}I = π/64 × ({D}⁴ − {d.toFixed(1)}⁴) = {Math.round(I).toLocaleString()} mm⁴{'\n'}σ = M × (D/2) ÷ I = {s.toFixed(0)} MPa{'\n'}SF = {Sy} ÷ {s.toFixed(0)} = {sf.toFixed(2)}   (steel tube mass {kg.toFixed(2)} kg)</div>
    <p style={{ margin: 0, fontWeight: 700, color: sf < 1 ? 'var(--red)' : sf < 1.5 ? 'var(--amber)' : 'var(--green)' }}>{sf < 1 ? 'Yields: the tube bends permanently.' : sf < 1.5 ? 'Low margin for a suspension part.' : 'Acceptable static margin; check fatigue next.'}</p>
    <Slider label="Tip load F" v={F} set={setF} min={200} max={12000} step={100} unit=" N" /><Slider label="Length L" v={L} set={setL} min={50} max={800} step={10} unit=" mm" />
    <Slider label="Outer diameter D" v={D} set={setD} min={10} max={60} step={0.5} unit=" mm" /><Slider label="Wall thickness" v={wall} set={setWall} min={0.7} max={6} step={0.1} unit=" mm" />
    <Slider label="Yield strength" v={Sy} set={setSy} min={200} max={900} step={5} unit=" MPa" /></Box>;
}

/** Lift coefficient against angle of attack with a stall, and the lift at a chosen speed and wing area. */
export function LiftCurve() {
  const [aoa, setA] = useState(8), [v, setV] = useState(60), [S, setS] = useState(22.5), [m, setM] = useState(2700);
  const CLa = 4.6, CL0 = 0.12, as = 15.5, cl = (a) => { const r = a * Math.PI / 180, lin = CL0 + CLa * r, mx = CL0 + CLa * as * Math.PI / 180; if (a <= as) return lin; const t = Math.min(1, (a - as) / 4.6); return (1 - t) * mx + t * 1.05 * Math.sin(2 * r); };
  const pts = Array.from({ length: 121 }, (_, i) => { const a = -4 + i * 0.25; return [a, cl(a)]; });
  const CL = cl(aoa), L = 0.5 * 1.225 * v * v * S * CL, W = m * 9.81, n = L / W, vs = Math.sqrt(2 * W / (1.225 * S * cl(as)));
  return <Box><Plot series={[{ pts, col: '#2f7fd8' }]} xr={[-4, 26]} yr={[-0.2, 1.6]} xl="angle of attack α (°)" yl="lift coefficient CL" marks={[[aoa, CL, aoa > as ? '#e8251a' : '#fff', aoa > as ? 'stalled' : `CL ${CL.toFixed(2)}`], [as, cl(as), '#e8a317', 'CL max']]} />
    <span className="mute" style={{ fontSize: 14 }}>Lift L = ½ρV²·S·CL = <b style={{ color: 'var(--ink)' }}>{(L / 1000).toFixed(1)} kN</b>. Weight {(W / 1000).toFixed(1)} kN, so the load factor is <b style={{ color: n > 1 ? 'var(--amber)' : 'var(--ink)' }}>{n.toFixed(2)} g</b>. Stall speed in level flight: <b style={{ color: 'var(--ink)' }}>{vs.toFixed(0)} m/s ({(vs / 0.5144).toFixed(0)} kn)</b>.</span>
    <Slider label="Angle of attack" v={aoa} set={setA} min={-4} max={26} step={0.5} unit="°" /><Slider label="Airspeed" v={v} set={setV} min={20} max={160} step={1} unit=" m/s" />
    <Slider label="Wing area" v={S} set={setS} min={1} max={125} step={0.5} unit=" m²" /><Slider label="Mass" v={m} set={setM} min={10} max={65000} step={10} unit=" kg" /></Box>;
}

/** Motorcycle lean angle in a steady turn, and the wheelie balance angle. */
export function LeanAngle() {
  const [v, setV] = useState(80), [r, setR] = useState(60), [mu, setMu] = useState(1.2), [b, setB] = useState(0.69), [h, setH] = useState(0.66), [rw, setRw] = useState(0.31);
  const vm = v / 3.6, a = vm * vm / r, phi = Math.atan(a / 9.81) * 57.3, lim = Math.atan(mu) * 57.3, vmax = Math.sqrt(mu * 9.81 * r) * 3.6, bal = Math.atan2(b, h - rw) * 57.3;
  const pts = Array.from({ length: 61 }, (_, i) => { const s = 10 + i * 4, q = (s / 3.6) ** 2 / r; return [s, Math.atan(q / 9.81) * 57.3]; });
  return <Box><Plot series={[{ pts, col: '#e8a317' }, { pts: [[10, lim], [250, lim]], col: '#e8251a' }]} xr={[10, 250]} yr={[0, 80]} xl="speed (km/h)" yl="lean angle (°)" marks={[[v, Math.min(80, phi), phi > lim ? '#e8251a' : '#fff', phi > lim ? 'low-side' : `${phi.toFixed(0)}°`]]} />
    <span className="mute" style={{ fontSize: 14 }}>tan φ = v² ÷ (g·r). At {v} km/h on a {r} m radius the bike leans <b style={{ color: 'var(--ink)' }}>{phi.toFixed(1)}°</b> (lateral {(a / 9.81).toFixed(2)} g). The red line is the grip limit atan μ = {lim.toFixed(0)}°: the fastest this corner can be taken is <b style={{ color: 'var(--ink)' }}>{vmax.toFixed(0)} km/h</b>. Wheelie balance point: atan(b ÷ (h − r)) = <b style={{ color: 'var(--ink)' }}>{bal.toFixed(0)}°</b>.</span>
    <Slider label="Speed" v={v} set={setV} min={10} max={250} step={1} unit=" km/h" /><Slider label="Corner radius" v={r} set={setR} min={10} max={300} step={1} unit=" m" /><Slider label="Tyre friction μ" v={mu} set={setMu} min={0.3} max={1.6} step={0.05} unit="" />
    <Slider label="CG to rear axle b" v={b} set={setB} min={0.5} max={0.9} step={0.01} unit=" m" /><Slider label="CG height h" v={h} set={setH} min={0.45} max={0.85} step={0.01} unit=" m" /><Slider label="Rear tyre radius" v={rw} set={setRw} min={0.25} max={0.36} step={0.005} unit=" m" /></Box>;
}
