import Link from 'next/link';
import Hero from '@/components/Hero';

export default function Home() {
  const tiles = [
    ['/drive', 'Drive', 'Open world on real physics: circuit, gravel stage, skid pad and desert whoops. GT3, VY Berlina, Trophy Truck.'],
    ['/race', 'Race', 'Time trials against your best ghost and the leaderboard, or live races with friends in a room.'],
    ['/garage', 'Garage', 'Build a car: rebuild the engine, write its fuel and ignition maps, set gearing and suspension, then run it on the dyno.'],
    ['/learn', 'Learn', 'Engines, suspension and dampers, tyres and vehicle dynamics, and the engineering maths behind them. Quizzes save your progress.'],
    ['/lab', 'Suspension lab', 'Every linkage and bypass shock on a test rig: 25 vehicles, valve clicks you can hear.'],
  ];
  return (
    <>
      <Hero />
      <section className="section"><div className="wrap grid">
        {tiles.map(([h, t, d]) => (
          <Link key={h} href={h} className="card" style={{ textDecoration: 'none' }}>
            <h3>{t} →</h3><p className="mute" style={{ margin: 0 }}>{d}</p>
          </Link>))}
      </div></section>
    </>
  );
}
