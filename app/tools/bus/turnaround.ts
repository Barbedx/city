// The road to Buimerivka ends at a T junction. Approach the shelter nose first,
// back along the diagonal street and pull forward onto the outbound lane.
import type { BusRoute } from '../../src/bus/types';

const REVERSE_MPS = 2.2;
const APPROACH_MPS = 4;
const TIE_IN_X = -5690;
const REACH_M = 55;
const STITCH_LIMIT_M = 10;
type Point = [number, number, number];

export function buimerTurn(points: Point[], marks: number[], stopIndex: number) {
  const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const start = marks[stopIndex]!;
  // Keep the closest point on the correct side of the loop to each tie-in.
  let first = 0,
    last = 0,
    before = 0,
    after = 0,
    total = 0;
  for (let i = 1; i < points.length; i++) {
    total += distance(points[i - 1]!, points[i]!);
    if (Math.abs(total - start) > REACH_M) continue;
    if (
      total < start &&
      Math.abs(points[i]![0] - TIE_IN_X) < Math.abs(points[first]![0] - TIE_IN_X)
    ) {
      first = i;
      before = total;
    }
    if (
      total > start &&
      Math.abs(points[i]![0] - TIE_IN_X) < Math.abs(points[last]![0] - TIE_IN_X)
    ) {
      last = i;
      after = total;
    }
  }

  const turn: Point[] = [];
  let length = before;
  function add(x: number, z: number, limit = APPROACH_MPS) {
    const next: Point = [x, z, limit];
    length += distance(turn.at(-1) ?? points[first]!, next);
    turn.push(next);
  }
  add(-5696.4, 3462.8);
  add(-5700.1, 3461.6);
  add(-5703.1, 3458.9);
  add(-5703.8, 3455.6);
  add(-5702.6, 3452.4);
  add(-5700.5, 3448.4, REVERSE_MPS);
  const from = length;
  add(-5703.1, 3453.1, REVERSE_MPS);
  add(-5706.8, 3457.9, REVERSE_MPS);
  add(-5709.4, 3461.1, REVERSE_MPS);
  add(-5712.3, 3463.4);
  const to = length;
  add(-5709.8, 3462.6);
  add(-5707.1, 3463.1);
  add(-5705.9, 3464.1);
  add(-5700.7, 3465.7);
  add(-5695.6, 3466.8);
  length += distance(turn.at(-1)!, points[last]!);
  if (
    distance(points[first]!, turn[0]!) > STITCH_LIMIT_M ||
    distance(points[last]!, turn.at(-1)!) > STITCH_LIMIT_M
  )
    throw new Error('Review the Buimerivka turnaround against the new street geometry.');
  points.splice(first + 1, last - first - 1, ...turn);
  marks[stopIndex] = from;
  for (let i = stopIndex + 1; i < marks.length; i++) marks[i]! += length - after;
  return { from, to } satisfies BusRoute['reverse'];
}
