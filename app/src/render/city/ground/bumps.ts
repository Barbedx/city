// The map holds every speed bump as a level plate at one height above the bare terrain. On a
// slope the street comes out through its upper side and the lower one hangs in the air. Lay the
// plates on the street instead, wherever it goes. Pure, runs in the worker.
import { surfaceHeightAt, type PreparedSurface } from '../../../drive/surface-arrays';
import { weld } from '../page-pieces';
import type { SourcePart } from '../page-source';

/** Height of the top over the street, as the map has it on level ground. */
const LIFT_M = 0.1;
/** Longest edge of a laid plate: the street bends under it. */
const CELL_M = 0.6;

type Corners = readonly [own: number, left: number, right: number, across: number];

/** Pairs of triangles that share an edge and face the same way: the plates and their front edges. */
function rectangles({ positions: p, indices }: SourcePart): Corners[] | null {
  const place = weld(p);
  const facing = (t: number): number[] => {
    const [a, b, c] = [indices[t]! * 3, indices[t + 1]! * 3, indices[t + 2]! * 3] as const;
    const [ux, uy, uz] = [p[b]! - p[a]!, p[b + 1]! - p[a + 1]!, p[b + 2]! - p[a + 2]!] as const;
    const [vx, vy, vz] = [p[c]! - p[a]!, p[c + 1]! - p[a + 1]!, p[c + 2]! - p[a + 2]!] as const;
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx] as const;
    const length = Math.hypot(...n) || 1;
    return n.map(v => v / length);
  };
  const open = new Map<string, { t: number; k: number; n: number[] }>();
  const taken = new Set<number>();
  const found: Corners[] = [];
  for (let t = 0; t + 2 < indices.length; t += 3) {
    const n = facing(t);
    const edges = [0, 1, 2].map(k => {
      const ends = [1, 2].map(i => place[indices[t + ((k + i) % 3)]!]!);
      return ends.sort((a, b) => a - b).join();
    });
    const k = edges.findIndex(edge => {
      const other = open.get(edge);
      return other && !taken.has(other.t) && n.every((v, i) => Math.abs(v - other.n[i]!) < 0.3);
    });
    if (k < 0) {
      edges.forEach((edge, i) => open.set(edge, { t, k: i, n }));
      continue;
    }
    const other = open.get(edges[k]!)!;
    taken.add(other.t);
    const corner = (i: number): number => indices[other.t + ((other.k + i) % 3)]!;
    found.push([corner(0), corner(1), corner(2), indices[t + k]!]);
  }
  return found.length * 6 === indices.length ? found : null;
}

type Bounds = readonly [x0: number, z0: number, x1: number, z1: number];

/** Height of the street; past the rim of the tile it goes on as steep as it comes there. */
function streetAt(ground: PreparedSurface, bounds: Bounds, x: number, z: number): number | null {
  const here = surfaceHeightAt(ground, x, z);
  if (here !== null) return here;
  const rimX = Math.min(bounds[2], Math.max(bounds[0], x));
  const rimZ = Math.min(bounds[3], Math.max(bounds[1], z));
  if (rimX === x && rimZ === z) return null;
  const rim = surfaceHeightAt(ground, rimX, rimZ);
  const inside = surfaceHeightAt(ground, 2 * rimX - x, 2 * rimZ - z);
  return rim === null || inside === null ? null : 2 * rim - inside;
}

interface Laid {
  corners: Corners;
  across: number;
  along: number;
  /** Heights of its grid, row by row; null where there is no street under some of it. */
  heights: number[] | null;
}

const sharesAt = (s: number, t: number) => [(1 - s) * (1 - t), s * (1 - t), (1 - s) * t, s * t];

const mix = (
  values: ArrayLike<number>,
  corners: Corners,
  shares: readonly number[],
  width: number,
  k: number,
): number => corners.reduce((sum, v, c) => sum + values[v * width + k]! * shares[c]!, 0);

