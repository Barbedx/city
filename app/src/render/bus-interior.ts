// The passenger saloon. Use the actual boarding places so a window or an
// aisle seat has the same view as the passenger who sits there.
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { cabOffset, placesOf, CUSHION_M, ROW_M, SHAPES, type BusShape } from '../bus/seats';
import type { BusKind } from '../bus/types';
import { BusDetails } from './bus-details';
import { sharedPart, type Colour } from './bus-parts';
import { cabinMaterial, CLOTH } from './bus-upholstery';
import { cabFittings } from './bus-dashboard';

const DARK: Colour = [0.064, 0.077, 0.092];
const FRAME: Colour = [0.155, 0.184, 0.198];
const METAL: Colour = [0.58, 0.607, 0.65];
const RAIL: Colour = [0.99, 0.755, 0.05];
const CITY: Colour = [0.175, 0.376, 0.616];
const COACH: Colour = [0.846, 0.427, 0.22];
const CEILING: Colour = [0.79, 0.796, 0.762];
const CABIN_RANGE_M = 80;
const GRIP_RADIUS_M = 0.014;
const PAD_DEPTH_M = 0.12;

function seats(m: BusDetails, kind: BusKind) {
  const base = SHAPES[kind].floor;
  const coach = kind === 'intercity' || kind === 'sprinter';
  const face = coach ? COACH : CITY;
  const back: Colour = coach ? [0.63, 0.304, 0.15] : [0.165, 0.212, 0.242];
  const h = coach ? 0.754 : 0.566;
  for (const { x, z, seated, floor: f } of placesOf(kind)) {
    if (!seated) continue;
    if (f > base && Math.abs(x) > 0.65)
      m.boxes.push([FRAME, 0.51, f - base, ROW_M, Math.sign(x) * 0.435, (base + f) / 2, z]);
    const top = f + CUSHION_M;
    const rim = top + h;
    m.pad(face, FRAME, [x, top - 0.058, z], 0.421, 0.443, PAD_DEPTH_M, Math.PI / 2 + 0.065, CLOTH);
    m.pad(face, back, [x, top + h / 2, z + 0.239], 0.421, h, PAD_DEPTH_M, 0.117, CLOTH);
    if (coach) {
      m.pad([0.975, 0.665, 0.425], back, [x, rim - 0.115, z + 0.215], 0.344, 0.185, 0.085, 0.14);
      // A low grip across the back leaves the rider's view free over the headrest.
      m.tube(
        DARK,
        GRIP_RADIUS_M,
        [x - 0.128, rim - 0.239, z + 0.367],
        [x + 0.128, rim - 0.239, z + 0.367],
      );
      for (const s of [-1, 1])
        m.boxes.push([DARK, 0.032, 0.039, 0.08, x + s * 0.125, rim - 0.239, z + 0.343]);
    } else {
      m.tube(
        DARK,
        GRIP_RADIUS_M,
        [x - 0.113, rim + 0.063, z + 0.284],
        [x + 0.113, rim + 0.063, z + 0.284],
      );
      for (const s of [-1, 1])
        m.tube(
          DARK,
          GRIP_RADIUS_M,
          [x + s * 0.119, rim + 0.071, z + 0.284],
          [x + s * 0.145, rim - 0.024, z + 0.275],
        );
    }
    // A cantilever carries each pair. The aisle stays free of legs.
    if (Math.abs(x) > 0.65)
      m.boxes.push(
        [FRAME, 0.883, 0.063, 0.078, x * 0.753, f + 0.313, z],
        [FRAME, 0.1, 0.325, 0.092, x * 0.762, f + 0.152, z],
        [DARK, 0.136, 0.032, 0.266, x * 0.762, f + 0.016, z],
      );
  }
}

