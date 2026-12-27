// Exponential approach to a moving target. Two half frames give the same response
// as one whole frame for a constant target. A paused or reversed clock leaves it alone.
export function followShare(ratePerS: number, dt: number): number {
  return dt > 0 ? -Math.expm1(-ratePerS * dt) : 0;
}

/** Ease into and out of a timed keyframe without changing when it is reached. */
export function easeProgress(t: number): number {
  const u = Math.max(0, Math.min(1, t));
  return u * u * (3 - 2 * u);
}
