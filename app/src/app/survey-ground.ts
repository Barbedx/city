import { fitPitchedRoofs, groundBuildings } from '../survey-buildings';
import { EARTH } from '../survey-signs';
import { walkSurfaces } from '../survey-walks';
import { buildGroundTile, surfaceHeightAt, type SurfaceGeometry } from '../drive/surface-arrays';
import type { SurveyPackage } from './survey-catalog';

// Blend offsets at the 25 m DEM grid lines. A smooth curve evaluated at
// individual rail vertices would sag between the straight terrain edges.
const TERRAIN_GRID_M = 25;
const RAMP_M = 160;
function blend(distance: number) {
  const t = Math.min(1, Math.max(0, distance / RAMP_M));
  return t * t * (3 - 2 * t);
}
const JOIN_HALF_WIDTH_M = 9;
const GROUND_NAMES: Record<number, string | undefined> = {
  0: 'terrain',
  4: 'road_gravel',
  5: 'region_road_major',
  6: 'region_road_major',
};

type Vertex = [number, number, number];

/** Clip against the existing map and blend into the shared vertical datum beyond the seam. */
export function fitSurveyTile(
  pack: SurveyPackage,
  layer: number,
  points: number[],
  x0: number,
  z0: number,
): number[] {
  const { seam, datumShift } = pack;
  const axis = seam.axis === 'x' ? 0 : 2;
  const edge = seam.edge - (axis === 0 ? x0 : z0);
  const distance = (p: Vertex) => (p[axis] - edge) * seam.outward;
  const seamShift = layer === 4 || layer === 5 || layer === 6 ? seam.roadShift : seam.terrainShift;
  const adjusted = (p: Vertex): Vertex => {
    const d = distance(p);
    const local = p[axis] % TERRAIN_GRID_M;
    const a = Math.max(0, d - (seam.outward === 1 ? local : TERRAIN_GRID_M - local));
    const b = d + (seam.outward === 1 ? TERRAIN_GRID_M - local : local);
    const weight = b === a ? blend(d) : blend(a) + ((blend(b) - blend(a)) * (d - a)) / (b - a);
    // Match both wheel tracks, not just a datum measured at the centre. Keep the
    // ordinary grade away from this landing, including unrelated roads on the seam.
    if (seam.profile && (layer === 5 || layer === 6) && distance(p) === 0) {
      const across = (axis === 0 ? p[2] + z0 : p[0] + x0) - seam.profile.centre;
      if (Math.abs(across) <= JOIN_HALF_WIDTH_M)
        return [p[0], seam.profile.height + across * seam.profile.slope, p[2]];
    }
    return [p[0], p[1] + seamShift + (datumShift - seamShift) * weight, p[2]];
  };
  const result: number[] = [];
  for (let i = 0; i < points.length; i += 9) {
    const triangle = [0, 3, 6].map(k => points.slice(i + k, i + k + 3) as Vertex);
    const clipped: Vertex[] = [];
    triangle.forEach((a, k) => {
      const b = triangle[(k + 1) % 3]!;
      const aInside = distance(a) >= 0;
      const bInside = distance(b) >= 0;
      if (aInside) clipped.push(a);
      if (aInside !== bInside) {
        const t = (edge - a[axis]) / (b[axis] - a[axis]);
        const vertex: Vertex = [0, 1, 2].map(i => a[i]! + (b[i]! - a[i]!) * t) as Vertex;
        vertex[axis] = edge;
        clipped.push(vertex);
      }
    });
    const fitted = clipped.map(adjusted);
    for (let k = 1; k + 1 < fitted.length; k++)
      result.push(...fitted[0]!, ...fitted[k]!, ...fitted[k + 1]!);
  }
  return result;
}

// A single adapter for the stream and the offline drive. Rail overpasses must not lift
// cars on the road below: only gravel draped on actual terrain supports a tyre.
const BALLAST = 32;
const GRAVEL_LIFT_M = 0.055;
const DRAPE_TOLERANCE_M = 0.03;
export function surveyGround(pack: SurveyPackage, x0: number, z0: number) {
  const layers: SurfaceGeometry[] = [];
  const soil: SurfaceGeometry[] = [],
    paving: SurfaceGeometry[] = [];
  let roofs: ReturnType<typeof groundBuildings> = [];
  const add = (material: string, positions: number[], target = layers) => {
    if (positions.length)
      target.push({
        material,
        positions,
        indices: Uint32Array.from({ length: positions.length / 3 }, (_, k) => k),
      });
  };
  const world = (points: number[]) =>
    points.map((v, i) => (i % 3 === 0 ? v + x0 : i % 3 === 2 ? v + z0 : v));
  return {
    base(layer: number, points: number[]) {
      // Compare the terrain and walls in the same local datum before seam blending.
      if (layer === 0) add('terrain', points, soil);
      // A raised path can hide the facade. Never stand a house on a bridge (6).
      if (layer === 4 || layer === 5) add(GROUND_NAMES[layer]!, points, paving);
      if (layer === 7 && points.length) {
        const terrain = buildGroundTile(soil, true);
        const road = buildGroundTile(paving, true);
        if (terrain) {
          const sample = (x: number, z: number) => surfaceHeightAt(terrain, x, z);
          roofs = groundBuildings(
            points,
            (x, z) => sample(x, z) ?? surveyEdgeHeight(x, z, sample),
            road ? (x, z) => surfaceHeightAt(road, x, z) : undefined,
          );
        }
      }
      const clipped = fitSurveyTile(pack, layer, points, x0, z0);
      const name = GROUND_NAMES[layer];
      if (name) add(name, world(clipped));
      return clipped;
    },
    art(kind: number, points: number[]) {
      if (kind >= 14 && kind <= 18) fitPitchedRoofs(points, roofs);
      const layer =
        kind === 9 || kind === 31 || kind === EARTH ? 5 : kind === 10 || kind === 11 ? 4 : 0;
      const clipped = fitSurveyTile(pack, layer, points, x0, z0);
      const surface = walkSurfaces.get(kind);
      if (surface) add(surface, world(clipped));
      if (kind === BALLAST && clipped.length) {
        const terrain = buildGroundTile(
          layers.filter(l => l.material === 'terrain'),
          true,
        );
        const gravel: number[] = [];
        const p = world(clipped);
        if (terrain)
          for (let i = 0; i < p.length; i += 9) {
            const mean = (k: number) => (p[k]! + p[k + 3]! + p[k + 6]!) / 3;
            const ground = surfaceHeightAt(terrain, mean(i), mean(i + 2));
            if (ground !== null && mean(i + 1) - ground <= GRAVEL_LIFT_M + DRAPE_TOLERANCE_M)
              gravel.push(...p.slice(i, i + 9));
          }
        add('rail_ballast', gravel);
      }
      return clipped;
    },
    build: () => buildGroundTile(layers, true),
  };
}

/** Support across the quantisation margin left by the asphalt cut, m. */
const EDGE_PROBE_M = 0.07;
export function surveyEdgeHeight(
  x: number,
  z: number,
  sample: (x: number, z: number) => number | null,
) {
  let edge: number | null = null;
  for (const [dx, dz] of [
    [-EDGE_PROBE_M, 0],
    [EDGE_PROBE_M, 0],
    [0, -EDGE_PROBE_M],
    [0, EDGE_PROBE_M],
  ] as const) {
    const height = sample(x + dx, z + dz);
    if (height != null && (edge === null || height > edge)) edge = height;
  }
  return edge;
}
