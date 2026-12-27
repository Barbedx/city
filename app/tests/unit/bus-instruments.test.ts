import { expect, test } from 'bun:test';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { createBusModel } from '../../src/render/bus-mesh';
import { DRIVER_X_M, SEAT_FROM_NOSE_M } from '../../src/bus/seats';
import { weatherNow } from '../../src/weather/state';
import { fixture } from './bus-scene';

test.each(['city', 'intercity'] as const)(
  '%s uses two live gauges near the driver without a second upload in rain',
  kind => {
    const { scene, engine } = fixture();
    const old = weatherNow.kind;
    try {
      weatherNow.kind = 'clear';
      const bus = createBusModel(scene, kind, '1', 'Центр');
      const front = -bus.shape.length / 2;
      const camera = new FreeCamera(
        'view',
        new Vector3(DRIVER_X_M, bus.shape.floor + 1.23, front + SEAT_FROM_NOSE_M),
        scene,
      );
      scene.activeCamera = camera;
      camera.getViewMatrix(true);
      engine.getDeltaTime = () => 1000 / 30;
      const list = bus.root.getChildMeshes();
      const signs = list.find(m => m.name === 'bus/signs')!;
      const upload = signs.updateVerticesData.bind(signs);
      let updates = 0;
      signs.updateVerticesData = (key, ...args) => {
        if (key === 'position') updates++;
        return upload(key, ...args);
      };
      function readings(speed?: number, throttle?: number) {
        bus.set(0, 0, 0, 0, speed, throttle);
        const p = signs.getVerticesData('position')!;
        const hands: number[][] = [[], []];
        for (let i = 0; i < p.length; i += 3) {
          const along = p[i + 2]! - front;
          if (along < 0.44 || along > 0.59) continue;
          hands[+(p[i]! > DRIVER_X_M)]!.push(p[i]!, p[i + 1]!, p[i + 2]!);
        }
        return hands;
      }
      const [rpm, speed] = readings(0);
      expect(speed).toHaveLength(12);
      expect(rpm).toHaveLength(12);
      const [spin, at60] = readings(60 / 3.6, 0.8);
      expect(at60).not.toEqual(speed);
      expect(spin).not.toEqual(rpm);
      // At half scale the speed needle points straight up, irrespective of gear.
      expect(at60![4]! - at60![1]!).toBeGreaterThan(0.04);
      const [coast, reverse] = readings(-60 / 3.6, 0);
      expect(reverse).toEqual(at60);
      expect(coast).not.toEqual(spin);
      const settled = updates;
      readings(-60 / 3.6, 0);
      readings(-60 / 3.6, 0);
      expect(updates).toBe(settled);
      weatherNow.kind = 'rain';
      readings(3);
      expect(updates).toBe(settled + 1);
      camera.position.z += 90;
      camera.getViewMatrix(true);
      for (let i = 0; i < 60; i++) readings(5 + i * 0.2);
      expect(updates).toBe(settled + 1);
      expect(bus.root.getChildMeshes()).toHaveLength(list.length);
      bus.dispose();
    } finally {
      weatherNow.kind = old;
      scene.dispose();
      engine.dispose();
    }
  },
);
