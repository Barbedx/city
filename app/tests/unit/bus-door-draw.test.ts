import { expect, test } from 'bun:test';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { createBusModel } from '../../src/render/bus-mesh';
import { fixture } from './bus-scene';

for (const kind of ['city', 'intercity'] as const)
  test(kind + ' draws the fully open and shut doors as one rigid assembly', () => {
    const { scene, engine } = fixture();
    try {
      const bus = createBusModel(scene, kind, '5', 'Вокзал');
      const twin = createBusModel(scene, kind, '12', 'Центр');
      const active = () => bus.root.getChildMeshes().filter(m => m.isEnabled());
      const articulated = () =>
        active().filter(m => m.name === 'bus/door' || m.name === 'bus/driver-panel');
      const count = 1 + bus.shape.doors.length * 2;
      for (const t of [0, 0.2, 1, 1, 0.7, 0, 1]) {
        bus.set(t, t);
        if (t > 0 && t < 1) {
          expect(articulated()).toHaveLength(count);
          expect(active().some(m => m.name === 'bus/closed' || m.name === 'bus/open')).toBe(false);
          continue;
        }
        expect(articulated()).toHaveLength(0);
        const name = t ? 'bus/open' : 'bus/closed';
        const joint = active().find(m => m.name === name)!;
        const data = joint.getVerticesData('position')!;
        twin.set(t, t);
        expect(
          joint.geometry === twin.root.getChildMeshes().find(m => m.name === name)!.geometry,
        ).toBe(true);
        const pieces = bus.root
          .getChildMeshes()
          .filter(m => m.name === 'bus/driver-panel' || m.name === 'bus/door');
        expect(pieces).toHaveLength(count);
        let i = 0,
          max = 0;
        for (const part of pieces) {
          const p = part.getVerticesData('position')!,
            world = part.computeWorldMatrix(true);
          for (let j = 0; j < p.length; j += 3) {
            const q = Vector3.TransformCoordinates(Vector3.FromArray(p, j), world);
            max = Math.max(max, Vector3.Distance(q, Vector3.FromArray(data, i)));
            i += 3;
          }
        }
        expect(i).toBe(data.length);
        expect(max).toBeLessThan(0.00001);
        bus.setDriverDoor(0.71);
        expect(articulated()).toHaveLength(count);
        expect(joint.isEnabled()).toBe(false);
        bus.setDriverDoor(0);
        expect(joint.isEnabled()).toBe(true);
      }
      bus.dispose();
      twin.dispose();
      expect(scene.meshes).toHaveLength(0);
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });
