import Link from 'next/link';

export const metadata = { title: 'Play' };

const MODES = [
  { href: '/drive', title: 'Drive', tag: '3 cars + your builds', text: 'Porsche 911 GT3, Holden VY Berlina wagon and a Trophy Truck on a circuit, a gravel stage, a skid pad and desert whoops, jumps and rocks — then out into the generated world.',
    keys: 'W/S throttle and brake · A/D steer · Space handbrake · C camera' },
  { href: '/ride', title: 'Ride', tag: '6 motorcycles', text: 'Superbikes, a naked bike, a cruiser and two motocross bikes. The rider countersteers for you; wheelies and stoppies turn about the axles.',
    keys: 'W throttle · S front brake · A/D lean · E/Q gears' },
  { href: '/fly', title: 'Fly', tag: '7 aircraft', text: 'Spitfire, a radial trainer, an RC jet, a Mach 2 interceptor, two modern fighters with fly-by-wire and thrust vectoring, and an airliner.',
    keys: 'Shift/Ctrl throttle · W/S pitch · A/D roll · Q/E rudder · G gear · X reheat · T vectoring' },
  { href: '/challenges', title: 'Challenges', tag: '13 objectives · medals', text: 'Quarter mile, desert jumps by truck and by motocross bike, a gravel stage by car and by enduro bike, longest wheelie, runway top speed, three landings (one in a 20 kn crosswind), low-level gates, time to 10,000 m and a Mach 2 dash. Bronze, silver and gold for each, and a leaderboard.', keys: 'R restarts a challenge' },
  { href: '/race', title: 'Race', tag: 'Time trial · live', text: 'Chase your best-lap ghost or race friends in real time in a room with a six-letter code.', keys: 'Laps count when you stay on the asphalt and kerbs' },
  { href: '/garage', title: 'Garage', tag: 'Build · tune · dyno', text: 'Rebuild an engine, write its fuel and ignition maps, set the gearing and suspension, run it on the dyno, then drive it.', keys: 'Builds save to your account' },
];

export default function Play() {
  return (
    <div className="wrap section">
      <h1>Play</h1>
      <p className="mute">Every mode runs on the same engine, tyre, suspension and flight models. Outside the 2 km test area the world is generated from a seed: towns, roads, wind farms and an air force base. Press M in game for the map and N for a new world.</p>
      <div className="grid" style={{ marginTop: 20 }}>
        {MODES.map((m) => (
          <Link key={m.href} href={m.href} className="card" style={{ textDecoration: 'none', display: 'grid', gap: 8, alignContent: 'start' }}>
            <span className="tag">{m.tag}</span><h3 style={{ margin: 0 }}>{m.title} →</h3>
            <p className="mute" style={{ margin: 0, fontSize: 15 }}>{m.text}</p>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--mute)', fontFamily: 'ui-monospace,monospace' }}>{m.keys}</p>
          </Link>))}
      </div>
      <h2 style={{ marginTop: 40 }}>In every mode</h2>
      <div className="grid">
        <div className="card"><h3>Keys</h3><p className="mute" style={{ margin: 0 }}>H shows the controls for the vehicle you are in. P pauses. R recovers. V changes vehicle. C changes camera. A gamepad works in every mode.</p></div>
        <div className="card"><h3>The world</h3><p className="mute" style={{ margin: 0 }}>16 km across. Farmland, desert and mountains; cities, towns, villages, outposts, farms, factories, wind farms, radio masts and an air force base. Car frames and airframes are soft bodies that dent and buckle in a crash. Buildings are solid, traffic drives the roads (on the left), tyres leave marks and the runways carry real markings and PAPI lights.</p></div>
        <div className="card"><h3>Sound</h3><p className="mute" style={{ margin: 0 }}>Engines are synthesised from their firing order and exhaust; jets from their spool speed and flow. Jet warnings are loud by default — K turns them down.</p></div>
      </div>
    </div>
  );
}
