import { BusDetails } from '../bus-details';
import { paint as p, sides, type Vec } from './paint';

// Transport helicopter with a bulbous flight deck, straight cargo cabin,
// upswept tail boom and overhanging twin turbines. Coordinates from the mast.
// z, centre y, half beam, half height
const STATIONS = [
  [-5.91, 1.42, 0.03, 0.039],
  [-5.734, 1.419, 0.621, 0.577],
  [-5.407, 1.539, 1.031, 0.955],
  [-4.872, 1.587, 1.294, 1.192],
  [-4.253, 1.594, 1.453, 1.345],
  [-3.319, 1.609, 1.503, 1.467],
  [-2.841, 1.622, 1.509, 1.525],
  [-2.08, 1.626, 1.517, 1.548],
  [-0.833, 1.631, 1.52, 1.56],
  [0.42, 1.631, 1.52, 1.56],
  [1.623, 1.642, 1.514, 1.552],
  [2.516, 1.697, 1.47, 1.457],
  [3.183, 1.79, 1.31, 1.291],
  [3.77, 2.025, 1.054, 1.091],
  [4.4, 2.311, 0.647, 0.754],
  [4.858, 2.471, 0.563, 0.599],
  [6.399, 2.685, 0.534, 0.498],
  [8.013, 2.949, 0.443, 0.411],
  [9.965, 3.271, 0.376, 0.307],
  [11.995, 3.615, 0.239, 0.219],
  [12.31, 3.687, 0.153, 0.169],
] as const;
const COUNT = 28;
const power = (a: number) => Math.sign(a) * Math.abs(a) ** 0.86;
function at(i: number, k: number): Vec {
  const [z, y, w, h] = STATIONS[i]!;
  const theta = (k * Math.PI * 2) / COUNT;
  return [power(Math.cos(theta)) * w, y + power(Math.sin(theta)) * h, z];
}

function skin(b: BusDetails) {
  for (let i = 0; i < STATIONS.length - 1; i++) {
    for (let k = 0; k < COUNT; k++) {
      const a = at(i, k),
        c = at(i + 1, k + 1),
        d = at(i + 1, k),
        e = at(i, k + 1);
      const theta = ((k + 0.5) * Math.PI * 2) / COUNT;
      const up = Math.sin(theta);
      const out: Vec = [Math.cos(theta), up, i < 5 ? -1 : 0];
      const glazed = i < 5 && up >= -0.19 && (i < 3 || up < 0.91);
      const stripe = (Math.floor(0.55 * k + 0.6 * i) + Math.floor(i * 0.71)) % 7;
      const surface =
        up < -0.57
          ? p.belly
          : stripe < 2
            ? p.forest
            : stripe === 4
              ? p.umber
              : stripe === 5
                ? p.leaf
                : p.field;
      const glass = up > 0.72 ? p.glint : up > 0.18 ? p.lens : p.black;
      b.panel(glazed ? glass : surface, a, e, c, d, out);
      if (up < -0.595 && i >= 3 && i <= 13 && (i % 2 === 0 || i === 5))
        b.tube(p.steel, 0.012, a, e, 4);
      if (i < 14 && i > 4 && (k === 20 || k === 22 || k === 17 || k === 25))
        b.tube(p.steel, 0.014, a, d, 4);
      if (glazed) {
        if (i === 2 || i === 3) b.tube(p.leaf, 0.041, a, e);
        if (i === 4) b.tube(p.leaf, 0.049, c, d);
        if (k === 7 || k === 1 || k === 13 || k === 4 || k === 10 || k === COUNT - 1 || k === 14)
          b.tube(p.leaf, 0.042, a, d);
        if (up > 0.8) b.tube(p.edge, 0.023, a, e);
      }
      if (i === 14 || i === 19) b.tube(p.forest, 0.018, a, e, 4);
    }
  }
}

