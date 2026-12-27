import { expect, test } from 'bun:test';
import { buildGroundTile } from '../../src/drive/surface-arrays';
import { createSurfaceIndex } from '../../src/drive/surface-index';

test('ground probes share tile candidates but keep kind, height, overlays and removals live', () => {
  const ground = createSurfaceIndex();
  const one = (x: number, y: number, material: string) =>
    buildGroundTile([
      {
        positions: [x - 8, y, -8, x + 8, y, -8, x, y, 8],
        indices: [0, 1, 2],
        material,
      },
    ]);
  const put = ground.installPreparedTile!;
  put('low', one(0, 2, 'road_dirt'));
  put('other', one(32768, 5, 'road_gravel'));
  for (const x of [0, 32768, 0]) {
    expect(ground.heightAt(x, 0)).toBe(x === 0 ? 2 : 5);
    expect(ground.kindAt!(x, 0)).toBe(x === 0 ? 'dirt' : 'gravel');
  }
  const restore = ground.stagePreparedTile!('upper', one(0, 6, 'road_gravel'));
  expect(ground.heightAt(0, 0)).toBe(2);
  restore();
  expect(ground.kindAt!(0, 0)).toBe('gravel');
  ground.setOverlay(() => 7);
  expect(ground.heightAt(0, 0)).toBe(7);
  ground.setOverlay(null);
  expect(ground.heightAt(0, 0)).toBe(6);
  ground.removeTile('upper');
  expect(ground.kindAt!(0, 0)).toBe('dirt');
  expect(ground.heightAt(0, 0)).toBe(2);
  ground.clear();
  expect(ground.heightAt(0, 0)).toBeNull();
  expect(ground.kindAt!(0, 0)).toBeNull();
});
