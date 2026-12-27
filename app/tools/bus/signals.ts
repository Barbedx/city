// Project the front bumper onto the actual stop lines.
// Only the route builder needs the map. The game reads the crossings in driving order.
import { createPath } from '../../src/bus/path';
import { SHAPES } from '../../src/bus/seats';
import type { BusRoute, RouteSignal } from '../../src/bus/types';
import type { Gate } from '../../src/traffic/road-rules';

const SAMPLE_M = 0.5;
const APPROACH_COS = 0.77;

export function routeSignals(
  { points, kind, stops, reverse }: Pick<BusRoute, 'points' | 'kind' | 'stops' | 'reverse'>,
  gates: readonly Gate[],
): RouteSignal[] {
  const path = createPath(points, reverse);
  const nose = SHAPES[kind].length / 2;
  const lines = gates.filter(g => g.kind === 'stop' && g.signal);
  const result: RouteSignal[] = [];

  const bumper = (s: number) => {
    const { x, z, yaw } = path.pose(s);
    const hx = -Math.sin(yaw);
    const hz = -Math.cos(yaw);
    return { x: x + nose * hx, z: z + nose * hz, hx, hz };
  };
  const start = stops[0]!.s;
  const steps = Math.ceil(path.length / SAMPLE_M);
  const step = path.length / steps;
  let prev = bumper(start);
  for (let i = 1; i <= steps; i++) {
    const s = start + i * step;
    const p = bumper(s);
    for (const g of lines) {
      if (p.hx * g.hx + p.hz * g.hz < APPROACH_COS) continue;
      const before = (prev.x - g.x) * g.hx + (prev.z - g.z) * g.hz;
      const after = (p.x - g.x) * g.hx + (p.z - g.z) * g.hz;
      if (before >= 0 || after < 0) continue;
      const overshoot = after / (after - before);
      const x = p.x + (prev.x - p.x) * overshoot;
      const z = p.z + (prev.z - p.z) * overshoot;
      if (Math.abs((x - g.x) * g.hz - (z - g.z) * g.hx) > g.half) continue;
      result.push({ s: Math.round((s - step * overshoot) * 100) / 100, ...g.signal! });
    }
    prev = p;
  }
  return result;
}
