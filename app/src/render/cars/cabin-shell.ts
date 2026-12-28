// Seats and door cards on the same datum as the passenger camera. All pieces go into
// a single, skippable prefix of the nearest LOD in the car worker.
import {
  carpetHeight,
  CAR_CABINS,
  REAR_DROP_M,
  SEATED_EYE_M,
  type CarCabin,
} from '../../traffic/car-cabin';
import type { CarGeometryData, WheelSpec } from '../../traffic/car-wheels';
import { Fittings, type Point } from './car-fittings';
import { dashboard } from './cabin-dashboard';

const FLOOR = 0x242529;
const EDGE = 0x353942;
/** Under a folding roof the headrests are lower, so the head shows from behind, m. */
const LOW_REST_M = 0.07;

type Slice = readonly [height: number, z: number, halfWidth: number, halfDepth: number];

/** Eight points at shoulder, waist, etc. The side bolsters frame a cloth insert. */
function pad(mesh: Fittings, x: number, cloth: number, levels: Slice[]) {
  const ring = ([y, z, w, d]: Slice): Point[] => [
    [x + w, y, z - 0.43 * d],
    [x + w, y, z + 0.45 * d],
    [x + 0.75 * w, y, z + d],
    [x - 0.75 * w, y, z + d],
    [x - w, y, z + 0.45 * d],
    [x - w, y, z - 0.43 * d],
    [x - 0.72 * w, y, z - d],
    [x + 0.72 * w, y, z - d],
  ];
  const rings = levels.map(ring);
  const last = rings.length - 1;
  const height = levels[last]![0] - levels[0]![0];
  const v = (i: number) => (levels[i]![0] - levels[0]![0]) / height;
  const normals = rings.map((row, i) =>
    row.map((_, k): Point => {
      const low = rings[Math.max(0, i - 1)]![k]!,
        high = rings[Math.min(last, i + 1)]![k]!;
      const a = ((k - 0.5) * Math.PI) / 4;
      const nx = Math.cos(a),
        nz = Math.sin(a);
      const slope = -(nx * (high[0] - low[0]) + nz * (high[2] - low[2])) / (high[1] - low[1]);
      const ny = i === last ? 2.2 : i === 0 ? -0.46 : slope;
      const len = Math.hypot(1, ny);
      return [nx / len, ny / len, nz / len];
    }),
  );
  let a = rings[0]!;
  for (let i = 1; i <= last; i++) {
    const b = rings[i]!,
      lo = normals[i - 1]!,
      hi = normals[i]!;
    for (let k = 0; k < 8; k++) {
      const j = (k + 1) % 8;
      const quad = [a[k]!, b[k]!, b[j]!, a[j]!] as const;
      const n = [lo[k]!, hi[k]!, hi[j]!, lo[j]!] as const;
      if (k === 6 || k === 2) mesh.cloth(cloth, quad, n, v(i - 1), v(i));
      else mesh.face('interior', EDGE, ...quad, n);
    }
    a = b;
  }
  for (let k = 1; k < 7; k++) mesh.face('interior', cloth, a[0]!, a[k + 1]!, a[k]!);
}

function seat(mesh: Fittings, cab: CarCabin, side: number, rear: boolean, lean: boolean) {
  const x = cab.x * side,
    z = rear ? cab.rear! : cab.z;
  const eye = cab.eye - (rear ? REAR_DROP_M : 0),
    hip = eye - SEATED_EYE_M;
  const width = Math.min(0.235, cab.x * 0.71);
  const fabric = {
    classic: 0x65554a,
    utility: 0x444a56,
    leather: 0x9a6443,
    saloon: 0x50545c,
    electric: 0x50545c,
  }[cab.style];
  const back = z + (rear ? 0.114 : 0.185);
  const low = Math.max(carpetHeight(cab), hip - 0.154);
  if (!rear) {
    if (lean)
      mesh.box(
        'interior',
        fabric,
        x,
        (low + hip - 0.06) * 0.5,
        z - 0.13,
        width * 2,
        hip - 0.06 - low,
        0.5,
      );
    else
      pad(mesh, x, fabric, [
        [low, z - 0.122, width, 0.223],
        [hip - 0.096, z - 0.132, width, 0.242],
        [hip - 0.064, z - 0.142, width * 0.83, 0.225],
      ]);
  }
  const depth = lean ? 0.048 : 0.071;
  pad(mesh, x, fabric, [
    [low, back - 0.126, rear ? width * 0.72 : width, depth],
    [eye - 0.434, back - 0.072, rear ? width * 0.87 : width * 1.04, depth * 1.12],
    [eye - 0.236, back, width * 0.98, depth],
    [eye - 0.158, back + 0.011, width * 0.91, 0.063],
    [eye - 0.121, back + 0.015, width * 0.75, 0.044],
  ]);
  const rest = cab.style === 'leather' ? eye - LOW_REST_M : eye;
  if (!lean) {
    for (const s of [-1, 1])
      mesh.box(
        'interior',
        0x969da4,
        x + s * 0.065,
        rest - 0.101,
        back + 0.023,
        0.011,
        0.076,
        0.011,
      );
    pad(mesh, x, fabric, [
      [rest - 0.08, back, 0.105, 0.045],
      [rest - 0.048, back + 0.008, 0.123, 0.066],
      [rest + 0.036, back + 0.013, 0.129, 0.072],
      [rest + 0.085, back + 0.016, 0.118, 0.062],
      [rest + 0.103, back + 0.018, 0.11, 0.053],
    ]);
  } else mesh.box('interior', fabric, x, rest + 0.003, back + 0.008, 0.224, 0.165, 0.099);
}

