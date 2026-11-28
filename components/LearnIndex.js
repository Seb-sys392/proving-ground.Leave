'use client';
import Link from 'next/link';
import { motion } from 'motion/react';
import { MODULES } from '@/lib/learn/modules';
import { useProgress } from '@/lib/useProgress';

export default function LearnIndex() {
  const { done } = useProgress();
  return (
    <div className="wrap section">
      <h1>Learn</h1>
      <p className="mute">Four modules. Each lesson links to the simulator where you can see the idea working. Finish a module with its quiz. Sign in to keep your progress.</p>
      <div className="grid" style={{ marginTop: 24 }}>
        {MODULES.map((m, i) => { const n = m.lessons.filter((l) => done.has(`${m.id}/${l.id}`)).length;
          return (
            <motion.div key={m.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.07 }}>
              <Link href={`/learn/${m.id}`} className="card" style={{ display: 'block', textDecoration: 'none', height: '100%' }}>
                <span className="tag">Module {i + 1}</span><h3 style={{ marginTop: 10 }}>{m.title}</h3>
                <p className="mute" style={{ fontSize: 15 }}>{m.blurb}</p>
                <div style={{ height: 6, background: 'var(--panel2)', borderRadius: 3, overflow: 'hidden' }}>
                  <motion.div initial={{ width: 0 }} animate={{ width: `${(n / m.lessons.length) * 100}%` }} style={{ height: '100%', background: 'var(--red)' }} /></div>
                <span className="mute" style={{ fontSize: 13 }}>{n} of {m.lessons.length} lessons</span>
              </Link>
            </motion.div>); })}
      </div>
    </div>
  );
}
