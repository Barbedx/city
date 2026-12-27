import type { Scene } from '@babylonjs/core/scene';
import { busAxles } from '../bus/ground';
import { DOOR_WIDTH_M, type BusShape } from '../bus/seats';
import type { BusKind } from '../bus/types';
import type { CarDoor } from '../traffic/car-doors';
import { busBoxes, detailedMesh, sharedPart, type Box, type Colour } from './bus-parts';
import { busPanels, WHEEL_M } from './bus-panels';
import {
  WALL_M,
  SILL_M,
  NOSE_SILL_M,
  REAR_SILL_M,
  HEAD_M,
  between,
  driverWall,
  rake,
} from './bus-windows';

interface Livery {
  body: Colour;
  band: Colour;
  roof: Colour;
  grille: boolean;
}
/** Yellow and blue of the town's buses; white with a red band between towns. */
export const LIVERY: Record<BusKind, Livery> = {
  city: {
    body: [0.895, 0.706, 0.086],
    band: [0.067, 0.34, 0.656],
    roof: [0.92, 0.93, 0.94],
    grille: false,
  },
  intercity: {
    body: [0.93, 0.94, 0.95],
    band: [0.72, 0.08, 0.1],
    roof: [0.82, 0.84, 0.86],
    grille: true,
  },
};
export const DARK: Colour = [0.09, 0.1, 0.12];
const FLOOR: Colour = [0.28, 0.27, 0.26];

/** One side wall from `from` to `to`: below the windows, above them and the pillars between. */
function wall(x: number, from: number, to: number, f: number, h: number, paint: Livery): Box[] {
  const length = to - from;
  const z = (from + to) / 2;
  const boxes: Box[] = [
    [DARK, WALL_M + 0.026, 0.058, length, x, f + SILL_M, z],
    [DARK, WALL_M + 0.02, 0.053, length, x, f + HEAD_M, z],
    [DARK, WALL_M, 0.022, length, x, f + HEAD_M - 0.24, z],
    [paint.body, WALL_M, h - f - HEAD_M, length, x, (h + f + HEAD_M) / 2, z],
  ];
  const pillars = Math.max(1, Math.round(length / 1.5));
  for (let i = 0; i <= pillars; i++) {
    const at = from + 0.05 + ((length - 0.1) * i) / pillars;
    boxes.push([DARK, WALL_M + 0.01, HEAD_M - SILL_M, 0.076, x, f + (SILL_M + HEAD_M) / 2, at]);
  }
  return boxes;
}

// A full-width slab intersects the tyres. Continue the centre aisle through
// each arch and box in the wheels, allowing 55 mm of suspension travel.
const WELL_HALF_M = WHEEL_M + 0.075;
const AISLE_HALF_M = 0.693; // Clears the inner shoulder at 0.5 rad of lock.
const WELL_TOP_M = 1.054;
function deck({ width, length, floor: f }: BusShape): Box[] {
  const edge = width / 2 - 0.01;
  const run = edge - AISLE_HALF_M;
  const y = (f + WELL_TOP_M) / 2;
  const part: Box[] = [];
  function floor(a: number, b: number, w: number) {
    const z = (a + b) / 2;
    part.push(
      [FLOOR, w, 0.12, b - a, 0, f - 0.06, z],
      [DARK, w - 0.09, 0.175, b - a, 0, f - 0.164, z],
    );
  }
  let from = -length / 2 + 0.05;
  for (const z of busAxles(length)) {
    floor(from, z - WELL_HALF_M, 2 * edge);
    floor(z - WELL_HALF_M, z + WELL_HALF_M, AISLE_HALF_M * 2);
    for (const s of [-1, 1]) {
      const x = (s * (edge + AISLE_HALF_M)) / 2;
      part.push(
        [DARK, 0.047, WELL_TOP_M - f, 2 * WELL_HALF_M, s * (AISLE_HALF_M - 0.024), y, z],
        [DARK, run + 0.051, 0.038, 2 * WELL_HALF_M + 0.067, x - s * 0.026, WELL_TOP_M, z],
      );
      for (const a of [-1, 1])
        part.push([
          DARK,
          run + 0.048,
          WELL_TOP_M - f,
          0.036,
          x - s * 0.024,
          y,
          z + a * (WELL_HALF_M + 0.018),
        ]);
    }
    from = z + WELL_HALF_M;
  }
  floor(from, length / 2 - 0.05, 2 * edge);
  return part;
}

