import type { RideKind } from '../../drive/ride-spots';
import { FRONT_M, handlebar, WHEEL_M } from '../../drive/ride-fit';
import { Part, type Point } from './metal';
export const chrome = 0xcbd3db,
  iron = 0x59616d,
  rubber = 0x1c1e25,
  saddle = 0x292631,
  amber = 0xff921c,
  lens = 0xfff5cc,
  red = 0xeb3432;
export const sides = [-1, 1];

export function wheel(kind: RideKind, f: number, x = 0) {
  const m = new Part(),
    r = WHEEL_M[kind],
    centre: Point = [x, r, f];
  const small = kind === 'jog',
    thin = kind === 'ebike' || kind === 'karpaty';
  const tyre = thin ? 0.032 : small ? 0.05 : kind === 'harley' && f < 0 ? 0.078 : 0.057;
  const rim = r - tyre * 1.64;
  m.hoop(rubber, centre, r - tyre * 0.86, tyre, tyre * 0.86);
  m.hoop(kind === 'ebike' ? iron : chrome, centre, rim, tyre * 0.78, 0.017);
  const spokeCount = small ? 5 : 20;
  for (let j = 0; j < spokeCount; j++) {
    const t = (j * Math.PI * 2) / spokeCount;
    m.rod(
      small ? iron : chrome,
      [x + (j % 2 ? -0.03 : 0.03), r, f],
      [x, r + rim * Math.cos(t), f + rim * Math.sin(t)],
      small ? 0.018 : 0.003,
      5,
    );
  }
  m.rod(iron, [x - 0.065, r, f], [x + 0.065, r, f], thin ? 0.04 : 0.075, 16);
  m.rod(chrome, [x - 0.074, r, f], [x - 0.064, r, f], small ? 0.082 : 0.105, 22);
  m.rod(rubber, [x - 0.079, r, f], [x - 0.073, r, f], 0.044, 12);
  for (let j = 0; j < 10; j++) {
    const t = (j * Math.PI) / 5,
      rr = small ? 0.063 : 0.081;
    const y = r + rr * Math.cos(t),
      z = f + rr * Math.sin(t);
    m.rod(iron, [x - 0.075, y, z], [x - 0.074, y, z], 0.009, 5);
  }
  return m.finish(centre);
}

