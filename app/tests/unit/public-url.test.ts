import { expect, test } from 'bun:test';
import { modelVersions, publicHashes } from '../../tools/public-hashes';

test('every file that changes under its name has a hash of its content', () => {
  const hashes = publicHashes();
  for (const url of [
    '/assets/cars/manifest.json',
    '/assets/cars/jetta.glb',
    '/people/crowd/crowd.bin',
    '/people/crowd/crowd-near.bin',
    '/assets/things/street.json',
    '/assets/horizon/land-town.webp',
    '/assets/school-vysoke/school.glb',
  ])
    expect(hashes[url]).toMatch(/^[0-9a-f]{10}$/);
});

test('model versions change independently and ignore file enumeration order', () => {
  const files = { '/assets/cars/a.glb': 'aa', '/people/player/a.bin': 'bb' };
  const versions = modelVersions(files);
  expect(versions.cars).toMatch(/^[0-9a-f]{10}$/);
  expect(versions.people).toMatch(/^[0-9a-f]{10}$/);
  expect(modelVersions(Object.fromEntries(Object.entries(files).reverse()))).toEqual(versions);
  const updated = modelVersions({ ...files, '/assets/cars/a.glb': 'cc' });
  expect(updated.cars).not.toBe(versions.cars);
  expect(updated.people).toBe(versions.people);
});
