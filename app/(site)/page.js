import Link from 'next/link';
import Hero from '@/components/Hero';

const FACTS = [['3 + your builds', 'cars and trucks'], ['6', 'motorcycles'], ['7', 'aircraft, piston to Mach 2'], ['16 km', 'generated world'], ['13', 'challenges with medals'], ['31', 'engines in the engine lab']];

export default function Home() {
  const tiles = [
    ['/play', 'Play', 'Drive, ride or fly in an open world: a 2 km test area with a circuit and off-road stages, then towns, roads, wind farms and an air force base, generated from a seed.'],
    ['/challenges', 'Challenges', 'Quarter mile, truck and motocross jumps, gravel and enduro stages, longest wheelie, runway top speed, three landings, low-level gates, time to 10,000 m and a Mach 2 dash. Bronze, silver and gold for each.'],
    ['/garage', 'Garage', 'Build a car: rebuild the engine, write its fuel and ignition maps, set gearing and suspension, then run it on the dyno.'],
    ['/race', 'Race', 'Time trials against your best ghost and the leaderboard, or live races with friends in a room.'],
    ['/learn', 'Learn', 'Engines, suspension and dampers, tyres and dynamics, structures, motorcycles and flight. Lessons link into the simulator; quizzes save your progress.'],
    ['/lab', 'Labs', 'The suspension lab puts every linkage and bypass shock on a test rig; the engine lab runs 31 engines, from a two-stroke to a Merlin and a CFM56.'],
    ['/tunnel', 'Wind tunnel', 'A GPU lattice-Boltzmann flow solver in your browser: smoke, pressure and drag around every aircraft, car and bike in the game, or your own OBJ / STL model, with OpenFOAM-style force coefficients.'],
  ];
  return (
    <>
      <Hero />
      <section className="section" style={{ paddingTop: 28, paddingBottom: 0 }}><div className="wrap facts">
        {FACTS.map(([n, t]) => <div key={t}><b>{n}</b><span>{t}</span></div>)}
      </div></section>
      <section className="section"><div className="wrap grid">
        {tiles.map(([h, t, d]) => (
          <Link key={h} href={h} className="card" style={{ textDecoration: 'none' }}>
            <h3>{t} →</h3><p className="mute" style={{ margin: 0 }}>{d}</p>
          </Link>))}
      </div></section>
    </>
  );
}
