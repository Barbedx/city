import { expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Scene } from '@babylonjs/core/scene';
import { busSupport, floorHeight, stopHeight } from '../../src/bus/ground';
import { createStopModel } from '../../src/render/bus-stop-mesh';
import { createBusModel } from '../../src/render/bus-mesh';
import { SHAPES, DOOR_WIDTH_M } from '../../src/bus/seats';

function fixture() {
  const labels: string[] = [];
  const engine = new NullEngine();
  // The route number uses a canvas. This test needs only the physical meshes around it.
  engine.createCanvas = (width, height) =>
    ({
      width,
      height,
      getContext: () => ({
        fillRect() {},
        fillText(text: string) {
          labels.push(text);
        },
        measureText: () => ({ width: 90 }),
      }),
    }) as unknown as ReturnType<typeof engine.createCanvas>;
  const scene = new Scene(engine);
  return { engine, scene, labels };
}

for (const kind of ['city', 'intercity'] as const)
  test(kind + ' bus panels clear all tyres and the sliding doorway', () => {
    const { engine, scene } = fixture();
    try {
      const model = createBusModel(scene, kind, '5', 'Вокзал');
      const list = model.root.getChildMeshes();
      const body = list.find(m => m.name === 'bus/body')!;
      const p = body.getVerticesData('position')!;
      const indices = body.getIndices()!;
      const wheels = list.filter(m => m.name === 'bus/wheel');
      expect(wheels).toHaveLength(4);
      let through = 0;
      for (const { position: w } of wheels) {
        for (let i = 0; i < indices.length; i += 3) {
          const a = 3 * indices[i]!,
            b = 3 * indices[i + 1]!,
            c = 3 * indices[i + 2]!;
          if ([a, b, c].some(k => p[k]! * Math.sign(w.x) < SHAPES[kind].width / 2 - 0.025))
            continue;
          const dy = p[b + 1]! - p[a + 1]!,
            dz = p[b + 2]! - p[a + 2]!,
            ex = p[c + 1]! - p[a + 1]!,
            ey = p[c + 2]! - p[a + 2]!;
          const det = dy * ey - dz * ex;
          if (!det) continue;
          for (let j = -4; j <= 4; j++)
            for (let k = -4; k <= 4; k++) {
              if (j * j + k * k > 20) continue;
              const y = w.y + j * 0.1 - p[a + 1]!,
                z = w.z + k * 0.1 - p[a + 2]!;
              const u = (ey * y - ex * z) / det,
                v = (dy * z - dz * y) / det;
              if (u >= 0 && v >= 0 && u + v <= 1) through++;
            }
        }
      }
      expect(through).toBe(0);
      for (const wheel of wheels)
        for (const door of SHAPES[kind].doors)
          expect(Math.abs(wheel.position.z - door)).toBeGreaterThan(
            DOOR_WIDTH_M / 2 + wheel.position.y,
          );
      model.set(1, 1);
      for (const leaf of list.filter(m => m.name === 'bus/door')) {
        const nearest = Math.min(...SHAPES[kind].doors.map(z => Math.abs(leaf.position.z - z)));
        expect(nearest).toBeGreaterThan(DOOR_WIDTH_M / 2);
        for (const w of wheels)
          expect(Math.abs(w.position.z - leaf.position.z)).toBeGreaterThan(
            w.position.y + DOOR_WIDTH_M / 4,
          );
      }
      // A bend and a crossfall. Compare actual wheel centres and floor with the heightfield.
      const at = { x: 12, z: 7, yaw: -0.42 };
      const road = (x: number, z: number) =>
        16 + 0.045 * x - 0.03 * z + 0.006 * (x - at.x) * (z - at.z);
      let samples = 0;
      const fit = busSupport(at, SHAPES[kind], (x, z) => {
        samples++;
        return road(x, z);
      });
      expect(samples).toBe(4);
      model.root.position.set(at.x, fit.y, at.z);
      model.root.rotation.set(fit.pitch, at.yaw, fit.roll);
      model.set(0, 12, fit.twist);
      for (const wheel of wheels) {
        wheel.computeWorldMatrix(true);
        const { x, y, z } = wheel.absolutePosition;
        expect(Math.abs(y - 0.48 - road(x, z))).toBeLessThan(0.005);
      }
      const floor = SHAPES[kind].floor;
      const seat = new Vector3(0.82, floor, -1.7);
      const actual = Vector3.TransformCoordinates(seat, model.root.getWorldMatrix());
      expect(floorHeight(fit, floor, seat.x, seat.z)).toBeCloseTo(actual.y, 4);
      model.dispose();
      expect(scene.meshes).toHaveLength(0);
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });

test('the actual foundation meets the road under every corner of a rotated stop', () => {
  const { engine, scene } = fixture();
  try {
    const at = { x: 579.8, z: 358.2, yaw: -0.42, shelter: true };
    const road = (x: number, z: number) => 18 + 0.043 * (x - at.x) - 0.035 * (z - at.z);
    const { root, dispose } = createStopModel(scene, 'Центр', '№1', true);
    root.position.set(at.x, stopHeight(at, road), at.z);
    root.rotation.y = at.yaw;
    const frame = root.getChildMeshes().find(m => m.name === 'bus/stop-frame')!;
    const p = frame.getVerticesData('position')!;
    const world = frame.computeWorldMatrix(true);
    for (const x of [1.15, 2.85])
      for (const z of [1.4, 5]) {
        const heights = [];
        for (let i = 0; i < p.length; i += 3)
          if (Math.abs(p[i]! - x) < 0.001 && Math.abs(p[i + 2]! - z) < 0.001) {
            const v = Vector3.TransformCoordinates(new Vector3(x, p[i + 1]!, z), world);
            heights.push(v.y - road(v.x, v.z));
          }
        expect(Math.min(...heights)).toBeLessThan(0);
        expect(Math.max(...heights)).toBeGreaterThan(0);
      }
    dispose();
    expect(scene.meshes).toHaveLength(0);
  } finally {
    scene.dispose();
    engine.dispose();
  }
});

test('the route changes on the bus without replacing its meshes or allocating a new texture', () => {
  const { engine, scene, labels } = fixture();
  try {
    const model = createBusModel(scene, 'city', '1', 'Вокзал');
    const before = model.root.getChildMeshes();
    const textures = scene.textures.slice();
    expect(textures).toHaveLength(1);
    const signs = before.find(m => m.name === 'bus/signs')!;
    expect(signs.getTotalIndices()).toBe(5 * 6);
    for (let n = 0; n < 8; n++) {
      labels.length = 0;
      const stop = n % 2 ? 'Вокзал' : 'Центр';
      model.setDestination(stop);
      expect(labels).toEqual(['1 ' + stop, '1 ' + stop, '1', 'РЕЙС 1']);
      expect(model.root.getChildMeshes().every((m, i) => m === before[i])).toBe(true);
      expect(scene.textures).toHaveLength(1);
      expect(scene.textures[0]).toBe(textures[0]);
    }
    model.dispose();
    expect(scene.textures).toHaveLength(0);
    expect(scene.meshes).toHaveLength(0);
  } finally {
    scene.dispose();
    engine.dispose();
  }
});
