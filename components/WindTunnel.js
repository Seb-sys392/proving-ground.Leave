'use client';
// Wind tunnel: a GPU lattice-Boltzmann flow solver (lib/cfd) around the game's own models or an OBJ / STL / glTF file.
// Coefficients follow OpenFOAM's forceCoeffs conventions so a run can be checked against a case like the user's rocket drone.
import { useEffect, useRef, useState } from 'react';
import { loadCore } from './SimHost';
import { createDevice, Tunnel, webgpuAvailable } from '@/lib/cfd/lbm';
import { trianglesOf, trianglesFromFile, buildGrid } from '@/lib/cfd/voxel';
import { TunnelView, scaleOf } from '@/lib/cfd/view';

const RES = { low: [0.5e6, 'Low · 0.5 M cells'], med: [1.5e6, 'Medium · 1.5 M cells'], high: [4e6, 'High · 4 M cells'] };
const U_LB = 0.08, NU_AIR = 1.5e-5, RHO = 1.225;
const QTY = ['Speed / U∞', 'Pressure Cp', 'Vorticity'];
const D2R = Math.PI / 180;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a) => { const l = Math.hypot(...a) || 1; return a.map((x) => x / l); };
const vec = (s) => s.split(/[\s,()]+/).filter(Boolean).map(Number).slice(0, 3);
// the user's OpenFOAM rocket-drone case (system/forceCoeffs, 0/include/initialConditions) and its result at t = 800
const FOAM_DRONE = { flow: '1.75 0 -19.92', lift: '1 0 0', drag: '0 0 -1', pitch: '0 1 0', cofr: '0 0 0.09', aref: '0.005', lref: '0.236', units: 'm',
  ref: { Cd: 0.1744, Cl: -0.0013, Cm: -0.0030, src: 'OpenFOAM k-ω SST, snappyHexMesh, t = 800' } };

// reads the useful entries of a pasted forceCoeffs dictionary and initialConditions file
function parseFoam(txt) {
  const g = (k) => { const m = txt.match(new RegExp(k + '\\s+\\(?([^;)]*)\\)?\\s*;')); return m ? m[1].trim() : null; };
  const o = {}; const f = g('flowVelocity'); if (f) o.flow = f; const l = g('liftDir'); if (l) o.lift = l; const d = g('dragDir'); if (d) o.drag = d;
  const p = g('pitchAxis'); if (p) o.pitch = p; const c = g('CofR'); if (c) o.cofr = c; const a = g('Aref'); if (a) o.aref = a; const r = g('lRef'); if (r) o.lref = r;
  const u = g('magUInf'); if (u && !f) o.speed = u; return o;
}

