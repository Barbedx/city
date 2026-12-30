import { isDeepStrictEqual } from 'node:util';
import type { Pt } from '../../src/build/geometry';

export interface Row {
  key: string;
  at?: Pt;
  value: Record<string, unknown>;
}
export interface Change {
  layer: string;
  key: string;
  kind: 'added' | 'removed' | 'changed' | 'ambiguous';
  fields: string[];
  centre: boolean;
  before: Row[];
  after: Row[];
  evidence?: string[];
  nearby?: string[];
}
export interface Focus {
  x: number;
  z: number;
  radius: number;
}

function group(rows: Row[]) {
  const index = new Map<string, Row[]>();
  for (const row of rows) {
    const bucket = index.get(row.key);
    if (bucket) bucket.push(row);
    else index.set(row.key, [row]);
  }
  return index;
}

// Match exact copies first. Neither list order nor a nearby object proves identity.
export function compare(layer: string, left: Row[], right: Row[], focus: Focus) {
  const a = group(left),
    b = group(right);
  const changes: Change[] = [];
  let same = 0;
  const inCentre = ({ at }: Row) =>
    !!at && Math.hypot(at[0] - focus.x, at[1] - focus.z) <= focus.radius;
  for (const key of new Set([...a.keys(), ...b.keys()])) {
    const old = a.get(key) ?? [],
      after = b.get(key) ?? [];
    const repeated = old.length > 1 || after.length > 1;
    const before = old.filter(row => {
      const i = after.findIndex(candidate => isDeepStrictEqual(row, candidate));
      if (i < 0) return true;
      after.splice(i, 1);
      same++;
      return false;
    });
    if (!before.length && !after.length) continue;
    const kind = !before.length
      ? 'added'
      : !after.length
        ? 'removed'
        : repeated
          ? 'ambiguous'
          : 'changed';
    const fields: string[] = [];
    if (kind === 'changed') {
      const x = before[0]!,
        y = after[0]!;
      if (!isDeepStrictEqual(x.at, y.at)) fields.push('position');
      for (const name of Object.keys({ ...x.value, ...y.value }).sort())
        if (!isDeepStrictEqual(x.value[name], y.value[name]) && !fields.includes(name))
          fields.push(name);
    }
    changes.push({
      layer,
      key,
      kind,
      fields,
      centre: before.some(inCentre) || after.some(inCentre),
      before,
      after,
    });
  }
  changes.sort((x, y) => (x.key < y.key ? -1 : x.key > y.key ? 1 : 0));
  return { before: left.length, after: right.length, same, changes };
}

export function totals(changes: Change[]) {
  const counts = {
    added: 0,
    removed: 0,
    changed: 0,
    ambiguous: 0,
    seedOnly: 0,
    paint: 0,
    height: 0,
  };
  for (const { kind, fields, after, before } of changes) {
    counts[kind] += kind === 'added' ? after.length : kind === 'removed' ? before.length : 1;
    // Paint is derived from the seed. It isn't a second independent input change.
    if (fields.includes('seed') && fields.every(f => f === 'seed' || f === 'paint'))
      counts.seedOnly++;
    if (fields.includes('paint')) counts.paint++;
    if (fields.includes('height')) counts.height++;
  }
  return counts;
}

// Only a review hint: even a single reciprocal neighbour cannot prove a move.
export const SEARCH_M = 10;
export function possibleMoves(changes: Change[]) {
  const added = changes
    .filter(c => c.layer === 'street' && c.kind === 'added')
    .flatMap(c => c.after);
  const removed = changes
    .filter(c => c.layer === 'street' && c.kind === 'removed')
    .flatMap(c => c.before);
  const distance = (a: Row, b: Row) => Math.hypot(a.at![0] - b.at![0], a.at![1] - b.at![1]);
  const neighbors = (row: Row, others: Row[]) =>
    others.filter(
      other => row.value.model === other.value.model && distance(row, other) <= SEARCH_M,
    );
  return removed.flatMap(row => {
    const candidates = neighbors(row, added);
    if (candidates.length !== 1 || neighbors(candidates[0]!, removed).length !== 1) return [];
    const to = candidates[0]!;
    return [{ from: row.key, to: to.key, metres: distance(row, to) }];
  });
}
