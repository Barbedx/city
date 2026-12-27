import { prepareWater } from '../../src/render/city/water/water-parts';
import { expect, test } from 'bun:test';
import { repairTile, type RepairPart } from '../../src/render/tile-repair';
import { buildWaterTile, surfaceHeightAt, waterTriangles } from '../../src/drive/surface-arrays';

function bank(shift = 0) {
  // An inside triangle, a crossing and a distant copy of the regional water.
  const positions = Float32Array.of(
    4580,
    5,
    0,
    4580,
    5,
    8,
    4590,
    5,
    0,
    4610,
    5,
    7,
    5000,
    32,
    8,
    5008,
    32,
    0,
    5000,
    32,
    0,
  );
  const indices = Uint16Array.of(0, 1, 2, 1, 2, 3, 4, 5, 6);
  return {
    name: 'static/okhtyrka/water',
    material: 'water',
    positions,
    normals: new Float32Array(positions.length),
    indices,
    values: [shift, 0, 0, 1, 1, 1],
  };
}
test('outlying copies of the town river do not make a second water surface above the region', () => {
  const part = bank();
  repairTile([part]);
  const water = buildWaterTile(waterTriangles([part]))!;
  expect(surfaceHeightAt(water, 4582, 3)).toBeCloseTo(5);
  expect(surfaceHeightAt(water, 4594, 3)).toBeCloseTo(5);
  expect(surfaceHeightAt(water, 5001, 1)).toBeNull();
});
test('a tile can use packed local coordinates with a world translation', () => {
  const part: RepairPart & { name: string } = {
    ...bank(),
    positions: Int16Array.of(
      0,
      0,
      0,
      0,
      0,
      3000,
      3500,
      0,
      0,
      -32000,
      0,
      0,
      -30000,
      0,
      0,
      -30000,
      0,
      3000,
    ),
    indices: Uint16Array.of(0, 1, 2, 3, 4, 5),
    values: [4610, 2, 0, 100, 100, 100],
  };
  repairTile([part]);
  expect(new Set(part.indices.slice(0, 3)).size).toBe(1);
  expect([...part.indices.slice(3)]).toEqual([3, 4, 5]);
});
test('region water and foreign worlds keep their own boundaries', () => {
  for (const part of [
    { ...bank(), name: 'static/okhtyrka/region_water', material: 'region_water' },
    { ...bank(), name: 'static/other/water' },
    bank(-900),
  ]) {
    const before = part.indices.slice();
    repairTile([part]);
    expect(part.indices).toEqual(before);
  }
});

test('the page clips crossing triangles at the seam and interpolates their waterline', () => {
  const part = { ...bank(), node: 'static/okhtyrka/water', uv: null, ambient: null, look: 0 };
  part.positions[10] = 7;
  repairTile([part]);
  prepareWater([part], []);
  const water = buildWaterTile(waterTriangles([part]))!;
  expect(surfaceHeightAt(water, 4594, 3)).toBeCloseTo(5.53913, 4);
  expect(surfaceHeightAt(water, 4602, 6)).toBeNull();
  expect(Math.max(...part.positions)).toBe(4600);
});
