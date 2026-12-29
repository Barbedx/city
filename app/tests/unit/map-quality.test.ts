import { test, expect } from 'bun:test';
import { Routes } from '../../tools/map-quality/routes';
import { Audit, TileAudit } from '../../../tools/world-builder/map/quality/audit';
import { surveyPackages } from '../../src/app/survey-catalog';
import { surveyGround, surveyEdgeHeight } from '../../src/app/survey-ground';
import { buildGroundTile, surfaceHeightAt } from '../../src/drive/surface-arrays';

const pack = surveyPackages.poltava!;
function crossing(step: number, missing = false) {
  const audit = new Audit();
  const routes = new Routes(
    audit,
    [{ id: 'town', glb: '', bounds: [0, 0, 100, 100] }],
    { heightAt: () => null },
    100,
  );
  const seam = { ...pack.seam, edge: 100 };
  expect(
    routes.add(
      'town2',
      [
        [50, 95],
        [50, 105],
      ],
      { ...pack, seam },
    ),
  ).toBe(1);
  for (const [name, key, y] of [
    ['okhtyrka', 'town', 1],
    ['town2', '0_0', 1 + step],
  ] as const) {
    const tile = new TileAudit(audit, name, key);
    if (!missing || name !== 'okhtyrka')
      tile.deck.add({ positions: [0, y, 0, 300, y, 0, 0, y, 300] });
    routes.run(tile, () => ({ y, kind: 'asphalt' }));
  }
  routes.finish();
  return audit;
}

test('seven transverse probes reject steps and gaps even on the city side', () => {
  expect(crossing(0.03).failures).toBe(0);
  expect(crossing(0.031).counts['town2:STEP']).toBe(7);
  expect(crossing(0, true).issues.some(i => i.critical && i.code === 'NO_ASPHALT')).toBe(true);
});

test('a ground railway supports tyres, an overhead railway does not', () => {
  for (const lift of [0.055, 5]) {
    const tile = surveyGround(pack, 0, 70000);
    const face = (y: number) => [0, y, 0, 10, y, 0, 0, y, 10];
    tile.base(0, face(100));
    tile.art(32, face(100 + lift));
    expect(surfaceHeightAt(tile.build()!, 2, 70002)).toBeCloseTo(
      100 + pack.datumShift + (lift < 1 ? lift : 0),
      5,
    );
  }
  for (const gap of [0.04, 0.2])
    expect(surveyEdgeHeight(0, 0, x => (x >= gap ? 4 : null))).toBe(gap < 0.1 ? 4 : null);
});

test('submillimetre float cracks do not drop a wheel, wider gaps stay open', () => {
  const pavement = buildGroundTile([
    {
      positions: [0, 1, 0, 6, 1, 0, 0, 1, 6],
      indices: [0, 1, 2],
      material: 'road_major',
    },
  ])!;
  expect(surfaceHeightAt(pavement, 3, 3.0002)).toBe(1);
  expect(surfaceHeightAt(pavement, 3, 3.002)).toBeNull();
  const precise = { ...pavement, triangles: Float64Array.from(pavement.triangles) };
  expect(surfaceHeightAt(precise, 3, 3.0002)).toBeNull();
});
