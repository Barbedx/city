import { expect, test } from 'bun:test';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { SubMesh } from '@babylonjs/core/Meshes/subMesh';
import { createBusModel } from '../../src/render/bus-mesh';
import type { SharePlugin } from '../../src/render/bus-turn';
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
        engine.getDeltaTime = () => 50;
        // The change of bodies takes a moment.
        const settle = () => {
          for (let i = 0; i < 12; i++)
            scene.onBeforeActiveMeshesEvaluationObservable.notifyObservers(scene);
        };
        function pose(dist: number, doors = 0, steer = 0) {
          camera.position.z = dist;
          camera.getViewMatrix(true);
          bus.set(doors, 12, 0, steer, 0);
          twin.set(0, 0, 0, 0, 0);
          settle();
          for (const name of ['bus/glass', 'bus/driver-glass', 'bus/signs'])
            expect(names()).toContain(name);
        }
        pose(12);
        const full = tris();
        expect(names()).toContain('bus/wheel');
        // The camera can move after the vehicle step or orbit a parked bus.
        camera.position.z = 70;
        camera.getViewMatrix(true);
        settle();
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

test('the two bodies share the pixels while they change places, and nothing else changes', () => {
  const { scene, engine } = fixture();
  try {
    const camera = new FreeCamera('view', new Vector3(0, 3, 12), scene);
    scene.activeCamera = camera;
    engine.getDeltaTime = () => 50;
    const bus = createBusModel(scene, 'city', '1', 'Центр');
    const frame = (dist: number) => {
      camera.position.z = dist;
      camera.getViewMatrix(true);
      scene.onBeforeActiveMeshesEvaluationObservable.notifyObservers(scene);
      return bus.root.getChildMeshes().filter(m => m.isEnabled());
    };
    const has = (meshes: AbstractMesh[], name: string) => meshes.some(m => m.name === name);
    const share = (name: string) => {
      const mesh = bus.root.getChildMeshes().find(m => m.name === name)!;
      const plugin = mesh.material!.pluginManager!.getPlugin<SharePlugin>('BusShare')!;
      let value = NaN;
      const effect = { setFloat: (_name: string, to: number) => (value = to) };
      plugin.bindMesh(null!, scene, { effect, getMesh: () => mesh } as unknown as SubMesh);
      return value;
    };
    frame(12);
    for (const [dist, to, from] of [
      [50, 'bus/road', 'bus/body'],
      [40, 'bus/body', 'bus/road'],
    ] as const) {
      let both = 0;
      for (let last = 0; ; both++) {
        const meshes = frame(dist);
        expect(has(meshes, to)).toBe(true);
        if (!has(meshes, from)) break;
        const now = share(to);
        // Every pixel belongs to one of them.
        expect(share(from)).toBeCloseTo(now - 1, 2);
        expect(share('bus/interior')).toBe(share('bus/body'));
        expect(share('bus/closed')).toBe(1);
        expect(now - last).toBeLessThan(0.2);
        last = now;
      }
      expect(both).toBeGreaterThan(4);
      expect(share(to)).toBe(1);
    }
    // Between the two borders the body stays as it is.
    expect(has(frame(46), 'bus/road')).toBe(false);
  } finally {
    scene.dispose();
    engine.dispose();
  }
});

test('a bus that appears far away is its road body at once', () => {
  const { scene, engine } = fixture();
  try {
    scene.activeCamera = new FreeCamera('view', new Vector3(0, 3, 90), scene);
    scene.activeCamera.getViewMatrix(true);
    const bus = createBusModel(scene, 'city', '1', 'Центр');
    scene.onBeforeActiveMeshesEvaluationObservable.notifyObservers(scene);
    const names = bus.root
      .getChildMeshes()
      .filter(m => m.isEnabled())
      .map(m => m.name);
    expect(names).toContain('bus/road');
    expect(names).not.toContain('bus/body');
  } finally {
    scene.dispose();
    engine.dispose();
  }
});
