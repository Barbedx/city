import { expect, test } from 'bun:test';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { createBusModel } from '../../src/render/bus-mesh';
import { fixture } from './bus-scene';

for (const kind of ['city', 'intercity'] as const)
  test(
    kind + ' shares a distant silhouette and keeps glass, doors and lamps at every range',
    () => {
      const { scene, engine } = fixture();
      try {
        const camera = new FreeCamera('view', new Vector3(0, 3, 0), scene);
        scene.activeCamera = camera;
        const bus = createBusModel(scene, kind, '1', 'Центр');
        const twin = createBusModel(scene, kind, '2', 'Вокзал');
        const visible = () =>
          bus.root
            .getChildMeshes()
            .filter(m => m.isEnabled() && m.isVisible && m.getTotalIndices() && m.getLOD(camera));
        const names = () => visible().map(m => m.name);
        const tris = () => visible().reduce((n, m) => n + m.getTotalIndices() / 3, 0);
        function pose(dist: number, doors = 0, steer = 0) {
          camera.position.z = dist;
          camera.getViewMatrix(true);
          bus.set(doors, 12, 0, steer, 0);
          twin.set(0, 0, 0, 0, 0);
          scene.onBeforeActiveMeshesEvaluationObservable.notifyObservers(scene);
          for (const name of ['bus/glass', 'bus/driver-glass', 'bus/signs'])
            expect(names()).toContain(name);
        }
        pose(12);
        const full = tris();
        expect(names()).toContain('bus/wheel');
        // The camera can move after the vehicle step or orbit a parked bus.
        camera.position.z = 70;
        camera.getViewMatrix(true);
        scene.onBeforeActiveMeshesEvaluationObservable.notifyObservers(scene);
        expect(tris()).toBeLessThan(full / 4);
        expect(names().length).toBeLessThanOrEqual(5);
        const road = visible().find(m => m.name === 'bus/road')!;
        expect(road.geometry).toBe(
          twin.root.getChildMeshes().find(m => m.name === road.name)!.geometry,
        );
        expect(names()).not.toContain('bus/wheel');
        expect(names()).not.toContain('bus/door');
        pose(46, 1);
        expect(names()).toContain('bus/open');
        expect(names().length).toBeLessThanOrEqual(5);
        pose(46, 0.5);
        expect(names()).toContain('bus/road');
        expect(names()).toContain('bus/door');
        expect(names()).not.toContain('bus/closed');
        pose(12, 0.4, 0.3);
        expect(tris()).toBe(full);
        expect(visible().find(m => m.name === 'bus/wheel')!.rotation.y).toBeCloseTo(0.3, 4);
        pose(46);
        expect(names()).toContain('bus/body');
        pose(100);
        expect(names()).toContain('bus/closed');
        const geom = road.geometry!;
        twin.dispose();
        expect(geom.isDisposed()).toBe(false);
        bus.dispose();
        expect(geom.isDisposed()).toBe(true);
        expect(scene.meshes).toHaveLength(0);
      } finally {
        scene.dispose();
        engine.dispose();
      }
    },
  );
