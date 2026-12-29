import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { detailedMesh, sharedPart } from './bus-parts';
import { cabOffset, DRIVER_X_M, SEAT_FROM_NOSE_M, type BusShape } from '../bus/seats';
import { BusDetails } from './bus-details';
import type { Colour } from './bus-parts';
import { DASH, gaugeBezels } from './bus-instruments';
import { CLOTH, INSTRUMENTS } from './bus-upholstery';

export const RIM_FROM_NOSE_M = 0.793;
export const RIM_ABOVE_FLOOR_M = 0.957;
export const RIM_RADIUS_M = 0.209;
export const COLUMN_ANGLE_RAD = 0.541;

export const GRIP_RANGE_M = 18;
export const steeringAngle = (steer: number) => Math.max(-0.44, Math.min(0.44, steer * 1.14));
const GRAPHITE: Colour = [0.134, 0.148, 0.166];
const BLACK: Colour = [0.043, 0.051, 0.056];
const METAL: Colour = [0.38, 0.427, 0.468];
const UPHOLSTERY: Colour = [0.185, 0.285, 0.368];

function steering(m: BusDetails, { floor: f, length }: BusShape) {
  const x = DRIVER_X_M;
  const z = -length / 2 + RIM_FROM_NOSE_M;
  const y = f + RIM_ABOVE_FLOOR_M;
  const c = Math.cos(COLUMN_ANGLE_RAD),
    s = Math.sin(COLUMN_ANGLE_RAD);
  const axis = [0, c, s] as const;
  const at = [x, y, z] as const;
  const r = RIM_RADIUS_M;
  m.turn(at, axis, 32, [
    [r, -0.018, -1, BLACK],
    [r + 0.018, 0, 0, GRAPHITE],
    [r, 0.019, 1, BLACK],
    [r - 0.018, 0.008, 0.48, BLACK],
    [r - 0.018, -0.012, -0.5, BLACK],
    [r, -0.018, -1, BLACK],
  ]);
  m.turn(
    at,
    axis,
    16,
    [
      [0.045, -0.51, 0, BLACK],
      [0.055, -0.086, 0, GRAPHITE],
      [0.079, -0.036, 0, BLACK],
      [0.071, 0.015, 1, GRAPHITE],
    ],
    true,
  );
  m.tube(BLACK, 0.012, [x, y - 0.094, z - 0.056], [x - 0.192, y - 0.081, z - 0.034]);
}

/** The rim is circular. Only the spokes and horn need to move. */
export function steeringSpokes(root: Mesh, shape: BusShape) {
  const s = Math.sin(COLUMN_ANGLE_RAD),
    c = Math.cos(COLUMN_ANGLE_RAD),
    r = RIM_RADIUS_M;
  const scene = root.getScene();
  const mesh = sharedPart(scene, 'bus/spokes', 'black', () => {
    const m = new BusDetails();
    for (const a of [-0.48, Math.PI + 0.48, -1.37, -1.77]) {
      const d = r * Math.sin(a);
      m.tube(BLACK, 0.019, [0, -0.012, 0], [r * Math.cos(a), s * d, -c * d]);
    }
    // Shallow horn button with a bright turned lip and recessed rubber centre.
    m.turn(
      [0, 0, 0],
      [0, c, s],
      20,
      [
        [0.061, 0.013, 0, BLACK],
        [0.058, 0.018, 0.48, BLACK],
        [0.055, 0.019, 1, METAL],
        [0.052, 0.018, 0.94, METAL],
        [0.048, 0.022, 0.78, BLACK],
        [0.023, 0.026, 0.99, GRAPHITE],
      ],
      true,
    );
    m.tube(METAL, 0.0034, [-0.021, 0.028 * c, 0.028 * s], [0.021, 0.028 * c, 0.028 * s]);
    for (const sign of [-1, 1])
      m.tube(
        METAL,
        0.0021,
        [sign * 0.018, 0.028 * c, 0.028 * s],
        [sign * 0.01, 0.028 * c + 0.012 * s, 0.028 * s - 0.012 * c],
      );
    return detailedMesh(scene, 'bus/spokes', m.data());
  });
  const offset = cabOffset(shape);
  mesh.position.set(
    DRIVER_X_M + offset.x,
    shape.floor + RIM_ABOVE_FLOOR_M + offset.y,
    -shape.length / 2 + RIM_FROM_NOSE_M + offset.z,
  );
  mesh.parent = root;
  mesh.addLODLevel(GRIP_RANGE_M, null);
  const axis = new Vector3(0, c, s),
    rotation = Quaternion.Identity();
  mesh.rotationQuaternion = rotation;
  let current = 0;
  return (steer: number) => {
    if (current === steer) return;
    current = steer;
    Quaternion.RotationAxisToRef(axis, steeringAngle(steer), rotation);
  };
}