function lowerCabin(mesh: Fittings, c: CarCabin) {
  const y = c.eye - SEATED_EYE_M;
  const end = c.rear === null ? c.z + 0.317 : c.rear + 0.093;
  const middle = (c.edge + end) * 0.5,
    length = end - c.edge;
  const base = carpetHeight(c);
  mesh.box('interior', FLOOR, 0, base, middle, 1.55 * c.half, 0.02, length);
  if (c.rear !== null) {
    mesh.box(
      'interior',
      EDGE,
      0,
      (y - 0.057 + base) * 0.5,
      c.rear - 0.127,
      c.half * 1.54,
      y - 0.057 - base,
      0.467,
    );
    mesh.box('interior', 0x393e47, 0, y + 0.142, c.rear + 0.108, 0.54, 0.466, 0.085);
  }
  // Transmission tunnel and padded armrest.
  mesh.box(
    'interior',
    FLOOR,
    0,
    (base + y + 0.065) * 0.5,
    c.z - 0.153,
    0.174,
    y + 0.065 - base,
    0.721,
  );
  mesh.box('interior', EDGE, 0, y + 0.113, c.z + 0.043, 0.151, 0.117, 0.294);
  for (const side of [-1, 1]) {
    const x = c.half * side;
    const top = Math.min(y + 0.364, c.top - 0.037);
    mesh.box('interior', EDGE, x, top - 0.199, middle, 0.026, 0.389, length);
    mesh.box('interior', 0x555b65, x - side * 0.023, top - 0.083, c.z - 0.075, 0.026, 0.124, 0.633);
    mesh.box('interior', FLOOR, x - side * 0.057, top - 0.154, c.z - 0.061, 0.09, 0.04, 0.572);
    mesh.box('interior', 0xa3a5a1, x - side * 0.048, top - 0.058, c.z - 0.295, 0.036, 0.022, 0.117);
  }
}

// The three classic shells have an open wheel housing behind the stamped rim
// and a thin seam where the fender meets the front arch. Close it inboard of
// the moving tyre, leaving extra room for the front wheels to turn.
function liners(mesh: Fittings, wheels: { front: WheelSpec; rear: WheelSpec }) {
  for (const axle of [wheels.front, wheels.rear]) {
    const { radius: r, width, z } = axle;
    const steering = axle === wheels.front;
    const clearance = steering ? 0.143 : 0.018;
    const top = r * (steering ? 2.78 : 2.52);
    for (const side of [-1, 1]) {
      const x = side * (axle.x - width / 2 - clearance);
      const near = z - 1.28 * r * side,
        far = z + 1.28 * r * side;
      mesh.face(
        'trim',
        0x181a1d,
        [x, r * 0.77, near],
        [x, top, near],
        [x, top, far],
        [x, r * 0.77, far],
      );
    }
  }
}

// The bumper shell ends at the undertray. A dark inner bulkhead behind
// the luggage bay keeps the seats out of that join, even at tyre height.
function bulkhead(mesh: Fittings, half: number, z: number, low: number, high: number) {
  const x = z > 0 ? half : -half;
  mesh.face('trim', 0x1a1b1f, [-x, low, z], [x, low, z], [x, high, z], [-x, high, z]);
}

export type CabinGeometry = CarGeometryData & { seatVertices: number };
export function carCabin(
  model: string,
  lean: boolean,
  wheels?: { front: WheelSpec; rear: WheelSpec },
): CabinGeometry | undefined {
  const cab = CAR_CABINS[model];
  if (!cab) return;
  const mesh = new Fittings();
  seat(mesh, cab, -1, false, lean);
  const seatVertices = mesh.vertexCount;
  seat(mesh, cab, 1, false, lean);
  if (cab.rear !== null) for (const side of [-1, 1]) seat(mesh, cab, side, true, lean);
  lowerCabin(mesh, cab);
  if (wheels && model.startsWith('vaz21')) liners(mesh, wheels);
  if (wheels && cab.rear !== null && cab.rear > 0) {
    const { z, radius } = wheels.rear;
    bulkhead(mesh, cab.half, z + radius * 1.28, radius * 0.81, cab.top - 0.05);
  }
  if (model === 'nexia') bulkhead(mesh, cab.half, -0.857, 0.477, 0.831);
  if (model === 'bogdan') bulkhead(mesh, cab.half, -3.56, 1, 1.411);
  dashboard(mesh, cab, model, lean);
  return { ...mesh.geometry(), seatVertices };
}
