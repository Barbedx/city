const STALL_MS = 100;
/** 1% low is the reciprocal of the mean duration of the slowest 1% of frames. */
export function summarise(samples: readonly number[]) {
  const times = samples.filter(ms => Number.isFinite(ms) && ms > 0).sort((a, b) => b - a);
  const slow = times.slice(0, Math.ceil(times.length / 100));
  const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
  const fps = (values: number[]) => (values.length ? (1000 * values.length) / sum(values) : 0);
  const stalls = times.filter(ms => ms >= STALL_MS);
  return {
    fps: fps(times),
    low: fps(slow),
    frames: times.length,
    ms: sum(times),
    stalls: stalls.length,
    stallMs: sum(stalls),
    worst: times[0] ?? 0,
  };
}
export type Reading = ReturnType<typeof summarise>;
export function advice(r: Reading) {
  if (r.fps < 27 || r.low < 15) return 'Спробуй низьку якість і меншу роздільну здатність.';
  if (r.fps < 54 || r.low < 27) return 'Залиш поточну якість, орієнтир — 30 кадрів/с.';
  return 'Можна спробувати вищу якість і порівняти повторно.';
}
