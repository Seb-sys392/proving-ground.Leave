'use client';
import World from './World';
import { loadBuild } from '@/lib/game/builds';

// Free drive, optionally in a garage build (?build=id): the build's engine maps are made before the world starts.
export const prepareBuild = (buildId) => async (core) => {
  if (!buildId) return {};
  const b = await loadBuild(buildId); if (!b) return {};
  const st = document.querySelector('#start p'); if (st) st.textContent = `Building the engine maps for “${b.name}”…`;
  const key = await core.registerBuild(b.data, (f) => { if (st) st.textContent = `Building the engine maps for “${b.name}”… ${Math.round(f * 100)}%`; });
  if (st) st.textContent = `${b.name}: ready.`;
  return { car: key, note: `Garage build on the ${core.CARS[b.data.chassis].name} chassis.` };
};
export default function Drive({ buildId }) { return <World opts={{ mode: 'free' }} prepare={prepareBuild(buildId)} title={buildId ? 'Free drive · garage build' : 'Free drive'} />; }
