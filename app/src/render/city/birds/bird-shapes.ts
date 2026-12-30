// The body of the pigeon as triangles: rings along the body, flat wings and tail. One buffer may hold
// several kinds, so one draw shows them; the shader folds away the others. Pure. The beak points to -z, up is y, the feet stand on 0.
import type { BirdKind } from '../../../nature/birds/bird';

/** Moving parts; the shader turns them. */
export const PART = {
  body: 0,
  head: 1,
  wingLeft: 2,
  wingRight: 3,
  legLeft: 4,
  legRight: 5,
  shadow: 6,
};
/** Colours of a coat, in the order of `COATS`. */
export const ROLE = { body: 0, wing: 1, neck: 2, tail: 3, beak: 4, leg: 5, comb: 6, eye: 7 };
export const ROLES = 8;
export const KINDS: readonly BirdKind[] = ['pigeon'];
/** Floats of a vertex: place, normal, part, role, kind. */
export const VERTEX_FLOATS = 9;

/** Joints: neck, hips and shoulders y, z; half the space between the legs; full wing, m. */
export const JOINTS: Readonly<
  Record<
    BirdKind,
    { neck: [number, number]; hip: [number, number]; shoulder: [number, number, number] }
  >
> = {
  pigeon: { neck: [0.15, -0.085], hip: [0.075, 0.015], shoulder: [0.04, 0.15, -0.03] },
};

type Vec = readonly [number, number, number];
/** z, y of the middle, half width, half height, role. */
type Ring = readonly [z: number, y: number, w: number, h: number, role: number];
const SIDES = 8;

class Mesh {
  readonly out: number[] = [];
  constructor(private readonly kind: number) {}

  tri(a: Vec, b: Vec, c: Vec, part: number, role: number, normals?: readonly Vec[]): void {
    const u = b.map((v, i) => v - a[i]!) as unknown as Vec;
    const w = c.map((v, i) => v - a[i]!) as unknown as Vec;
    const flat: Vec = [
      u[1] * w[2] - u[2] * w[1],
      u[2] * w[0] - u[0] * w[2],
      u[0] * w[1] - u[1] * w[0],
    ];
    if (Math.hypot(...flat) < 1e-9) return;
    [a, b, c].forEach((v, i) => {
      const n = normals?.[i] ?? flat;
      const length = Math.hypot(...n) || 1;
      this.out.push(...v, n[0] / length, n[1] / length, n[2] / length, part, role, this.kind);
    });
  }

  /** A closed skin over rings. */
  loft(rings: readonly Ring[], part: number): void {
    const at = ([z, y, w, h]: Ring, k: number): Vec => {
      const angle = (k / SIDES) * Math.PI * 2;
      return [Math.sin(angle) * w, y + Math.cos(angle) * h, z];
    };
    const normal = (k: number): Vec => {
      const angle = (k / SIDES) * Math.PI * 2;
      return [Math.sin(angle), Math.cos(angle), 0];
    };
    for (let i = 0; i + 1 < rings.length; i++) {
      const [a, b] = [rings[i]!, rings[i + 1]!];
      for (let k = 0; k < SIDES; k++) {
        const [n, m] = [normal(k), normal(k + 1)];
        this.tri(at(a, k), at(b, k), at(b, k + 1), part, a[4], [n, n, m]);
        this.tri(at(a, k), at(b, k + 1), at(a, k + 1), part, a[4], [n, m, m]);
      }
    }
  }

  /** A flat outline as a fan. */
  plate(points: readonly Vec[], part: number, role: number): void {
    for (let i = 1; i + 1 < points.length; i++)
      this.tri(points[0]!, points[i]!, points[i + 1]!, part, role);
  }

  legs(x: number, y: number, z: number, thick: number, foot: number): void {
    for (const side of [-1, 1]) {
      const part = side < 0 ? PART.legLeft : PART.legRight;
      for (const [dx, dz] of [
        [thick, 0],
        [0, thick],
      ] as const)
        this.plate(
          [
            [side * x - dx, y, z - dz],
            [side * x + dx, y, z + dz],
            [side * x + dx, 0.004, z + dz],
            [side * x - dx, 0.004, z - dz],
          ],
          part,
          ROLE.leg,
        );
      for (const toe of [-0.5, 0, 0.5, Math.PI])
        this.tri(
          [side * x - thick, 0.006, z],
          [side * x + thick, 0.006, z],
          [side * x + Math.sin(toe) * foot, 0.003, z - Math.cos(toe) * foot * (toe > 1 ? 0.5 : 1)],
          part,
          ROLE.leg,
        );
    }
  }

