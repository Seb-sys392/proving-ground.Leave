// 83.456 s → "1:23.456"
export const fmtTime = (s) => {
  if (s == null || !isFinite(s)) return '—';
  const m = Math.floor(s / 60), r = s - m * 60;
  return `${m}:${r.toFixed(3).padStart(6, '0')}`;
};
export const fmtDelta = (d) => (d == null ? '' : `${d < 0 ? '−' : '+'}${Math.abs(d).toFixed(3)}`);
export const CAR_NAMES = { gt3: 'Porsche 911 GT3', vy: 'Holden VY Berlina wagon', tt: 'Trophy Truck' };
export const BOARD_NAMES = { ...CAR_NAMES, custom: 'Garage builds' };