function tail(b: BusDetails) {
  for (const s of sides) {
    const out: Vec = [s, 0, 0];
    b.panel(
      p.leaf,
      [s * 0.261, 3.519, 10.821],
      [s * 0.19, 3.535, 12.25],
      [s * 0.115, 5.745, 13.43],
      [s * 0.122, 5.778, 12.731],
      out,
    );
    b.panel(
      p.field,
      [s * 0.218, 4.118, 11.413],
      [s * 0.226, 4.321, 12.62],
      [s * 0.155, 5.253, 13.129],
      [s * 0.158, 5.253, 12.264],
      out,
    );
    for (const [color, y, z] of [
      [p.blue, 5.436, 12.791],
      [p.yellow, 5.276, 12.681],
    ] as const)
      b.boxes.push([color, 0.022, 0.157, 0.477, s * 0.16, y, z]);
    b.panel(
      p.field,
      [s * 0.211, 3.393, 10.006],
      [s * 0.202, 3.589, 11.194],
      [s * 2.351, 3.607, 11.226],
      [s * 2.351, 3.495, 10.544],
      [0, 1, 0],
    );
    b.tube(p.leaf, 0.043, [s * 0.214, 3.375, 10.006], [s * 2.351, 3.494, 10.544]);
  }
  b.panel(
    p.leaf,
    [-0.261, 3.519, 10.821],
    [0.261, 3.519, 10.821],
    [0.122, 5.778, 12.731],
    [-0.122, 5.778, 12.731],
    [0, 0, -1],
  );
  b.panel(
    p.forest,
    [-0.19, 3.535, 12.25],
    [0.19, 3.535, 12.25],
    [0.115, 5.745, 13.43],
    [-0.115, 5.745, 13.43],
    [0, 0, 1],
  );
  b.tube(p.steel, 0.103, [-0.437, 5.518, 12.944], [0.227, 5.518, 12.944]);
  b.tube(p.steel, 0.036, [0, 3.621, 11.91], [0, 2.294, 13.468]);
  b.boxes.push([p.red, 0.165, 0.105, 0.166, 0, 5.783, 13.269]);
}

function engines(b: BusDetails, s: number) {
  const x = s * 0.59;
  b.turn(
    [x, 3.22, -3.958],
    [0, 0, 1],
    18,
    [
      [0.211, 0.522, 0, p.black],
      [0.312, 0.082, -0.87, p.black],
      [0.372, 0.018, -1, p.edge],
      [0.443, 0.063, -0.61, p.leaf],
      [0.527, 0.243, -0.13, p.field],
      [0.53, 1.601, 0, p.field],
      [0.561, 2.275, 0, p.leaf],
      [0.48, 3.008, 0, p.forest],
      [0.45, 4.75, 0, p.leaf],
      [0.276, 5.73, 0.82, p.leaf],
    ],
    true,
  );
  b.turn(
    [x, 3.22, -3.997],
    [0, 0, 1],
    12,
    [
      [0.051, 0, -1, p.edge],
      [0.14, 0.161, 0, p.steel],
      [0.153, 0.41, 0, p.black],
    ],
    true,
  );
  b.turn(
    [s * 0.787, 3.247, -1.211],
    [s * 0.8, 0, 0.6],
    16,
    [
      [0.294, 0, 0, p.forest],
      [0.344, 0.597, 0, p.steel],
      [0.305, 0.649, 0, p.edge],
      [0.281, 0.653, 1, p.steel],
      [0.261, 0.351, 0, p.black],
    ],
    true,
  );
  for (let i = 0; i < 10; i++)
    b.boxes.push([p.black, 0.081, 0.319, 0.048, s * 1.082, 3.278, -2.978 + i * 0.106]);
}

export function aircraft() {
  const b = new BusDetails();
  skin(b);
  b.turn(
    [0, 1.337, -5.7],
    [0, 0, -1],
    16,
    [
      [0.259, 0, 0, p.leaf],
      [0.273, 0.116, 0, p.rubber],
      [0.256, 0.209, 0.5, p.steel],
      [0.171, 0.278, 0.9, p.lens],
      [0.082, 0.321, 1, p.glint],
    ],
    true,
  );
  b.boxes.push(
    [p.belly, 0.316, 0.17, 0.52, 0, 0.044, 0.065],
    [p.rubber, 0.257, 0.064, 0.463, 0, -0.045, 0.065],
    [p.red, 0.108, 0.043, 0.128, 0, -0.084, 0.118],
  );
  for (const s of sides) {
    b.tube(p.steel, 0.026, [s * 0.965, 0.456, -2.131], [s * 1.414, 0.021, -2.318]);
    b.tube(p.edge, 0.022, [s * 0.643, 0.622, -3.197], [s * 0.691, 0.137, -4.238]);
    b.boxes.push([p.steel, 0.456, 0.131, 1.881, s * 0.512, 0.088, 1.772]);
    for (let i = 0; i < 11; i++)
      b.boxes.push([p.rubber, 0.36, 0.037, 0.044, s * 0.512, 0.017, 1.033 + i * 0.131]);
    b.tube(p.edge, 0.031, [s * 0.976, 0.816, 3.664], [s * 0.699, 1.256, 4.234]);
    b.tube(p.steel, 0.033, [s * 1.29, 1.188, -4.768], [s * 1.79, 1.329, -5.732]);
  }
  tail(b);
  for (const s of sides) engines(b, s);
  b.turn(
    [0, 2.672, 0],
    [0, 1, 0],
    16,
    [
      [1.207, 0, 0, p.leaf],
      [0.983, 0.789, 0, p.leaf],
      [0.811, 1.017, 0.84, p.field],
      [0.228, 1.104, 1, p.steel],
      [0.197, 1.664, 0, p.steel],
      [0.444, 1.69, 0, p.rubber],
      [0.368, 1.865, 0.66, p.steel],
    ],
    true,
  );
  return b;
}
