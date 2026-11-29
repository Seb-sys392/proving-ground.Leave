import { MODULES } from '@/lib/learn/modules';
import { CHALLENGES } from '@/lib/game/challenges';

const BASE = 'https://proving-ground-eight-wheat.vercel.app';

export default function sitemap() {
  const fixed = ['', '/play', '/drive', '/ride', '/fly', '/challenges', '/garage', '/race', '/leaderboard', '/learn', '/lab', '/engine', '/tunnel'];
  const learn = MODULES.flatMap(m => [`/learn/${m.id}`, ...m.lessons.map(l => `/learn/${m.id}/${l.id}`)]);
  const ch = CHALLENGES.map(c => `/challenge/${c.id}`);
  return [...fixed, ...learn, ...ch].map(p => ({ url: BASE + p, changeFrequency: 'weekly', priority: p === '' ? 1 : 0.6 }));
}