function shell(shape: BusShape, paint: Livery, driver: CarDoor): Box[] {
  const { length, width, height: h, floor: f } = shape;
  const side = width / 2 - WALL_M / 2;
  const end = length / 2 - WALL_M / 2;
  const solid: Box[] = [
    ...deck(shape),
    [paint.roof, width, 0.1, length, 0, h, 0],
    [paint.roof, width * 0.6, 0.16, length * 0.5, 0, h + 0.12, 0.6],
    ...wall(-side, -length / 2, driver.hinge, f, h, paint),
    ...wall(-side, driver.end, length / 2, f, h, paint),
    [
      paint.body,
      WALL_M,
      h - f - HEAD_M,
      driver.end - driver.hinge,
      -side,
      (h + f + HEAD_M) / 2,
      (driver.hinge + driver.end) / 2,
    ],
  ];
  for (const [from, to] of between(shape)) solid.push(...wall(side, from, to, f, h, paint));
  for (const door of shape.doors)
    solid.push([
      paint.body,
      WALL_M,
      h - f - HEAD_M,
      DOOR_WIDTH_M,
      side,
      (h + f + HEAD_M) / 2,
      door,
    ]);
  for (const z of [-end, end]) {
    const front = z < 0;
    const sill = front ? NOSE_SILL_M : REAR_SILL_M;
    solid.push(
      [
        front || !paint.grille ? paint.band : paint.body,
        width,
        sill + 0.04,
        WALL_M,
        0,
        f + sill / 2 - 0.02,
        z,
      ],
      [DARK, width, 0.07, 0.092, 0, f + sill, z],
      [DARK, width, 0.052, 0.092, 0, f + HEAD_M, z],
      [DARK, 0.057, HEAD_M - sill, 0.09, 0, f + (HEAD_M + sill) / 2, z],
      [paint.body, width, h - f - HEAD_M, WALL_M, 0, (h + f + HEAD_M) / 2, z],
      [DARK, 0.12, HEAD_M - 0.6, WALL_M + 0.01, -side, f + 1.35, z],
      [DARK, 0.12, HEAD_M - 0.6, WALL_M + 0.01, side, f + 1.35, z],
      [DARK, width, 0.18, 0.14, 0, f - 0.12, z * 1.005],
    );
    for (const x of [-0.85, 0.85]) {
      const light: Colour = front ? [1, 0.97, 0.82] : [0.85, 0.07, 0.05];
      const d = front ? -1 : 1;
      const amber: Colour = [1, 0.52, 0.06];
      solid.push(
        [DARK, 0.458, 0.218, 0.088, x, f + 0.122, z + d * 0.053],
        [[0.54, 0.6, 0.66], 0.331, 0.165, 0.04, x, f + 0.12, z + d * 0.097],
        [light, 0.289, 0.115, 0.033, x, f + 0.12, z + d * 0.119],
        [amber, 0.056, 0.139, 0.043, x + Math.sign(x) * 0.188, f + 0.124, z + d * 0.105],
        [front ? amber : light, 0.148, 0.053, 0.032, x, f + HEAD_M + 0.062, z + d * 0.049],
      );
    }
  }
  // Marker lamps along the sill and dark liners inside the arches.
  for (const s of [-1, 1]) {
    for (const z of [-end + 0.19, -0.4, end - 0.19])
      solid.push([[0.96, 0.44, 0.03], 0.031, 0.057, 0.118, (s * width) / 2, f + 0.56, z]);
    solid.push([DARK, 0.052, 0.08, length, s * (width / 2 - 0.016), h - 0.015, 0]);
  }
  for (const way of [-1, 1]) {
    const x = way * (width / 2 + 0.22);
    solid.push(
      [DARK, 0.3, 0.05, 0.05, way * (width / 2 + 0.08), f + 1.95, -end - 0.05],
      [DARK, 0.1, 0.42, 0.18, x, f + 1.72, -end - 0.08],
    );
  }
  // Louvered engine hatch on the city bus, radiator intake on the coach.
  const dir = paint.grille ? -1 : 1;
  const y = paint.grille ? f + 0.15 : f + 0.48;
  solid.push([DARK, 1.08, 0.305, 0.043, 0, y, dir * (end + 0.054)]);
  for (let i = -2; i <= 2; i++)
    solid.push([[0.32, 0.36, 0.4], 1.036, 0.022, 0.035, 0, y + i * 0.053, dir * (end + 0.082)]);
  for (const s of [-1, 1]) {
    solid.push(
      [DARK, width - 0.18, 0.052, 0.1, 0, f + 0.65, s * end],
      [DARK, 0.514, 0.133, 0.027, 0, f - 0.108, s * (end + 0.125)],
      [DARK, 0.108, 0.188, 1.49, s * width * 0.293, h + 0.126, 0.524],
    );
  }
  return solid;
}

export function busShell(scene: Scene, kind: BusKind, shape: BusShape, driver: CarDoor) {
  return sharedPart(scene, 'bus/body', kind, () => {
    const paint = LIVERY[kind];
    const panels = busPanels(
      shape,
      between(shape),
      SILL_M,
      paint.grille ? paint.body : paint.band,
      driverWall(shape, driver),
    );
    const data = busBoxes(shell(shape, paint, driver));
    data.merge(panels, true);
    return detailedMesh(scene, 'bus/body', rake(data, shape));
  });
}
