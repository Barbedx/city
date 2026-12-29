// The centreline of a long vehicle can be inside the carriageway while an axle
// cuts a corner. Fit the small set of offending bends once, when writing routes.
import { boxFromPose, type CityCollision } from '../../src/drive/city-collision';
import { busAxles, halfTrack } from '../../src/bus/ground';
import { createPath } from '../../src/bus/path';
import { SHAPES } from '../../src/bus/seats';
import type { RouteKind, BusRoute } from '../../src/bus/types';
import type { RoadEdge } from '../../src/traffic/traffic-graph';

const CELL_M = 20;
const GRID_WIDTH = 100_000;
const SEARCH_M = 15;
const STEP_M = 0.4;
const MARGIN_M = 0.25;
const BODY_MARGIN_M = 0.08;
const PASSES = 30;
const MAX_MOVE_M = 0.36;
const EPSILON_M = 0.01;
const MIN_WEIGHT = 5;
const CM_PER_M = 100;
// Keep the forward and reverse chords meeting at the very same vertex.
const GEAR_UNITS_PER_M = 10_000;
const atGear = (d: number) => Math.round(d * GEAR_UNITS_PER_M) / GEAR_UNITS_PER_M;
interface Segment {
  x: number;
  z: number;
  dx: number;
  dz: number;
  length2: number;
  width: number;
}
const cell = (x: number) => Math.floor(x / CELL_M);

export function createWheelFit(edges: readonly RoadEdge[], map: CityCollision) {
  const grid = new Map<number, Segment[]>();
  for (const edge of edges) {
    for (let i = 1; i < edge.points.length; i++) {
      const a = edge.points[i - 1]!,
        b = edge.points[i]!;
      const dx = b.x - a.x,
        dz = b.z - a.z;
      const segment = {
        x: a.x,
        z: a.z,
        dx,
        dz,
        length2: dx * dx + dz * dz,
        width: edge.halfWidthM,
      };
      if (!segment.length2) continue;
      for (
        let x = cell(Math.min(a.x, b.x) - SEARCH_M);
        x <= cell(Math.max(a.x, b.x) + SEARCH_M);
        x++
      )
        for (
          let z = cell(Math.min(a.z, b.z) - SEARCH_M);
          z <= cell(Math.max(a.z, b.z) + SEARCH_M);
          z++
        ) {
          const key = x * GRID_WIDTH + z;
          if (!grid.has(key)) grid.set(key, []);
          grid.get(key)!.push(segment);
        }
    }
  }

  // Smallest translation taking a wheel centre back inside any of the road strips.
  function offset(x: number, z: number) {
    let best = Infinity,
      dx = 0,
      dz = 0;
    for (const seg of grid.get(cell(x) * GRID_WIDTH + cell(z)) ?? []) {
      const t = Math.max(
        0,
        Math.min(1, ((x - seg.x) * seg.dx + (z - seg.z) * seg.dz) / seg.length2),
      );
      const ax = seg.x + seg.dx * t - x,
        az = seg.z + seg.dz * t - z;
      const distance = Math.hypot(ax, az);
      const over = distance - seg.width + MARGIN_M;
      if (over <= EPSILON_M) return null;
      if (over < best) {
        best = over;
        dx = (ax * over) / distance;
        dz = (az * over) / distance;
      }
    }
    if (!Number.isFinite(best)) throw new Error('No road under bus at ' + x + ', ' + z);
    return { dx, dz };
  }

  return function fit(
    kind: RouteKind,
    points: BusRoute['points'],
    marks: number[],
    reverse: BusRoute['reverse'],
  ) {
    const shape = SHAPES[kind];
    const axles = busAxles(shape.length);
    const track = halfTrack(shape.width);
    const indices: number[] = [];
    const distances = [...marks, ...(reverse ? [reverse.from, reverse.to] : [])];
    // Stops and changes of direction stay with their vertices when path lengths change.
    const starts = new Float64Array(points.length + 1);
    function measure() {
      points.forEach(([x, z], i) => {
        const next = points[(i + 1) % points.length]!;
        starts[i + 1] = starts[i]! + Math.hypot(x - next[0], z - next[1]);
      });
      if (!indices.length)
        for (const d of distances) {
          let nearest = 0;
          for (let i = 1; i < starts.length; i++)
            if (Math.abs(starts[i]! - d) < Math.abs(starts[nearest]! - d)) nearest = i;
          indices.push(nearest);
        }
      marks.forEach((_, i) => (marks[i] = starts[indices[i]!]!));
      if (reverse) {
        reverse.from = atGear(starts[indices[marks.length]!]!);
        reverse.to = atGear(starts[indices[marks.length + 1]!]!);
      }
    }
    measure();
    for (let pass = 0; pass < PASSES; pass++) {
      const path = createPath(points, reverse);
      const corrections = points.map(() => ({ x: 0, z: 0, weight: 0 }));
      let count = 0;
      for (let i = 0; i < points.length; i++) {
        const span = starts[i + 1]! - starts[i]!;
        const steps = Math.ceil(span / STEP_M);
        for (let k = 0; k < steps; k++) {
          const t = k / steps;
          const p = path.pose(starts[i]! + span * t);
          const sin = Math.sin(p.yaw),
            cos = Math.cos(p.yaw);
          const shift = (move: { dx: number; dz: number } | null) => {
            if (!move) return;
            count++;
            for (let j = 0; j <= 1; j++) {
              const a = corrections[(i + j) % points.length]!;
              const w = j ? t : 1 - t;
              a.x += move.dx * w;
              a.z += move.dz * w;
              a.weight += w;
            }
          };
          for (const z of axles)
            for (let x = -track; x <= track; x += 2 * track) {
              shift(offset(p.x + x * cos + z * sin, p.z + z * cos - x * sin));
            }
          // Clear walls and parked cars even where the road strip continues under them.
          const box = boxFromPose(
            p.x,
            p.z,
            p.yaw,
            shape.length / 2 + BODY_MARGIN_M,
            shape.width / 2 + BODY_MARGIN_M,
          );
          const free = map.collideBody(box);
          if (free.hit) shift({ dx: free.x - p.x, dz: free.z - p.z });
        }
      }
      if (!count) break;
      corrections.forEach(({ x, z, weight }, i) => {
        if (!weight) return;
        const p = points[i]!;
        const share = Math.min(1 / Math.max(MIN_WEIGHT, weight), MAX_MOVE_M / Math.hypot(x, z));
        p[0] = Math.round((p[0] + x * share) * CM_PER_M) / CM_PER_M;
        p[1] = Math.round((p[1] + z * share) * CM_PER_M) / CM_PER_M;
      });
      measure();
    }
  };
}
