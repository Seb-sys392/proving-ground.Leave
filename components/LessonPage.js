'use client';
import Link from 'next/link';
import { motion } from 'motion/react';
import { moduleById } from '@/lib/learn/modules';
import { useProgress } from '@/lib/useProgress';
import EngineViewer from './EngineViewer';
import { MagicFormula, DamperCurve, LoadTransfer, BeamStress, LiftCurve, LeanAngle } from './widgets';

const W = { lift: () => <LiftCurve />, lean: () => <LeanAngle />, engine: (b) => <EngineViewer engine={b.engine} rpm={b.rpm} slow={b.slow} />, mf: () => <MagicFormula />, damper: () => <DamperCurve />, transfer: () => <LoadTransfer />, beam: () => <BeamStress /> };

export default function LessonPage({ module, lesson }) {
  const m = moduleById(module), i = m.lessons.findIndex((l) => l.id === lesson), l = m.lessons[i], next = m.lessons[i + 1];
  const { done, complete, user } = useProgress(), isDone = done.has(`${module}/${lesson}`);
  return (
    <article className="wrap section" style={{ maxWidth: 820 }}>
      <Link href={`/learn/${module}`} className="mute">← {m.title}</Link>
      <motion.h1 initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} style={{ marginTop: 12 }}>{l.title}</motion.h1>
      <p className="mute">Lesson {i + 1} of {m.lessons.length} · {l.mins} min</p>
      {l.blocks.map((b, k) => (
        b.h ? <h2 key={k} style={{ marginTop: 28 }}>{b.h}</h2>
        : b.p ? <p key={k}>{b.p}</p>
        : b.ul ? <ul key={k} style={{ margin: '0 0 1em', paddingLeft: 22, display: 'grid', gap: 6 }}>{b.ul.map((x, j) => <li key={j}>{x}</li>)}</ul>
        : b.eq ? <div key={k} className="eq">{b.eq}</div>
        : b.note ? <p key={k} className="note">{b.note}</p>
        : b.widget ? <div key={k}>{W[b.widget] ? W[b.widget](b) : null}</div>
        : b.try ? <p key={k}><Link href={b.try.href} className="btn">{b.try.label} →</Link></p>
        : null))}
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 28, alignItems: 'center' }}>
        <button className={`btn ${isDone ? '' : 'red'}`} onClick={() => complete(module, lesson)} disabled={isDone}>{isDone ? 'Completed ✓' : 'Mark as complete'}</button>
        {next ? <Link href={`/learn/${module}/${next.id}`} className="btn">Next: {next.title} →</Link> : <Link href={`/learn/${module}/quiz`} className="btn">Take the quiz →</Link>}
        {!user && <span className="mute" style={{ fontSize: 14 }}>Progress is kept in this browser until you sign in.</span>}
      </div>
    </article>
  );
}
