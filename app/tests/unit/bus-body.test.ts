import { expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { createBusModel } from '../../src/render/bus-mesh';
import { SHAPES, DOOR_WIDTH_M } from '../../src/bus/seats';

for (const kind of ['city', 'intercity'] as const)
  test(kind + ' bus panels clear all tyres and the sliding doorway', () => {
    const engine = new NullEngine();
    // The route number uses a canvas. This test needs only the physical meshes around it.
    engine.createCanvas = (width, height) =>
      ({
        width,
        height,
        getContext: () => ({ fillRect() {}, fillText() {}, measureText: () => ({ width: 90 }) }),
      }) as unknown as ReturnType<typeof engine.createCanvas>;
    const scene = new Scene(engine);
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
      model.dispose();
      expect(scene.meshes).toHaveLength(0);
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });
