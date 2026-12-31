import type { TrafficPoint } from './traffic-roads';

/** Allow for the U-turn beyond the last vertex and the overhang of a car, m. */
const TURN_ROOM_M = 5.5;

/** Clip only a dead end whose approach crosses the actual car stop. Map names,
 * OSM way IDs and the pedestrian network remain unchanged. */
export function trimApproach(points: TrafficPoint[], stops: number[][], start: boolean) {
  if (start) points.reverse();
  for (const row of stops) {
    const x = (row[0]! + row[4]!) / 2,
      z = (row[1]! + row[5]!) / 2;
    const dx = row[2]! - row[0]!,
      dz = row[3]! - row[1]!,
      width = Math.hypot(dx, dz);
    const u = dx / width,
      v = dz / width;
    const end = points.at(-1)!;
    if (Math.abs((end.x - x) * u + (end.z - z) * v) > width / 2) continue;
    const side = (p: TrafficPoint) => (p.x - x) * v - (p.z - z) * u;
    const distance = side(end);
    if (Math.abs(distance) > width * 2) continue;
    const dir = Math.sign(distance) || 1;
    for (let i = points.length - 2; i >= 0; i--) {
      const a = points[i]!,
        b = points[i + 1]!;
      const from = side(a) * dir,
        to = side(b) * dir;
      if (from > 0 || to < 0 || from === to) continue;
      const at = -from / (to - from);
      if (Math.abs((a.x + (b.x - a.x) * at - x) * u + (a.z + (b.z - a.z) * at - z) * v) > width / 2)
        break;
      let room = TURN_ROOM_M;
      for (let j = i; j >= 0; j--) {
        const p = points[j]!,
          q = points[j + 1]!;
        const length = Math.hypot(q.x - p.x, q.z - p.z);
        const left = length * (j === i ? at : 1) - room;
        if (left > 0.05) {
          points.splice(j + 1, points.length, {
            x: p.x + ((q.x - p.x) * left) / length,
            z: p.z + ((q.z - p.z) * left) / length,
          });
          break;
        }
        room = -left;
      }
      break;
    }
  }
  if (start) points.reverse();
}
