// Original geometry. Photo references for proportions and trim (Wikimedia Commons):
// File:YAMAHA_JOG-SPORTS.JPG, File:PORTADA_X-BOLT.jpg, File:Jawa_350.jpg,
// File:Ural_Gear_Up_Sahara_Front_Three-Quarter.jpg, File:Karpaty_wiki.jpg,
// File:2003_HD_XL1200C_Anniversary_Edition.jpg and File:Old_School_Chopper,_2010.JPG.
import { RIDE_SPECS } from '../../drive/ride-motion';
import type { MotorKind } from '../../drive/ride-spots';
import { FRONT_M, WHEEL_M, SIDECAR_M } from '../../drive/ride-fit';
import type { RideShape } from '../ride-mesh';
import { Part, type Point } from './metal';
import {
  amber,
  chrome,
  electric,
  iron,
  lens,
  red,
  rubber,
  saddle,
  sides,
  steering,
  wheel,
} from './cycle';

const paints = {
  jog: 0x344aac,
  jawa: 0xb71728,
  karpaty: 0xec6726,
  ural: 0xc5a461,
  harley: 0xe9ddd0,
  ebike: 0x18ad97,
};
function sidecar(m: Part, c: number) {
  const x = SIDECAR_M;
  for (const f of [-0.43, 0.34]) m.rod(rubber, [0, 0.29, f], [x + 0.37, 0.29, f], 0.038);
  m.shell(
    c,
    [
      [-0.81, 0.57, 0, 0],
      [-0.75, 0.57, 0.3, 0.24],
      [-0.24, 0.46, 0.325, 0.124],
      [0.29, 0.49, 0.325, 0.165],
      [0.365, 0.56, 0.32, 0.234],
      [0.65, 0.55, 0.29, 0.193],
      [0.805, 0.57, 0, 0],
    ],
    x,
    0.49,
  );
  for (const s of sides) {
    const a = x + s * 0.304;
    m.pipe(c, 0.043, [a, 0.55, -0.71], [a, 0.61, -0.3], [a, 0.6, 0.19], [a, 0.755, 0.36]);
    m.pipe(iron, 0.014, [a, 0.62, -0.69], [a, 0.67, -0.29], [a, 0.66, 0.19], [a, 0.808, 0.36]);
    m.rod(rubber, [a, 0.77, 0.35], [a, 0.966, 0.245], 0.012);
  }
  m.rod(chrome, [x - 0.3, 0.966, 0.245], [x + 0.3, 0.966, 0.245], 0.014);
  m.oval(saddle, [x, 0.56, -0.11], 0.27, 0.072, 0.225);
  m.oval(saddle, [x, 0.69, -0.376], 0.264, 0.192, 0.081);
  // A horizontal spare behind the passenger, a tubular rack, and an outboard marker light.
  m.rod(rubber, [x, 0.786, -0.62], [x, 0.9, -0.62], 0.29, 28);
  m.rod(chrome, [x, 0.897, -0.62], [x, 0.913, -0.62], 0.213, 24);
  for (const s of sides)
    m.rod(iron, [x + s * 0.15, 0.945, -0.84], [x + s * 0.15, 0.945, -0.4], 0.014);
  for (const f of [-0.84, -0.69, -0.54, -0.4])
    m.rod(iron, [x - 0.16, 0.945, f], [x + 0.16, 0.945, f], 0.012);
  m.hoop(c, [x + 0.43, 0.345, -0.24], 0.39, 0.106, 0.035, -1.35, 1.28, 20);
  m.oval(lens, [x + 0.43, 0.737, -0.14], 0.048, 0.041, 0.064);
  m.oval(red, [x + 0.43, 0.526, -0.601], 0.04, 0.056, 0.029);
  return wheel('ural', -0.24, x + 0.43);
}

