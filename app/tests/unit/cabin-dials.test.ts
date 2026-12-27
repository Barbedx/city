import { describe, expect, test } from 'bun:test';
import { engineHz } from '../../src/drive/engine-speed';
import { realCarOf } from '../../src/drive/realistic';
import { setDials } from '../../src/render/cars/cabin-dials';
import { DIAL_MAX_RPM, TICK_M } from '../../src/render/cars/cabin-instruments';
import { carCabin } from '../../src/render/cars/cabin-shell';
import {
  CAR_TEXEL,
  CAR_VERTEX_BYTES,
  PLAIN_TINT,
  ROW_FLOATS,
} from '../../src/render/cars/car-format';
import { packCar } from '../../src/render/cars/car-pack';
import { createCarRows, pushRow, type RowExtra } from '../../src/render/cars/car-rows';
import { CAR_CABINS } from '../../src/traffic/car-cabin';
import { doorOf } from '../../src/traffic/car-doors';
import { CAR_FLOATS } from '../../src/traffic/car-instances';
import { PART_CLASS } from '../../src/traffic/car-parts';

const base: RowExtra = { note: 1, model: 0, driver: true, sx: 1, sy: 1, sz: 1 };
function readings(extra: RowExtra) {
  const rows = createCarRows();
  const section = rows.sections.riding;
  pushRow(rows, section, new Float32Array(CAR_FLOATS), 0, null, [0, 0, 0], extra);
  const at = section.first * ROW_FLOATS + CAR_TEXEL.door * 4;
  return rows.data.subarray(at, at + 4);
}

describe('in-car instruments', () => {
  test('signed speed and the audible motor share the occupied row with the seat', () => {
    const row = { ...base, seatTravel: 0.65 };
    const mass = realCarOf('jetta', 'sedan').mass;
    for (const speed of [-4, 0, 8.5, 9.5, 32]) {
      setDials(row, 'jetta', 'sedan', { speed, throttle: speed < 0 ? -0.8 : 0.8 });
      const [kmh, rpm, unused, seat] = readings(row);
      expect(kmh).toBeCloseTo(speed * 3.6, 4);
      expect(rpm).toBeCloseTo((engineHz(speed, mass, 0.8) * 30) / DIAL_MAX_RPM, 5);
      expect(unused).toBe(0);
      expect(seat).toBeCloseTo(0.65);
    }
    const door = doorOf('jetta')!;
    expect(readings({ ...row, door, swing: 1 })).toEqual(
      new Float32Array([door.hinge, door.end, door.sill, door.rake]),
    );
    expect(readings(base)).toEqual(new Float32Array(4));
  });
  test.each(['inster', 'hero/cybertruck'])('%s reads drive load, never combustion revs', id => {
    const row = { ...base };
    for (const [speed, throttle, dial] of [
      [4, 0.9, 0.9],
      [4, -0.5, 0],
      [-4, -0.5, 0.5],
      [3, 0, 0],
      [4, undefined, 0.3],
      [0, undefined, 0],
    ] as const) {
      setDials(row, id, 'hatchback', { speed, throttle });
      expect(readings(row)[1]).toBeCloseTo(dial);
    }
  });
  test.each(['jetta', 'inster', 'vaz2101'])(
    '%s preserves the scale, pivot and needle type in the vertex buffer',
    id => {
      const cab = CAR_CABINS[id]!;
      for (const lean of [false, true]) {
        const packed = packCar([carCabin(id, lean)!], {
          id,
          size: { height: 1.55, width: 1.86, length: 4.7 },
          wheelRadius: () => 0.33,
        });
        const data = new DataView(packed.vertices.buffer);
        const needles = [0, 0, 0, 0];
        let panels = 0;
        for (let i = 0; i < packed.vertices.length; i += CAR_VERTEX_BYTES) {
          const flags = data.getUint16(i + 6, true);
          if ((flags & 15) !== PART_CLASS.panel) continue;
          if (!(flags & PLAIN_TINT)) {
            panels++;
            continue;
          }
          const u = (data.getUint16(i + 12, true) * 4) / 65535;
          const band = Math.floor(u);
          needles[band] = needles[band]! + 1;
          if (band < 2) {
            const pivotX = (u - band) * 2 - 1;
            const pivotY = (data.getUint16(i + 14, true) * 2) / 65535;
            expect(pivotX).toBeCloseTo(-cab.x + (band ? 71 : -71) * TICK_M, 3);
            expect(pivotY).toBeCloseTo(cab.eye - (cab.z - cab.edge - 0.06) * 0.44, 4);
          }
        }
        expect(panels).toBeGreaterThanOrEqual(8);
        expect(needles).toEqual(cab.style === 'classic' ? [0, 0, 4, 0] : [4, 4, 0, 4]);
      }
    },
  );
});
