import type { PoolSpot, Spot } from '../calendar/placement';
import type { StandingTree, TreeSearch } from '../render/forest/forest-layer';
import { townConifers } from '../site/town-conifers';
import { SPECIES } from '../render/forest/species';

export const TREE_NAMES = {
  pine: 'Сосна звичайна',
  spruce: 'Ялина',
  larch: 'Модрина',
  birch: 'Береза',
  oak: 'Дуб',
  willow: 'Верба',
} as const;
export type Kind = keyof typeof TREE_NAMES;
export const isTree = (key: string): key is Kind => Object.hasOwn(TREE_NAMES, key);
export const isTreeWalk = (steps: readonly { shape: string }[]) =>
  steps.every(s => isTree(s.shape));

// Roadside approaches surveyed against drive.json. Never use an anchor as the tree itself:
// resolve against the live cells (including after a fall or a new version of the map).
const planting = townConifers(() => 0);
const anchors: Record<Kind, Spot[]> = {
  pine: planting.filter(p => SPECIES[p.species] === 'pine'),
  larch: planting.filter(p => SPECIES[p.species] === 'larch'),
  spruce: [
    { x: 572.2, z: 384.4 },
    { x: 692.1, z: 117.9 },
    { x: 240.3, z: 750.8 },
  ],
  birch: [
    { x: 473, z: 242.3 },
    { x: 425.1, z: 442.2 },
    { x: 775.8, z: 477.8 },
  ],
  oak: [
    { x: 502, z: 250 },
    { x: 797.5, z: 217.2 },
    { x: 671.2, z: 81.8 },
  ],
  willow: [
    { x: 429.7, z: 426.9 },
    { x: 586.5, z: 711.1 },
    { x: 727, z: 741.8 },
  ],
};
export const distance = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);
const HINT_RADII_M = [0.3, 35, 180, 600];
export function treeHint(search: TreeSearch, key: string): PoolSpot | null {
  if (!isTree(key)) return null;
  for (const radius of HINT_RADII_M)
    for (const anchor of anchors[key]) {
      let best: StandingTree | undefined;
      for (const tree of search(anchor.x, anchor.z, radius)) {
        if (tree.species !== key || tree.height < 4) continue;
        if (!best || distance(tree, anchor) < distance(best, anchor)) best = tree;
      }
      if (best) return { x: best.x, z: best.z, area: key === 'willow' ? 'Біля води' : 'Охтирка' };
    }
  return null;
}

export const PHOTO_REACH_M = 5;
export interface FramePoint {
  x: number;
  y: number;
  z: number;
}
/** Aim at the lowest stretch of trunk above a third-person avatar's head. Screen units are 0..1. */
export function inFrame(tree: StandingTree, project: (p: FramePoint) => FramePoint): number {
  let best = Infinity;
  for (const above of [1.2, 2.3, 3.4, 4.5]) {
    if (above > tree.height) break;
    const { x, y, z } = project({ x: tree.x, y: tree.y + above, z: tree.z });
    if (z > 0 && z < 1 && Math.abs(x - 0.5) < 0.34 && Math.abs(y - 0.5) < 0.43)
      best = Math.min(best, Math.hypot(x - 0.5, y - 0.5));
  }
  return best;
}

/** A fence between the player and the subject blocks the shot even if the crown is visible. */
export function clearView(
  from: Spot,
  to: Spot,
  clear: (x: number, z: number, r: number) => boolean,
): boolean {
  const d = distance(from, to);
  const strideM = 0.22;
  for (let t = strideM; t < d - 0.4; t += strideM)
    if (!clear(from.x + ((to.x - from.x) * t) / d, from.z + ((to.z - from.z) * t) / d, strideM / 2))
      return false;
  return true;
}
