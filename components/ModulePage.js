'use client';
import Link from 'next/link';
import { moduleById } from '@/lib/learn/modules';
import { useProgress } from '@/lib/useProgress';

export default function ModulePage({ id }) {
  const m = moduleById(id), { done } = useProgress();
  return (
    <div className="wrap section" style={{ maxWidth: 820 }}>
      <Link href="/learn" className="mute">← All modules</Link>
      <h1 style={{ marginTop: 12 }}>{m.title}</h1>
      <p className="mute">{m.blurb}</p>
      <ol style={{ padding: 0, listStyle: 'none', display: 'grid', gap: 10 }}>
        {m.lessons.map((l, i) => (
          <li key={l.id}><Link href={`/learn/${m.id}/${l.id}`} className="card" style={{ display: 'flex', gap: 14, alignItems: 'center', textDecoration: 'none', padding: 16 }}>
            <span style={{ width: 30, height: 30, borderRadius: 15, display: 'grid', placeItems: 'center', background: done.has(`${m.id}/${l.id}`) ? 'var(--green)' : 'var(--panel2)', fontWeight: 700 }}>{done.has(`${m.id}/${l.id}`) ? '✓' : i + 1}</span>
            <span style={{ flex: 1 }}><b>{l.title}</b><br /><span className="mute" style={{ fontSize: 14 }}>{l.mins} min</span></span><span aria-hidden>→</span>
          </Link></li>))}
      </ol>
      <Link href={`/learn/${m.id}/quiz`} className="btn red" style={{ marginTop: 18 }}>Take the module quiz ({m.quiz.length} questions)</Link>
    </div>
  );
}