function jog(m: Part, c: number) {
  m.shell(c, [
    [-0.78, 0.675, 0, 0],
    [-0.63, 0.625, 0.17, 0.083],
    [-0.16, 0.51, 0.192, 0.2],
    [0.02, 0.414, 0.137, 0.228],
    [0.1, 0.34, 0, 0],
  ]);
  m.shell(rubber, [
    [-0.58, 0.766, 0, 0],
    [-0.48, 0.764, 0.151, 0.097],
    [-0.13, 0.76, 0.165, 0.085],
    [0.04, 0.734, 0.117, 0.086],
    [0.077, 0.75, 0, 0],
  ]);
  m.shell(c, [
    [-0.44, 0.24, 0, 0],
    [-0.12, 0.199, 0.152, 0.084],
    [0.392, 0.195, 0.166, 0.068],
    [0.55, 0.335, 0.16, 0.091],
    [0.64, 0.407, 0, 0],
  ]);
  m.shell(c, [
    [0.296, 0.342, 0, 0],
    [0.394, 0.422, 0.18, 0.176],
    [0.5, 0.635, 0.174, 0.226],
    [0.62, 0.552, 0.167, 0.163],
    [0.759, 0.451, 0, 0],
  ]);
  m.rod(rubber, [-0.171, 0.266, 0.218], [0.171, 0.266, 0.218], 0.096, 8);
  m.rod(rubber, [0, 0.65, 0.514], [0, 0.907, 0.511], 0.072);
  for (const s of sides) {
    m.oval(iron, [s * 0.122, 0.243, -0.297], 0.066, 0.097, 0.26);
    m.pipe(
      chrome,
      0.012,
      [s * 0.163, 0.66, -0.654],
      [s * 0.198, 0.572, -0.29],
      [s * 0.176, 0.483, -0.084],
    );
    m.oval(amber, [s * 0.118, 0.59, -0.676], 0.047, 0.029, 0.043);
    for (let i = 0; i < 3; i++)
      m.rod(
        rubber,
        [s * 0.169, 0.49 + i * 0.031, 0.489],
        [s * 0.16, 0.5 + i * 0.031, 0.596],
        0.008,
      );
  }
  m.oval(red, [0, 0.643, -0.709], 0.098, 0.04, 0.064);
  m.pipe(rubber, 0.042, [0.12, 0.192, -0.05], [0.206, 0.208, -0.368], [0.206, 0.297, -0.687]);
}

function engine(m: Part, kind: MotorKind) {
  const twin = kind === 'harley',
    boxer = kind === 'ural',
    small = kind === 'karpaty';
  const radius = small ? 0.094 : 0.139;
  m.rod(iron, [-0.139, 0.381, 0.127], [0.139, 0.381, 0.127], radius, 18);
  for (const side of sides) {
    m.rod(chrome, [side * 0.128, 0.382, 0.127], [side * 0.16, 0.382, 0.127], radius * 0.8, 18);
    if (!twin && !boxer && side === 1) continue;
    const fin = small ? 0.076 : 0.102;
    const at = (i: number): Point =>
      boxer
        ? [side * (0.097 + i * 0.022), 0.426, 0.202]
        : [0, 0.436 + i * 0.021, 0.16 + i * (twin ? 0.012 * side : 0.009)];
    m.rod(rubber, at(0), at(10), fin, 12);
    for (let i = 1; i < 10; i++)
      m.rod(i === 9 ? chrome : iron, at(i), at(i + 0.5), fin + 0.014, 12);
    m.rod(chrome, at(9), at(10), fin + 0.006, 12);
  }
  for (const s of sides) {
    if ((small || twin) && s < 0) continue;
    const x = s * (boxer ? 0.272 : 0.207);
    m.pipe(
      chrome,
      0.025,
      [s * 0.1, 0.547, 0.261],
      [x, 0.477, 0.34],
      [x, 0.233, 0.282],
      [x, 0.215, -0.127],
    );
    m.rod(chrome, [x, 0.215, -0.127], [x, 0.268, -0.806], 0.037, 14, 0.054);
    m.rod(rubber, [x, 0.268, -0.806], [x, 0.27, -0.82], 0.039, 12);
    if (twin) m.rod(chrome, [x, 0.339, 0.012], [x, 0.411, -0.734], 0.043, 12);
  }
}

