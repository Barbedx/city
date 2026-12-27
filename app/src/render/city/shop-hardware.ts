// Exposed sides, folded sills and pulls on the shop fronts. All pieces join the ordinary
// detail ranges in the tile worker, so the existing street distance and shadow rules apply.
import type { PageLook } from './page-format';
import type { SourcePart } from './page-source';

interface Mount {
  x: number;
  y: number;
  z: number;
  tx: number;
  tz: number;
}

// Local axes in metres: along the shop as seen from outside, up, out into the street.
type Point = readonly [number, number, number];
const CASING_M = 0.14;
const SILL_M = 0.12;
const KICKPLATE_M = 0.16;
const PULL_LENGTH_M = 0.48;
const PULL_RADIUS_M = 0.019;
const PULL_FROM_GLASS_M = 0.083;
const PULL_FROM_EDGE_M = 0.15;
const PULL_HEIGHT_M = 0.96;
const SIDES = 8;

export function shopHardware(part: 'board' | 'glazing') {
  const material = part === 'board' ? 'awning_metal_trim' : 'window_frame_metal_trim';
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];

  function vector(out: number[], origin: Mount, [u, v, d]: Point, translate: boolean): void {
    const { x, y, z, tx, tz } = origin;
    out.push(
      (translate ? x : 0) + tx * u - tz * d,
      (translate ? y : 0) + v,
      (translate ? z : 0) + tz * u + tx * d,
    );
  }

  function quad(origin: Mount, normal: Point, a: Point, b: Point, c: Point, d: Point): void {
    const start = positions.length / 3;
    for (const point of [a, b, c, d]) {
      vector(positions, origin, point, true);
      vector(normals, origin, normal, false);
    }
    indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
  }

  /** Omit the back against the wall, and the face where a sign is already there. */
  function folded(
    origin: Mount,
    x: number,
    y: number,
    width: number,
    height: number,
    back: number,
    face: number,
    open = false,
  ) {
    const l = x - width / 2,
      r = x + width / 2,
      b = y - height / 2,
      t = y + height / 2;
    if (!open) quad(origin, [0, 0, 1], [l, b, face], [r, b, face], [r, t, face], [l, t, face]);
    quad(origin, [0, 1, 0], [l, t, face], [r, t, face], [r, t, back], [l, t, back]);
    quad(origin, [0, -1, 0], [l, b, back], [r, b, back], [r, b, face], [l, b, face]);
    quad(origin, [1, 0, 0], [r, b, face], [r, b, back], [r, t, back], [r, t, face]);
    quad(origin, [-1, 0, 0], [l, b, back], [l, b, face], [l, t, face], [l, t, back]);
  }

  function handle(origin: Mount, x: number): void {
    const b = PULL_HEIGHT_M - PULL_LENGTH_M / 2,
      t = b + PULL_LENGTH_M;
    const edge = (angle: number, y: number): Point => [
      x + Math.sin(angle) * PULL_RADIUS_M,
      y,
      PULL_FROM_GLASS_M + Math.cos(angle) * PULL_RADIUS_M,
    ];
    const step = (Math.PI * 2) / SIDES;
    for (let i = 0; i < SIDES; i++) {
      const a = i * step,
        next = a + step;
      quad(
        origin,
        [Math.sin(a + step / 2), 0, Math.cos(a + step / 2)],
        edge(a, b),
        edge(next, b),
        edge(next, t),
        edge(a, t),
      );
    }
    for (const y of [b, t])
      folded(origin, x, y, 0.043, 0.038, -0.01, PULL_FROM_GLASS_M + PULL_RADIUS_M);
  }

  return {
    board(origin: Mount, width: number, height: number) {
      folded(origin, 0, 0, width, height, -CASING_M, 0, true);
    },
    ends(origin: Mount, width: number, height: number, depth: number) {
      // The exporter omits both end caps. Close the canopy where it projects past the sign.
      const r = width / 2,
        t = height / 2;
      quad(origin, [1, 0, 0], [r, -t, 0], [r, -t, -depth], [r, t, -depth], [r, t, 0]);
      quad(origin, [-1, 0, 0], [-r, -t, -depth], [-r, -t, 0], [-r, t, 0], [-r, t, -depth]);
    },
    door(origin: Mount, width: number, right: boolean) {
      folded(origin, 0, KICKPLATE_M / 2, width, KICKPLATE_M, -0.01, 0.018);
      folded(origin, 0, -0.023, width + 0.12, 0.046, -0.04, 0.11);
      handle(origin, (right ? -1 : 1) * (width / 2 - PULL_FROM_EDGE_M));
    },
    sill(origin: Mount, width: number) {
      folded(origin, 0, -0.013, width + 0.16, 0.045, -0.05, SILL_M);
    },
    append(parts: SourcePart[], looks: PageLook[]) {
      if (!indices.length) return;
      const look =
        looks.push({
          name: material,
          colour: [0.46, 0.46, 0.44, 1],
          metal: 0.65,
          rough: 0.38,
          glow: [0, 0, 0],
          image: null,
        }) - 1;
      parts.push({
        node: 'static/shop-hardware',
        material,
        look,
        positions: Float32Array.from(positions),
        normals: Float32Array.from(normals),
        uv: null,
        ambient: null,
        indices: Uint32Array.from(indices),
      });
    },
  };
}

export type ShopHardware = ReturnType<typeof shopHardware>;
