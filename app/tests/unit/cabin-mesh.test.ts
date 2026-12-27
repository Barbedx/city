import { describe, expect, test } from 'bun:test';
import { resolve } from 'node:path';
import {
  CAR_CABINS,
  COLUMN_TILT_RAD,
  RIM_M,
  WHEEL_BELOW_EYE_M,
  WHEEL_FORWARD_M,
} from '../../src/traffic/car-cabin';
import { parseCarManifest } from '../../src/traffic/car-catalog';
import { PART_CLASS } from '../../src/traffic/car-parts';
import { carCabin } from '../../src/render/cars/cabin-shell';
import { CAR_VERTEX_BYTES, COLUMN_RANGE_M, PLACE_STEPS } from '../../src/render/cars/car-format';
import { packCar } from '../../src/render/cars/car-pack';
import { createCarRows, indexLevel } from '../../src/render/cars/car-rows';

const catalog = resolve(import.meta.dir, '../../public/assets/cars/manifest.json');
const names = [
  ...parseCarManifest(await Bun.file(catalog).json())!.map(m => m.id),
  'hero/sedan',
  'hero/cybertruck',
];

describe('car cockpit', () => {
  test('only the local catalogue has a fitted cabin', () => {
    expect(Object.keys(CAR_CABINS).sort()).toEqual([...names].sort());
    expect(carCabin('future', false)).toBeUndefined();
  });
  test.each(names)(
    '%s keeps its actual steering pivot in the packed vertex on both quality levels',
    id => {
      const cab = CAR_CABINS[id]!;
      const u =
        (cab.eye - WHEEL_BELOW_EYE_M) * Math.cos(COLUMN_TILT_RAD) -
        (cab.z - WHEEL_FORWARD_M) * Math.sin(COLUMN_TILT_RAD);
      for (const lean of [true, false]) {
        const mesh = carCabin(id, lean)!;
        const { indices, normals, positions } = mesh;
        expect(indices.length / 3).toBeLessThan(lean ? 1100 : 2100);
        expect(positions.every(Number.isFinite)).toBe(true);
        expect(normals.every(Number.isFinite)).toBe(true);
        expect(indices.every(i => i < positions.length / 3)).toBe(true);
        const packed = packCar([mesh], {
          id,
          size: { height: 1.55, width: 1.86, length: 4.7 },
          wheelRadius: () => 0.33,
        });
        const data = new DataView(packed.vertices.buffer);
        let largest = 0;
        const octants = new Set<number>();
        const outer = RIM_M + (cab.style === 'classic' ? 0.014 : 0.018);
        for (let i = 0; i < packed.vertices.length; i += CAR_VERTEX_BYTES) {
          if ((data.getUint8(i + 6) & 15) !== PART_CLASS.column) continue;
          const across = data.getInt16(i, true) / PLACE_STEPS + cab.x;
          const up =
            (data.getInt16(i + 2, true) / PLACE_STEPS) * Math.cos(COLUMN_TILT_RAD) -
            (data.getInt16(i + 4, true) / PLACE_STEPS) * Math.sin(COLUMN_TILT_RAD) -
            u;
          // The hands grip a continuous ring. Require the rim
          // to reach its reference radius in every octant after packing.
          if (Math.abs(Math.hypot(across, up) - outer) < 0.0006)
            octants.add(Math.round((4 * Math.atan2(up, across)) / Math.PI) & 7);
          const x = (data.getUint16(i + 12, true) / 65535 - 0.5) * 4;
          const h = (data.getUint16(i + 14, true) / 65535) * COLUMN_RANGE_M;
          largest = Math.max(largest, Math.abs(x + cab.x), Math.abs(u - h));
        }
        expect(octants.size).toBe(8);
        expect(largest).toBeLessThan(0.00005);
      }
    },
  );
  test('hidden cabins are skipped, exposed cabins are drawn once, glass never repeats the fittings', () => {
    const level = { row: 2, offset: 1024, count: 36, solid: 30, cabin: 12 };
    const { solid, open, riding } = createCarRows().sections;
    expect(indexLevel(solid, 0, level, false, false)).toBe(8);
    expect(solid.counts[0]).toBe(24);
    expect(solid.offsets[0]).toBe(1024 + 12 * 4);
    expect(solid.glassCounts[0]).toBe(0);
    expect(indexLevel(open, 0, level, true, false)).toBe(12);
    expect(open.counts[0]).toBe(30);
    expect(open.offsets[0]).toBe(1024);
    expect(open.glassCounts[0]).toBe(6);
    expect(open.glassOffsets[0]).toBe(1024 + 30 * 4);
    expect(indexLevel(riding, 0, { ...level, solid: 36 }, true, true)).toBe(20);
    expect(riding.counts[0]).toBe(36);
    expect(riding.glassCounts[0]).toBe(24);
    expect(riding.glassOffsets[0]).toBe(1024 + 12 * 4);
  });
});
