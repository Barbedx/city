import { expect, test } from 'bun:test';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { createBusModel } from '../../src/render/bus-mesh';
import { busWiperPhase } from '../../src/render/bus-wipers';
import { weatherNow } from '../../src/weather/state';
import { fixture } from './bus-scene';

test('rain sweeps paired blades across the glass without touching plates and lamps', () => {
  const { scene, engine } = fixture();
  const old = weatherNow.kind;
  try {
    weatherNow.kind = 'clear';
    const camera = new FreeCamera('view', new Vector3(0, 2, -9), scene);
    scene.activeCamera = camera;
    camera.getViewMatrix(true);
    engine.getDeltaTime = () => 1000 / 60;
    const bus = createBusModel(scene, 'city', '1', 'Центр');
    const list = bus.root.getChildMeshes();
    const signs = list.find(m => m.name === 'bus/signs')!;
    const home = Array.from(signs.getVerticesData('position')!);
    const a = signs.getVerticesData('color')!;
    let updates = 0;
    const upload = signs.updateVerticesData.bind(signs);
    signs.updateVerticesData = (key, ...args) => {
      if (key === 'position') updates++;
      return upload(key, ...args);
    };
    function step(frames: number) {
      for (let i = 0; i < frames; i++) bus.set(0, i, 0, 0, 6);
    }
    step(120);
    expect(updates).toBe(0);
    weatherNow.kind = 'rain';
    bus.root.position.x = 80;
    step(120);
    expect(updates).toBe(0);
    expect(busWiperPhase(bus.root)).toBe(0);
    bus.root.position.x = 0;
    step(46);
    expect(updates).toBeGreaterThan(10);
    expect(updates).toBeLessThan(34);
    const angle = busWiperPhase(bus.root);
    expect(angle).toBeGreaterThan(2.8);
    expect(angle).toBeLessThan(Math.PI);
    step(1);
    expect(busWiperPhase(bus.root)).toBe(angle);
    const p = signs.getVerticesData('position')!;
    const outside = [false, false];
    for (let i = 0; i < p.length; i += 3) {
      if (p[i] === home[i]) continue;
      expect(Math.abs(p[i]!)).toBeLessThan(1.15);
      expect(p[i + 1]!).toBeGreaterThan(bus.shape.floor + 0.701);
      expect(p[i + 1]!).toBeLessThan(bus.shape.floor + 2.005);
      expect(p[i + 2]!).toBeLessThan(-bus.shape.length / 2 + 0.102);
      if (Math.abs(p[i]!) > 1) outside[+(p[i]! > 0)] = true;
    }
    expect(outside).toEqual([true, true]);
    expect(a.length).toBe((4 * p.length) / 3);
    weatherNow.kind = 'clear';
    step(120);
    expect(Array.from(signs.getVerticesData('position')!)).toEqual(home);
    expect(busWiperPhase(bus.root)).toBe(0);
    const before = updates;
    step(120);
    expect(updates).toBe(before);
    expect(bus.root.getChildMeshes()).toHaveLength(list.length);
    bus.dispose();
  } finally {
    weatherNow.kind = old;
    scene.dispose();
    engine.dispose();
  }
});