function lay(part: SourcePart, corners: Corners, ground: PreparedSurface, bounds: Bounds): Laid {
  const p = part.positions;
  const [own, left, right] = corners;
  const cells = (to: number): number =>
    Math.ceil(Math.hypot(p[to * 3]! - p[own * 3]!, p[to * 3 + 2]! - p[own * 3 + 2]!) / CELL_M) || 1;
  const [across, along] = [cells(left), cells(right)];
  const top = Math.max(...corners.map(v => p[v * 3 + 1]!));
  const heights: number[] = [];
  for (let j = 0; j <= along; j++)
    for (let i = 0; i <= across; i++) {
      const shares = sharesAt(i / across, j / along);
      const at = (k: number): number => mix(p, corners, shares, 3, k);
      const street = streetAt(ground, bounds, at(0), at(2));
      if (street === null) return { corners, across, along, heights: null };
      heights.push(street + LIFT_M + at(1) - top);
    }
  return { corners, across, along, heights };
}

/** Whether the middle of a plate lies on another one, seen from above. */
function liesOn(plate: Laid, of: SourcePart, base: Laid, under: SourcePart): boolean {
  const [x, z] = [0, 2].map(k => mix(of.positions, plate.corners, sharesAt(0.5, 0.5), 3, k));
  const p = under.positions;
  const [o, a, b] = base.corners.map(v => v * 3) as [number, number, number, number];
  const [ax, az, bx, bz] = [
    p[a]! - p[o]!,
    p[a + 2]! - p[o + 2]!,
    p[b]! - p[o]!,
    p[b + 2]! - p[o + 2]!,
  ];
  const [px, pz] = [x! - p[o]!, z! - p[o + 2]!];
  const area = ax * bz - az * bx;
  const s = (px * bz - pz * bx) / area;
  const t = (ax * pz - az * px) / area;
  // The front edges stand right on its rim.
  return Math.min(s, t) > -0.02 && Math.max(s, t) < 1.02;
}

function cut(part: SourcePart, plates: readonly Laid[]): void {
  const { positions: p, normals, uv, ambient } = part;
  const out = { positions: [], normals: [], uv: [], ambient: [], indices: [] } as Record<
    'positions' | 'normals' | 'uv' | 'ambient' | 'indices',
    number[]
  >;
  for (const { corners, heights, ...size } of plates) {
    const [across, along] = heights ? [size.across, size.along] : [1, 1];
    const first = out.positions.length / 3;
    for (let j = 0; j <= along; j++)
      for (let i = 0; i <= across; i++) {
        const shares = sharesAt(i / across, j / along);
        const at = (values: ArrayLike<number>, width: number, k: number): number =>
          mix(values, corners, shares, width, k);
        const y = heights ? heights[j * (across + 1) + i]! : at(p, 3, 1);
        out.positions.push(at(p, 3, 0), y, at(p, 3, 2));
        out.normals.push(at(normals, 3, 0), at(normals, 3, 1), at(normals, 3, 2));
        if (uv) out.uv.push(at(uv, 2, 0), at(uv, 2, 1));
        if (ambient) out.ambient.push(Math.round(at(ambient, 1, 0)));
        if (i === across || j === along) continue;
        const a = first + j * (across + 1) + i;
        const b = a + across + 1;
        out.indices.push(a, a + 1, b, a + 1, b + 1, b);
      }
  }
  part.positions = Float32Array.from(out.positions);
  part.normals = Float32Array.from(out.normals);
  if (uv) part.uv = Float32Array.from(out.uv);
  if (ambient) part.ambient = Uint8Array.from(out.ambient);
  part.indices = Uint32Array.from(out.indices);
}

/**
 * Cuts the bumps of a tile into cells and lays them on the street. `parts`: the yellow tops and
 * the black bands, which stay together: a bump without a street under all of it stays level.
 */
export function drapeBumps(
  parts: readonly SourcePart[],
  ground: PreparedSurface,
  bounds: Bounds,
): void {
  const bumps: { part: SourcePart; plates: Laid[] }[] = [];
  for (const part of parts) {
    const found = rectangles(part);
    // Bands on the street and a level top, or the other way round, would come apart.
    if (!found) return;
    bumps.push({ part, plates: found.map(corners => lay(part, corners, ground, bounds)) });
  }
  const all = bumps.flatMap(({ part, plates }) => plates.map(plate => ({ part, plate })));
  for (const top of all.filter(({ part }) => part.material === 'bump_yellow')) {
    const bump = all.filter(({ part, plate }) => liesOn(plate, part, top.plate, top.part));
    if (bump.some(({ plate }) => !plate.heights))
      for (const { plate } of bump) plate.heights = null;
  }
  for (const { part, plates } of bumps) cut(part, plates);
}
