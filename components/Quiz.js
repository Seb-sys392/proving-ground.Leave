'use client';
import { useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'motion/react';
import { moduleById } from '@/lib/learn/modules';
import { supabaseBrowser } from '@/lib/supabase/client';
import { useUser } from '@/lib/useUser';

export default function Quiz({ module }) {
  const m = moduleById(module), Q = m.quiz, { user } = useUser();
  const [i, setI] = useState(0), [pick, setPick] = useState(null), [ans, setAns] = useState([]), [saved, setSaved] = useState(null);
  const q = Q[i], finished = ans.length === Q.length, score = ans.filter((a, k) => a === Q[k].a).length;
  async function next() {
    const all = [...ans, pick]; setAns(all); setPick(null);
    if (all.length < Q.length) { setI(i + 1); return; }
    const sb = supabaseBrowser(), sc = all.filter((a, k) => a === Q[k].a).length;
    if (user && sb) { const { error } = await sb.from('quiz_attempts').insert({ user_id: user.id, module, score: sc, total: Q.length, answers: all }); setSaved(error ? 'Not saved: ' + error.message : 'Result saved to your account.'); }
  }
  return (
    <div className="wrap section" style={{ maxWidth: 760 }}>
      <Link href={`/learn/${module}`} className="mute">← {m.title}</Link>
      <h1 style={{ marginTop: 12 }}>{m.title} quiz</h1>
      <div style={{ height: 6, background: 'var(--panel2)', borderRadius: 3, overflow: 'hidden', margin: '8px 0 20px' }}>
        <motion.div animate={{ width: `${(ans.length / Q.length) * 100}%` }} style={{ height: '100%', background: 'var(--red)' }} /></div>
      <AnimatePresence mode="wait">
        {!finished ? (
          <motion.div key={i} className="card" initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }} transition={{ duration: 0.25 }}>
            <p className="mute" style={{ margin: 0 }}>Question {i + 1} of {Q.length}</p>
            <h3 style={{ margin: '6px 0 14px' }}>{q.q}</h3>
            <div style={{ display: 'grid', gap: 8 }}>
              {q.o.map((o, k) => { const show = pick != null, ok = k === q.a, mine = k === pick;
                return <button key={k} className="btn" disabled={show} onClick={() => setPick(k)} style={{ justifyContent: 'flex-start', textAlign: 'left', minHeight: 48, borderColor: show && ok ? 'var(--green)' : show && mine ? 'var(--red)' : undefined, background: show && ok ? 'rgba(47,179,90,.15)' : show && mine ? 'rgba(232,37,26,.15)' : undefined, opacity: 1 }}>{o}</button>; })}
            </div>
            {pick != null && <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} style={{ marginTop: 14 }}>
              <p style={{ fontWeight: 700, color: pick === q.a ? 'var(--green)' : 'var(--red)', margin: '0 0 4px' }}>{pick === q.a ? 'Correct.' : 'Not quite.'}</p>
              <p className="mute">{q.e}</p>
              <button className="btn red" onClick={next}>{i + 1 < Q.length ? 'Next question' : 'See my score'}</button></motion.div>}
          </motion.div>
        ) : (
          <motion.div key="done" className="card" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }}>
            <h2>{score} / {Q.length}</h2>
            <p className="mute">{score === Q.length ? 'Full marks.' : score >= Q.length * 0.75 ? 'Good result. Review the questions you missed.' : 'Go back through the lessons, then try again.'}</p>
            {saved && <p className="mute">{saved}</p>}{!user && <p className="mute"><Link href="/login">Sign in</Link> to save quiz results.</p>}
            <ol style={{ paddingLeft: 20 }}>{Q.map((x, k) => <li key={k} style={{ marginBottom: 6 }}>{ans[k] === x.a ? '✓' : '✗'} {x.q} <span className="mute">— {x.o[x.a]}</span></li>)}</ol>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}><button className="btn red" onClick={() => { setI(0); setAns([]); setPick(null); setSaved(null); }}>Try again</button><Link href="/learn" className="btn">All modules</Link></div>
          </motion.div>)}
      </AnimatePresence>
    </div>
  );
}
