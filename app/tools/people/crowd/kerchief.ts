import { REGION } from '../../../src/render/avatars/crowd-format';
import { BONE } from '../../../src/render/avatars/people-bones';
import type { HeadMap } from './head-map';
import { add, ellipsoid, grid, join, mix, rigid, smooth, tube, type Vec3 } from './mesh-kit';

// The bias edge frames the face. Below the ears the sides draw in to the knot,
// but the back falls past the hair instead of turning in under the skull.
export function kerchief(head: HeadMap, player: boolean) {
  const s = head.size;
  const paint = { skin: rigid(BONE.head), region: player ? REGION.kerchief : REGION.accent };
  const rows = player ? 13 : 8;
  const columns = player ? 32 : 20;
  const cloth = Array.from({ length: rows + 1 }, (_, r) =>
    Array.from({ length: columns }, (_, c): Vec3 => {
      const t = r / rows;
      const a = (2 * Math.PI * c) / columns;
      const front = Math.cos(a);
      const back = smooth(0.5, -0.85, front);
      const side = smooth(0.84, 0.23, front);
      const down = t * mix(0.87, 2.42, side);
      const folds = (0.096 * Math.sin(7 * a + 1.6 * t) + 0.048 * Math.cos(11 * a - t)) * t;
      const lift = mix(0.34, 0.245, t) + back * 0.31 * smooth(0, 1.5, down) + folds;
      const p = head.at(a, Math.min(down, 1.65), s * lift);
      const fall = smooth(1.42, 2.42, down);
      p[0] *= 1 - (0.31 - back * 0.34) * fall;
      p[1] -= s * (Math.max(0, down - 1.65) * 1.28 + fall * back * (0.28 + 0.25 * back));
      p[2] += s * (fall * (0.49 - 0.73 * back) - 0.13 * back * t);
      return p;
    }),
  );
  const chin = head.at(0, 2.39, 0.18 * s);
  const tie = (side: number) => {
    const edge = cloth[rows]!;
    const cheek = edge[side > 0 ? columns / 4 : (3 * columns) / 4]!;
    const tip = add(chin, [side * 0.34 * s, -(side > 0 ? 0.48 : 0.37) * s, 0.16 * s]);
    const end = add(chin, [side * 0.095 * s, 0, 0]);
    return join(
      tube(
        [cheek, add(chin, [side * 0.46 * s, 0.09 * s, -0.12 * s]), end],
        [0.12 * s, 0.105 * s, 0.068 * s],
        7,
        paint,
      ),
      tube(
        [end, add(chin, [side * 0.29 * s, -0.17 * s, 0.12 * s]), tip],
        [0.044 * s, 0.094 * s, 0.018 * s],
        6,
        paint,
      ),
    );
  };
  return join(
    grid(cloth, true, paint),
    tie(1),
    tie(-1),
    ellipsoid(
      chin,
      [0.16 * s, 0.13 * s, 0.14 * s],
      8,
      5,
      player ? { ...paint, region: REGION.knot } : paint,
    ),
  );
}
