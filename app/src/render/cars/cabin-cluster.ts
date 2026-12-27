import type { CarCabin } from '../../traffic/car-cabin';
import type { Fittings, Point } from './car-fittings';
import { CLUSTER_WIDTH_M, TICK_M } from './cabin-instruments';

// Same scale as the inset panel UVs. Both the needle pivots and the slide
// travel come from the graduations painted on the 256 by 108 dial sheet.
const HEIGHT_M = 0.119;
const STEP_M = HEIGHT_M / (108 * 0.96);

function gauge(mesh: Fittings, dial: number, x: number, y: number, z: number, lean: boolean) {
  const front = z + 0.003;
  const metal = 0x9ca5ae;
  const p = (a: number, r: number, d: number): Point => [
    x + Math.cos(a) * r,
    y + Math.sin(a) * r,
    d,
  ];
  if (!lean) {
    const steps = 20;
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2,
        b = ((i + 1) / steps) * Math.PI * 2;
      mesh.face(
        'interior',
        metal,
        p(a, 0.055, z),
        p(b, 0.055, z),
        p(b, 0.052, front),
        p(a, 0.052, front),
      );
    }
  }
  mesh.needle(dial, x, y, [
    [x - 0.008, y - 0.0023, front],
    [x + 0.047, y - 0.00086, front],
    [x + 0.047, y + 0.00086, front],
    [x - 0.008, y + 0.0023, front],
  ]);
  mesh.box('interior', 0x90979b, x, y, front + 0.001, 0.009, 0.009, 0.003);
}

export function cluster(mesh: Fittings, c: CarCabin, lean: boolean) {
  const classic = c.style === 'classic',
    electric = c.style === 'electric';
  const x = -c.x,
    z = c.edge + 0.06;
  // Position the binnacle between the top arc and spokes even on the deep
  // dashboards of the two vans. Extend its support down to the actual dash.
  const y = c.eye - (c.z - z) * 0.44;
  const bottom = Math.min(y - 0.084, c.top - 0.028);
  const front = z + 0.003;
  mesh.box(
    'interior',
    0x171a1c,
    x,
    (bottom + y + 0.066) * 0.5,
    z - 0.038,
    0.308,
    y + 0.066 - bottom,
    0.073,
  );
  mesh.box('interior', 0x32393e, x, y + 0.074, z - 0.016, 0.317, 0.022, 0.084);
  mesh.panel(classic ? 1 : electric ? 4 : 0, x, y, z, CLUSTER_WIDTH_M, HEIGHT_M);
  if (classic) {
    const start = x - (128 - 42) * TICK_M;
    const low = y + (54 - 41) * STEP_M;
    mesh.needle(2, start, y, [
      [start - 0.002, low, front],
      [start + 0.002, low, front],
      [start + 0.001, low + 0.023, front],
      [start - 0.001, low + 0.023, front],
    ]);
  } else {
    gauge(mesh, 0, x - 71 * TICK_M, y, z, lean);
    gauge(mesh, 1, x + 71 * TICK_M, y, z, lean);
    const marker = y + 12 * STEP_M;
    mesh.needle(3, x, y, [
      [x - 0.005, marker, front],
      [x + 0.005, marker, front],
      [x + 0.005, marker + 0.003, front],
      [x - 0.005, marker + 0.003, front],
    ]);
  }
}
