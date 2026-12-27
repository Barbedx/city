// Fixed side and roof hardware on the near models. All stations in metres.
import type { Fittings, Point } from './car-fittings';
import { BRIGHT, RUBBER } from './fascia';

type Mirror = readonly [halfWidth: number, y: number, z: number, chrome?: boolean];
const MIRRORS: Record<string, Mirror> = {
  vaz2101: [0.7, 0.848, -0.866, true],
  vaz2104: [0.87, 1.005, -0.904],
  samara: [0.652, 0.823, -0.712],
  tavria: [0.787, 0.925, -0.726],
  bogdan: [1.145, 1.799, -3.38],
};

// Rounded housing, inset silver glass, and a short stalk into the door skin.
function mirrors(mesh: Fittings, [half, y, z, chrome]: Mirror) {
  const tall = y > 1.2;
  for (const s of [-1, 1]) {
    mesh.box('trim', RUBBER, s * (half + 0.01), y - 0.036, z, 0.166, 0.035, 0.038);
    const p = (i: number, r: number, d: number): Point => {
      const a = (i * Math.PI) / 6;
      const square = (t: number) => Math.sign(t) * Math.abs(t) ** 0.56;
      return [
        s * (half + 0.139) + 0.099 * r * square(Math.cos(a)),
        y + (tall ? 0.142 : 0.058) * r * square(Math.sin(a)),
        z + d,
      ];
    };
    for (let i = 0; i < 12; i++) {
      const segment = (r: number, a: number, t: number, b: number, metal: boolean) =>
        mesh.face(
          metal ? 'chrome' : 'trim',
          metal ? BRIGHT : RUBBER,
          p(i, r, a),
          p(i + 1, r, a),
          p(i + 1, t, b),
          t ? p(i, t, b) : undefined,
        );
      segment(0.72, -0.053, 1, -0.017, !!chrome);
      segment(1, -0.017, 1, 0.031, !!chrome);
      segment(1, 0.031, 0.87, 0.031, false);
      segment(0.87, 0.031, 0, 0.026, true);
      mesh.face(
        chrome ? 'chrome' : 'trim',
        chrome ? BRIGHT : RUBBER,
        p(i + 1, 0.72, -0.053),
        p(i, 0.72, -0.053),
        p(i, 0, -0.061),
      );
    }
  }
}

type Doors = readonly [half: number, handleY: number, frontZ: number, rearZ?: number];
const HANDLES: Record<string, Doors> = {
  vaz2101: [0.727, 0.691, -0.19, 0.774],
  tavria: [0.829, 0.795, 0.32],
  jetta: [0.886, 0.941, 0.058, 0.978],
};

type Moulding = readonly [half: number, y: number, from: number, to: number, height: number];
const MOULDINGS: Record<string, Moulding> = {
  vaz2101: [0.741, 0.515, -1.112, 0.69, 0.018],
  vaz2107: [0.838, 0.557, -1.111, 0.65, 0.031],
  vaz2104: [0.89, 0.599, -1.18, 0.74, 0.042],
  samara: [0.683, 0.478, -0.93, 0.954, 0.071],
  tavria: [0.824, 0.483, -0.83, 0.803, 0.05],
  nexia: [0.885, 0.492, -0.99, 0.856, 0.064],
  'passat-b3': [0.853, 0.522, -1.041, 0.916, 0.048],
  jimny: [0.749, 0.387, -0.705, 0.684, 0.085],
  'police-duster': [0.9, 0.339, -0.91, 0.934, 0.104],
  'police-corolla': [0.876, 0.279, -0.974, 0.936, 0.057],
  'octavia-combi': [0.903, 0.328, -1.014, 0.804, 0.048],
  enyaq: [0.929, 0.351, -1.02, 0.872, 0.068],
  inster: [0.801, 0.346, -0.867, 0.876, 0.072],
  smart: [0.811, 0.316, -0.519, 0.629, 0.072],
};

