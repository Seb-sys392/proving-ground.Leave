'use client';
import { useState } from 'react';
import Link from 'next/link';
import SimHost from './SimHost';
import { WORLD_CSS, WORLD_HTML } from '@/lib/sim/worldMarkup';

/** The driving world with a React overlay layer on top. */
export default function World({ opts, hooks, onReady, prepare, title, children }) {
  // race panels stay hidden while the start card is showing
  const [started, setStarted] = useState(false);
  const all = { ...(hooks || {}), onBegin: () => { setStarted(true); hooks && hooks.onBegin && hooks.onBegin(); } };
  return (
    <SimHost kind="world" css={WORLD_CSS + OVERLAY_CSS} html={WORLD_HTML} opts={opts} hooks={all} onReady={onReady} prepare={prepare}>
      <div className="ov-top">
        <Link href={opts?.mode === 'free' || !opts?.mode ? '/play' : '/race'} className="ov-exit" prefetch={false}>← Menu</Link>
        <span className="ov-help">H help · P pause · M map</span>
        {title && started && <span className="ov-title">{title}</span>}
      </div>
      {started && children}
    </SimHost>
  );
}

const OVERLAY_CSS = `
.ov-top{position:fixed;left:50%;top:10px;transform:translateX(-50%);z-index:40;display:flex;gap:8px;align-items:center;pointer-events:auto}
.ov-exit,.ov-title{font:600 13px Inter,system-ui,sans-serif;padding:6px 12px;border-radius:999px;background:rgba(10,12,14,.72);color:#fff;text-decoration:none;white-space:nowrap}
.ov-exit:hover{background:#e8251a}
.ov-help{font:500 12px Inter,system-ui,sans-serif;padding:6px 10px;border-radius:999px;background:rgba(10,12,14,.5);color:#cfd5da;white-space:nowrap}
@media(max-width:760px){.ov-help{display:none}}
.ov-panel{position:fixed;z-index:40;background:rgba(10,12,14,.78);color:#fff;border-radius:12px;padding:10px 14px;font:14px/1.35 Inter,system-ui,sans-serif;backdrop-filter:blur(6px)}
.ov-panel b{font-variant-numeric:tabular-nums}
@media(max-width:760px){.ov-title{display:none}}
`;
