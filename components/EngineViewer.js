'use client';
import { useEffect, useRef, useState } from 'react';
import { loadCore } from './SimHost';

/** A single engine from the engine lab, turning at `rpm` (slowed by `slow` so the parts can be followed). Drag to turn it. */
export default function EngineViewer({ engine = 'gt3', rpm = 900, slow = 12, height = 320, label = true, rpmRef = null }) {
  const host = useRef(null), [err, setErr] = useState(null), [paused, setPaused] = useState(false), pausedRef = useRef(false);
  pausedRef.current = paused;
  useEffect(() => {
    let gone = false, raf = 0, cleanup = () => {};
    loadCore().then(({ core, THREE }) => {
      if (gone || !host.current) return;
      const el = host.current, ren = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      ren.setPixelRatio(Math.min(2, devicePixelRatio || 1)); ren.outputColorSpace = THREE.LinearSRGBColorSpace; if ('useLegacyLights' in ren) ren.useLegacyLights = true;
      el.appendChild(ren.domElement); ren.domElement.style.cssText = 'width:100%;height:100%;display:block;touch-action:none;cursor:grab';
      const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(35, 1, 0.01, 50);
      scene.add(new THREE.HemisphereLight(0xdfefff, 0x3a3530, 0.9)); const sun = new THREE.DirectionalLight(0xffffff, 0.9); sun.position.set(2, 4, 3); scene.add(sun);
      const E = core.makeEngine3D(engine); if (!E) throw new Error('no model for ' + engine);
      scene.add(E.group);
      const size = Math.max(E.len, E.ht, E.wid); let th = 0.7, ph = 0.35, d = size * 2.3, drag = null;
      const cv = ren.domElement;
      cv.addEventListener('pointerdown', (e) => { drag = [e.clientX, e.clientY]; cv.setPointerCapture(e.pointerId); });
      cv.addEventListener('pointermove', (e) => { if (!drag) return; th += (e.clientX - drag[0]) * 0.01; ph = Math.max(-1.2, Math.min(1.4, ph + (e.clientY - drag[1]) * 0.008)); drag = [e.clientX, e.clientY]; });
      cv.addEventListener('pointerup', () => { drag = null; });
      let last = performance.now();
      const tick = (now) => {
        const dt = Math.min(0.05, (now - last) / 1000); last = now;
        if (!pausedRef.current) E.step(((rpmRef ? rpmRef.current : rpm) * Math.PI / 30) * dt / slow);
        if (!drag) th += dt * 0.15;
        const w = el.clientWidth, h = el.clientHeight; if (cv.width !== Math.round(w * ren.getPixelRatio())) { ren.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
        cam.position.set(Math.cos(ph) * Math.cos(th) * d, Math.sin(ph) * d, Math.cos(ph) * Math.sin(th) * d); cam.lookAt(0, 0, 0);
        ren.render(scene, cam); raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
      cleanup = () => { cancelAnimationFrame(raf); ren.dispose(); cv.remove(); };
    }).catch((e) => setErr(e.message));
    return () => { gone = true; cleanup(); };
  }, [engine, rpm, slow]);
  return (
    <figure style={{ margin: '0 0 1em' }}>
      <div ref={host} style={{ height, borderRadius: 14, background: 'radial-gradient(circle at 50% 40%,#2a3036,#111417)', overflow: 'hidden', border: '1px solid var(--line)' }}>
        {err && <p className="mute" style={{ padding: 16 }}>3D view unavailable: {err}</p>}
      </div>
      {label && <figcaption className="mute" style={{ fontSize: 13, marginTop: 6, display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        <span>Shown at 1/{slow} speed. Gas colour: orange power, grey exhaust, blue intake, amber compression. Drag to turn.</span>
        <button type="button" className="btn" style={{ minHeight: 32, padding: '0 10px' }} onClick={() => setPaused((p) => !p)}>{paused ? 'Play' : 'Pause'}</button>
      </figcaption>}
    </figure>
  );
}
