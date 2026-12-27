// Fixed fittings of a tracked carrier. One draw including the recessed hubs,
// glacis, hinges, headlamp cages and louvres. Treads and turret move separately.
import { TRACK_M } from '../../army/armour';
import { BusDetails } from '../bus-details';
import { marker, paint as p, patches, sides } from './paint';

function runningGear(b: BusDetails, s: number) {
  for (let i = 0; i < 8; i++) {
    const end = i === 0 || i === 7;
    const z = (i - 3.5) * 0.757;
    const radius = end ? 0.381 : 0.336;
    const y = end ? 0.511 : 0.448;
    b.turn(
      [s * TRACK_M, y, z],
      [s, 0, 0],
      16,
      [
        [radius - 0.017, -0.175, 0, p.rubber],
        [radius, -0.13, 0, p.rubber],
        [radius, 0.136, 0, p.rubber],
        [radius - 0.015, 0.17, 0.85, p.steel],
        [radius - 0.061, 0.17, 1, p.forest],
        [radius - 0.088, 0.142, 0.4, p.leaf],
        [0.115, 0.142, 1, p.leaf],
        [0.091, 0.199, 0.44, p.field],
        [0.075, 0.209, 1, p.sun],
      ],
      true,
    );
    for (let n = 0; n < 6; n++) {
      const a = (n * Math.PI) / 3,
        r = end ? 0.208 : 0.158;
      b.boxes.push([
        end ? p.black : p.edge,
        0.02,
        end ? 0.065 : 0.022,
        end ? 0.065 : 0.022,
        s * (TRACK_M + 0.151),
        y + Math.sin(a) * r,
        z + Math.cos(a) * r,
      ]);
    }
  }
  for (const z of [-1.6, 0, 1.6])
    b.turn(
      [s * TRACK_M, 0.785, z],
      [s, 0, 0],
      10,
      [
        [0.12, -0.15, 0, p.rubber],
        [0.12, 0.146, 0, p.rubber],
        [0.085, 0.152, 1, p.forest],
      ],
      true,
    );
}

function skirt(b: BusDetails, s: number) {
  b.boxes.push(
    [p.leaf, 0.78, 0.085, 6.45, 1.327 * s, 1.043, 0],
    [p.forest, 0.146, 0.498, 6.22, 1.593 * s, 1.175, 0.068],
    [p.rubber, 0.684, 0.275, 0.04, 1.361 * s, 0.882, 3.187],
  );
  for (let i = 0; i < 11; i++) {
    const z = (i - 5) * 0.557;
    b.boxes.push(
      [i % 4 === 0 ? p.leaf : p.field, 0.114, 0.544, 0.546, 1.669 * s, 1.141, z],
      [p.sun, 0.115, 0.041, 0.516, 1.66 * s, 1.425, z],
      [p.steel, 0.048, 0.064, 0.082, 1.717 * s, 1.359, z - 0.188],
      [p.edge, 0.048, 0.023, 0.052, 1.721 * s, 1.356, z - 0.188],
    );
  }
  for (const z of [-2.27, -0.34, 1.97]) patches(b, s, 1.728, 1.122, z, 0.119);
  marker(b, s, 1.731, 1.12, 0.827, 0.407);
  // Overhanging fender and its sloped rubber flap in front of the track.
  b.panel(
    p.leaf,
    [s * 1.01, 1.12, -2.729],
    [s * 1.71, 1.12, -2.729],
    [s * 1.71, 1.008, -3.285],
    [s * 1.01, 1.008, -3.285],
    [0, 1, -1],
  );
  b.panel(
    p.rubber,
    [s * 1.013, 1.01, -3.284],
    [s * 1.7, 1.01, -3.284],
    [s * 1.7, 0.774, -3.308],
    [s * 1.013, 0.774, -3.308],
    [0, 0, -1],
  );
  const x = s * 1.238;
  b.turn(
    [x, 1.212, -2.963],
    [0, 0, -1],
    14,
    [
      [0.142, 0, 0, p.forest],
      [0.134, 0.171, 0, p.leaf],
      [0.126, 0.18, 1, p.steel],
      [0.099, 0.182, 1, p.edge],
      [0.084, 0.211, 1, s > 0 ? p.lamp : p.lens],
    ],
    true,
  );
  for (const u of [-0.168, 0.168])
    b.tube(p.steel, 0.018, [x + u, 1.058, -3.198], [x + u, 1.397, -3.115]);
  b.tube(p.steel, 0.018, [x - 0.168, 1.397, -3.115], [x + 0.168, 1.397, -3.115]);
  b.boxes.push(
    [p.rubber, 0.215, 0.115, 0.04, 1.387 * s, 1.247, 3.184],
    [p.red, 0.154, 0.061, 0.035, 1.387 * s, 1.247, 3.21],
  );
}

