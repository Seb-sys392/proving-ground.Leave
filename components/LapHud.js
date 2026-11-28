'use client';
import { AnimatePresence, motion } from 'motion/react';
import { fmtTime, fmtDelta } from '@/lib/game/format';

/** Lap timer under the top bar: current lap, live split delta against the reference, last and best. */
export default function LapHud({ info, refSplits, laps, flash }) {
  if (!info) return null;
  const k = info.split.length, ref = refSplits && k > 0 ? refSplits.slice(0, k).reduce((a, b) => a + b, 0) : null;
  const delta = ref != null ? info.split[k - 1] - ref : null;
  return (
    <div className="ov-panel" style={{ left: '50%', top: 52, transform: 'translateX(-50%)', minWidth: 230, textAlign: 'center' }}>
      <div style={{ fontSize: 12, opacity: 0.8 }}>
        {info.lap === 0 ? 'Out lap: cross the start line' : `Lap ${info.lap}${laps ? ` / ${laps}` : ''}`}{!info.valid && info.lap > 0 ? ' · invalid (track limits)' : ''}
      </div>
      <div style={{ font: '600 28px/1.1 "Inter Tight",Inter,sans-serif', fontVariantNumeric: 'tabular-nums', color: info.valid ? '#fff' : '#e8a317' }}>{fmtTime(info.cur)}</div>
      <AnimatePresence>{delta != null && (
        <motion.div key={k} initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} style={{ fontWeight: 700, color: delta < 0 ? '#2fb35a' : '#e8251a' }}>
          Split {k}: {fmtDelta(delta)}
        </motion.div>)}
      </AnimatePresence>
      <div style={{ display: 'flex', gap: 14, justifyContent: 'center', fontSize: 12, marginTop: 4, opacity: 0.9 }}>
        <span>Last <b>{info.last ? fmtTime(info.last.time) : '—'}</b></span><span>Best <b>{info.best ? fmtTime(info.best.time) : '—'}</b></span>
      </div>
      <AnimatePresence>{flash && (
        <motion.div key={flash.id} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} style={{ marginTop: 6, fontWeight: 700, color: flash.color || '#fff' }}>{flash.text}</motion.div>)}
      </AnimatePresence>
    </div>
  );
}
