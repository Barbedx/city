import { expect, test } from 'bun:test';
import { cellKind, type Evidence, type Inventory } from '../../src/build/inventory';
import { Grid } from '../../tools/map-inventory/grid';
import { linkHistory } from '../../tools/map-inventory/input';
import { anchors, match, sites } from '../../tools/map-inventory/sites';
import { edits } from '../../tools/map-inventory/world';

test('Git links only the files touched by the PR, retaining separate commits', () => {
  const src: Inventory['sources'] = {
    cafe: { prs: [], commits: [], sha256: '' },
    other: { prs: [], commits: [], sha256: '' },
  };
  const a = 'a'.repeat(40),
    b = 'b'.repeat(40);
  linkHistory(
    `@${a} Merge pull request #169 from branch\n\ncafe\nunknown\n@${b} subject (#42)\ncafe\nother`,
    src,
  );
  expect(src.cafe?.prs).toEqual([169, 42]);
  expect(src.cafe?.commits).toEqual([a, b]);
  expect(src.other?.prs).toEqual([42]);
});

test('editor file history spans the removal and reimport of World', () => {
  const file = 'world/map/edits/groves.json';
  const src: Inventory['sources'] = { [file]: { prs: [], commits: [], sha256: '' } };
  linkHistory(
    `@${'d'.repeat(40)} reimport\n${file}\n@${'a'.repeat(40)} groves (#6)\nmap/edits/groves.json`,
    src,
  );
  expect(src[file]?.prs).toEqual([6]);
  expect(src[file]?.commits).toHaveLength(2);
});

test('site anchors read literals, not arbitrary expressions or nearby local variables', () => {
  const get = anchors(
    'site.ts',
    'function f(){const AT=42;} export const AT = {x: -5, z: 2} as const; const Y = Math.random()',
  );
  expect(get('AT')).toEqual({ x: -5, z: 2 });
  expect(() => get('Y')).toThrow('Unsupported');
  expect(() => get('Z')).toThrow('Missing');
});

test('the closest plan item is not necessarily the intended object', () => {
  expect(match([[1, 0, 1, 0, 0]], [0, 0]).status).toBe('missing');
  expect(
    match(
      [
        [0, 0, 0, 0, 0],
        [0, 0, 0.004, 0, 0],
      ],
      [0, 0],
    ),
  ).toEqual({ status: 'ambiguous', row: undefined });
  expect(
    match(
      [
        [2, 0, 0, 0, 0],
        [4, 0, 0, 0, 0],
      ],
      [0, 0],
      3,
      5,
    ).row?.[0],
  ).toBe(4);
});

test('a change to the authored café colour is distinct from a missing placement', () => {
  const out: Evidence[] = [];
  sites(out, { 'summer-tent': [[281.6, 0, 904.9, 2.955, 0.7]] });
  expect(out.find(r => r.id === 'armiiska-6/summer-tent')?.status).toBe('different');
  expect(out.find(r => r.id === 'armiiska-6/brick-cafe')?.status).toBe('missing');
  expect(
    out.filter(
      r => r.id.startsWith('square/') && r.id.endsWith('/summer-tent') && r.origin === 'mixed',
    ),
  ).toHaveLength(4);
});

test('missing, changed and package-only edits are never silently accepted', () => {
  const out: Evidence[] = [];
  const add = { id: 't/1', op: 'add', x: 24, z: 3 };
  const scatter = { id: 't/2', op: 'scatter' };
  edits(
    out,
    { file: { trees: [add, scatter], buildings: [{ id: 'osm/8', remove: true }] } },
    { trees: [{ ...add, x: 9 }, scatter, { id: 't/3', op: 'clear' }] },
    new Map(),
  );
  expect(out.map(r => [r.origin, r.status])).toEqual([
    ['authored', 'different'],
    ['mixed', 'matched'],
    ['excluded', 'missing'],
    ['excluded', 'package-only'],
  ]);
  expect(out[2]?.points).toEqual([]);
  expect(() => edits([], { a: { trees: [add] }, b: { trees: [add] } }, {}, new Map())).toThrow(
    'Duplicate',
  );
});

test('negative coordinates, crossed cells and polygon interiors retain individual evidence', () => {
  const grid = new Grid();
  grid.count([-1, 2], 'unknown');
  grid.count([-2, 2], 'generated');
  const records: Evidence[] = [
    {
      id: 'f',
      origin: 'authored',
      source: 'f',
      shape: 'line',
      points: [
        [-26, 2],
        [110, 2],
      ],
    },
    {
      id: 'zone',
      origin: 'excluded',
      source: 'z',
      shape: 'area',
      points: [
        [1, 1],
        [99, 1],
        [99, 99],
        [1, 99],
      ],
    },
  ];
  const cells = grid.finish(records);
  expect(cells.find(([x, z]) => x === -1 && z === 0)).toEqual([-1, 0, 1, 0, 1, [0]]);
  expect(cells.find(([x, z]) => x === 1 && z === 1)?.[5]).toEqual([1]);
  const both = cells.find(([x, z]) => x === 1 && z === 0)!;
  expect(both[5]).toEqual([0, 1]);
  expect(cellKind(both, records)).toBe('excluded');
  expect(cellKind([0, 0, 120, 3, 1, []], [])).toBe('unknown');
});