export function steering(kind: RideKind, paint: number) {
  const p = new Part(),
    f = FRONT_M[kind],
    r = WHEEL_M[kind];
  const { half, height, forward, pivot } = handlebar(kind);
  const bike = kind === 'ebike',
    moped = kind === 'karpaty',
    small = kind === 'jog';
  const fork = bike || moped ? 0.016 : 0.027;
  if (!bike) p.hoop(moped ? chrome : paint, [0, r, f], r + 0.041, 0.087, 0.02, -1.37, 0.95, 20);
  for (const s of sides) {
    const x = 0.092 * s;
    p.rod(moped ? paint : chrome, [x, r, f], [x, 0.94, pivot], fork);
    p.rod(
      bike ? rubber : moped ? paint : iron,
      [x, r - 0.018, f + 0.008],
      [x, (r + 0.94) / 2, (f + pivot) / 2],
      fork + 0.01,
    );
    p.rod(chrome, [x, r, f], [x * 1.23, r, f], 0.023);
    if (moped) p.pipe(paint, 0.008, [x, r + 0.035, f], [x, r + 0.43, f - 0.16]);
    p.pipe(
      chrome,
      0.016,
      [0, 0.94, pivot],
      [s * 0.115, 0.96, pivot],
      [s * (half - 0.095), height, forward + 0.045],
      [s * (half + 0.07), height, forward - 0.015],
    );
    p.rod(
      rubber,
      [s * (half - 0.07), height, forward + 0.035],
      [s * (half + 0.07), height, forward - 0.015],
      0.023,
    );
    p.pipe(
      iron,
      0.008,
      [s * (half - 0.09), height, forward + 0.03],
      [s * (half - 0.06), height, forward + 0.11],
      [s * (half + 0.04), height - 0.015, forward + 0.09],
    );
    if (bike) continue;
    p.pipe(
      iron,
      0.009,
      [s * (half - 0.1), height, forward + 0.04],
      [s * half, height + 0.17, forward + 0.055],
    );
    p.oval(rubber, [s * half, height + 0.17, forward + 0.055], 0.068, 0.043, 0.022);
    p.oval(0xa8c8db, [s * half, height + 0.17, forward + 0.04], 0.058, 0.034, 0.011);
    p.rod(iron, [0, 0.834, pivot], [s * 0.2, 0.834, pivot], 0.016);
    p.oval(amber, [s * 0.192, 0.834, pivot + 0.03], 0.036, 0.029, 0.037);
  }
  for (const y of [0.72, 0.94]) p.rod(iron, [-0.12, y, pivot], [0.12, y, pivot], 0.025);
  if (small) {
    p.shell(paint, [
      [0.46, 0.94, 0, 0],
      [0.52, 0.95, 0.185, 0.085],
      [0.63, 0.945, 0.162, 0.053],
      [0.653, 0.945, 0, 0],
    ]);
    p.oval(lens, [0, 0.95, 0.63], 0.127, 0.044, 0.028);
  } else {
    const size = bike ? 0.035 : moped ? 0.069 : 0.105;
    p.rod(
      kind === 'jawa' ? paint : rubber,
      [0, 0.873, pivot - 0.05],
      [0, 0.873, pivot + 0.134],
      size,
      20,
    );
    p.rod(chrome, [0, 0.873, pivot + 0.134], [0, 0.873, pivot + 0.16], size * 1.04, 20);
    p.oval(lens, [0, 0.873, pivot + 0.16], size * 0.925, size * 0.925, 0.027);
    if (!bike) p.rod(iron, [0, 0.923, pivot], [0, 0.989, pivot - 0.037], 0.052, 14);
  }
  return p.finish([0, 0.79, pivot]);
}

export function electric(m: Part, paint: number, back: number) {
  const motor: Point = [0, 0.3, 0.14],
    seat: Point = [0, 0.82, -0.077];
  m.pipe(rubber, 0.032, motor, seat, [0, 0.79, 0.555], motor);
  m.rod(paint, [0, 0.75, -0.046], [0, 0.79, 0.555], 0.028, 8, 0.042);
  m.rod(rubber, [0, 0.35, 0.18], [0, 0.746, 0.52], 0.072, 8, 0.056);
  m.rod(paint, [0, 0.41, 0.24], [0, 0.72, 0.51], 0.074, 8, 0.057);
  m.rod(iron, [-0.08, 0.3, 0.14], [0.08, 0.3, 0.14], 0.106, 16);
  for (const s of sides) {
    m.pipe(rubber, 0.019, seat, [s * 0.085, 0.35, back], motor);
    m.rod(chrome, [s * 0.07, 0.36, back], [s * 0.031, 0.543, 0.023], 0.011);
    m.rod(paint, [s * 0.021, 0.525, 0.022], [s * 0.017, 0.633, 0.116], 0.029);
    m.rod(iron, [0.086, 0.35 + s * 0.055, back], [0.086, 0.3 + s * 0.092, 0.14], 0.007);
  }
  m.oval(saddle, [0, 0.831, -0.077], 0.09, 0.032, 0.155);
  const crank = new Part();
  crank.hoop(iron, [0.09, 0.3, 0.14], 0.092, 0.009, 0.012);
  crank.rod(chrome, [0.085, 0.135, 0.14], [0.085, 0.3, 0.14], 0.016);
  crank.rod(chrome, [-0.085, 0.465, 0.14], [-0.085, 0.3, 0.14], 0.016);
  const pedal = (x: number, y: number) => {
    const p = new Part();
    p.rod(rubber, [x - 0.05, y, 0.14], [x + 0.05, y, 0.14], 0.027, 6);
    return p.finish([x, y, 0.14]);
  };
  return {
    crank: crank.finish(motor),
    pedal_l: pedal(-0.125, 0.465),
    pedal_r: pedal(0.125, 0.135),
  };
}
