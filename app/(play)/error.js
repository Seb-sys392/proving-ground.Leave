'use client';
import Link from 'next/link';

export default function Error({ error, reset }) {
  return (
    <div className="wrap section" style={{ maxWidth: 640 }}>
      <h1>Something went wrong</h1>
      <p className="mute">This page hit an error: {error?.message || 'unknown error'}. Your progress and builds are safe.</p>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <button className="btn red" onClick={() => reset()}>Try again</button>
        <Link href="/play" className="btn">Back to Play</Link>
      </div>
    </div>
  );
}
