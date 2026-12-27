// US facelift. Lens outlines, reflectors and slats follow the curved bumper in metres.
import { profileOf } from './loft';
import { mirrored, type End, type Quad } from './details';
import { AMBER, BLACK, CHROME, HEADLAMP, PLASTIC, TAILLAMP, lacquer, type Look } from './soup';
import type { Kit } from './types';

const graphite = lacquer(0.022, 0.026, 0.035);
const reflector = lacquer(0.24, 0.29, 0.34);
const ruby = lacquer(0.38, 0.008, 0.012);

export function jettaDetails({ shape, soup, patch }: Kit): void {
  const p = profileOf(shape);
  const pair = (end: End, corners: Quad, look: Look, lift: number) => {
    patch(end, corners, look, lift);
    patch(end, mirrored(corners), look, lift);
  };
  // A pair of coaxial reflector cups, with separate bulbs and retaining rings.
  function ring(x: number, y: number, inner: number, outer: number, look: Look, lift: number) {
    const at = (i: number, r: number): [number, number, number] => {
      const u = x + Math.cos((i * Math.PI) / 10) * r,
        v = y + Math.sin((i * Math.PI) / 10) * r;
      return [u, v, p.face('front', u, v) - lift];
    };
    for (let i = 0; i < 20; i++)
      soup.quad(at(i, inner), at(i, outer), at(i + 1, outer), at(i + 1, inner), [0, 0, -1], look);
  }
  // Dark surrounds, polished eyebrows and amber side markers.
  pair(
    'front',
    [
      [0.421, 0.558],
      [0.741, 0.581],
      [0.771, 0.72],
      [0.43, 0.714],
    ],
    BLACK,
    0.012,
  );
  pair(
    'front',
    [
      [0.438, 0.573],
      [0.732, 0.595],
      [0.752, 0.704],
      [0.445, 0.698],
    ],
    reflector,
    0.016,
  );
  pair(
    'front',
    [
      [0.433, 0.684],
      [0.756, 0.69],
      [0.758, 0.704],
      [0.432, 0.7],
    ],
    CHROME,
    0.022,
  );
  pair(
    'front',
    [
      [0.72, 0.591],
      [0.745, 0.596],
      [0.758, 0.687],
      [0.735, 0.684],
    ],
    AMBER,
    0.023,
  );
  pair(
    'front',
    [
      [0.449, 0.578],
      [0.688, 0.594],
      [0.69, 0.604],
      [0.449, 0.588],
    ],
    HEADLAMP,
    0.025,
  );
  for (const sign of [-1, 1]) {
    for (const [centre, r] of [
      [0.513, 0.045],
      [0.635, 0.041],
    ] as const) {
      const x = centre * sign;
      ring(x, 0.636, 0, r, graphite, 0.024);
      ring(x, 0.636, 0.9 * r, r, reflector, 0.026);
      ring(x, 0.636, 0.48 * r, 0.76 * r, reflector, 0.028);
      ring(x, 0.636, 0, 0.32 * r, HEADLAMP, 0.03);
    }
  }
  // Bumper intake and two recessed fog lamps.
  patch(
    'front',
    [
      [-0.716, 0.279],
      [0.716, 0.279],
      [0.627, 0.403],
      [-0.627, 0.403],
    ],
    BLACK,
    0.01,
  );
  for (const y of [0.289, 0.323, 0.357, 0.391])
    patch(
      'front',
      [
        [-0.6, y],
        [0.6, y],
        [0.6, y + 0.009],
        [-0.6, y + 0.009],
      ],
      PLASTIC,
      0.018,
    );
  pair(
    'front',
    [
      [0.473, 0.274],
      [0.72, 0.295],
      [0.723, 0.396],
      [0.505, 0.373],
    ],
    graphite,
    0.013,
  );
  pair(
    'front',
    [
      [0.48, 0.276],
      [0.719, 0.298],
      [0.716, 0.309],
      [0.485, 0.287],
    ],
    CHROME,
    0.02,
  );
  for (const x of [-0.651, 0.651]) {
    ring(x, 0.342, 0, 0.034, CHROME, 0.021);
    ring(x, 0.342, 0, 0.027, reflector, 0.024);
  }
  // Layer the bright horizontal bars around the central badge.
  for (const y of [0.582, 0.632, 0.683]) {
    pair(
      'front',
      [
        [0.085, y],
        [0.438, y],
        [0.438, y + 0.011],
        [0.085, y + 0.011],
      ],
      CHROME,
      0.012,
    );
  }
  // Split lenses on the boot lid and rear quarters.
  pair(
    'rear',
    [
      [0.36, 0.826],
      [0.749, 0.814],
      [0.752, 0.991],
      [0.337, 0.978],
    ],
    BLACK,
    0.012,
  );
  pair(
    'rear',
    [
      [0.369, 0.836],
      [0.742, 0.825],
      [0.745, 0.98],
      [0.348, 0.967],
    ],
    ruby,
    0.016,
  );
  for (const y of [0.847, 0.87, 0.944])
    pair(
      'rear',
      [
        [0.384, y],
        [0.726, y - 0.008],
        [0.726, y + 0.007],
        [0.382, y + 0.015],
      ],
      TAILLAMP,
      0.019,
    );
  pair(
    'rear',
    [
      [0.405, 0.883],
      [0.553, 0.879],
      [0.553, 0.904],
      [0.398, 0.909],
    ],
    CHROME,
    0.021,
  );
  pair(
    'rear',
    [
      [0.58, 0.832],
      [0.591, 0.831],
      [0.588, 0.985],
      [0.577, 0.985],
    ],
    BLACK,
    0.022,
  );
  pair(
    'rear',
    [
      [0.607, 0.888],
      [0.726, 0.884],
      [0.726, 0.926],
      [0.604, 0.929],
    ],
    TAILLAMP,
    0.021,
  );
  pair(
    'rear',
    [
      [0.482, 0.417],
      [0.69, 0.412],
      [0.69, 0.445],
      [0.48, 0.448],
    ],
    ruby,
    0.018,
  );
  for (const sign of [-1, 1]) {
    // Arched handles above a shadow line and a bright rocker trim.
    for (const [d, y] of [
      [2.38, 0.936],
      [3.3, 0.965],
    ] as const) {
      const z = d - shape.length / 2;
      const x = p.half(d);
      soup.box([sign * (x - 0.013), y - 0.008, z], [0.023, 0.037, 0.17], BLACK);
      soup.box([sign * (x + 0.001), y + 0.005, z], [0.019, 0.024, 0.157], CHROME);
    }
    soup.box([sign * 0.861, 0.274, -0.05], [0.026, 0.047, 1.78], PLASTIC);
    soup.box([sign * 0.876, 0.295, -0.05], [0.014, 0.009, 1.78], CHROME);
  }
  for (const x of [-0.54, -0.455])
    soup.drum([x, 0.351, 2.27], 0.034, 0.09, 1, CHROME, BLACK, 16, 0);
}
