import { expect, test } from 'bun:test';
import { BUS_TYRE_WIDTH_M } from '../../src/bus/ground';
import { createBusModel } from '../../src/render/bus-mesh';
import { DOOR_WIDTH_M } from '../../src/bus/seats';
import { fixture } from './bus-scene';

for (const kind of ['city', 'intercity'] as const) {
  test(kind + ' has glass in the sliding door at rest, in motion and fully open', () => {
    const { scene, engine } = fixture();
    try {
      const model = createBusModel(scene, kind, '5', 'Вокзал');
      const list = model.root.getChildMeshes();
      const glass = list.find(m => m.name === 'bus/glass')!;
      const doors = list.filter(m => m.name === 'bus/door');
      expect(doors.length).toBe(2 * model.shape.doors.length);
      expect(list.filter(m => m.name === 'bus/glass')).toHaveLength(1);
      const geometry = glass.geometry;
      for (const t of [0, 0.12, 0.4, 1, 0.78, 0]) {
        model.set(t, t);
        expect(glass.geometry).toBe(geometry);
        const p = glass.getVerticesData('position')!;
        for (const leaf of doors) {
          const { x, z } = leaf.position;
          // Two separate panes in the frame, neither crossing the door jamb.
          let vertices = 0;
          for (let i = 0; i < p.length; i += 3) {
            if (Math.abs(p[i]! - x) > 0.01 || Math.abs(p[i + 2]! - z) > DOOR_WIDTH_M / 4 - 0.017)
              continue;
            vertices++;
            expect(p[i + 1]! - model.shape.floor).toBeGreaterThan(0.44);
          }
          expect(vertices).toBe(8);
        }
      }
      model.dispose();
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });

  test(kind + ' static parts share buffers while passengers and doors move independently', () => {
    const { scene, engine } = fixture();
    try {
      const a = createBusModel(scene, kind, '5', 'Вокзал');
      const b = createBusModel(scene, kind, '12', 'Центр');
      const part = (bus: typeof a, name: string) =>
        bus.root.getChildMeshes().find(m => m.name === 'bus/' + name)!;
      for (const name of ['body', 'door', 'wheel', 'spokes', 'driver-panel', 'driver-glass']) {
        const geometry = part(a, name).geometry;
        expect(geometry != null).toBe(true);
        expect(geometry === part(b, name).geometry).toBe(true);
      }
      const glass = part(b, 'glass');
      const shut = Array.from(glass.getVerticesData('position')!);
      a.set(1, 2);
      expect(Array.from(part(a, 'glass').getVerticesData('position')!)).not.toEqual(shut);
      expect(Array.from(glass.getVerticesData('position')!)).toEqual(shut);
      a.dispose();
      const shared = part(b, 'body').geometry!;
      expect(shared.isDisposed()).toBe(false);
      b.dispose();
      expect(shared.isDisposed()).toBe(true);
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });
}

test('wheel wells leave room for steering lock and suspension movement', () => {
  const { scene, engine } = fixture();
  try {
    for (const kind of ['city', 'intercity'] as const) {
      const bus = createBusModel(scene, kind, '5', 'Вокзал');
      const list = bus.root.getChildMeshes();
      const wheels = list.filter(m => m.name === 'bus/wheel');
      for (const name of ['bus/body', 'bus/interior']) {
        const mesh = list.find(m => m.name === name)!;
        const p = mesh.getVerticesData('position')!;
        // Check the vertices of each frame and support in wheel space.
        let hit = 0;
        for (const { position: w } of wheels)
          for (const steer of w.z < 0 ? [-0.5, 0, 0.5] : [0]) {
            const c = Math.cos(steer),
              s = Math.sin(steer);
            for (let i = 0; i < p.length; i += 3) {
              const dx = p[i]! - w.x,
                dz = p[i + 2]! - w.z;
              if (Math.abs(dx * c - dz * s) > BUS_TYRE_WIDTH_M / 2) continue;
              const y = Math.max(0, Math.abs(p[i + 1]! - w.y) - 0.055);
              if (Math.hypot(y, dz * c + dx * s) < w.y - 0.002) hit++;
            }
          }
        expect(hit, kind + ' ' + name).toBe(0);
      }
      bus.dispose();
    }
  } finally {
    scene.dispose();
    engine.dispose();
  }
});