export function tankHull() {
  const b = new BusDetails();
  b.boxes.push(
    [p.forest, 2.14, 0.59, 5.83, 0, 0.721, 0.185],
    [p.field, 2.29, 0.624, 4.467, 0, 1.219, 0.74],
    [p.rubber, 2.012, 0.571, 0.227, 0, 0.982, 3.08],
  );
  for (const s of sides) {
    b.boxes.push(
      [p.leaf, 0.508, 0.11, 1.76, s * 1.35, 1.446, 1.899],
      [p.field, 0.39, 0.057, 1.64, s * 1.35, 1.518, 1.899],
    );
    for (const z of [1.316, 1.811, 2.426])
      b.boxes.push([p.steel, 0.42, 0.084, 0.053, s * 1.35, 1.524, z]);
    for (const z of [-2.633, -0.746, 1.149, 2.767]) {
      b.tube(p.steel, 0.029, [s * 1.28, 1.386, z], [s * 1.42, 1.573, z]);
      b.tube(p.edge, 0.033, [s * 1.42, 1.573, z], [s * 1.42, 1.573, z + 0.29]);
      b.tube(p.steel, 0.029, [s * 1.42, 1.573, z + 0.29], [s * 1.28, 1.385, z + 0.29]);
    }
    b.turn(
      [s * 0.797, 0.68, -3.04],
      [0, 0, -1],
      10,
      [
        [0.106, 0, 0, p.steel],
        [0.103, 0.139, 0, p.leaf],
        [0.08, 0.153, 1, p.edge],
        [0.071, 0.1, 0, p.black],
      ],
      true,
    );
    runningGear(b, s);
    skirt(b, s);
    b.panel(
      p.forest,
      [s * 1.069, 0.431, -2.736],
      [s * 1.069, 0.92, -3.311],
      [s * 1.069, 1.522, -1.487],
      [s * 1.069, 1.423, -1.45],
      [s, 0, 0],
    );
    for (let i = 0; i < 14; i++) {
      const z = 1.621 + i * 0.095;
      b.boxes.push(
        [p.steel, 0.873, 0.042, 0.071, s * 0.482, 1.548, z],
        [p.edge, 0.843, 0.019, 0.016, s * 0.482, 1.566, z],
      );
    }
    b.turn(
      [s * 1.083, 1.135, 2.98],
      [0, 0, 1],
      14,
      [
        [0.128, 0, 0, p.rubber],
        [0.128, 0.28, 0, p.steel],
        [0.106, 0.282, 1, p.edge],
        [0.1, 0.184, 0, p.black],
      ],
      true,
    );
  }
  b.panel(
    p.leaf,
    [-1.07, 0.43, -2.725],
    [1.07, 0.43, -2.725],
    [1.07, 0.93, -3.302],
    [-1.07, 0.93, -3.302],
    [0, -1, -1],
  );
  b.panel(
    p.forest,
    [-1.074, 0.922, -3.3],
    [1.074, 0.922, -3.3],
    [1.074, 1.524, -1.482],
    [-1.074, 1.524, -1.482],
    [0, 1, -1],
  );
  for (let col = 0; col < 6; col++)
    for (let row = 0; row < 5; row++)
      b.pad(
        (col + row) % 4 ? p.field : p.sun,
        p.leaf,
        [(col - 2.5) * 0.34, 1.043 + 0.107 * row, -3.151 + 0.319 * row],
        0.335,
        0.325,
        0.112,
        1.245,
      );
  for (let i = 0; i < 7; i++)
    b.boxes.push([p.steel, 1.969, 0.031, 0.066, 0, 0.764 + i * 0.074, 3.222]);
  return b.data();
}
