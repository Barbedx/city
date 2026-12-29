// Long and short passenger vans. The front sheet folds back into a sloping
// windscreen; the separate rear compartment of a Ruta has a square high roof.
import { busAxles, halfTrack } from '../bus/ground';
import { SHAPES, DOOR_WIDTH_M, routeBusModel } from '../bus/seats';
import type { BusKind } from '../bus/types';
import { doorOf } from '../traffic/car-doors';
import { BusDetails } from './bus-details';
import { vanNose } from './minibus-nose';
import { busBracket } from './bus-mirrors';
import { busPanels } from './bus-panels';
import type { Colour } from './bus-parts';
import { LIVERY } from './bus-shell';
import { between, VAN_SILL_M, GLASS_TOP_M, vanCrownM, COWL_M, VAN_PILLAR_M } from './bus-windows';

const SEAL: Colour = [0.044, 0.052, 0.068];
const PLASTIC: Colour = [0.148, 0.16, 0.17];
const BRIGHT: Colour = [0.82, 0.86, 0.91];
const TINT: Colour = [0.086, 0.17, 0.23];
const RUBY: Colour = [0.78, 0.044, 0.018];
const AMBER: Colour = [1, 0.49, 0.078];
const SIDES = [-1, 1] as const;
export const VAN_RADIUS_M = 0.356;