// Roof rails curve down into their feet. The rear blade wraps over the glass.
type Roof = readonly [half: number, top: number, front: number, rear: number, end: number];
const WAGONS: Record<string, Roof> = {
  inster: [0.508, 1.606, -0.344, 1.238, 1.602],
  enyaq: [0.581, 1.626, -0.252, 1.358, 1.894],
  'octavia-combi': [0.553, 1.49, -0.18, 1.484, 1.948],
  vaz2104: [0.539, 1.605, -0.361, 1.27, 1.58],
};
function rack(mesh: Fittings, [half, top, front, rear, end]: Roof) {
  for (const side of [-1, 1]) {
    const x = half * side;
    mesh.box('trim', RUBBER, x, top, (front + rear) / 2, 0.057, 0.044, rear - front);
    mesh.box(
      'chrome',
      BRIGHT,
      x + side * 0.029,
      top + 0.004,
      (front + rear) / 2,
      0.005,
      0.021,
      rear - front,
    );
    for (const dir of [-1, 1]) {
      const z = dir < 0 ? front : rear;
      const p = (s: number, d: number, h: number): Point => [x + s * 0.031, top + h, z + dir * d];
      const s = dir;
      mesh.face(
        'trim',
        RUBBER,
        p(-s, 0, 0.022),
        p(-s, 0.184, -0.093),
        p(s, 0.184, -0.093),
        p(s, 0, 0.022),
      );
      for (const sign of [-1, 1]) {
        const a = sign * s > 0 ? 0 : 0.184,
          b = 0.184 - a;
        mesh.face(
          'trim',
          RUBBER,
          p(sign, a, -0.125),
          p(sign, a, 0.022 - a * 0.625),
          p(sign, b, 0.022 - b * 0.625),
          p(sign, b, -0.125),
        );
      }
    }
  }
  mesh.box('gloss', RUBBER, 0, top - 0.097, end - 0.148, half * 2.045, 0.046, 0.33);
  mesh.box('rearLamp', 0xe00e19, 0, top - 0.098, end + 0.021, 0.462, 0.019, 0.012);
}

export function coachwork(mesh: Fittings, id: string) {
  const mirror = MIRRORS[id],
    doors = HANDLES[id],
    trim = MOULDINGS[id],
    roof = WAGONS[id];
  if (mirror) mirrors(mesh, mirror);
  if (roof) rack(mesh, roof);
  if (id === 'jimny') {
    for (const s of [-1, 1]) mesh.box('trim', RUBBER, s * 0.616, 1.66, 0.594, 0.041, 0.046, 2.214);
  }
  if (id === 'microlino') {
    mesh.box('trim', RUBBER, 0, 1.347, 0.73, 0.752, 0.031, 0.089);
    mesh.box('rearLamp', 0xd80c18, 0, 1.344, 0.778, 0.422, 0.017, 0.012);
  }
  for (const s of [-1, 1]) {
    if (doors) {
      const [x, height, front, rear] = doors;
      for (const z of rear === undefined ? [front] : [front, rear]) {
        const y = id === 'jetta' && z === rear ? 0.97 : height;
        const metal = id === 'vaz2101';
        const black = id === 'tavria';
        mesh.box('trim', RUBBER, s * x, y - 0.006, z, 0.026, 0.041, 0.148);
        mesh.box(
          metal ? 'chrome' : black ? 'trim' : 'body',
          black ? 0x34363b : 0xffffff,
          s * (x + 0.019),
          y + 0.008,
          z,
          0.023,
          0.024,
          0.164,
        );
      }
    }
    if (trim) {
      const [x, y, from, to, h] = trim;
      const z = (from + to) / 2;
      mesh.box('trim', RUBBER, s * (x - 0.029), y, z, 0.071, h, to - from);
      if (!['samara', 'tavria', 'jimny', 'smart'].includes(id))
        mesh.box('chrome', BRIGHT, s * (x + 0.007), y + h * 0.24, z, 0.005, 0.011, to - from);
    }
  }
}
