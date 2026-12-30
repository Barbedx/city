import { expect, test } from 'bun:test';
import { compare, possibleMoves, totals, type Row } from '../../tools/map-diff/compare';
import { annotate } from '../../tools/map-diff/evidence';
import { buildings, street, trees } from '../../tools/map-diff/layers';
import { validate } from '../../tools/map-diff/package';
import type { Inventory } from '../../src/build/inventory';

const focus = { x: 0, z: 0, radius: 5 };
function tent(seed: number, x = 3, height = 1) {
  return street({ 'summer-tent': [[x, height, 4, 0, seed]] }, { version: 1, things: {} })[0]!;
}
const diff = (a: Row[], b: Row[]) => compare('street', a, b, focus).changes;

test('paint changes use the same tent palette as the game; seed-only and height are distinct', () => {
  const changes = diff([tent(0.77), tent(0, 9)], [tent(0.01, 9, 1.01), tent(0.33)]);
  expect(changes[0]?.before[0]?.value.paint).toBe('9c3b32');
  expect(changes[0]?.after[0]?.value.paint).toBe('2b5f94');
  expect(changes.map(c => c.centre)).toEqual([true, false]);
  expect(totals(changes)).toMatchObject({ changed: 2, seedOnly: 1, paint: 1, height: 1 });
  expect(totals(diff([tent(0)], [tent(0.01)]))).toMatchObject({ seedOnly: 1, paint: 0 });
});

test('duplicates are counted, not overwritten or arbitrarily matched', () => {
  expect(diff([tent(0), tent(0.1)], [tent(0.1), tent(0)])).toEqual([]);
  expect(totals(diff([tent(0), tent(0)], [])).removed).toBe(2);
  expect(diff([tent(0), tent(0.1)], [tent(0.2), tent(0.3)])[0]?.kind).toBe('ambiguous');
});

test('a unique nearby replacement stays a removal plus addition; competing candidates get no hint', () => {
  const changes = diff([tent(0)], [tent(0, 4)]);
  expect(possibleMoves(changes)).toHaveLength(1);
  expect(totals(changes)).toMatchObject({ removed: 1, added: 1 });
  expect(possibleMoves(diff([tent(0), tent(0, 5)], [tent(0, 4)]))).toEqual([]);
  expect(possibleMoves(diff([tent(0)], [tent(0, 4), tent(0, 5)]))).toEqual([]);
});

test('town insertion does not renumber region parts; edits to an addressed outline remain visible', () => {
  const outline = [1, 1, 1, 2, 2, 2, 2, 1];
  const box = [...outline, 0, 4];
  function load(extra: boolean) {
    return buildings(
      {
        buildingIds: extra ? [null, 'a'] : ['a'],
        buildingAddresses: extra ? [null, 'new'] : ['old'],
      },
      {
        buildings: extra ? [box, box] : [box],
        regionBuildings: [box],
        buildingParts: [[extra ? 2 : 1, ...outline]],
      },
    );
  }
  const a = load(false),
    b = load(true);
  expect(compare('parts', a.buildingParts, b.buildingParts, focus).same).toBe(1);
  expect(compare('buildings', a.buildings, b.buildings, focus).changes[0]?.fields).toEqual([
    'address',
  ]);
  expect(b.anonymous.length).toBe(1);
  expect(() =>
    buildings(
      { buildingIds: [], buildingAddresses: [] },
      { buildings: [], regionBuildings: [], buildingParts: [[0, ...outline]] },
    ),
  ).toThrow('owner');
});

test('a tree follows the species name rather than its index', () => {
  const a = trees({ species: ['oak', 'ash'], trees: [[1, 0, 2, 1, 0, 0]] });
  const b = trees({ species: ['ash', 'oak'], trees: [[1, 0, 2, 1, 1, 0]] });
  expect(compare('trees', a, b, focus).same).toBe(1);
});

test('a moved stable ID is visible at both ends of the centre boundary', () => {
  const row: Row = { key: 'id', at: [0, 0], value: {} };
  const other: Row = { ...row, at: [12, 2] };
  for (const changes of [diff([row], [other]), diff([other], [row])])
    expect(changes[0]).toMatchObject({ centre: true, fields: ['position'] });
});

test('a stale street plan or chunks manifest cannot silently stand in for a candidate', () => {
  const plan = { version: 1, world: 'a' };
  expect(() => validate('b', 'b', plan)).toThrow('Mismatched');
  expect(() => validate('a', 'b', plan)).toThrow('Mismatched');
});

test('file evidence is conditional on the exact baseline; sharing a cell is not authorship', () => {
  const src = { sha256: 'abc', commits: [], prs: [169] };
  const inventory: Inventory = {
    version: 1,
    world: 'a',
    sources: { 'app/public/assets/things/street.json': src, 'cafe.ts': src },
    cells: [[0, 0, 0, 0, 0, [0]]],
    records: [
      {
        id: 'a/summer-tent',
        origin: 'authored',
        group: 'a',
        status: 'matched',
        source: 'cafe.ts',
        shape: 'point',
        points: [[3, 4]],
        observed: [3, 1, 4, 0, 0],
      },
    ],
  };
  const changes = diff([tent(0), tent(0, 9)], [tent(0.33), tent(0.47, 9)]);
  const base = { world: 'a', street: 'abc', files: {} };
  const observed = annotate(inventory, base, changes);
  expect(observed[0]?.changes).toEqual(['summer-tent/3/4']);
  expect(changes[1]?.nearby).toEqual(['a/summer-tent']);
  expect(changes[1]?.evidence).toBeUndefined();
  expect(() => annotate(inventory, { ...base, street: 'def' }, changes)).toThrow('baseline');
});