export function vanShell(kind: BusKind, far = false) {
  const shape = SHAPES[kind];
  const { length, width, height: h, floor: f } = shape;
  const { body, band, roof } = LIVERY[kind];
  const long = kind === 'sprinter';
  const end = length / 2,
    side = width / 2,
    nose = -end;
  const sill = VAN_SILL_M,
    top = GLASS_TOP_M;
  const b = new BusDetails(),
    windows = new BusDetails();
  const boxes = b.boxes;
  const crown = nose + vanCrownM(length),
    cowl = nose + COWL_M;
  const cap = long ? 0.22 : kind === 'ruta' ? 0.14 : 0.181;
  const brow = kind === 'ruta' ? 0.34 : long ? 0.52 : 0.448;
  const roofStart = crown + brow;
  const door = doorOf(routeBusModel(kind))!;
  // Rear wall, split cargo windows and ribbed roof.
  // Leave a well above each axle instead of running the floor through the tyres.
  const well = VAN_RADIUS_M + 0.079;
  let start = nose + 0.371;
  const deck = (a: number, z: number, w: number) =>
    boxes.push([PLASTIC, w, 0.102, z - a, 0, f - 0.051, (a + z) / 2]);
  for (const z of busAxles(length)) {
    deck(start, z - well, width - 0.1);
    deck(z - well, z + well, width - 1.06);
    for (const s of SIDES)
      boxes.push([PLASTIC, 0.49, 0.038, 2 * well, s * (side - 0.28), 0.801, z]);
    start = z + well;
  }
  deck(start, end - 0.09, width - 0.1);
  boxes.push(
    [body, width, sill - 0.32, 0.065, 0, (sill + 0.32) / 2, end - 0.033],
    [body, width, h - top - cap, 0.07, 0, (top + h - cap) / 2, end - 0.035],
    [body, width - 2 * cap, cap, 0.07, 0, h - cap / 2, end - 0.035],
    [SEAL, 0.027, top - 0.31, 0.056, 0, (top + 0.31) / 2, end - 0.026],
    [PLASTIC, width, 0.245, 0.13, 0, 0.368, end - 0.065],
    [RUBY, 0.41, 0.05, 0.025, 0, h - 0.23, end - 0.006],
    [roof, width - 2 * cap, 0.075, end - roofStart, 0, h - 0.038, (end + roofStart) / 2],
  );
  for (let i = -2; i <= 2; i++)
    boxes.push([
      roof,
      0.067,
      0.025,
      end - roofStart - 0.32,
      0.28 * i,
      h - 0.004,
      (end + roofStart) / 2,
    ]);
  for (const s of SIDES) {
    const x = s * side;
    const strip = (a: number, z: number, y: number, tall: number, paint: Colour, depth = 0.053) =>
      boxes.push([paint, depth, tall, z - a, x - s * 0.023, y, (a + z) / 2]);
    // Rounded shoulders along the full high roof.
    for (let k = 0; k < 4; k++) {
      const rim = (j: number, z: number) =>
        [
          s * (side - cap + cap * Math.cos((j * Math.PI) / 8)),
          h - cap + cap * Math.sin((j * Math.PI) / 8),
          z,
        ] as const;
      const center = [s * (side - cap), h - cap, end] as const;
      b.panel(roof, center, rim(k, end), rim(k + 1, end), rim(k + 1, end), [0, 0, 1]);
      b.panel(roof, rim(k, roofStart), rim(k, end), rim(k + 1, end), rim(k + 1, roofStart), [
        s,
        1,
        0,
      ]);
      // A compound curve joins the upright route board to the rolled roof rails.
      const capPoint = (j: number, t: number) => {
        const [u, y] = rim(j, roofStart);
        return [
          u,
          top + (y - top) * Math.sin((t * Math.PI) / 2),
          crown + brow * (1 - Math.cos((t * Math.PI) / 2)),
        ] as const;
      };
      for (let i = 0; i < 6; i++) {
        const t = i / 6,
          v = (i + 1) / 6;
        b.panel(roof, capPoint(k, t), capPoint(k + 1, t), capPoint(k + 1, v), capPoint(k, v), [
          s,
          1,
          -1,
        ]);
        if (k) continue;
        const a = capPoint(4, t),
          d = capPoint(4, v);
        b.panel(roof, [0, a[1], a[2]], a, d, [0, d[1], d[2]], [0, 1, -1]);
        b.panel(body, [x, top, roofStart], capPoint(0, t), capPoint(0, v), capPoint(0, v), [
          s,
          0,
          0,
        ]);
      }
    }
    strip(roofStart, end, (h - cap + top) / 2, h - cap - top, body);
    strip(crown, end, top, 0.046, SEAL);
    const first = s < 0 ? door.end : shape.doors[0]! + DOOR_WIDTH_M / 2;
    const spans =
      s < 0
        ? [[first, end] as const]
        : [[crown, shape.doors[0]! - DOOR_WIDTH_M / 2] as const, [first, end] as const];
    for (const [a, z] of spans) {
      const n = Math.ceil((z - a) / 1.39);
      for (let i = 0; i < n; i++) {
        const u = a + (i * (z - a)) / n,
          v = a + ((i + 1) * (z - a)) / n;
        strip(Math.max(u, crown), Math.max(u + 0.074, crown), (sill + top) / 2, top - sill, SEAL);
        windows.boxes.push([
          TINT,
          0.023,
          top - sill,
          v - u - 0.046,
          x - s * 0.018,
          (sill + top) / 2,
          (u + v + 0.046) / 2,
        ]);
      }
      strip(a, z, sill, 0.057, SEAL, 0.072);
      strip(a, z, 1.011, kind === 'ruta' ? 0.183 : 0.043, band, 0.067);
      strip(a, z, 0.912, 0.082, PLASTIC, 0.074);
    }
    if (s > 0) {
      windows.panel(
        TINT,
        [x, sill, cowl],
        [x, sill, crown],
        [x, top, crown],
        [x, top, crown],
        [1, 0, 0],
      );
      strip(first, first + 1.37, 1.081, 0.035, SEAL, 0.075);
    }
    // A-pillar and swept front quarter-light.
    const arch = [x, sill, cowl] as const,
      high = [x, top, crown] as const;
    const lower = [s * (side - VAN_PILLAR_M.lower), sill, cowl] as const;
    const upper = [s * (side - VAN_PILLAR_M.upper), top, crown] as const;
    b.panel(body, arch, lower, upper, high, [0, 0, -1]);
    b.tube(SEAL, 0.023, lower, upper);
    b.tube(body, 0.032, arch, high);
    const stop = s < 0 ? door.hinge : crown;
    if (s < 0) {
      windows.panel(TINT, arch, [x, sill, stop], high, high, [s, 0, 0]);
      strip(stop - 0.022, stop + 0.022, (top + sill) / 2, top - sill, SEAL);
    }
    strip(end - 0.116, end, (sill + top) / 2, top - sill, body);
    windows.boxes.push([
      TINT,
      side - 0.116,
      top - sill,
      0.026,
      (s * (side - 0.096)) / 2,
      (top + sill) / 2,
      end - 0.024,
    ]);
    boxes.push(
      [SEAL, 0.12, 0.88, 0.047, x - s * 0.075, 1.023, end - 0.021],
      [RUBY, 0.095, 0.79, 0.045, x - s * 0.075, 1.03, end - 0.013],
      [BRIGHT, 0.095, 0.098, 0.036, x - s * 0.075, 0.98, end],
      [AMBER, 0.094, 0.124, 0.035, x - s * 0.075, 1.31, end],
      [PLASTIC, 0.165, 0.049, 0.036, s * 0.146, 1.046, end],
    );
    const mirror = busBracket(shape, s);
    b.tube(SEAL, 0.028, [x, 1.36, nose + 1.15], [mirror.x, 1.47, mirror.z]);
    b.pad(PLASTIC, SEAL, [mirror.x, 1.51, mirror.z], 0.236, 0.478, 0.15);
    boxes.push([BRIGHT, 0.197, 0.406, 0.018, mirror.x, 1.51, mirror.z + 0.081]);
    for (let z = first + 0.5; z < end; z += 1.27)
      boxes.push([AMBER, 0.026, 0.05, 0.115, x, 0.421, z]);
    if (far)
      for (const z of busAxles(length))
        b.turn(
          [halfTrack(width) * s, VAN_RADIUS_M, z],
          [s, 0, 0],
          14,
          [
            [VAN_RADIUS_M, -0.112, 0, SEAL],
            [VAN_RADIUS_M, 0.108, 0, SEAL],
            [0.228, 0.122, 1, BRIGHT],
          ],
          true,
        );
  }
  windows.panel(
    TINT,
    [-side + VAN_PILLAR_M.lower, sill, cowl],
    [side - VAN_PILLAR_M.lower, sill, cowl],
    [side - VAN_PILLAR_M.upper, top, crown],
    [-side + VAN_PILLAR_M.upper, top, crown],
    [0, 0, -1],
  );
  boxes.push([SEAL, width, 0.05, 0.054, 0, top, crown], [SEAL, width, 0.046, 0.062, 0, sill, cowl]);
  // Recess for the route display, spanning the gap to the curved brow.
  if (!far) boxes.push([SEAL, 1.338, 0.213, 0.113, 0, 2.29, crown + 0.036]);
  vanNose(b, shape, body, far);
  const data = b.data();
  data.merge(busPanels(shape, between(shape), sill - f, body), true);
  return { body: data, glass: windows.data() };
}
