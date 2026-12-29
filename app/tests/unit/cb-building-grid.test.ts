import { afterEach, expect, test } from 'bun:test';
import { buildingCandidates } from '../../src/build/building-grid';
import { pointInQuad, rectQuad, type Pt } from '../../src/build/geometry';
import { DRIVE, HOUSE, OTHER, open, type Harness } from './cb-b0-harness';

let h: Harness | undefined;
afterEach(() => {
  h?.close();
  h = undefined;
});

test('overlapping buildings keep package order when moved, hidden, removed and restored', () => {
  h = open();
  const e = h.editor;
  const first = { kind: 'building', index: 0 } as const,
    second = { kind: 'building', index: 1 } as const;
  expect(e.pick([100, 100])).toEqual(first);
  e.session.beginChange();
  e.session.apply(HOUSE, { dx: 100, dz: 100 });
  e.session.endChange();
  expect(e.pick([100, 100])).toBeNull();
  expect(e.pick([200, 200])).toEqual(first);
  e.hideUnderCursor([200, 200]);
  expect(e.pick([200, 200])).toEqual(second);
  e.showAllHidden();
  e.session.beginChange();
  e.session.apply(HOUSE, { remove: true });
  e.session.endChange();
  expect(e.pick([200, 200])).toEqual(second);
  e.undo();
  expect(e.pick([200, 200])).toEqual(first);
  e.undo();
  expect(e.pick([100, 100])).toEqual(first);
  e.redo();
  expect(e.pick([200, 200])).toEqual(first);
});

test('a reversed box spanning cells keeps each centre only once and skips missing IDs', () => {
  const building = (x: number) => [...rectQuad(x, -64, 0, 180, 20).flat(), 0, 6];
  h = open(
    [HOUSE, null, OTHER, 'osm/3'],
    {},
    { drive: { ...DRIVE, buildings: [building(82), building(15), building(-64), building(-80)] } },
  );
  const e = h.editor;
  expect(e.selectInBox([82, -63], [-64, -65])).toBe(2);
  expect(e.targets()).toEqual([
    { kind: 'building', index: 0 },
    { kind: 'building', index: 2 },
  ]);
  expect(e.pick([-64, -64])).toEqual({ kind: 'building', index: 2 });
});

test('building candidates cover rotated footprints and huge outlines without scanning every row', () => {
  const quads = Array.from({ length: 400 }, (_, i) =>
    rectQuad(((i % 20) - 10) * 32, (Math.floor(i / 20) - 10) * 32, i, 45, 20),
  );
  quads.splice(1, 0, rectQuad(0, 0, 0, 1e9, 1e9));
  for (let i = 0; i < 80; i++) {
    const p: Pt = [((i * 97) % 540) - 280, ((i * 183) % 530) - 260];
    const local = [...buildingCandidates(quads, p)];
    expect(local.length).toBeLessThan(30);
    expect(local.filter(j => pointInQuad(p, quads[j]!))).toEqual(
      [...quads.keys()].filter(j => pointInQuad(p, quads[j]!)),
    );
  }
  expect([...buildingCandidates(quads, [-1e12, -1e12], [1e12, 1e12])]).toEqual([...quads.keys()]);
});
