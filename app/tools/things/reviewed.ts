// Okhtyrka street review against c9b0905eca. Keep decisions local: the street and square
// passes finish their normal sequences first, then we reconcile before kiosks get equipment.
import { SOFT_OR_PAVED, type Placement, type Site } from './site';

export interface Review {
  id: string;
  gapM: number;
  keep: Placement[];
  // Only these model families may be withdrawn. Other objects still have to fit alongside them.
  clear: Area;
  // Proposals that may be withdrawn from a kept spot itself, when a new map puts them there.
  yields?: Area;
}

interface Area {
  models: string[];
  x: number;
  z: number;
  radius: number;
}

export const REVIEWED: readonly Review[] = [
  {
    id: 'station-tent',
    gapM: 0.3,
    keep: [{ name: 'bench_c', x: 2118.97, z: -631.55, yaw: 0.687 }],
    clear: { models: ['bench_c'], x: 2105.66, z: -679.52, radius: 6 },
  },
  {
    id: 'station-platform',
    gapM: 0.3,
    keep: [{ name: 'bin_c', x: 2087.28, z: -644.41, yaw: -1.174 }],
    clear: { models: ['bin_c'], x: 2091.05, z: -653.05, radius: 4 },
  },
  {
    id: 'yuriivskyi-2',
    gapM: 0.12,
    keep: [
      { name: 'bench_a', x: -176, z: 627.76, yaw: 1.522 },
      { name: 'bin_a', x: -176.09, z: 629.55, yaw: 1.522 },
    ],
    clear: { models: ['bench_a', 'bin_a'], x: -176.14, z: 620.24, radius: 4 },
    yields: { models: ['bicycle_rack'], x: -176, z: 627.76, radius: 1 },
  },
  {
    id: 'yuriivskyi-4',
    gapM: 0.12,
    keep: [
      { name: 'bench_c', x: -184.2, z: 700.43, yaw: 1.434 },
      { name: 'bin_c', x: -184.2, z: 702.24, yaw: 1.434 },
    ],
    clear: { models: ['flower_bed_round'], x: -184.2, z: 700.43, radius: 3 },
  },
  {
    id: 'yuriivskyi-6',
    gapM: 0.12,
    keep: [{ name: 'flower_bed_round', x: -187.12, z: 725.26, yaw: 1.434 }],
    clear: { models: ['kiosk_a', 'kiosk_b'], x: -186.38, z: 725.36, radius: 8 },
  },
];

const MAX_RISE_M = 0.45;

export function excluded(area: Area, model: string, x: number, z: number): boolean {
  return area.models.includes(model) && Math.hypot(x - area.x, z - area.z) <= area.radius;
}

// Apply only to procedural proposals, never to the authored cafés or equipment. A new physical
// obstruction requires review, not a silent relocation, dropped component or a forced height.
export function applyReviewedLayout(site: Site): void {
  site.withdraw((model, x, z) =>
    REVIEWED.some(
      ({ keep, clear, yields }) =>
        excluded(clear, model, x, z) ||
        (yields && excluded(yields, model, x, z)) ||
        keep.some(p => model === p.name && x === p.x && z === p.z),
    ),
  );
  for (const { id, keep, gapM } of REVIEWED) {
    if (!site.putGroup(keep, SOFT_OR_PAVED, gapM, MAX_RISE_M))
      throw Error(`Reviewed street layout no longer fits: ${id}`);
  }
}

/** Check again after highway pruning, equipment, and the final cafés. */
export function checkReviewedLayout({ rows }: Pick<Site, 'rows'>): void {
  for (const { id, keep, clear } of REVIEWED) {
    for (const { name, x, z, yaw } of keep) {
      const matches = rows[name]?.filter(([px, , pz]) => px === x && pz === z);
      if (matches?.length !== 1 || matches[0]![3] !== yaw)
        throw Error(`Missing or changed reviewed ${name} at ${id}`);
    }
    for (const model of clear.models)
      if (rows[model]?.some(([x, , z]) => excluded(clear, model, x, z)))
        throw Error(`Unexpected ${model} in reviewed area ${id}`);
  }
}