function classic(m: Part, kind: MotorKind, c: number, back: number) {
  const r = WHEEL_M[kind],
    h = kind === 'harley',
    k = kind === 'karpaty';
  const frame = k ? 0xb93821 : kind === 'jawa' ? c : rubber;
  m.hoop(k ? chrome : c, [0, r, back], r + 0.053, 0.095, 0.022, -1.26, 1.13, 24);
  m.pipe(
    frame,
    0.037,
    [0, 0.826, 0.545],
    [0, 0.256, 0.344],
    [0, 0.255, -0.169],
    [0, 0.741, -0.335],
    [0, 0.826, 0.545],
  );
  m.shell(rubber, [
    [-0.473, 0.681, 0, 0],
    [-0.326, 0.624, 0.112, 0.109],
    [0.009, 0.605, 0.13, 0.133],
    [0.106, 0.599, 0, 0],
  ]);
  m.shell(
    c,
    [
      [-0.022, 0.774, 0, 0],
      [0.075, 0.783, 0.111, 0.099],
      [0.256, 0.835, 0.149, 0.145],
      [0.44, 0.853, 0.127, 0.118],
      [0.493, 0.843, 0, 0],
    ],
    0,
    k ? 0.57 : 0.9,
    20,
  );
  m.rod(chrome, [0, 0.971, 0.31], [0, 0.992, 0.31], 0.043, 12);
  m.shell(
    saddle,
    [
      [-0.654, 0.801, 0, 0],
      [-0.59, 0.801, 0.128, 0.075],
      [-0.341, 0.799, 0.145, 0.076],
      [-0.17, 0.774, 0.14, 0.064],
      [0.019, 0.779, 0.094, 0.069],
      [0.072, 0.79, 0, 0],
    ],
    0,
    0.49,
  );
  for (const s of sides) {
    const x = 0.123 * s;
    m.pipe(frame, 0.024, [x, 0.736, -0.617], [x, 0.718, 0.018], [x, 0.322, -0.126], [x, r, back]);
    m.pipe(iron, 0.021, [x, r, back], [x, 0.727, -0.318]);
    for (let i = 0; i < 10; i++) {
      const f = (i: number): Point => [
        x,
        r + ((0.727 - r) * i) / 11,
        back + ((-0.318 - back) * i) / 11,
      ];
      m.rod(chrome, f(i), f(i + 0.44), 0.034);
    }
    if (!k) m.oval(c, [x, 0.612, -0.174], 0.03, 0.095, 0.131);
    m.oval(
      kind === 'jawa' ? chrome : h ? 0x29252c : 0xffdd90,
      [0.14 * s, 0.853, 0.286],
      0.014,
      0.054,
      0.106,
    );
    m.pipe(
      chrome,
      0.007,
      [0.143 * s, 0.789, 0.102],
      [0.152 * s, 0.767, 0.248],
      [0.137 * s, 0.794, 0.407],
    );
    m.oval(amber, [s * 0.16, 0.683, -0.679], 0.036, 0.028, 0.032);
    if (k) m.rod(c, [x, 0.761, -0.802], [x, 0.761, -0.432], 0.011);
  }
  if (k)
    for (const f of [-0.8, -0.719, -0.638]) m.rod(c, [-0.124, 0.761, f], [0.124, 0.761, f], 0.011);
  m.rod(iron, [-0.176, 0.683, -0.679], [0.176, 0.683, -0.679], 0.016);
  m.oval(red, [0, 0.706, -0.733], 0.079, 0.045, 0.052);
  engine(m, kind);
}

export function buildRide(kind: MotorKind | 'ebike'): RideShape {
  const m = new Part(),
    front = FRONT_M[kind],
    back = front - RIDE_SPECS[kind].wheelbase,
    c = paints[kind];
  const shape: RideShape = {
    wheel_f: wheel(kind, front),
    wheel_r: wheel(kind, back),
    steer: steering(kind, c),
  };
  if (kind === 'ebike') Object.assign(shape, electric(m, c, back));
  else {
    if (kind === 'jog') jog(m, c);
    else classic(m, kind, c, back);
    if (kind === 'ural') shape.wheel_side = sidecar(m, c);
    const f = kind === 'harley' ? 0.287 : 0.141;
    m.rod(rubber, [-0.254, 0.29, f], [0.254, 0.29, f], 0.022);
  }
  shape.body = m.finish([0, 0, 0]);
  return shape;
}
