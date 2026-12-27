import { expect, test } from 'bun:test';
import { resolve } from 'node:path';
import { Fittings } from '../../src/render/cars/car-fittings';
import { addOptics } from '../../src/render/cars/car-optics';
import { CAR_VERTEX_BYTES, PLAIN_TINT } from '../../src/render/cars/car-format';
import { packCar } from '../../src/render/cars/car-pack';
import { parseCarManifest } from '../../src/traffic/car-catalog';
import { PART_CLASS, partClassByte } from '../../src/traffic/car-parts';
const specs = parseCarManifest(
  await Bun.file(resolve(import.meta.dir, '../../public/assets/cars/manifest.json')).json(),
)!;
test.each([true, false])(
  'the entire lens, including the return, bypasses the body atlas (lean %s)',
  lean => {
    let mixed = 0,
      escaped = 0,
      lamps = 0;
    for (const spec of specs) {
      const mesh = new Fittings();
      addOptics(mesh, spec.id, lean);
      const item = mesh.geometry();
      for (let i = 0; i < item.positions.length / 3; i++) {
        if (
          item.colours[4 * i + 3] !== partClassByte('rearLamp') &&
          item.colours[4 * i + 3] !== partClassByte('frontLamp')
        )
          continue;
        const u = item.uvs![2 * i]!,
          v = item.uvs![2 * i + 1]!;
        if (u >= -1 || v >= -1 || u <= -2 || v <= -2) escaped++;
      }
      const packed = packCar([item], { id: spec.id, size: spec, wheelRadius: () => 0.3 });
      const data = new DataView(packed.vertices.buffer);
      for (let j = 0; j < packed.indices.length; j += 3) {
        const first = packed.indices[j]! * CAR_VERTEX_BYTES;
        const part = data.getUint8(first + 6) & 15;
        if (part !== PART_CLASS.frontLamp && part !== PART_CLASS.rearLamp) continue;
        lamps++;
        for (let k = j; k < j + 3; k++) {
          const at = packed.indices[k]! * CAR_VERTEX_BYTES;
          if (!(data.getUint8(at + 6) & PLAIN_TINT) || !data.getUint16(at + 12, true)) {
            mixed++;
            break;
          }
        }
      }
    }
    expect(lamps).toBeGreaterThan(1000);
    expect(mixed).toBe(0);
    expect(escaped).toBe(0);
  },
);
