import { afterEach, beforeEach, expect, test } from 'bun:test';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import type { Effect } from '@babylonjs/core/Materials/effect';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { seatFrame } from '../../src/drive/seat-frame';
import { WINDSCREENS } from '../../src/render/cars/car-windscreens';
import { windscreenDepth } from '../../src/render/cars/car-wipers';
import { FRAME, FRAME_FLOATS } from '../../src/render/light/frame-block';
import { bindWindscreen, registerWindscreen } from '../../src/render/post/windscreen';
import { weatherNow } from '../../src/weather/state';
import { fixture } from './bus-scene';

function setup() {
  const { engine, scene } = fixture();
  scene.useRightHandedSystem = true;
  const camera = new FreeCamera('camera', new Vector3(13.45, 1.3, 28.7), scene);
  camera.rotation.y = 0.17;
  const frame = new Float32Array(FRAME_FLOATS);
  frame[FRAME.eye + 3] = 86.5;
  frame[FRAME.halo + 3] = 0.75;
  const dent = new Float32Array([0, 0, 0, 8.25]);
  const lean = new Float32Array([0.052, -0.06, 0.025]);
  let car: { mesh: Mesh; model: string } | null = null;
  let visits = 0;
  const dispose = registerWindscreen(
    scene,
    frame,
    () => {
      visits++;
      return car;
    },
    () => {
      if (!car || car.model.startsWith('route-bus')) return;
      return { model: car.model, dent, lean };
    },
  );
  const inverse = new Matrix();
  const fields = new Map<string, number[]>();
  const effect = {
    setFloat4(name: string, ...numbers: number[]) {
      fields.set(name, numbers);
    },
    setFloatArray4(name: string, values: Float32Array) {
      fields.set(name, Array.from(values));
    },
    setMatrix(name: string, value: Matrix) {
      if (name === 'viewToGlass') inverse.copyFrom(value);
    },
  } as unknown as Effect;
  function bind() {
    fields.clear();
    bindWindscreen(scene, effect, camera);
    return fields.get('glassRain');
  }
  function enter(model: string) {
    const mesh = new Mesh('carrier', scene);
    mesh.rotation.y = -0.42;
    mesh.position.set(13.7, 0.21, 28.1);
    car = { mesh, model };
    return mesh;
  }
  return {
    scene,
    engine,
    frame,
    lean,
    camera,
    enter,
    bind,
    inverse,
    fields,
    dispose,
    visits: () => visits,
    leave: () => {
      car = null;
    },
  };
}

let rig: ReturnType<typeof setup>;
let last: typeof weatherNow.kind;
beforeEach(() => {
  last = weatherNow.kind;
  weatherNow.kind = 'rain';
  rig = setup();
});
afterEach(() => {
  weatherNow.kind = last;
  rig.scene.dispose();
  rig.engine.dispose();
});

test('glass points stay on each suspended body through a glance and a change of car', () => {
  const { enter, bind, inverse, lean, camera, fields } = rig;
  for (const [id, row] of Object.entries(WINDSCREENS)) {
    const mesh = enter(id);
    const x = -row[4]! * 0.71;
    const h = row[5]! * 0.59;
    const d = windscreenDepth(row, x, h);
    const local = new Vector3(
      x,
      row[0]! + row[2]! * h + row[3]! * d,
      row[1]! + row[3]! * h - row[2]! * d,
    );
    for (const turn of [-0.32, 0.68]) {
      camera.rotation.y = turn;
      expect(bind()).toEqual([86.5, 0.75, 8.25, row[7]!]);
      const [sill, top, bottom, height] = fields.get('glassEdges')!;
      expect(sill!).toBeGreaterThan(row[4]!);
      expect(top!).toBeGreaterThanOrEqual(row[4]!);
      expect(height!).toBeGreaterThan(row[5]!);
      expect(bottom!).toBeLessThan(0);
      expect(fields.get('glassCurve')).toEqual(Array.from(row.subarray(8)));
      const world = seatFrame(mesh.computeWorldMatrix(), lean, new Matrix());
      const view = Vector3.TransformCoordinates(local, world.multiply(camera.getViewMatrix()));
      const p = Vector3.TransformCoordinates(view, inverse);
      expect(p.x).toBeCloseTo(x, 4);
      expect(p.y).toBeCloseTo(h, 4);
      expect(p.z).toBeCloseTo(d - x * row[6]!, 4);
    }
  }
});

test('a bus has a slanted pane, upright blades and no leftover car settings', () => {
  rig.enter('tavria');
  rig.bind();
  expect(rig.fields.get('glassBlades')![3]).toBe(0);
  for (const model of ['route-bus-city', 'route-bus-intercity']) {
    rig.enter(model);
    expect(rig.bind()).toEqual([86.5, 0.75, 0, 0]);
    expect(rig.fields.get('glassSize')![0]).toBeCloseTo(1.1825);
    expect(rig.fields.get('glassCurve')!.every(x => x === 0)).toBeTrue();
  }
  rig.enter('jetta');
  expect(rig.bind()![3]).toBeCloseTo(1.37);
  expect(rig.fields.get('glassBlades')![3]).toBeGreaterThan(0);
});

test('dry, fog and snow skip even the car lookup, and leaving the seat clears the last frame', () => {
  rig.enter('jetta');
  const off = [0, 0, 0, 0];
  for (const sky of ['fog', 'clear'] as const) {
    weatherNow.kind = sky;
    expect(rig.bind()).toEqual(off);
  }
  weatherNow.kind = 'rain';
  rig.frame[FRAME.halo + 3] = 0;
  expect(rig.bind()).toEqual(off);
  expect(rig.visits()).toBe(0);
  rig.frame[FRAME.halo + 3] = 1;
  expect(rig.bind()![1]).toBe(1);
  rig.leave();
  expect(rig.bind()).toEqual(off);
  rig.enter('unknown');
  expect(rig.bind()).toEqual(off);
  rig.enter('hero/cybertruck');
  expect(rig.bind()![3]).toBeLessThan(0);
  rig.dispose();
  expect(rig.bind()).toEqual(off);
  expect(rig.fields.size).toBe(1);
});
