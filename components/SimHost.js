'use client';
import { useEffect, useMemo, useRef } from 'react';

let corePromise = null;
// three.js and the simulation core load once per tab, only on pages that need them
export function loadCore() {
  // the glTF loader comes along for the closed engine models (modelled in Blender, in /public/models/engines)
  if (!corePromise) corePromise = Promise.all([import('three'), import('@/lib/sim/core'), import('three/examples/jsm/loaders/GLTFLoader.js')])
    .then(([THREE, m, G]) => ({ core: m.buildSimCore({ ...THREE, GLTFLoader: G.GLTFLoader }), THREE }));
  return corePromise;
}

/** Renders a simulation page's markup, then starts its controller. `kind` is 'world' or 'lab'. */
export default function SimHost({ kind, css, html, opts, hooks, onReady, prepare, children }) {
  const hooksRef = useRef(hooks); hooksRef.current = hooks;
  const readyRef = useRef(onReady); readyRef.current = onReady;
  useEffect(() => {
    let api = null, gone = false;
    const proxy = new Proxy({}, { get: (_, k) => (...a) => hooksRef.current && hooksRef.current[k] && hooksRef.current[k](...a), has: (_, k) => !!(hooksRef.current && hooksRef.current[k]) });
    loadCore().then(async ({ core, THREE }) => {
      if (gone) return;
      // optional async step before the controller starts (a garage build registers its engine maps here)
      let o = opts || {};
      if (prepare) { const extra = await prepare(core); if (gone) return; o = { ...o, ...(extra || {}) }; }
      api = kind === 'world' ? core.startWorld(o, proxy) : core.startLab(o, proxy);
      readyRef.current && readyRef.current(api, core, THREE);
    }).catch((e) => { console.error(e); const st = document.getElementById('start'); if (st) { const p = st.querySelector('p'); if (p) p.textContent = 'The simulation could not start: ' + e.message; } });
    return () => { gone = true; if (api) api.stop(); };
    // the controller is started once per mount; parents remount with a key to restart it
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // stable objects: React re-applies innerHTML when the object changes, which would wipe the controller's DOM state
  const cssObj = useMemo(() => ({ __html: css }), [css]), htmlObj = useMemo(() => ({ __html: html }), [html]);
  return (
    <>
      <style dangerouslySetInnerHTML={cssObj} />
      <div className={`sim-${kind}`} dangerouslySetInnerHTML={htmlObj} />
      {children}
    </>
  );
}
