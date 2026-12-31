// The car files of the game as the page renderer takes them in.
import { describe, expect, test } from 'bun:test';
import { resolve } from 'node:path';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { carCabin } from '../../src/render/cars/cabin-shell';
import { carWipers } from '../../src/render/cars/car-wipers';
import { withoutFixedWipers } from '../../src/render/cars/car-wiper-mounts';
import { jettaPanels } from '../../src/render/cars/jetta-panels';
import { refinePanels } from '../../src/render/cars/car-curves';
import { fitBody } from '../../src/render/cars/car-fittings';
import { readCarFile } from '../../src/render/cars/car-file';
import { CAR_VERTEX_BYTES, MODEL_TEXEL, PLACE_STEPS } from '../../src/render/cars/car-format';
import { packCar } from '../../src/render/cars/car-pack';
import { decodeMeshoptGlb } from '../../src/render/tile-decode';
import { CAR_CABINS } from '../../src/traffic/car-cabin';
import { parseCarManifest } from '../../src/traffic/car-catalog';
import { partClassByte, WHEEL_KIND } from '../../src/traffic/car-parts';
import { withWheels, type CarGeometryData } from '../../src/traffic/car-wheels';

const root = resolve(import.meta.dir, '../../public/assets/cars');
const specs = parseCarManifest(await Bun.file(`${root}/manifest.json`).json())!;

// Project the added triangles onto a grid just inside the original plate corners.
// A long bumper can cover the lettering even if all its vertices are outside the plate.
function checkPlateClearance(shell: CarGeometryData, body: CarGeometryData) {
  const { positions: p, indices, colours } = shell;
  for (const sign of [-1, 1]) {
    const plate: number[] = [];
    for (let i = 0; i < body.positions.length / 3; i++) {
      if (colours[i * 4 + 3] === partClassByte('plate') && sign * p[3 * i + 2]! > 0)
        plate.push(3 * i);
    }
    if (!plate.length) continue;
    const ys = plate.map(i => p[i + 1]!);
    const y0 = Math.min(...ys),
      y1 = Math.max(...ys);
    const depth = Math.max(...plate.map(i => sign * p[i + 2]!));
    for (let i = body.indices.length; i < indices.length; i += 3) {
      const a = 3 * indices[i]!,
        b = 3 * indices[i + 1]!,
        c = 3 * indices[i + 2]!;
      if ([a, b, c].every(j => sign * p[j + 2]! <= depth)) continue;
      const bx = p[b]! - p[a]!,
        by = p[b + 1]! - p[a + 1]!;
      const cx = p[c]! - p[a]!,
        cy = p[c + 1]! - p[a + 1]!;
      const area = bx * cy - cx * by;
      if (Math.abs(area) < 1e-8) continue;
      for (const row of [0.12, 0.5, 0.88]) {
        const y = y0 + row * (y1 - y0) - p[a + 1]!;
        for (let col = -6; col <= 6; col++) {
          const x = col * 0.04 - p[a]!;
          const u = (x * cy - y * cx) / area,
            v = (bx * y - by * x) / area;
          if (u < 0 || v < 0 || u + v > 1) continue;
          const z = (1 - u - v) * p[a + 2]! + u * p[b + 2]! + v * p[c + 2]!;
          expect(sign * z).toBeLessThanOrEqual(depth);
        }
      }
    }
  }
}

/** Glass from side to side before the eyes of the driver. */
function hasWindscreen({ positions: p, colours, indices }: CarGeometryData, id: string): boolean {
  const { eye, z } = CAR_CABINS[id]!;
  for (let i = 0; i < indices.length; i += 3) {
    const face = [...indices.subarray(i, i + 3)];
    if (!face.every(v => colours[v * 4 + 3] === partClassByte('glass') && p[v * 3 + 2]! < z))
      continue;
    const [xs, ys] = [face.map(v => p[v * 3]!), face.map(v => p[v * 3 + 1]!)];
    const wide = Math.max(...xs) - Math.min(...xs) > 0.8;
    if (wide && Math.min(...ys) < eye && Math.max(...ys) > eye) return true;
  }
  return false;
}

