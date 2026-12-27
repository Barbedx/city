// Some approaches turn between the two arms. Locate each crossing from the rail
// centreline, then keep the nose clear of the outermost barrier on that road.
import { createPath } from '../../src/bus/path';
import { SHAPES } from '../../src/bus/seats';
import type { BusRoute, RailStop } from '../../src/bus/types';
import type { CrossingRecord } from '../../src/drive/crossing-dynamics';

const MIN_BUFFER_M = 3;
const SAMPLE_M = 0.5;
const STEPS_PER_M = 100;

export function railStops(
  route: Pick<BusRoute, 'points' | 'kind' | 'reverse'>,
  crossings: readonly CrossingRecord[],
): RailStop[] {
  const shape = SHAPES[route.kind];
  const path = createPath(route.points, route.reverse);
  const gates: RailStop[] = [];
  for (const record of crossings) {
    const {
      id,
      barriers,
      centre: [x, z],
      road: [rx, rz],
      rail: [dx, dz],
    } = record;
    let approach = MIN_BUFFER_M;
    for (const arm of barriers) {
      for (const d of [0, arm.length]) {
        const a = arm.x + d * Math.sin(arm.angle) - x,
          b = arm.z + d * Math.cos(arm.angle) - z;
        approach = Math.max(approach, Math.abs(a * rx + b * rz));
      }
    }
    const origin = path.at(0);
    let before = (origin.x - x) * dz - (origin.z - z) * dx;
    for (let s = SAMPLE_M; s <= path.length + SAMPLE_M; s += SAMPLE_M) {
      const p = path.at(s);
      const after = (p.x - x) * dz - (p.z - z) * dx;
      if (
        before < 0 !== after < 0 &&
        Math.hypot(p.x - x, p.z - z) <= record.halfWidth + shape.width / 2
      ) {
        const hit = s - (SAMPLE_M * after) / (after - before);
        const stop = hit - approach - shape.length / 2;
        gates.push({ id, s: Math.round(stop * STEPS_PER_M) / STEPS_PER_M });
      }
      before = after;
    }
  }
  return gates.sort((a, b) => a.s - b.s);
}
