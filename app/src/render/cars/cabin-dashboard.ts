import {
  COLUMN_TILT_RAD,
  RIM_M,
  WHEEL_BELOW_EYE_M,
  WHEEL_FORWARD_M,
  type CarCabin,
} from '../../traffic/car-cabin';
import type { Fittings, Point } from './car-fittings';
import { WINDSCREENS } from './car-windscreens';

const TOP = 0x32393e;
const FASCIA = 0x494e51;
const BLACK = 0x171a1c;
const SATIN = 0xb3b6b5;

function wheel(mesh: Fittings, cab: CarCabin, lean: boolean) {
  const classic = cab.style === 'classic';
  const x = -cab.x,
    y = cab.eye - WHEEL_BELOW_EYE_M,
    z = cab.z - WHEEL_FORWARD_M;
  const up = Math.cos(COLUMN_TILT_RAD),
    tilt = Math.sin(COLUMN_TILT_RAD),
    u = y * up - z * tilt;
  const at = (rx: number, h: number, d: number): Point => [
    x + rx,
    y + up * h + tilt * d,
    z - tilt * h + up * d,
  ];
  const steps = lean ? 16 : 28;
  const sections = lean ? 4 : 6;
  const tube = classic ? 0.014 : 0.018;
  const rim = (i: number, j: number): Point => {
    const a = (i / steps) * Math.PI * 2,
      b = (j / sections) * Math.PI * 2;
    const r = RIM_M + tube * Math.cos(b);
    return at(r * Math.cos(a), r * Math.sin(a), tube * Math.sin(b));
  };
  const normal = (i: number, j: number): Point => {
    const a = (2 * Math.PI * i) / steps,
      b = (2 * Math.PI * j) / sections;
    const radial = Math.sin(a) * Math.cos(b),
      axis = Math.sin(b);
    return [Math.cos(a) * Math.cos(b), up * radial + tilt * axis, -tilt * radial + up * axis];
  };
  for (let i = 0; i < steps; i++) {
    for (let j = 0; j < sections; j++) {
      mesh.column(
        j < 2 ? 0x26282a : BLACK,
        x,
        u,
        rim(i, j),
        rim(i + 1, j),
        rim(i + 1, j + 1),
        rim(i, j + 1),
        [normal(i, j), normal(i + 1, j), normal(i + 1, j + 1), normal(i, j + 1)],
      );
    }
  }
  const bar = (w: number, h: number, t: number, d: number, colour: number) => {
    const p = (s: number, f: number, k: number) => at(s * w, t + f * h, d + k * 0.009);
    mesh.column(colour, x, u, p(-1, -1, 1), p(1, -1, 1), p(1, 1, 1), p(-1, 1, 1));
    for (const s of [-1, 1]) {
      mesh.column(BLACK, x, u, p(-s, s, 1), p(s, s, 1), p(s, s, -1), p(-s, s, -1));
      mesh.column(BLACK, x, u, p(s, s, 1), p(s, -s, 1), p(s, -s, -1), p(s, s, -1));
    }
  };
  bar(RIM_M, classic ? 0.014 : 0.023, 0, -0.004, TOP);
  if (!classic) bar(0.018, 0.081, -0.089, -0.005, FASCIA);
  bar(classic ? 0.043 : 0.064, classic ? 0.034 : 0.051, 0, 0.013, 0x353639);
  bar(0.017, 0.007, 0, 0.023, SATIN);
  if (!lean)
    for (const s of [-1, 1]) {
      const atX = s * 0.099;
      mesh.column(
        SATIN,
        x,
        u,
        at(atX - 0.029, -0.011, 0.007),
        at(atX + 0.029, -0.011, 0.007),
        at(atX + 0.029, -0.006, 0.007),
        at(atX - 0.029, -0.006, 0.007),
      );
    }
  mesh.box('interior', BLACK, x, y - 0.027, z - 0.091, 0.082, 0.084, 0.173);
}

export function dashboard(mesh: Fittings, c: CarCabin, model: string, lean: boolean) {
  const { x, top, edge, half, style } = c;
  const electric = style === 'electric',
    classic = style === 'classic';
  const leading = WINDSCREENS[model]![1]! + 0.045;
  const back = Math.min(edge - 0.05, leading);
  const box = (rgb: number, x: number, y: number, z: number, w: number, h: number, d: number) =>
    mesh.box('interior', rgb, x, y, z, w, h, d);
  // Curved front edge and soft lip above the glovebox.
  box(FASCIA, 0, top - 0.191, edge - 0.072, half * 2, 0.312, 0.138);
  box(TOP, 0, top - 0.041, (edge + back) * 0.5, half * 2, 0.078, edge - back);
  box(classic ? 0x78523b : 0x808689, 0, top - 0.084, edge + 0.004, half * 1.98, 0.014, 0.017);
  box(0x252928, x, top - 0.198, edge + 0.009, x * 1.18, 0.181, 0.019);
  box(FASCIA, x, top - 0.198, edge + 0.02, x * 1.15, 0.172, 0.008);
  box(BLACK, x, top - 0.148, edge + 0.029, 0.093, 0.017, 0.017);

  const vent = (atX: number, y: number, w: number) => {
    box(BLACK, atX, y, edge + 0.024, w, 0.064, 0.03);
    if (!lean)
      for (let k = -1; k <= 1; k++)
        box(FASCIA, atX, y + k * 0.016, edge + 0.041, w * 0.945, 0.006, 0.008);
    box(0x8c9395, atX, y, edge + 0.046, 0.021, 0.01, 0.011);
  };
  vent(half - 0.086, top - 0.044, 0.118);
  vent(-half + 0.086, top - 0.044, 0.118);
  vent(-0.069, top - 0.046, 0.119);
  vent(0.069, top - 0.046, 0.119);
  const dials = top - 0.057;
  box(BLACK, -x, dials - 0.009, edge + 0.022, 0.312, 0.149, 0.073);
  box(TOP, -x, dials + 0.074, edge + 0.012, 0.323, 0.026, 0.148);
  mesh.panel(classic ? 1 : 0, -x, dials, edge + 0.06, 0.285, 0.119);
  box(TOP, 0, top - 0.259, edge + 0.035, 0.273, 0.348, 0.115);
  box(BLACK, 0, top - 0.157, edge + 0.097, 0.237, 0.113, 0.028);
  mesh.panel(electric ? 3 : 2, 0, top - 0.157, edge + 0.112, 0.222, 0.098);
  for (let i = -1; i < 2; i++) {
    box(i === 1 ? 0x92372f : 0x9ca6ad, i * 0.076, top - 0.258, edge + 0.098, 0.041, 0.041, 0.017);
    box(BLACK, i * 0.076, top - 0.258, edge + 0.108, 0.034, 0.034, 0.012);
    box(SATIN, i * 0.076, top - 0.248, edge + 0.115, 0.004, 0.01, 0.004);
  }
  wheel(mesh, c, lean);
}
