// What stays geometry on a shell: lamps (they light up at night), arch mouldings, mirrors and the
// registration plates.
import { PLATE_MATERIAL } from '../details';
import type { ModelTriangle } from '../mesh';
import type { Vec3 } from '../soup';
import { ARCH_GAP_M, type Profile, type Shape } from './loft';
import { BLACK, CHROME, type Look, PLASTIC, type Soup } from './soup';

export type P2 = readonly [number, number];
export type End = 'front' | 'rear';
/** Bottom-left, bottom-right, top-right, top-left as (x, y). */
export type Quad = readonly [P2, P2, P2, P2];

const LAMP_LIFT_M = 0.008;
const PLATE_LIFT_M = 0.014;
const CELL_M = 0.07;

const lerp = (p: P2, q: P2, t: number): P2 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
const span = (p: P2, q: P2): number => Math.hypot(q[0] - p[0], q[1] - p[1]);

/** A sheet that follows the end face of the body. */
export function patch(
  soup: Soup,
  p: Profile,
  end: End,
  [a, b, c, d]: Quad,
  look: Look,
  lift = LAMP_LIFT_M,
): void {
  const way = end === 'front' ? -1 : 1;
  const cells = (length: number): number => Math.max(1, Math.min(8, Math.ceil(length / CELL_M)));
  const across = cells(Math.max(span(a, b), span(d, c)));
  const up = cells(Math.max(span(a, d), span(b, c)));
  const at = (i: number, j: number): Vec3 => {
    const [x, y] = lerp(lerp(a, b, i / across), lerp(d, c, i / across), j / up);
    return [x, y, p.face(end, x, y) + lift * way];
  };
  for (let i = 0; i < across; i++)
    for (let j = 0; j < up; j++)
      soup.quad(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1), [0, 0, way], look);
}

/** The corners of the same patch on the other side of the car. */
export const mirrored = ([a, b, c, d]: Quad): Quad => {
  const flip = ([x, y]: P2): P2 => [-x, y];
  return [flip(b), flip(a), flip(d), flip(c)];
};

/** Mouldings around the wheel arches, standing `out` proud of the sheet. */
export function flares(
  soup: Soup,
  shape: Shape,
  half: number,
  width: number,
  out: number,
  look: Look = PLASTIC,
): void {
  const { radius } = shape.wheel;
  const inner = radius + ARCH_GAP_M - 0.01;
  const around = 16;
  for (const axle of shape.axles)
    for (const side of [1, -1])
      for (let i = 0; i < around; i++) {
        const at = (n: number, r: number, x: number): Vec3 => {
          const angle = (n / around) * Math.PI;
          return [
            x * side,
            radius + Math.sin(angle) * r,
            axle - shape.length / 2 - Math.cos(angle) * r,
          ];
        };
        const [o, x0, x1] = [inner + width, half - 0.07, half + out];
        soup.quad(
          at(i, inner, x1),
          at(i + 1, inner, x1),
          at(i + 1, o, x1),
          at(i, o, x1),
          [side, 0, 0],
          look,
        );
        soup.quad(at(i, o, x1), at(i + 1, o, x1), at(i + 1, o, x0), at(i, o, x0), [0, 1, 0], look);
        soup.quad(
          at(i, inner, x1),
          at(i + 1, inner, x1),
          at(i + 1, inner, x0),
          at(i, inner, x0),
          [0, -1, 0],
          look,
        );
      }
}

/** Rounded mirror shell with a rubber gasket and recessed reflective face. */
function head(soup: Soup, [x, y, z]: Vec3, side: number, cap: Look): void {
  const segments = 16;
  const ring = (i: number, size: number, depth: number): Vec3 => {
    const angle = (i * 2 * Math.PI) / segments;
    const u = Math.cos(angle);
    return [
      x + side * 0.085 * u * size,
      y + 0.059 * Math.sin(angle) * size - 0.009 * u * size,
      z + depth + u * 0.022 * size,
    ];
  };
  const rings = [
    [0, -0.074],
    [0.64, -0.062],
    [0.92, -0.035],
    [1, 0.012],
    [0.98, 0.041],
    [0.84, 0.044],
    [0.8, 0.036],
    [0, 0.04],
  ] as const;
  for (let i = 0; i < segments; i++) {
    const a = ((i + 0.5) * 2 * Math.PI) / segments;
    for (let j = 1; j < rings.length; j++) {
      const [r0, z0] = rings[j - 1]!,
        [r1, z1] = rings[j]!;
      const shell = j <= 3 && Math.sin(a) > -0.35 ? cap : BLACK;
      soup.quad(
        ring(i, r0, z0),
        ring(i + 1, r0, z0),
        ring(i + 1, r1, z1),
        ring(i, r1, z1),
        [side * Math.cos(a) * (z1 - z0), Math.sin(a) * (z1 - z0), r0 - r1],
        j === 7 ? CHROME : shell,
      );
    }
  }
}

/** Wing mirrors on stalks; `d`: distance from the nose. */
export function mirrors(
  soup: Soup,
  shape: Shape,
  d: number,
  y: number,
  half: number,
  cap: Look,
): void {
  const z = d - shape.length / 2;
  for (const side of [1, -1]) {
    soup.box([side * (half + 0.01), y - 0.045, z], [0.11, 0.035, 0.07], BLACK);
    head(soup, [side * (half + 0.085), y + 0.01, z], side, cap);
  }
}

/** A registration plate on an end face, `width` × `height` m, its middle at the height `y`. */
export function plate(
  p: Profile,
  end: End,
  y: number,
  width: number,
  height: number,
  bumperDepth = 0,
): ModelTriangle[] {
  const way = end === 'front' ? -1 : 1;
  // Clear of everything that sticks out behind it, leaning with the sheet.
  const depth = (at: number): number =>
    Math.max(...[-0.5, -0.25, 0, 0.25, 0.5].map(k => p.face(end, k * width, at) * way));
  const middle = depth(y);
  const edges = [-0.5, 0.5].map(k => depth(y + k * height));
  const lift = Math.max(0, middle - (edges[0]! + edges[1]!) / 2) + bumperDepth + PLATE_LIFT_M;
  const corner = (right: number, up: number) => ({
    // Seen from outside, the right edge is at −x behind the nose and at +x at the tail.
    p: [(right - 0.5) * width * way, y + (up - 0.5) * height, (edges[up]! + lift) * way] as Vec3,
    n: [0, 0, way] as Vec3,
    uv: [right, up] as [number, number],
  });
  const order = [
    [corner(0, 0), corner(1, 0), corner(1, 1)],
    [corner(0, 0), corner(1, 1), corner(0, 1)],
  ];
  return order.map(corners => ({
    corners: corners as ModelTriangle['corners'],
    material: PLATE_MATERIAL,
    image: -1,
    part: 'plate',
    colour: [1, 1, 1],
  }));
}
