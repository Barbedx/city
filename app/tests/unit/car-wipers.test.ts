import { describe, expect, test } from 'bun:test';
import { Ray } from '@babylonjs/core/Culling/ray';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { withWheels, type CarGeometryData } from '../../src/traffic/car-wheels';
import { resolve } from 'node:path';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { readCarFile } from '../../src/render/cars/car-file';
import {
  CAR_VERTEX_BYTES,
  DRIVER_SEAT,
  PLAIN_TINT,
  ROW_FLOATS,
} from '../../src/render/cars/car-format';
import { carCabin } from '../../src/render/cars/cabin-shell';
import { packCar } from '../../src/render/cars/car-pack';
import { WINDSCREENS } from '../../src/render/cars/car-windscreens';
import {
  carWipers,
  LIFT_SCALE_M,
  SPINDLE_M,
  windscreenDepth,
} from '../../src/render/cars/car-wipers';
import { withoutFixedWipers } from '../../src/render/cars/car-wiper-mounts';
import { decodeMeshoptGlb } from '../../src/render/tile-decode';
import { parseCarManifest } from '../../src/traffic/car-catalog';
import { PART_CLASS } from '../../src/traffic/car-parts';

const root = resolve(import.meta.dir, '../../public/assets/cars');
const specs = parseCarManifest(await Bun.file(`${root}/manifest.json`).json())!;

// The screen must stay with the suspended body when it is lowered onto the wheels.
function paneGap(id: string, { positions, indices }: CarGeometryData) {
  const r = WINDSCREENS[id]!,
    u = 0.31 * r[5]!,
    x = 0.4 * r[4]!;
  const normal = new Vector3(0, r[3]!, -r[2]!);
  const pane = new Vector3(x, r[0]! + r[2]! * u, r[1]! + r[3]! * u);
  const startM = 0.18;
  const ray = new Ray(pane.add(normal.scale(startM + windscreenDepth(r, x, u))), normal.negate());
  const point = (k: number, to: Vector3) => Vector3.FromArrayToRef(positions, indices[k]! * 3, to);
  const a = new Vector3(),
    b = new Vector3(),
    c = new Vector3();
  let nearest = Infinity;
  for (let k = 0; k < indices.length; k += 3) {
    point(k, a);
    point(k + 1, b);
    point(k + 2, c);
    const t = ray.intersectsTriangle(a, b, c)?.distance;
    if (t !== undefined && t >= 0) nearest = Math.min(nearest, t);
  }
  return nearest - startM;
}

describe('wipers on the nearest car level', () => {
  test('the original fixed islands still match the catalog, with no change to lower levels', async () => {
    for (const { id, file, length, width, height, wheels } of specs) {
      const glb = await Bun.file(`${root}/${file}`).arrayBuffer();
      const { levels } = readCarFile(await decodeMeshoptGlb(glb, MeshoptDecoder));
      const shell = withoutFixedWipers(levels[0]!, id);
      expect(shell, id).not.toBeNull();
      const gap = paneGap(id, wheels ? withWheels(shell!, wheels, 0, undefined, id) : shell!);
      expect(gap, id).toBeGreaterThan(-0.0005);
      expect(gap, id).toBeLessThan(0.02);
      const options = { id, size: { length, width, height }, wheelRadius: () => 0.3 };
      const wipers = carWipers(id)!;
      const near = [shell!, levels[1]!];
      const before = packCar(near, options),
        after = packCar(near, { ...options, wipers });
      const [full, far] = after.levels;
      const cabin = carCabin(id, false, wheels)!;
      const occupied = packCar(near, { ...options, cabins: [cabin], wipers });
      expect(occupied.levels[0]!.cabin).toBe(cabin.indices.length);
      expect(occupied.levels[0]!.solid).toBe(full!.solid + cabin.indices.length);
      expect(occupied.levels[1]!.first).toBe(far!.first + cabin.indices.length);
      expect(occupied.levels[1]!.cabin).toBeUndefined();
      expect(occupied.row).toEqual(after.row);
      const packed = new DataView(occupied.vertices.buffer);
      // Vertices shared between adjacent faces must retain the seat mask
      // at every referenced corner, including boundaries with static trim.
      let moving = 0,
        mistakes = 0;
      for (let i = 0; i < occupied.indices.length; i++) {
        const at = occupied.indices[i]! * CAR_VERTEX_BYTES;
        const tagged = !!(packed.getUint16(at + 6, true) & DRIVER_SEAT);
        const onSeat = i < cabin.indices.length && cabin.indices[i]! < cabin.seatVertices;
        if (tagged) moving++;
        if (tagged !== onSeat) mistakes++;
      }
      expect(moving).toBeGreaterThan(0);
      expect(mistakes).toBe(0);
      const extra = wipers.indices.length;
      expect(full!.solid).toBe(before.levels[0]!.solid + extra);
      expect(full!.count).toBe(before.levels[0]!.count + extra);
      expect(far!.first).toBe(full!.count);
      expect(far!.count).toBe(before.levels[1]!.count);
      expect(after.row).toEqual(before.row);
      expect(after.vertices[6]).toBe(PLAIN_TINT | PART_CLASS.wiper);
      expect(after.indices.every(i => i < after.vertices.length / CAR_VERTEX_BYTES)).toBe(true);
    }
    expect(carWipers('future')).toBeUndefined();
  });
  test.each([...specs.map(({ id }) => id), 'hero/sedan', 'hero/cybertruck'])(
    '%s keeps the full sweep on its pane',
    id => {
      const r = WINDSCREENS[id]!,
        w = carWipers(id)!;
      expect(r.length).toBe(ROW_FLOATS);
      expect(Math.hypot(r[2]!, r[3]!)).toBeCloseTo(1, 4);
      expect((w.positions.length / 3) * CAR_VERTEX_BYTES + w.indices.byteLength).toBeLessThan(2560);
      let edge = Infinity,
        wall = Infinity;
      for (let v = 0; v < w.positions.length / 3; v++) {
        const x = w.positions[v * 3]!,
          dy = w.positions[3 * v + 1]! - r[0]!,
          dz = w.positions[3 * v + 2]! - r[1]!;
        const u = dy * r[2]! + dz * r[3]!,
          d = dy * r[3]! - dz * r[2]!;
        const pivot = (-1.5 - w.uvs![v * 2]!) * 4,
          lift = (-1 - w.uvs![v * 2 + 1]!) * LIFT_SCALE_M;
        expect(d).toBeCloseTo(windscreenDepth(r, x, u) + lift, 4);
        for (let i = 0; i <= 32; i++) {
          const angle = (r[7]! * i) / 32,
            c = Math.cos(angle),
            s = Math.sin(angle);
          const across = pivot + c * (x - pivot) - s * (u - SPINDLE_M);
          const along = SPINDLE_M + s * (x - pivot) + c * (u - SPINDLE_M);
          edge = Math.min(edge, r[4]! - Math.abs(across), along, r[5]! - along);
          wall = Math.min(wall, lift);
        }
      }
      expect(edge).toBeGreaterThan(0);
      expect(wall).toBeGreaterThan(0.001);
    },
  );
});
