// Horizontal support in metres. A deck's front is its open lip, never the water surface.
import type { GroundBox } from '../city-collision';
import type { FenceThing, ThingSource } from '../fences';

export type Support = {
  key: string;
  x: number;
  y: number;
  z: number;
  /** Facing out; as for the walker, zero means -Z. */
  yaw: number;
  width: number;
  depth: number;
  /** Height of a coping or rail above the standing surface, m. */
  rim?: number;
  overhang?: number;
  kind: 'backed' | 'slab' | 'disk' | 'deck';
};
export type VisitDeck = (
  x: number,
  z: number,
  reach: number,
  visit: (edge: Support) => void,
) => void;

/** Optional drive.json furniture, landings and pool lips. Long edges span several cells. */
export function indexSupports(rows: readonly Support[]): ThingSource {
  const cell = (v: number) => Math.floor(v / 5);
  const cells = new Map<number, FenceThing[]>();
  const key = (x: number, z: number) => x * 2 ** 20 + z;
  for (const support of rows) {
    const { x, y, z, width, depth, yaw } = support;
    const c = Math.cos(yaw),
      s = Math.sin(yaw);
    const box: GroundBox = {
      cx: x,
      cz: z,
      ux: c,
      uz: -s,
      vx: s,
      vz: c,
      hu: width / 2,
      hv: depth / 2,
    };
    const thing = { key: support.key, kind: 'support', box, minY: y, maxY: y, support };
    const dx = Math.abs(c) * box.hu + Math.abs(s) * box.hv;
    const dz = Math.abs(s) * box.hu + Math.abs(c) * box.hv;
    for (let i = cell(x - dx); i <= cell(x + dx); i++)
      for (let j = cell(z - dz); j <= cell(z + dz); j++) {
        const id = key(i, j),
          list = cells.get(id);
        if (list) list.push(thing);
        else cells.set(id, [thing]);
      }
  }
  return (x, z, r, visit) => {
    const seen = new Set<FenceThing>();
    for (let i = cell(x - r); i <= cell(x + r); i++)
      for (let j = cell(z - r); j <= cell(z + r); j++) {
        const list = cells.get(key(i, j));
        if (list)
          for (const thing of list)
            if (!seen.has(thing)) {
              seen.add(thing);
              visit(thing);
            }
      }
  };
}

/** Convert known profiles only. Destruction's 'bench' also includes kennels and tables. */
export function supportOf(thing: FenceThing): Support | null {
  if (thing.support) return thing.support;
  const { key, kind, box: b, minY, maxY } = thing;
  const yaw = Math.atan2(b.vx, b.vz);
  const base = {
    x: b.cx,
    z: b.cz,
    width: b.hu * 2,
    depth: b.hv * 2,
    yaw,
    key: key ?? `${kind}:${b.cx}:${b.cz}`,
  };
  if (kind === 'masonry') return { ...base, kind: 'slab', y: maxY };
  if (kind !== 'bench' && !thing.parkBench) return null;
  if (key?.startsWith('thing:bench_b:')) return { ...base, kind: 'slab', y: maxY };
  if (key?.startsWith('thing:bench_a:') || key?.startsWith('thing:bench_c:'))
    return {
      ...base,
      kind: 'backed',
      width: base.width - 0.18,
      depth: 0.44,
      x: b.cx - b.vx * 0.09,
      z: b.cz - b.vz * 0.09,
      y: minY + 0.47,
    };
  // Generator's 1.70 m board, 5 cm of leg below ground. The worker points +V at the back.
  if (thing.parkBench) return { ...base, kind: 'backed', depth: 0.4, y: minY + 0.51 };
  return null;
}