  /** Spread wings; the shader folds them. Chord at the body, half span. */
  wings([x, y, z]: Vec, chord: number, span: number): void {
    for (const side of [-1, 1]) {
      const at = (out: number, back: number): Vec => [side * (x + out * span), y, z + back * chord];
      const part = side < 0 ? PART.wingLeft : PART.wingRight;
      this.plate([at(0, -0.1), at(0.4, -0.3), at(0.45, 0.75), at(0, 0.95)], part, ROLE.wing);
      this.plate(
        [at(0.4, -0.3), at(0.75, -0.12), at(1, 0.45), at(0.8, 0.62), at(0.45, 0.75)],
        part,
        ROLE.tail,
      );
    }
  }

  /** A soft round shade: the shader lays it on the ground. */
  shadow(halfWidth: number, halfLength: number): void {
    const at = (x: number, z: number): Vec => [x * halfWidth, 0, z * halfLength];
    this.tri(at(-1, -1), at(1, -1), at(1, 1), PART.shadow, 0, [at(-1, -1), at(1, -1), at(1, 1)]);
    this.tri(at(-1, -1), at(1, 1), at(-1, 1), PART.shadow, 0, [at(-1, -1), at(1, 1), at(-1, 1)]);
  }

  eyes(x: number, y: number, z: number, size: number): void {
    for (const side of [-1, 1])
      this.plate(
        [
          [side * x, y, z - size],
          [side * x, y + size, z],
          [side * x, y, z + size],
          [side * x, y - size, z],
        ],
        PART.head,
        ROLE.eye,
      );
  }

  beak(y: number, z: number, wide: number, long: number): void {
    const tip: Vec = [0, y - long * 0.25, z - long];
    const rim: Vec[] = [
      [-wide, y, z],
      [0, y + wide, z],
      [wide, y, z],
      [0, y - wide, z],
    ];
    rim.forEach((a, i) => this.tri(a, rim[(i + 1) % 4]!, tip, PART.head, ROLE.beak));
  }
}

function pigeonMesh(): number[] {
  const m = new Mesh(0);
  const { body, wing, neck, tail } = ROLE;
  m.shadow(0.1, 0.17);
  m.loft(
    [
      [-0.115, 0.125, 0.004, 0.004, body],
      [-0.1, 0.122, 0.034, 0.036, body],
      [-0.06, 0.115, 0.052, 0.052, body],
      [-0.01, 0.112, 0.058, 0.053, wing],
      [0.05, 0.113, 0.05, 0.043, wing],
      [0.11, 0.114, 0.03, 0.024, tail],
      [0.14, 0.114, 0.012, 0.01, tail],
    ],
    PART.body,
  );
  m.plate(
    [
      [-0.016, 0.116, 0.1],
      [0.016, 0.116, 0.1],
      [0.032, 0.106, 0.2],
      [-0.032, 0.106, 0.2],
    ],
    PART.body,
    tail,
  );
  // Two dark bars across the closed wing.
  for (const side of [-1, 1])
    for (const z of [0.03, 0.065])
      m.plate(
        [
          [side * 0.054, 0.145, z - 0.014],
          [side * 0.0585, 0.112, z + 0.006],
          [side * 0.0565, 0.108, z + 0.016],
          [side * 0.052, 0.143, z - 0.002],
        ],
        PART.body,
        tail,
      );
  m.loft(
    [
      [-0.055, 0.125, 0.034, 0.036, neck],
      [-0.09, 0.158, 0.028, 0.03, neck],
      [-0.107, 0.192, 0.021, 0.021, body],
      [-0.122, 0.206, 0.02, 0.02, body],
      [-0.14, 0.204, 0.012, 0.012, body],
      [-0.146, 0.202, 0.003, 0.003, body],
    ],
    PART.head,
  );
  m.eyes(0.0208, 0.208, -0.123, 0.005);
  m.beak(0.203, -0.142, 0.006, 0.022);
  m.legs(0.02, 0.08, 0.015, 0.0035, 0.032);
  m.wings(JOINTS.pigeon.shoulder, 0.12, 0.29);
  return m.out;
}

/** The shades come first: the birds stand on them. */
export function birdVertices(): Float32Array {
  return new Float32Array(pigeonMesh());
}