describe.each(specs.map(spec => [spec.id, spec] as const))('%s', (id, spec) => {
  test('packs into levels that stand on the road', async () => {
    const { file, wheels, length, width, height } = spec;
    const glb = await Bun.file(`${root}/${file}`).arrayBuffer();
    const { levels: bodies, picture } = readCarFile(await decodeMeshoptGlb(glb, MeshoptDecoder));
    const finest = bodies[0]!;
    const refined = refinePanels(finest);
    expect(refined.indices.length).toBeGreaterThan(finest.indices.length);
    expect(refined.indices.length).toBeLessThanOrEqual(2 * finest.indices.length);
    expect(refined.positions.every(Number.isFinite)).toBe(true);
    if (bodies[1]) {
      const lean = fitBody(bodies[1], id, height, 1, 1);
      expect(lean.indices.length - bodies[1].indices.length).toBeLessThan(1800);
      expect(lean.normals.every(Number.isFinite)).toBe(true);
      for (const part of ['frontLamp', 'rearLamp'] as const) {
        const fittings = lean.colours.subarray(bodies[1].colours.length);
        expect(fittings.some((n, k) => k % 4 === 3 && n === partClassByte(part))).toBe(true);
      }
      checkPlateClearance(lean, bodies[1]);
    }
    const levels = bodies.map((body, i) => {
      const shell = fitBody(i === 0 ? refined : body, id, height, i);
      // The files give these two a dark panel instead.
      if (i === 2 && (id === 'samara' || id === 'octavia'))
        expect(hasWindscreen(shell, id)).toBe(true);
      if (i === 0) {
        checkPlateClearance(shell, refined);
        const fittings = shell.colours.subarray(refined.colours.length);
        for (const part of ['frontLamp', 'rearLamp'] as const)
          expect(fittings.some((n, k) => k % 4 === 3 && n === partClassByte(part))).toBe(true);
        expect(shell.indices.length - refined.indices.length).toBeLessThan(6000);
      } else if (i === 1) {
        // The lamps and the trim of the first level, so that nobody sees the two change places.
        const added = (fitted: typeof shell, from: typeof shell): number =>
          fitted.indices.length - from.indices.length;
        expect(added(shell, body)).toBeGreaterThan(400);
        expect(added(shell, body)).toBeLessThan(6000);
      } else if (spec.role !== 'police')
        expect(shell.indices.length).toBeLessThanOrEqual(body.indices.length);
      if (id === 'police-corolla') {
        // Both triangles of each headlight corner should show the front picture.
        const { positions: p, colours, indices, uvs } = shell;
        let corners = 0;
        for (let k = 0; k < indices.length; k += 3) {
          const face = indices.subarray(k, k + 3);
          if (
            !face.every(
              v =>
                colours[4 * v + 3] === partClassByte('body') &&
                Math.abs(p[3 * v]!) > 0.715 &&
                Math.abs(p[3 * v]!) < 0.81 &&
                p[3 * v + 1]! > 0.55 &&
                p[3 * v + 1]! < 0.7 &&
                p[3 * v + 2]! < -2,
            )
          )
            continue;
          corners++;
          expect(face.every(v => uvs![2 * v + 1]! < 0.5)).toBe(true);
        }
        expect(corners).toBeGreaterThan(0);
      }
      if (id === 'jetta' && i <= 1) {
        // Both the full and mobile starter car keep exactly four corners per
        // registration, with the original atlas coordinates and a 52 cm width.
        const plates = [];
        for (let v = 0; v < body.positions.length / 3; v++) {
          const x = shell.positions[3 * v]!,
            z = shell.positions[3 * v + 2]!;
          if (
            shell.colours[v * 4 + 3] !== partClassByte('gloss') ||
            Math.abs(z) < 2.315 ||
            Math.abs(x) > 0.4
          )
            continue;
          expect(Math.abs(x)).toBeCloseTo(0.26, 3);
          expect(shell.uvs!.subarray(v * 2, v * 2 + 2)).toEqual(
            body.uvs!.subarray(v * 2, v * 2 + 2),
          );
          plates.push(z > 0);
        }
        expect(plates.filter(Boolean)).toHaveLength(4);
        expect(plates).toHaveLength(8);
      }
      if (spec.role === 'police')
        expect(shell.positions.some((n, k) => k % 3 === 1 && n > height + 0.1)).toBe(true);
      return wheels ? withWheels(shell, wheels, i, undefined, id, true) : shell;
    });
    if (id === 'tavria') {
      expect(height).toBeCloseTo(1.41, 2);
      for (const { positions, wheels } of levels) {
        let roof = 0,
          bottom = Infinity;
        for (let v = 0; v < positions.length / 3; v++) {
          if (wheels![4 * v + 3] !== WHEEL_KIND.none) continue;
          roof = Math.max(roof, positions[3 * v + 1]!);
          bottom = Math.min(bottom, positions[3 * v + 1]!);
        }
        expect(roof).toBeCloseTo(height, 1);
        expect(bottom).toBeGreaterThan(0.12);
      }
    }
    expect(levels[0]!.normals.every(Number.isFinite)).toBe(true);
    const car = packCar(levels, {
      id,
      size: { length, width, height },
      wheelRadius: kind => (kind === WHEEL_KIND.front ? wheels?.front : wheels?.rear)?.radius ?? 0,
    });
    expect(picture).not.toBeNull();
    const counts = car.levels.map(({ count }) => count);
    expect(counts).toEqual([...counts].sort((a, b) => b - a));
    const vertices = car.vertices.byteLength / CAR_VERTEX_BYTES;
    expect(car.indices.every(index => index < vertices)).toBe(true);
    const places = new Int16Array(car.vertices.buffer);
    let lowest = Infinity;
    for (let v = 0; v < vertices; v++)
      lowest = Math.min(lowest, places[(v * CAR_VERTEX_BYTES) / 2 + 1]! / PLACE_STEPS);
    expect(Math.abs(lowest)).toBeLessThan(0.05);
    const texel = (at: number, k: number): number => car.row[at * 4 + k]!;
    expect(texel(MODEL_TEXEL.cabinMin, 1)).toBeGreaterThan(0.5);
    expect(texel(MODEL_TEXEL.cabinMax, 1)).toBeLessThan(height + 0.05);
    // Ahead of the middle and behind it; a bubble car carries its headlamps far back.
    expect(texel(MODEL_TEXEL.frontLamp, 2)).toBeLessThan(-length * 0.25);
    expect(texel(MODEL_TEXEL.rearLamp, 2)).toBeGreaterThan(length * 0.25);
    if (process.env.PRINT_CARS)
      console.log(
        id,
        car.vertices.byteLength + car.indices.byteLength,
        counts.map(n => n / 3),
      );
  });
});

test('Jetta LOD 0 fits 15k including its cabin, blades and four wheels', async () => {
  const id = 'jetta';
  const spec = specs.find(s => s.id === id)!;
  const glb = await Bun.file(`${root}/${spec.file}`).arrayBuffer();
  const file = readCarFile(await decodeMeshoptGlb(glb, MeshoptDecoder));
  const bare = withoutFixedWipers(file.levels[0]!, id)!;
  const cabin = carCabin(id, false, spec.wheels);
  const wipers = carWipers(id);
  expect(cabin).toBeDefined();
  expect(wipers).toBeDefined();
  for (const detailed of [true, false]) {
    const panels = await jettaPanels(detailed ? refinePanels(bare) : bare);
    const shell = fitBody(panels, id, spec.height, 0);
    const model = withWheels(shell, spec.wheels!, 0, file.wheels[0], id, detailed);
    const car = packCar([model], {
      id,
      size: spec,
      cabins: [cabin],
      wipers,
      wheelRadius: () => spec.wheels!.front.radius,
    });
    expect(car.levels[0]!.count / 3).toBeLessThanOrEqual(15_000);
  }
});
