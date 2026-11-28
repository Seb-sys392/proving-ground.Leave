export const metadata = { title: 'Engine lab' };
// The engine combustion lab runs as its own page (its own three.js copy) inside the site frame.
export default function Engine() {
  return (
    <div style={{ height: 'calc(100dvh - 59px)' }}>
      <iframe src="/engine-lab.html" title="Engine combustion lab" style={{ width: '100%', height: '100%', border: 0, display: 'block' }} allow="autoplay" />
    </div>
  );
}
