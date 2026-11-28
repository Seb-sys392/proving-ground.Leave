'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useUser } from '@/lib/useUser';

const LINKS = [['/learn', 'Learn'], ['/drive', 'Drive'], ['/ride', 'Ride'], ['/fly', 'Fly'], ['/garage', 'Garage'], ['/race', 'Race'], ['/leaderboard', 'Leaderboard'], ['/lab', 'Suspension lab'], ['/engine', 'Engine lab']];

export default function Nav() {
  const path = usePathname(), { user, profile } = useUser();
  return (
    <nav className="nav" aria-label="Main">
      <div className="wrap">
        <Link href="/" className="brand"><i />Proving Ground</Link>
        {LINKS.map(([h, t]) => <Link key={h} href={h} className="l" aria-current={path.startsWith(h) ? 'page' : undefined}>{t}</Link>)}
        {user ? <Link href="/account" className="btn" style={{ minHeight: 36 }}>{profile?.display_name || 'Account'}</Link>
              : <Link href="/login" className="btn red" style={{ minHeight: 36 }}>Sign in</Link>}
      </div>
    </nav>
  );
}
