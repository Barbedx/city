// Right-hand apertures in metres and the panel slope at their centres.
// A nearby vertex may belong to a side indicator or a reflector inside the housing.
import type { PartClass } from '../../traffic/car-parts';
import type { Fittings, Point } from './car-fittings';
type Lens = readonly [
  x: number,
  y: number,
  rx: number,
  ry: number,
  z: number,
  dx: number,
  dy: number,
];
type Pair = readonly [front: Lens[], rear: Lens[], fluted?: boolean];
const OPTICS: Record<string, Pair> = {
  vaz2107: [
    [[0.494, 0.73, 0.14, 0.092, -1.993, 0.09, -0.03]],
    [[0.5, 0.67, 0.118, 0.043, 2, -0.08, 0.12]],
    true,
  ],
  vaz2101: [
    [[0.62, 0.63, 0.084, 0.084, -2.019, 0, 0]],
    [[0.465, 0.625, 0.098, 0.029, 2.02, -0.05, 0]],
  ],
  vaz2104: [
    [[0.544, 0.775, 0.143, 0.082, -2.193, 0.04, -0.11]],
    [[0.701, 0.81, 0.053, 0.138, 2.098, 0, -0.47]],
    true,
  ],
  samara: [
    [[0.503, 0.606, 0.142, 0.077, -1.9, 0, 0.37]],
    [[0.492, 0.615, 0.12, 0.046, 1.919, 0, 0]],
    true,
  ],
  tavria: [
    [[0.49, 0.728, 0.123, 0.084, -1.764, 0.14, 0.57]],
    [[0.519, 0.797, 0.106, 0.045, 1.775, -0.075, -0.12]],
    true,
  ],
  nexia: [
    [[0.489, 0.652, 0.135, 0.054, -2.031, 0.46, 0.74]],
    [[0.564, 0.77, 0.109, 0.058, 2.09, -0.08, -0.14]],
    true,
  ],
  octavia: [
    [
      [0.422, 0.643, 0.051, 0.051, -2.115, 0.35, 0.47],
      [0.556, 0.644, 0.045, 0.045, -2.066, 0.44, 0.49],
    ],
    [[0.576, 0.84, 0.065, 0.09, 2.078, -0.51, -0.06]],
  ],
  bogdan: [
    [
      [0.746, 0.51, 0.088, 0.088, -3.757, 0, 0.065],
      [0.939, 0.51, 0.088, 0.088, -3.757, 0, 0.065],
    ],
    [[1.028, 0.756, 0.054, 0.054, 3.744, 0, 0]],
  ],
  gazelle: [
    [[0.599, 0.707, 0.123, 0.08, -2.298, 0.37, 0.31]],
    [[0.725, 0.852, 0.046, 0.078, 2.321, -0.26, -0.04]],
    true,
  ],
  jetta: [
    [
      [0.525, 0.64, 0.053, 0.039, -2.244, 0.196, 0.46],
      [0.661, 0.647, 0.049, 0.045, -2.217, 0.207, 0.463],
    ],
    [],
  ],
  inster: [
    [[0.535, 0.795, 0.098, 0.098, -1.871, 0.14, 0.32]],
    [[0.554, 0.676, 0.073, 0.025, 1.882, -0.16, 0.08]],
  ],
  enyaq: [
    [
      [0.558, 0.77, 0.041, 0.041, -2.265, 0.17, 0.41],
      [0.676, 0.795, 0.039, 0.039, -2.229, 0.22, 0.46],
    ],
    [[0.629, 1.022, 0.117, 0.034, 2.275, -0.13, -0.24]],
  ],
  jimny: [
    [[0.52, 0.795, 0.087, 0.087, -1.732, 0.03, 0.046]],
    [[0.574, 0.68, 0.084, 0.032, 1.748, -0.03, 0]],
  ],
  microlino: [
    [[0.72, 1, 0.072, 0.072, -0.807, 0, 0]],
    [[0.366, 0.75, 0.094, 0.016, 1.193, -0.49, -0.48]],
  ],
  smart: [
    [[0.535, 0.64, 0.067, 0.067, -1.288, 0.25, 0.32]],
    [[0.62, 0.89, 0.075, 0.069, 1.315, -0.16, -0.11]],
  ],
  'octavia-combi': [
    [
      [0.456, 0.623, 0.037, 0.037, -2.286, 0.16, 0.37],
      [0.607, 0.64, 0.04, 0.04, -2.251, 0.21, 0.41],
    ],
    [[0.646, 1.01, 0.087, 0.052, 2.253, -0.12, -0.55]],
  ],
  'passat-b3': [
    [[0.47, 0.687, 0.164, 0.073, -2.154, 0.19, 1.18]],
    [[0.554, 0.855, 0.137, 0.064, 2.254, -0.1, -0.12]],
    true,
  ],
  cabriolet: [
    [
      [0.592, 0.667, 0.034, 0.034, -2.02, 0.25, 0.66],
      [0.695, 0.695, 0.034, 0.034, -1.972, 0.35, 0.4],
    ],
    [[0.565, 0.82, 0.075, 0.026, 2.11, -0.17, -0.24]],
  ],
  'police-duster': [
    [
      [0.559, 0.79, 0.058, 0.058, -2.125, 0.16, 0.31],
      [0.692, 0.788, 0.052, 0.052, -2.1, 0.19, 0.31],
    ],
    [[0.66, 0.922, 0.092, 0.093, 2.12, -0.13, -0.064]],
  ],
  'police-corolla': [
    [
      [0.535, 0.611, 0.036, 0.036, -2.227, 0.18, 1.03],
      [0.652, 0.636, 0.037, 0.037, -2.18, 0.22, 1.03],
    ],
    [
      [0.645, 0.941, 0.082, 0.022, 2.212, -0.25, -0.36],
      [0.645, 0.85, 0.082, 0.017, 2.234, -0.25, -0.26],
    ],
  ],
};
// Each successive ring is a fraction of the aperture, with an axial offset in millimetres.
// A recessed reflector sits inside the bright lip. The central lens bulges back out.
type Step = readonly [radius: number, depth: number, part: PartClass, rgb: number];
const HEAD: Step[] = [
  [1, -26, 'trim', 0x10151c],
  [1, 12, 'trim', 0x10151c],
  [0.92, 18, 'chrome', 0xdce9f4],
  [0.82, 18, 'chrome', 0xffffff],
  [0.64, 7, 'chrome', 0x647488],
  [0.52, 8, 'trim', 0x0c1726],
  [0.43, 16, 'frontLamp', 0x6a97c4],
  [0.26, 21, 'frontLamp', 0xb7d4ee],
  [0, 23, 'frontLamp', 0xecfaff],
];
// Mk6: a broad, faceted high-beam reflector beside a round dipped-beam projector.
const PROJECTOR: Step[] = [
  HEAD[0]!,
  HEAD[1]!,
  HEAD[2]!,
  HEAD[4]!,
  HEAD[5]!,
  [0.42, 15, 'frontLamp', 0x32597a],
  [0, 21, 'frontLamp', 0xadcfea],
];
const REFLECTOR: Step[] = [
  HEAD[0]!,
  HEAD[1]!,
  [0.93, 14, 'chrome', 0x879aaa],
  [0.72, 10, 'chrome', 0xdceafb],
  [0.53, 6, 'chrome', 0x70879c],
  [0.31, 8, 'chrome', 0x192b3b],
  [0, 14, 'frontLamp', 0xf8ffff],
];
// Broad fluted glass over a single reflector.
const FLUTED: Step[] = [
  [1, -42, 'trim', 0x18191b],
  [1, 10, 'trim', 0x282b30],
  [0.94, 12, 'chrome', 0xc3c6cb],
  [0.83, 8, 'frontLamp', 0x8b9aaa],
  [0.53, 12, 'frontLamp', 0xd7dfea],
  [0, 15, 'frontLamp', 0xfff8d7],
];
const TAIL: Step[] = [
  [1, -28, 'trim', 0x270710],
  [1, 6, 'gloss', 0x46040e],
  [0.91, 12, 'rearLamp', 0xac0816],
  [0.76, 14, 'rearLamp', 0xf00f18],
  [0.62, 10, 'rearLamp', 0x94020e],
  [0, 15, 'rearLamp', 0xcb050b],
];

