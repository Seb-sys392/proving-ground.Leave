'use client';
import Link from 'next/link';
import { motion } from 'motion/react';
import EngineViewer from './EngineViewer';

export default function Hero() {
  return (
    <section className="section" style={{ paddingBottom: 0 }}>
      <div className="wrap" style={{ display: 'grid', gap: 28, gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,420px),1fr))', alignItems: 'center' }}>
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
          <span className="tag">Real physics in the browser</span>
          <h1 style={{ marginTop: 14 }}>Learn how machines work by driving, riding and flying them.</h1>
          <p className="mute" style={{ fontSize: 18 }}>Every engine fires on its real firing order. Every shock has shims, bypass tubes and check valves. Every tyre runs the Magic Formula, every bike leans on real balance, and every jet engine spools through a real Brayton cycle. Use it, race it, then learn why it does what it does.</p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <Link href="/play" className="btn red">Play</Link>
            <Link href="/challenges" className="btn">Challenges</Link>
            <Link href="/learn" className="btn">Start learning</Link>
          </div>
        </motion.div>
        <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.6, delay: 0.15 }}>
          <EngineViewer engine="tt" rpm={1100} slow={10} height={360} label={false} />
          <p className="mute" style={{ fontSize: 13 }}>Trophy Truck 7.0 L cross-plane V8 at idle, 1/10 speed.</p>
        </motion.div>
      </div>
    </section>
  );
}
