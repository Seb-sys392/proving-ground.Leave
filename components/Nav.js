'use client';
import { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useUser } from '@/lib/useUser';

const LINKS = [['/play', 'Play'], ['/challenges', 'Challenges'], ['/garage', 'Garage'], ['/race', 'Race'], ['/leaderboard', 'Leaderboard'], ['/learn', 'Learn'], ['/lab', 'Suspension lab'], ['/engine', 'Engine lab'], ['/tunnel', 'Wind tunnel']];
const PLAY = ['/play', '/drive', '/ride', '/fly'];

export default function Nav() {
  const path = usePathname(), { user, profile } = useUser(), [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  const cur = (h) => (h === '/play' ? PLAY.some((p) => path.startsWith(p)) : path.startsWith(h));
  return (
    <nav className="nav" aria-label="Main">
      <div className="wrap">
        <Link href="/" className="brand"><i />Proving Ground</Link>
        <button className="menu-btn" aria-expanded={open} aria-controls="navlinks" onClick={() => setOpen(!open)}>{open ? 'Close' : 'Menu'}</button>
        <div id="navlinks" className={`links${open ? ' open' : ''}`}>
          {LINKS.map(([h, t]) => <Link key={h} href={h} className="l" aria-current={cur(h) ? 'page' : undefined}>{t}</Link>)}
          {user ? <Link href="/account" className="btn" style={{ minHeight: 36 }}>{profile?.display_name || 'Account'}</Link>
                : <Link href="/login" className="btn red" style={{ minHeight: 36 }}>Sign in</Link>}
        </div>
      </div>
    </nav>
  );
}
