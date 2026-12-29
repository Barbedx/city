import { expect, test } from 'bun:test';
import { Audit, TileAudit } from '../quality/audit';
import { Surface } from '../quality/surface';
import { obstacle } from '../quality/clearance';

const plane = (h: number) => ({ positions: [0, h, 0, 12, h, 0, 0, h, 12] });
const sample = () => new TileAudit(new Audit(), 'example', '1_2');

test('visible faces use indexed geometry, a tile origin and a separate lower level', () => {
  const s = new Surface();
  s.add({ positions: [0, 3, 0, 12, 6, 0, 0, 9, 12, 0, 100, 0], indices: [0, 1, 2] }, -70000, 15);
  s.add(plane(10), -70000, 15);
  expect(s.height(-69996, 19)).toBe(10);
  expect(s.height(-69996, 19, 8)).toBe(6);
  expect(s.height(-69988, 27)).toBeNull();
  expect(() => s.add({ positions: [NaN, 0, 0, 0, 0, 0, 0, 0, 0] })).toThrow();
});
test('a bed spans a hollow with three correct corners; interior checks still block it', () => {
  const t = sample();
  t.terrain.add({
    positions: [
      0, 0, 0, 12, 0, 0, 4, -1, 4, 12, 0, 0, 0, 0, 12, 4, -1, 4, 0, 0, 12, 0, 0, 0, 4, -1, 4,
    ],
  });
  t.ballast.add(plane(0.12));
  t.check(
    () => 0.12,
    0.12,
    () => false,
  );
  expect(t.report.issues).toContainEqual(
    expect.objectContaining({ x: 4, z: 4, critical: true, code: 'BALLAST_HEIGHT' }),
  );
});
test('rail below gravel, missing tyre support and an overpass are different cases', () => {
  const t = sample();
  t.terrain.add(plane(0));
  t.ballast.add(plane(0.12));
  t.steel.add(plane(0.1));
  t.check(
    () => 0,
    0.12,
    () => true,
  );
  expect(t.report.failures).toBe(0);
  t.check(
    () => 0,
    0.12,
    () => false,
  );
  expect(t.report.issues.map(i => i.code)).toEqual(['MISSING_SUPPORT', 'BURIED_RAIL']);
});
test('a trunk through asphalt fails, a support below the bridge does not', () => {
  const t = sample();
  t.paved.add(plane(5));
  obstacle(t, 'POLE', 3, 3, 0, 4);
  expect(t.report.failures).toBe(0);
  obstacle(t, 'TREE', 3, 3, 4, 7);
  expect(t.report.failures).toBe(1);
});
