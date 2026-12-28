import { expect, test } from 'bun:test';
import { DECEMBER } from '../../src/calendar/days-december';
import { clearView, inFrame, isTreeWalk, TREE_NAMES, treeHint } from '../../src/nature/field-guide';
import { readAlbum, treeAlbum } from '../../src/nature/tree-album';
import { standingTrees, type StandingTree } from '../../src/render/forest/forest-layer';
import { sortPlants } from '../../src/render/forest/plants';
import { townConifers } from '../../src/site/town-conifers';

test('the six field guide entries match the six identification questions', () => {
  const days = DECEMBER.filter(d => isTreeWalk(d.steps));
  expect(days.map(day => day.day)).toEqual(['12-28', '12-29']);
  const steps = days.flatMap(d => d.steps);
  expect(steps.map(s => s.shape)).toEqual(Object.keys(TREE_NAMES));
  for (const step of steps) expect(step.ask?.options[step.ask.answer]).toBeTruthy();
});

test('pins resolve the live species and pass over fallen trees', () => {
  const plants = sortPlants(townConifers(() => 12));
  const gone = new Set<number>();
  const search = (x: number, z: number, r: number) => standingTrees(plants, gone, x, z, r);
  const first = treeHint(search, 'larch')!;
  expect(search(first.x, first.z, 0.1)).toMatchObject([{ species: 'larch', y: 12 }]);
  gone.add(plants.x.indexOf(first.x));
  expect(search(first.x, first.z, 0.1)).toHaveLength(0);
  const second = treeHint(search, 'larch')!;
  expect(second).not.toEqual(first);
  expect(search(second.x, second.z, 0.1)[0]?.species).toBe('larch');
  expect(treeHint(search, 'spruce')).toBeNull();
});

test('a photo needs a visible piece of trunk and clear access', () => {
  const tree: StandingTree = { species: 'oak', x: 0, y: 10, z: 4, height: 15 };
  const centre = { x: 0.5, y: 0.5, z: 0.8 };
  expect(inFrame(tree, () => centre)).toBe(0);
  for (const outside of [{ x: 0.99 }, { y: -0.1 }, { z: 1.1 }, { z: -1 }])
    expect(inFrame(tree, () => ({ ...centre, ...outside }))).toBe(Infinity);
  expect(clearView({ x: 0, z: 0 }, tree, () => true)).toBe(true);
  expect(clearView({ x: 0, z: 0 }, tree, (_, z, r) => Math.abs(z - 2) > r)).toBe(false);
});

test('the local album never loads outside images or additional entries, and survives unavailable storage', () => {
  const entry = { photo: 'data:image/jpeg;base64,YQ==', x: 3, z: 4, winter: true };
  expect(
    readAlbum(
      JSON.stringify({
        pine: entry,
        spruce: { ...entry, photo: 'https://example.com' },
        other: entry,
        oak: { ...entry, x: null },
      }),
    ),
  ).toEqual({ pine: entry });
  expect(readAlbum('broken')).toEqual({});
  const book = treeAlbum(null);
  expect(book.save('pine', entry)).toBe(false);
  expect(book.album.pine).toEqual(entry);
});