export function cabFittings(m: BusDetails, shape: BusShape) {
  const front = -shape.length / 2,
    f = shape.floor;
  const x = DRIVER_X_M,
    z = front + SEAT_FROM_NOSE_M;
  const scuttle = front + (shape.van ? 0.179 : 0);
  m.boxes.push(
    [BLACK, 0.8, 0.613, 0.275, x, f + 0.394, front + 0.241],
    [GRAPHITE, shape.width - 0.19, 0.168, 0.325, -cabOffset(shape).x, f + 0.683, scuttle + 0.246],
    [BLACK, shape.width - 0.195, 0.036, 0.319, -cabOffset(shape).x, f + 0.767, scuttle + 0.254],
    [GRAPHITE, 0.826, 0.138, 0.212, x, f + 0.659, front + 0.474],
    [BLACK, 0.336, 0.401, 0.372, x, f + 0.192, z],
  );
  m.pad(
    UPHOLSTERY,
    GRAPHITE,
    [x, f + 0.455, z - 0.04],
    0.501,
    0.512,
    0.127,
    Math.PI / 2 + 0.065,
    CLOTH,
  );
  m.pad(UPHOLSTERY, GRAPHITE, [x, f + 0.824, z + 0.214], 0.487, 0.717, 0.15, 0.122, CLOTH);
  m.pad(UPHOLSTERY, GRAPHITE, [x, f + 1.246, z + 0.248], 0.337, 0.221, 0.143, 0.092);
  m.pad(BLACK, GRAPHITE, [x, f + 0.836, front + 0.39], 0.579, 0.215, 0.225, Math.PI - 0.384);
  m.pad(
    // A brighter face simulates backlit scales even in the roof shadow.
    [2.26, 2.4, 2.35],
    BLACK,
    [x, f + DASH.y, front + DASH.fromNose],
    DASH.width,
    DASH.height,
    DASH.depth,
    Math.PI - DASH.rake,
    INSTRUMENTS,
  );
  gaugeBezels(m, f, front);
  // A bank of rocker switches beside the instrument binnacle.
  for (const sign of [-1, 1]) {
    const sx = x + 0.346 * sign;
    m.boxes.push([BLACK, 0.119, 0.086, 0.165, sx, f + 0.739, front + 0.487]);
    for (let i = 0; i < 3; i++) {
      const px = sx + (i - 1) * 0.033;
      m.boxes.push(
        [METAL, 0.024, 0.021, 0.063, px, f + 0.787, front + 0.509],
        [
          i === 1 ? [0.865, 0.133, 0.066] : [0.259, 0.774, 0.485],
          0.018,
          0.006,
          0.009,
          px,
          f + 0.8,
          front + 0.49,
        ],
      );
    }
    m.tube(
      GRAPHITE,
      0.022,
      [x + sign * 0.116, f + 0.115, front + 0.386],
      [x + sign * 0.116, f + 0.278, front + 0.261],
    );
    m.boxes.push([BLACK, 0.079, 0.023, 0.159, x + sign * 0.116, f + 0.107, front + 0.44]);
  }
  if (shape.van) return steering(m, shape);
  // Ticket machine, display and slot on the high partition.
  m.boxes.push(
    [GRAPHITE, 0.137, 0.963, 0.754, -0.139, f + 0.481, front + 0.841],
    [BLACK, 0.158, 0.031, 0.78, -0.139, f + 0.954, front + 0.842],
    [GRAPHITE, 0.207, 0.28, 0.197, -0.139, f + 1.079, front + 0.623],
    [[0.092, 0.236, 0.253], 0.018, 0.116, 0.156, -0.031, f + 1.119, front + 0.623],
    [BLACK, 0.025, 0.023, 0.116, -0.024, f + 1.002, front + 0.623],
  );
  steering(m, shape);
}
