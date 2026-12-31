import { test, expect } from 'bun:test';
import { Audit, TileAudit } from '../../../tools/world-builder/map/quality/audit';
import { WallColumns } from '../../../tools/world-builder/map/quality/buildings';
import {
  regionVillages,
  villageSummary,
  recordVillageCentres,
} from '../../tools/map-quality/villages';

const wall = (x: number, low: number, high: number) => ({
  material: 'brick_red__ffffff',
  positions: [x, low, 0, x, high, 0, x + 1, low, 0],
  indices: [0, 1, 2],
});
const tile = () => new TileAudit(new Audit(), 'example', '1_2');

test('rural columns merge split uprights, use connected footings and reject gaps away from villages', () => {
  const t = tile();
  const walls = new WallColumns();
  walls.add(wall(1, 10, 10.2));
  walls.add(wall(1, 10.2, 14));
  walls.add(wall(2, 12, 15));
  walls.add(wall(2, 9, 12), true);
  walls.add(wall(3, 12, 15));
  walls.add(wall(3, 9, 11), true);
  walls.check(
    t,
    () => 10,
    x => (x <= 1002 ? 'Вербове' : null),
    1000,
    -2000,
  );
  expect(t.report.counts['example:wallColumns']).toBe(3);
  expect(t.report.counts['example:village:Вербове']).toBe(2);
  expect(t.report.failures).toBe(1);
  expect(t.report.issues[0]).toMatchObject({ code: 'FLOATING_BUILDING', x: 1003, z: -2000 });
});

test('only marked ruin edges allow low brick walls, not a whole village or unsupported ruins', () => {
  const check = regionVillages(
    [{ kind: 'village', name: 'Високе', x: 900, z: 0 }],
    {
      x0: 0,
      z0: 0,
      cell: 10,
      n: 1,
      heights: [
        [10, 10],
        [10, 10],
      ],
    },
    {
      villageRadii: { Високе: 1200 },
      ruinWings: [
        [
          [0, 0],
          [5, 0],
          [5, 5],
          [0, 5],
        ],
      ],
    },
  );
  const t = tile();
  check(t, [
    wall(1, 10, 10.7),
    wall(2, 9, 9.9),
    wall(3, 10.2, 10.7),
    wall(7, 10, 10.7),
    wall(11, 10, 14),
  ]);
  expect(t.report.counts['example:village:Високе']).toBe(5);
  expect(t.report.counts['example:lowRuinColumns']).toBe(1);
  expect(t.report.counts['example:BURIED_BUILDING']).toBe(2);
  expect(t.report.counts['example:FLOATING_BUILDING']).toBe(1);
  expect(t.report.counts['example:BUILDING_NO_GROUND']).toBe(1);
  expect(t.report.failures).toBe(4);
});

test('empty settlements do not pass for verified buildings, including an empty package', () => {
  const audit = new Audit();
  audit.counts['example:village:Вербове'] = 0;
  expect(() => villageSummary(audit, 'example')).toThrow('No village walls');
  audit.count('example:village:Високе');
  audit.count('example:villageColumns');
  expect(villageSummary(audit, 'example')).toEqual({
    columns: 1,
    namesWithWalls: 1,
    empty: ['Вербове'],
  });
});

test('namesakes are distinct and a corridor without ground at the centre is not a village sample', () => {
  const t = tile();
  recordVillageCentres(t, 12000, -43000, () => null);
  expect(Object.keys(t.report.counts).filter(k => k.includes(':village:'))).toHaveLength(0);
  recordVillageCentres(t, 12000, -43000, () => 42);
  recordVillageCentres(t, 11000, -41000, () => 42);
  expect(Object.keys(t.report.counts).filter(k => k.includes(':village:Мозкове'))).toHaveLength(2);
});