export default function WindTunnel() {
  const host = useRef(null), S = useRef({});
  const [status, setStatus] = useState('Loading…');
  const [lists, setLists] = useState(null);
  const [sel, setSel] = useState('plane:f18');
  const [cfg, setCfg] = useState({ speed: 120, aoa: 4, yaw: 0, gear: false, res: 'med' });
  const [file, setFile] = useState(null);
  const [fcfg, setFcfg] = useState({ ...FOAM_DRONE, ref: null, flow: '20 0 0', lift: '0 1 0', drag: '1 0 0', pitch: '0 0 1', cofr: '0 0 0', aref: '', lref: '' });
  const [disp, setDisp] = useState({ slice: 0, pos: 0.5, q: 0, smoke: true, cp: false });   // slice 0 = off
  const [res, setRes] = useState(null);
  const [running, setRunning] = useState(false);
  const plot = useRef(null);
  const dispRef = useRef(disp); dispRef.current = disp;

  // three.js, the game core and the GPU, once
  useEffect(() => {
    let gone = false;
    (async () => {
      if (!webgpuAvailable()) { setStatus('This browser has no WebGPU, which the solver needs. Use a current Chrome or Edge (desktop), Firefox 141+ or Safari 26.'); return; }
      const [{ core, THREE }, OC, GL] = await Promise.all([loadCore(), import('three/examples/jsm/controls/OrbitControls.js'), import('three/examples/jsm/loaders/GLTFLoader.js')]);
      if (gone) return;
      S.current.core = core; S.current.THREE = THREE; S.current.GLTFLoader = GL.GLTFLoader;
      S.current.view = new TunnelView(THREE, OC.OrbitControls, host.current);
      try { S.current.dev = await createDevice(RES.high[0] * 19 * 4); } catch (e) { setStatus(e.message); return; }
      const grp = (o) => Object.entries(o).map(([k, v]) => [k, v.name || k, v.group]);
      setLists({ planes: grp(core.PLANES), cars: grp(core.CARS), bikes: grp(core.BIKES), gpu: S.current.dev.name, max: S.current.dev.maxBytes });
      setStatus('Ready');
    })().catch((e) => { console.error(e); setStatus('Could not start: ' + e.message); });
    return () => { gone = true; const s = S.current; s.stop = true; if (s.T) s.T.destroy(); if (s.view) s.view.destroy(); };
  }, []);

  // sensible default speed for each model
  useEffect(() => {
    const core = S.current.core; if (!core) return; const [kind, key] = sel.split(':');
    if (kind === 'plane') { const P = core.PLANES[key]; setCfg((c) => ({ ...c, speed: Math.round((P.vr || 40) * (P.jet ? 1.8 : 1.4)), aoa: 4, yaw: 0 })); }
    else if (kind === 'car' || kind === 'bike') setCfg((c) => ({ ...c, speed: 40, aoa: 0, yaw: 0 }));
  }, [sel, lists]);

  async function buildModel() {
    const { core, THREE } = S.current, [kind, key] = sel.split(':'), flat = { ...core.createTerrain(), height: () => 0, surface: () => 1, normal: () => [0, 1, 0] };
    const a = cfg.aoa * D2R, b = cfg.yaw * D2R;
    if (kind === 'plane') {
      const P = core.PLANES[key], k = core.createPlane(key, flat, [0, 0, 0], 0, false); k.gearPos = cfg.gear ? 1 : 0;
      const o = core.plane3D(k); o.update(k, 0); if (o.skinReady) await o.skinReady; o.update(k, 0);
      o.root.position.set(0, 0, 0); o.root.quaternion.identity(); o.root.updateMatrixWorld(true);
      const flow = [-Math.cos(a) * Math.cos(b), Math.sin(a) * Math.cos(b), -Math.sin(b)];
      const AR = P.b * P.b / P.S, CL = Math.max(-1.6, Math.min(1.6, (P.CL0 || 0) + P.CLa * Math.min(a, P.amax || 0.3)));
      return { obj: o.root, tris: trianglesOf(THREE, o.root, o.root), flow, up: [0, 1, 0], drag: norm(flow), lift: null, pitch: [0, 0, 1], cofr: [0, 0, 0], aref: P.S, lref: P.c, ground: false,
        refName: 'wing area ' + P.S + ' m², chord ' + P.c + ' m', game: { Cl: CL, Cd: P.CD0 + 0.02 * (cfg.gear ? 1 : 0) + CL * CL / (Math.PI * AR * P.e), what: 'Game flight model at this angle' } };
    }
    if (kind === 'car' || kind === 'bike') {
      let o, cda = null;
      if (kind === 'car') { if (!core.DRIVE[key]) core.DRIVE[key] = { ...core.DRIVE.gt3 }; const v = core.createVehicle(key, flat, [0, 0, 0], 0, {}); core.placeVehicle(v, [0, 0, 0], 0);
        for (let i = 0; i < 200; i++) core.vehicleStep(v, 1 / 400); o = core.makeCar3D(core.CARS[key], v, {}); o.update && o.update(v, 0); cda = core.CARS[key].cda || 0.7; }
      else { const k = core.createBike(key, flat, [0, 0, 0], 0); o = core.bike3D(k); o.update(k, 0); }
      o.root.position.set(0, 0, 0); o.root.quaternion.identity(); o.root.updateMatrixWorld(true);
      const flow = [-Math.cos(b), 0, -Math.sin(b)];
      return { obj: o.root, tris: trianglesOf(THREE, o.root, o.root), flow, up: [0, 1, 0], drag: norm(flow), lift: [0, 1, 0], pitch: [0, 0, 1], cofr: [0, 0, 0], aref: null, lref: null, ground: true,
        refName: 'frontal area', game: cda != null ? { cda, what: 'Game drag area CdA' } : null };
    }
    // a file: the user's frame and reference values, as in OpenFOAM's forceCoeffs
    if (!file) throw new Error('Choose an OBJ, STL or glTF file first.');
    const sc = { m: 1, mm: 0.001, cm: 0.01, in: 0.0254 }[fcfg.units] || 1; let tris, obj = null;
    if (/\.(glb|gltf)$/i.test(file.name)) {
      const gl = await new Promise((ok, no) => new S.current.GLTFLoader().parse(file.buf, '', ok, no)); obj = gl.scene; obj.scale.setScalar(sc); obj.updateMatrixWorld(true);
      tris = trianglesOf(THREE, obj, null); const g2 = new THREE.Group(); g2.add(obj); obj = g2;
      // trianglesOf with no frame uses the object's own frame: scale them here
      for (let i = 0; i < tris.length; i++) tris[i] *= sc;
    } else tris = trianglesFromFile(file.name, file.buf, sc);
    const fl = vec(fcfg.flow); if (fl.length < 3 || !Math.hypot(...fl)) throw new Error('Flow velocity needs three numbers.');
    const lift = norm(vec(fcfg.lift)), drag = norm(vec(fcfg.drag)), aref = +fcfg.aref || null, lref = +fcfg.lref || null;
    return { obj, tris, flow: fl, up: lift, drag, lift, pitch: norm(vec(fcfg.pitch)), cofr: vec(fcfg.cofr).map((x) => x || 0), aref, lref, ground: false, speed: Math.hypot(...fl),
      refName: aref ? 'Aref ' + aref + ' m², lRef ' + (lref || '–') + ' m' : 'frontal area', game: fcfg.ref ? { ...fcfg.ref, what: fcfg.ref.src } : null };
  }

  async function start() {
    const s = S.current; if (!s.dev) return;
    s.stop = true; await new Promise((r) => setTimeout(r, 60)); if (s.T) { s.T.destroy(); s.T = null; }
    setRunning(false); setRes(null); setStatus('Building the model…');
    try {
      const m = await buildModel(); if (!m.tris.length) throw new Error('The model has no triangles.');
      setStatus(`Voxelising ${(m.tris.length / 9).toLocaleString()} triangles…`); await new Promise((r) => setTimeout(r, 20));
      const over = +new URLSearchParams(window.location.search).get('cells');   // ?cells=N sets the grid size directly (testing)
      const cells = Math.min(over || RES[cfg.res][0], s.dev.maxBytes / (19 * 4));
      const g = buildGrid({ tris: m.tris, flow: m.flow, up: m.up, cells, ground: m.ground });
      if (!g.solid) throw new Error('No solid cells: the model is smaller than one cell.');
      const lift = m.lift || g.ey, speed = m.speed || cfg.speed;
      const Lm = g.ext[0], Re = speed * (m.lref || Lm) / NU_AIR, Lc = g.lengthCells;
      const nu = U_LB * Lc / (speed * Lm / NU_AIR);
      const lat = (p) => g.toLat(p), cor = lat(m.cofr);
      // smoke rake around the model, a little wider than it
      const yl = (g.lo[1] - g.org[1]) / g.dx, yh = (g.hi[1] - g.org[1]) / g.dx, zl = (g.lo[2] - g.org[2]) / g.dx, zh = (g.hi[2] - g.org[2]) / g.dx, py = (yh - yl) * 0.2, pz = (zh - zl) * 0.15;
      const verts = new Float32Array(m.tris.length / 3 * 4); for (let i = 0; i < m.tris.length / 3; i++) { const q = lat([m.tris[3 * i], m.tris[3 * i + 1], m.tris[3 * i + 2]]); verts.set([q[0], q[1], q[2], 0], 4 * i); }
      const T = new Tunnel(s.dev, { nx: g.nx, ny: g.ny, nz: g.nz, flags: g.flags, u: U_LB, nu, cs: 0.16, ground: m.ground, cor, verts, particles: 6000,
        seed: [Math.max(0.5, yl - py), Math.min(g.ny - 0.5, yh + py)], seedZ: [Math.max(0.5, zl - pz), Math.min(g.nz - 0.5, zh + pz)] });
      s.T = T; s.g = g;
      s.view.setModel(m.obj, m.tris, g); s.view.showPaint(!dispRef.current.cp);
      const aref = m.aref || g.frontalArea, lref = m.lref || Lm;
      s.run = { m, g, speed, Re, aref, lref, lift, hist: [], t0: performance.now(), n: 4, frames: 0, steps0: 0 };
      setRes({ grid: `${g.nx} × ${g.ny} × ${g.nz} = ${(g.N / 1e6).toFixed(2)} M cells`, dx: g.dx, Lc, Re, aref, lref, refName: m.refName, frontal: g.frontalArea, game: m.game, kind: sel.split(':')[0] });
      s.stop = false; setRunning(true); setStatus('Running'); loop();
    } catch (e) { console.error(e); setStatus(e.message); }
  }

  function coef(F, M) {
    const { g, aref, lref, lift, m } = S.current.run, q = 0.5 * U_LB * U_LB, A = aref / (g.dx * g.dx), l = lref / g.dx;
    const Fm = g.vecToModel(F), Mm = g.vecToModel(M);
    return { Cd: dot(Fm, m.drag) / (q * A), Cl: dot(Fm, lift) / (q * A), Cm: dot(Mm, m.pitch) / (q * A * l) };
  }

  async function loop() {
    const s = S.current, T = s.T, r = s.run;
    while (!s.stop && s.T === T) {
      const t0 = performance.now();
      T.steps(r.n);
      const f = await T.force(); if (s.stop || s.T !== T) break;
      const dt = performance.now() - t0; r.n = Math.max(1, Math.min(400, Math.round(r.n * Math.min(2, Math.max(0.5, 28 / Math.max(1, dt))))));
      if (f) { const c = coef(f.F, f.M), ft = T.t * U_LB / T.nx; r.hist.push([ft, c.Cd, c.Cl, c.Cm, T.t]); if (r.hist.length > 4000) r.hist.splice(0, r.hist.length - 4000); }
      r.frames++;
      const d = dispRef.current;
      const p = await T.particles(r.n); if (p && d.smoke) s.view.setParticles(p);
      if (d.slice && r.frames % 3 === 0) { const ax = d.slice - 1, n = [T.nz, T.ny, T.nx][ax], k = Math.max(0, Math.min(n - 1, Math.round(d.pos * (n - 1)))); const v = await T.slice(ax, k, d.q); if (v) s.view.setSlice(ax, k, v, d.q); }
      if (!d.slice) s.view.setSlice(0, 0, null);
      if (d.cp && r.frames % 15 === 0) { const cp = await T.surface(); if (cp) s.view.setSurface(cp); }
      if (r.frames % 6 === 0) report(dt);
      await new Promise((ok) => requestAnimationFrame(ok));
    }
  }

  function report(dt) {
    const s = S.current, r = s.run, T = s.T; if (!r || !T) return;
    const h = r.hist, last = h[h.length - 1]; if (!last) return; const ft = last[0];
    const win = h.filter((x) => x[0] > Math.max(ft - 1, ft * 0.5)), avg = (i) => win.reduce((a, x) => a + x[i], 0) / Math.max(1, win.length);
    const steps = T.t, el = (performance.now() - r.t0) / 1000;
    const out = { ft, Cd: avg(1), Cl: avg(2), Cm: avg(3), live: { Cd: last[1], Cl: last[2], Cm: last[3] }, settled: ft > 2,
      mlups: T.N * (steps - r.steps0) / el / 1e6, time: steps * s.g.dx * U_LB / r.speed, steps };
    const qA = 0.5 * RHO * r.speed * r.speed * r.aref; out.D = out.Cd * qA; out.L = out.Cl * qA;
    setRes((o) => (o ? { ...o, ...out } : o));
    drawPlot(h);
  }

  function drawPlot(h) {
    const c = plot.current; if (!c || h.length < 2) return; const x = c.getContext('2d'), W = (c.width = c.clientWidth * 2), H = (c.height = c.clientHeight * 2);
    x.fillStyle = '#16191c'; x.fillRect(0, 0, W, H); const t1 = h[h.length - 1][0], vals = h.filter((p) => p[0] > t1 * 0.25).flatMap((p) => [p[1], p[2]]);
    let lo = Math.min(...vals), hi = Math.max(...vals); if (hi - lo < 0.05) { lo -= 0.05; hi += 0.05; } const pad = (hi - lo) * 0.1; lo -= pad; hi += pad;
    const X = (t) => 50 + (t / t1) * (W - 70), Y = (v) => H - 30 - ((v - lo) / (hi - lo)) * (H - 50);
    x.strokeStyle = '#2c3237'; x.lineWidth = 1; x.font = '20px Inter,sans-serif'; x.fillStyle = '#9aa4ad';
    for (let i = 0; i <= 4; i++) { const v = lo + ((hi - lo) * i) / 4; x.beginPath(); x.moveTo(50, Y(v)); x.lineTo(W - 20, Y(v)); x.stroke(); x.fillText(v.toFixed(2), 2, Y(v) + 6); }
    x.fillText('flow-throughs → ' + t1.toFixed(1), W - 260, H - 6);
    for (const [i, col] of [[1, '#e8251a'], [2, '#2f7fd8']]) { x.strokeStyle = col; x.lineWidth = 3; x.beginPath(); h.forEach((p, j) => (j ? x.lineTo(X(p[0]), Y(p[i])) : x.moveTo(X(p[0]), Y(p[i])))); x.stroke(); }
    x.fillStyle = '#e8251a'; x.fillText('Cd', 60, 26); x.fillStyle = '#2f7fd8'; x.fillText('Cl', 110, 26);
  }

  function stopRun() { S.current.stop = true; setRunning(false); setStatus('Paused'); }
  function resume() { const s = S.current; if (!s.T) return; s.stop = false; setRunning(true); setStatus('Running'); s.run.t0 = performance.now(); s.run.steps0 = s.T.t; loop(); }
  function exportDat() {
    const r = S.current.run; if (!r) return; const T = S.current.T;
    const head = `# Force coefficients (Proving Ground wind tunnel, lattice Boltzmann LES)\n# liftDir     : (${r.lift.map((v) => v.toFixed(6)).join(' ')})\n# dragDir     : (${r.m.drag.map((v) => v.toFixed(6)).join(' ')})\n# pitchAxis   : (${r.m.pitch.join(' ')})\n# magUInf     : ${r.speed}\n# lRef        : ${r.lref}\n# Aref        : ${r.aref}\n# CofR        : (${r.m.cofr.join(' ')})\n# Time        \tCm            \tCd            \tCl            \tCl(f)         \tCl(r)\n`;
    const k = S.current.g.dx * U_LB / r.speed;
    const body = r.hist.map((p) => [p[4] * k, p[3], p[1], p[2], p[2] / 2 + p[3], p[2] / 2 - p[3]].map((v, i) => (i ? v.toExponential(6) : v.toPrecision(6))).join('\t')).join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([head + body + '\n'], { type: 'text/plain' })); a.download = 'forceCoeffs.dat'; a.click();
  }

  useEffect(() => { const v = S.current.view; if (v) { v.showPaint(!disp.cp); v.showSmoke(disp.smoke); } }, [disp.cp, disp.smoke]);

  const [kind] = sel.split(':'); const fx = (v, n = 3) => (v == null || !isFinite(v) ? '–' : v.toFixed(n));
  const ready = !!lists && status !== 'Loading…';
  return (
    <div className="tunnel">
      <style>{`
        .tunnel{display:grid;grid-template-columns:320px 1fr;height:calc(100dvh - 59px)}
        .tunnel aside{overflow:auto;padding:16px;border-right:1px solid var(--line);display:grid;gap:12px;align-content:start;background:var(--bg)}
        .tunnel .stage{position:relative;min-height:300px}
        .tunnel .hud{position:absolute;right:12px;top:12px;width:min(360px,46%);display:grid;gap:10px}
        .tunnel .hud .card{padding:12px 14px;background:rgba(22,25,28,.92)}
        .tunnel .row{display:grid;grid-template-columns:1fr 1fr;gap:8px}
        .tunnel .row3{display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px}
        .tunnel h2{font-size:18px;margin:0}
        .tunnel .big{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}
        .tunnel .big div{display:grid}.tunnel .big b{font:700 22px var(--display)}.tunnel .big span{font-size:12px;color:var(--mute)}
        .tunnel small{color:var(--mute);font-size:12px;line-height:1.4}
        .tunnel .chk{display:flex;gap:8px;align-items:center;font-size:14px;color:var(--ink)}.tunnel .chk input{width:auto;min-height:0}
        .tunnel textarea{width:100%;min-height:70px;background:var(--panel2);color:var(--ink);border:1px solid var(--line);border-radius:10px;font:12px ui-monospace,monospace;padding:8px}
        .tunnel .scale{height:10px;border-radius:5px;background:linear-gradient(90deg,#122e8c,#268cf2,#ebf2f7,#fa9e2e,#bf1414)}
        @media (max-width:820px){.tunnel{grid-template-columns:1fr;height:auto}.tunnel .stage{height:70vh}.tunnel .hud{position:static;width:auto;padding:10px}}
      `}</style>
      <aside>
        <div><h2>Wind tunnel</h2><small>GPU lattice-Boltzmann flow solver (LES) running in your browser{lists ? ' on ' + lists.gpu : ''}.</small></div>
        <label>Model
          <select value={sel} onChange={(e) => setSel(e.target.value)} disabled={!ready}>
            {lists && <>
              <optgroup label="Aircraft">{lists.planes.map(([k, n]) => <option key={k} value={'plane:' + k}>{n}</option>)}</optgroup>
              {[...new Set(lists.cars.map((c) => c[2]))].map((gname) => <optgroup key={gname} label={gname || 'Cars'}>{lists.cars.filter((c) => c[2] === gname).map(([k, n]) => <option key={k} value={'car:' + k}>{n}</option>)}</optgroup>)}
              <optgroup label="Motorcycles (with rider)">{lists.bikes.map(([k, n]) => <option key={k} value={'bike:' + k}>{n}</option>)}</optgroup>
              <optgroup label="Your own"><option value="file:file">OBJ / STL / glTF file…</option></optgroup>
            </>}
          </select>
        </label>
        {kind === 'file' ? <>
          <label>Geometry file<input type="file" accept=".obj,.stl,.glb,.gltf" onChange={async (e) => { const f = e.target.files[0]; if (f) setFile({ name: f.name, buf: await f.arrayBuffer() }); }} /></label>
          <button className="btn" onClick={() => setFcfg({ ...FOAM_DRONE })}>Use my OpenFOAM rocketDrone settings</button>
          <div className="row"><label>Units<select value={fcfg.units} onChange={(e) => setFcfg({ ...fcfg, units: e.target.value })}><option value="m">metres</option><option value="mm">millimetres</option><option value="cm">centimetres</option><option value="in">inches</option></select></label>
            <label>flowVelocity (m/s)<input value={fcfg.flow} onChange={(e) => setFcfg({ ...fcfg, flow: e.target.value, ref: null })} /></label></div>
          <div className="row"><label>liftDir<input value={fcfg.lift} onChange={(e) => setFcfg({ ...fcfg, lift: e.target.value })} /></label><label>dragDir<input value={fcfg.drag} onChange={(e) => setFcfg({ ...fcfg, drag: e.target.value })} /></label></div>
          <div className="row"><label>pitchAxis<input value={fcfg.pitch} onChange={(e) => setFcfg({ ...fcfg, pitch: e.target.value })} /></label><label>CofR (m)<input value={fcfg.cofr} onChange={(e) => setFcfg({ ...fcfg, cofr: e.target.value })} /></label></div>
          <div className="row"><label>Aref (m²)<input value={fcfg.aref} placeholder="frontal" onChange={(e) => setFcfg({ ...fcfg, aref: e.target.value })} /></label><label>lRef (m)<input value={fcfg.lref} placeholder="length" onChange={(e) => setFcfg({ ...fcfg, lref: e.target.value })} /></label></div>
          <label>Or paste forceCoeffs / initialConditions<textarea placeholder="liftDir (1 0 0); dragDir (0 0 -1); Aref 0.005; flowVelocity (1.75 0 -19.92); …" onChange={(e) => setFcfg((c) => ({ ...c, ...parseFoam(e.target.value) }))} /></label>
        </> : <>
          <div className="row3">
            <label>Speed (m/s)<input type="number" value={cfg.speed} onChange={(e) => setCfg({ ...cfg, speed: +e.target.value })} /></label>
            {kind === 'plane' && <label>AoA (°)<input type="number" step="0.5" value={cfg.aoa} onChange={(e) => setCfg({ ...cfg, aoa: +e.target.value })} /></label>}
            <label>Yaw (°)<input type="number" step="1" value={cfg.yaw} onChange={(e) => setCfg({ ...cfg, yaw: +e.target.value })} /></label>
          </div>
          {kind === 'plane' && <label className="chk"><input type="checkbox" checked={cfg.gear} onChange={(e) => setCfg({ ...cfg, gear: e.target.checked })} />Landing gear down</label>}
          {kind !== 'plane' && <small>Road vehicles run over a moving belt (a rolling road), like a real automotive tunnel.</small>}
        </>}
        <label>Resolution<select value={cfg.res} onChange={(e) => setCfg({ ...cfg, res: e.target.value })}>
          {Object.entries(RES).map(([k, [n, t]]) => <option key={k} value={k} disabled={lists && n * 19 * 4 > lists.max}>{t}</option>)}</select></label>
        <div className="row"><button className="btn red" onClick={start} disabled={!ready}>Run</button>
          {running ? <button className="btn" onClick={stopRun}>Pause</button> : <button className="btn" onClick={resume} disabled={!S.current.T}>Resume</button>}</div>
        <small>{status}</small>
        <hr style={{ border: 0, borderTop: '1px solid var(--line)', width: '100%' }} />
        <label>Slice<select value={disp.slice} onChange={(e) => setDisp({ ...disp, slice: +e.target.value })}><option value={0}>Off</option><option value={1}>Side (vertical, along the flow)</option><option value={2}>Top (horizontal)</option><option value={3}>Across the flow</option></select></label>
        {disp.slice > 0 && <><label>Position<input type="range" min="0" max="1" step="0.01" value={disp.pos} onChange={(e) => setDisp({ ...disp, pos: +e.target.value })} /></label>
          <label>Shows<select value={disp.q} onChange={(e) => setDisp({ ...disp, q: +e.target.value })}>{QTY.map((t, i) => <option key={t} value={i}>{t}</option>)}</select></label>
          <div><div className="scale" /><small style={{ display: 'flex', justifyContent: 'space-between' }}><span>{scaleOf(disp.q)[0]}</span><span>{scaleOf(disp.q)[1]}</span></small></div></>}
        <label className="chk"><input type="checkbox" checked={disp.smoke} onChange={(e) => setDisp({ ...disp, smoke: e.target.checked })} />Smoke streaks</label>
        <label className="chk"><input type="checkbox" checked={disp.cp} onChange={(e) => setDisp({ ...disp, cp: e.target.checked })} />Colour the surface by pressure (Cp −1.5 … +1)</label>
        <small>How it works: the model is cut into cubic cells; each cell holds 19 particle populations that stream and collide on the GPU (D3Q19 lattice Boltzmann, Smagorinsky large-eddy model). Forces come from the momentum the flow gives the surface. Unlike your OpenFOAM runs, the grid is uniform and much coarser than a snappyHexMesh mesh and does not resolve the boundary layer, so skin friction is under-predicted: read the results as indicative.</small>
      </aside>
      <div className="stage">
        <div ref={host} style={{ position: 'absolute', inset: 0 }} />
        {res && <div className="hud">
          <div className="card">
            <div className="big"><div><b>{fx(res.Cd)}</b><span>Cd{res.settled ? ' (mean)' : ' (settling)'}</span></div><div><b>{fx(res.Cl)}</b><span>Cl</span></div><div><b>{fx(res.Cm)}</b><span>Cm</span></div></div>
            <small>Drag {res.D != null ? (res.D >= 1000 ? (res.D / 1000).toFixed(2) + ' kN' : res.D.toFixed(1) + ' N') : '–'} · lift {res.L != null ? (Math.abs(res.L) >= 1000 ? (res.L / 1000).toFixed(2) + ' kN' : res.L.toFixed(1) + ' N') : '–'} at sea level
              {res.kind !== 'plane' && res.Cd != null ? ` · CdA ${(res.Cd * res.aref).toFixed(3)} m²` : ''}<br />
              Reference: {res.refName === 'frontal area' ? `frontal area ${res.frontal.toFixed(3)} m²` : res.refName}</small>
            {res.game && <small style={{ display: 'block', marginTop: 6, color: 'var(--ink)' }}>{res.game.what}: {res.game.cda != null ? `CdA ${res.game.cda} m²` : `Cd ${fx(res.game.Cd)} · Cl ${fx(res.game.Cl)}${res.game.Cm != null ? ' · Cm ' + fx(res.game.Cm, 4) : ''}`}</small>}
          </div>
          <div className="card" style={{ padding: 8 }}><canvas ref={plot} style={{ width: '100%', height: 130, display: 'block' }} /></div>
          <div className="card"><small>{res.grid} · cell {res.dx >= 0.1 ? (res.dx * 100).toFixed(1) + ' cm' : (res.dx * 1000).toFixed(1) + ' mm'} · {res.Lc.toFixed(0)} cells along the model<br />
            Re {res.Re.toExponential(2)} · {res.ft != null ? res.ft.toFixed(2) : 0} flow-throughs · {res.time != null ? res.time.toFixed(3) : 0} s of flow · {res.mlups != null ? res.mlups.toFixed(0) : '–'} M cell updates/s</small>
            <div style={{ marginTop: 8 }}><button className="btn" style={{ minHeight: 34 }} onClick={exportDat}>Download forceCoeffs.dat</button></div></div>
        </div>}
        {!res && <div style={{ position: 'absolute', left: 16, bottom: 16, maxWidth: 420 }} className="card"><small>Choose a model and press Run. The flow comes from the front; drag the view to orbit it.</small></div>}
      </div>
    </div>
  );
}
