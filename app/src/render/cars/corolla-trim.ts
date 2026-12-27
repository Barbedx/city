// E170 patrol sedan. Distances in metres from the model centre.
import { partClassByte, type PartClass } from '../../traffic/car-parts';
import type { CarGeometryData } from '../../traffic/car-wheels';
import type { Fittings, Point } from './car-fittings';
import { Fascia } from './fascia';

// At the turn of the Corolla nose the two triangles of a panel sometimes use
// different atlas projections. Reuse the existing front-facing corner at
// each position, only where the complete triangle lies under a headlight.
export function alignCorollaLamps({ positions: p, indices, uvs, colours }: CarGeometryData): void {
  if (!uvs) return;
  const front = new Map<string, number>();
  const side: number[] = [];
  const key = (v: number) => p.subarray(3 * v, 3 * v + 3).join();
  for (let v = 0; v < p.length / 3; v++) {
    if (
      p[3 * v + 2]! >= -2 ||
      Math.abs(p[3 * v]!) <= 0.715 ||
      p[3 * v + 1]! <= 0.55 ||
      p[3 * v + 1]! >= 0.7 ||
      colours[4 * v + 3] !== partClassByte('body')
    )
      continue;
    if (uvs[2 * v + 1]! < 0.5) front.set(key(v), v);
    else side.push(v);
  }
  const twin = new Map(side.map(v => [v, front.get(key(v))]));
  for (let i = 0; i < indices.length; i += 3) {
    const a = twin.get(indices[i]!);
    if (a === undefined) continue;
    const b = twin.get(indices[i + 1]!);
    const c = twin.get(indices[i + 2]!);
    if (b !== undefined && c !== undefined) indices.set([a, b, c], i);
  }
}

// Lower edge of the light pipe as it sweeps around the front wing.
// Each section spans the bottom to the top of the strip.
const GUIDE: readonly (readonly [Point, Point])[] = [
  [
    [0.47, 0.551, -2.262],
    [0.47, 0.557, -2.261],
  ],
  [
    [0.55, 0.562, -2.25],
    [0.55, 0.574, -2.245],
  ],
  [
    [0.655, 0.581, -2.215],
    [0.655, 0.593, -2.21],
  ],
  [
    [0.716, 0.592, -2.191],
    [0.716, 0.604, -2.187],
  ],
  [
    [0.765, 0.605, -2.149],
    [0.758, 0.62, -2.145],
  ],
  [
    [0.791, 0.638, -2.097],
    [0.783, 0.646, -2.099],
  ],
  [
    [0.805, 0.683, -2.027],
    [0.801, 0.684, -2.035],
  ],
];

function guide(mesh: Fittings, side: number) {
  const edge = (i: number, j: 0 | 1, depth: number): Point => {
    const [x, y, z] = GUIDE[i]![j];
    return [x * side, y, z + depth];
  };
  for (let i = 1; i < GUIDE.length; i++) {
    const a = side > 0 ? i - 1 : i,
      b = side > 0 ? i : i - 1;
    mesh.face('frontLamp', 0xe8f7ff, edge(a, 0, 0), edge(a, 1, 0), edge(b, 1, 0), edge(b, 0, 0));
    mesh.face(
      'chrome',
      0x70818e,
      edge(a, 0, 0.022),
      edge(a, 0, 0),
      edge(b, 0, 0),
      edge(b, 0, 0.022),
    );
  }
}

// Recessed, unlit fog lamps. Keep the beam source at the main headlamps.
function fogLamp(mesh: Fittings, fascia: Fascia, side: number) {
  const segments = 8;
  const circle = (i: number, r: number, d: number) => {
    const angle = (2 * i * Math.PI) / segments;
    return fascia.point(0.625 * side + r * Math.sin(angle), r * Math.cos(angle), d);
  };
  const rim = (a: number, b: number, z0: number, z1: number, part: PartClass, colour: number) => {
    for (let i = 0; i < segments; i++)
      mesh.face(
        part,
        colour,
        circle(i, a, z0),
        circle(i + 1, a, z0),
        circle(i + 1, b, z1),
        b ? circle(i, b, z1) : undefined,
      );
  };
  rim(0.05, 0.04, 0.002, 0.017, 'chrome', 0x98a9af);
  rim(0.04, 0.034, 0.017, 0.007, 'gloss', 0x29303c);
  rim(0.034, 0.016, 0.007, 0.012, 'chrome', 0x8995a5);
  rim(0.016, 0, 0.012, 0.014, 'gloss', 0xb7d3ec);
}

export function corollaNose(mesh: Fittings) {
  const lower = new Fascia(mesh, 0.357, -2.302, 0.168, -0.068);
  for (const side of [-1, 1]) {
    guide(mesh, side);
    fogLamp(mesh, lower, side);
    const a = side > 0 ? 0.505 : -0.696,
      b = side > 0 ? 0.696 : -0.505;
    lower.strip(a, b, -0.064, 0.06, 0.003, 0.003, 'trim', 0x11151b);
    lower.strip(a, b, -0.064, -0.056, 0.004, 0.009, 'chrome', 0x798795);
  }
  for (let i = -2; i <= 2; i++) {
    const x = 0.472 - i * 0.016;
    const y = 0.013 + i * 0.033;
    lower.strip(-x, x, y - 0.005, y + 0.005, 0.009, 0.005, 'trim', 0x41474e);
  }
}