// On lean devices keep the return, rim and lens, sharing the full-size mounts.
const SMALL_HEAD: Step[] = [HEAD[0]!, HEAD[1]!, HEAD[3]!, HEAD[8]!];
const SMALL_FLUTED: Step[] = [FLUTED[0]!, FLUTED[1]!, FLUTED[2]!, FLUTED[5]!];
const SMALL_TAIL: Step[] = [TAIL[0]!, TAIL[1]!, TAIL[3]!, TAIL[5]!];

function optic(
  mesh: Fittings,
  rear: boolean,
  [x, y, rx, ry, z, dx, dy]: Lens,
  steps = rear ? TAIL : HEAD,
  count = 12,
): void {
  const sign = rear ? 1 : -1;
  const projector = steps === HEAD || steps === PROJECTOR;
  const curve = (u: number) =>
    projector || steps === SMALL_HEAD
      ? u
      : Math.sign(u) * Math.abs(u) ** (steps === REFLECTOR ? 0.64 : rear ? 0.38 : 0.23);
  for (const side of [-1, 1]) {
    const glass = rear ? 0.91 : projector ? 0.52 : 0.94;
    const aperture = [side * x, y, rx * glass, ry * glass] as const;
    const point = (i: number, [r, h]: Step): Point => {
      const angle = (side * sign * i * Math.PI * 2) / count;
      const a = rx * r * curve(Math.cos(angle)),
        b = ry * r * curve(Math.sin(angle));
      return [side * (x + a), y + b, z + dx * a + dy * b + (sign * h) / 1000];
    };
    for (let i = 0; i < count; i++) {
      let a = point(i, steps[0]!),
        b = point(i + 1, steps[0]!);
      for (let j = 1; j < steps.length; j++) {
        const step = steps[j]!;
        const c = point(i + 1, step),
          d = point(i, step);
        const lens = step[2] === 'frontLamp' || step[2] === 'rearLamp';
        mesh.face(
          step[2],
          // Alternating cuts catch light on the high-beam reflector.
          steps === REFLECTOR && j === 3 && i % 2 === 0 ? 0x748398 : step[3],
          a,
          b,
          c,
          step[0] ? d : undefined,
          undefined,
          lens ? aperture : undefined,
        );
        a = d;
        b = c;
      }
    }
  }
}

export function addOptics(mesh: Fittings, id: string, lean = false): void {
  const pair = OPTICS[id];
  if (!pair) return;
  if (lean) {
    for (const lens of pair[0]) optic(mesh, false, lens, pair[2] ? SMALL_FLUTED : SMALL_HEAD, 8);
    for (const lens of pair[1]) optic(mesh, true, lens, SMALL_TAIL, 8);
    return;
  }
  if (id === 'jetta') {
    optic(mesh, false, pair[0][0]!, REFLECTOR, 14);
    optic(mesh, false, pair[0][1]!, PROJECTOR, 20);
    return;
  }
  const steps = pair[2] ? FLUTED : HEAD;
  const sides = pair[0].length === 1 && !pair[2] ? 16 : 12;
  for (const lens of pair[0]) optic(mesh, false, lens, steps, sides);
  for (const lens of pair[1]) optic(mesh, true, lens);
}