function ceiling(
  m: BusDetails,
  { floor: f, length, height: h, width: shapeWidth }: BusShape,
  coach: boolean,
) {
  const run = length - 1.82;
  const rackY = f + 2.033;
  m.boxes.push([
    CEILING,
    Math.min(2.37, shapeWidth - 0.1),
    0.051,
    length - 0.254,
    0,
    h - 0.069,
    0.057,
  ]);
  for (const s of [-1, 1]) {
    for (const z of [-run / 3, 0, run / 3]) {
      m.boxes.push(
        [METAL, 0.13, 0.05, run / 3 - 0.16, s * 0.312, h - 0.111, z + 0.254],
        [[0.964, 0.969, 0.902], 0.091, 0.033, run / 3 - 0.208, s * 0.312, h - 0.14, z + 0.254],
      );
    }
    m.boxes.push(
      [
        CEILING,
        0.17,
        h - f - 2.067,
        length - 0.264,
        s * (shapeWidth / 2 - 0.124),
        (h + f + 1.975) / 2,
        0.057,
      ],
      [FRAME, 0.056, 0.042, length - 0.272, s * (shapeWidth / 2 - 0.19), f + 2.049, 0.057],
    );
    if (coach) {
      m.boxes.push(
        [METAL, 0.693, 0.076, run, s * 0.828, rackY, 0.369],
        [FRAME, 0.055, 0.135, run, s * 0.49, rackY + 0.037, 0.369],
        [DARK, 0.446, 0.016, run, s * 0.816, rackY + 0.04, 0.369],
      );
      for (let z = -(run / 2) + 0.443; z < run / 2 + 0.38; z += 1.46) {
        m.boxes.push([
          CEILING,
          0.053,
          h - rackY - 0.086,
          0.084,
          s * 0.501,
          (h + rackY) / 2 - 0.051,
          z,
        ]);
        // Pleats run down the window pillars.
        for (let i = 0; i < 3; i++)
          m.boxes.push([
            i % 2 ? METAL : [0.32, 0.428, 0.463],
            0.053,
            1.12,
            0.042,
            s * (1.146 - (i % 2) * 0.02),
            f + 1.435,
            z + 0.042 * i,
          ]);
      }
    }
  }
  for (const z of [-1.742, 2.432])
    m.boxes.push(
      [FRAME, 0.523, 0.065, 0.69, 0, h - 0.12, z],
      [METAL, 0.464, 0.03, 0.622, 0, h - 0.159, z],
      [CEILING, 0.404, 0.017, 0.508, 0, h - 0.176, z],
    );
}

function rails(m: BusDetails, { length, floor: f, height: h, doors }: BusShape) {
  const top = f + 2.031;
  const a = doors[0]! + 0.66,
    b = length / 2 - 0.663;
  for (const s of [-1, 1]) {
    const x = 0.322 * s;
    m.tube(RAIL, 0.02, [x, top, a], [x, top, b], 8);
    for (let i = 0; i < 5; i++) {
      const z = a + ((b - a) * i) / 4;
      m.tube(RAIL, 0.019, [x, top - 0.012, z], [x * 1.4, h - 0.09, z]);
      m.tube(FRAME, 0.031, [x, top, z - 0.034], [x, top, z + 0.034]);
    }
    for (let z = a + 0.479; z < b; z += 0.956) {
      m.tube(DARK, 0.025, [x, top, z - 0.037], [x, top, z + 0.037]);
      for (const side of [-1, 1])
        m.tube(FRAME, 0.011, [x, top, z + side * 0.019], [x, top - 0.204, z + side * 0.082], 5);
      m.tube(FRAME, 0.018, [x, top - 0.197, z - 0.087], [x, top - 0.197, z + 0.087]);
    }
    for (const z of s < 0 ? [a] : [a, doors[1]! - 0.66, doors[1]! + 0.66]) {
      // No post on the centre line where standing passengers travel.
      m.tube(RAIL, 0.02, [x, f, z], [x, top, z], 8);
      for (const y of [f, top - 0.061]) m.tube(FRAME, 0.03, [x, y, z], [x, y + 0.061, z]);
      if (s > 0) {
        m.tube(RAIL, 0.02, [x, f + 1.047, z], [1.22, f + 1.047, z]);
        m.boxes.push(
          [DARK, 0.079, 0.164, 0.081, x, f + 1.193, z],
          [[0.878, 0.102, 0.044], 0.023, 0.069, 0.061, x - 0.046, f + 1.198, z],
        );
      }
    }
  }
}

function lining(m: BusDetails, shape: BusShape) {
  const { floor: f, length, doors } = shape;
  for (const s of [-1, 1]) {
    m.boxes.push([METAL, 0.032, 0.01, length - 0.247, s * 0.194, f + 0.004, 0]);
  }
  for (const z of doors)
    m.boxes.push(
      [FRAME, 0.182, 0.13, 1.21, shape.width / 2 - 0.123, f - 0.064, z],
      [RAIL, 0.039, 0.009, 1.197, shape.width / 2 - 0.08, f + 0.003, z],
    );
}

export function busInterior(scene: Scene, kind: BusKind) {
  const mesh = sharedPart(scene, 'bus/interior', kind, () => {
    const m = new BusDetails();
    const shape = SHAPES[kind];
    seats(m, kind);
    if (!shape.van) ceiling(m, shape, kind === 'intercity');
    lining(m, shape);
    if (kind === 'city') rails(m, shape);
    const cabin = new BusDetails();
    cabFittings(cabin, shape);
    const data = cabin.data();
    const p = data.positions!;
    const offset = cabOffset(shape);
    for (let i = 0; i < p.length; i += 3) {
      p[i] = p[i]! + offset.x;
      p[i + 1] = p[i + 1]! + offset.y;
      p[i + 2] = p[i + 2]! + offset.z;
    }
    data.merge(m.data(), true);
    const part = new Mesh('bus/interior', scene);
    data.applyToMesh(part);
    part.material = cabinMaterial(scene);
    return part;
  });
  mesh.addLODLevel(CABIN_RANGE_M, null);
  mesh.isPickable = false;
  return mesh;
}
