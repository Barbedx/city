// Only the local editor consumes this index. Cells count observations, not permission to rebuild.
import type { Pt } from './geometry';

export const CELL_M = 25;
export type Origin = 'authored' | 'excluded' | 'mixed' | 'candidate';
export interface Evidence {
  id: string;
  origin: Origin;
  source: string;
  shape: 'point' | 'line' | 'area';
  points: readonly Pt[];
  group?: string;
  status?: 'matched' | 'missing' | 'different' | 'ambiguous' | 'package-only';
  // Source properties and observations are not interchangeable (e.g. a square and its tent).
  observed?: unknown;
  intent?: unknown;
}
export type Cell = [
  x: number,
  z: number,
  generated: number,
  imported: number,
  unknown: number,
  refs: number[],
];
export interface Inventory {
  version: 1;
  world: string;
  records: Evidence[];
  cells: Cell[];
  sources: Record<string, { prs: number[]; commits: string[]; sha256: string }>;
}
export const inventoryLabels = {
  authored: 'Ручна робота',
  excluded: 'Заборона або видалення',
  mixed: 'Ручне правило й алгоритм',
  candidate: 'Потребує перевірки',
  generated: 'Генерація',
  imported: 'Геодані',
  unknown: 'Невідоме походження',
};
export const inventoryColours: Record<keyof typeof inventoryLabels, string> = {
  authored: '#aa54ff',
  excluded: '#ff425b',
  mixed: '#ffb020',
  candidate: '#e6dc51',
  generated: '#21bc83',
  imported: '#239de6',
  unknown: '#778699',
};
export function cellKind(cell: Cell, records: Evidence[]): keyof typeof inventoryLabels {
  const kinds = cell[5].map(i => records[i]!.origin);
  for (const kind of ['excluded', 'authored', 'mixed', 'candidate'] as const)
    if (kinds.includes(kind)) return kind;
  return cell[4] ? 'unknown' : cell[3] ? 'imported' : 'generated';
}
