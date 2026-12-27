import { expect, test, spyOn } from 'bun:test';
import { Matrix } from '@babylonjs/core/Maths/math.vector';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { CAR_CABINS } from '../../src/traffic/car-cabin';
import { driverSeat, routeBusModel, SHAPES } from '../../src/bus/seats';
import { createDrivingMirrors } from '../../src/render/cars/driving-mirrors';
import { rearBusModel } from '../../src/render/cars/rear-buses';
import { aimMirror, mirrorPosition, mirrorVisible } from '../../src/render/cars/mirror-view';
import { fittedMirrors } from '../../src/render/cars/mirror-fit';
import { createPageView } from '../../src/render/city/page-view';
import {
  layerMapUpdates,
  type CityContext,
  type CityLayer,
} from '../../src/render/city/city-layer';
import { createMemoryLedger } from '../../src/render/city/memory-ledger';
import { createFrameBlock, FRAME } from '../../src/render/light/frame-block';
import { createFeatureList } from '../../src/render/pace/features';
import { fakeGl } from './city-fake-gl';

test('each cabin has its own pair of wings and every view has separate texels', () => {
  const models = [...Object.keys(CAR_CABINS), routeBusModel('city'), routeBusModel('intercity')];
  expect(fittedMirrors('unknown')).toEqual([]);
  for (const id of models) {
    const panes = fittedMirrors(id);
    for (const side of [-1, 1]) {
      const wing = panes.find(lens => lens.side === side)!;
      expect(Math.sign(wing.x)).toBe(side);
      expect(Math.sign(wing.yaw)).toBe(side);
    }
    const cab = CAR_CABINS[id];
    if (cab && id !== 'gazelle' && id !== 'bogdan') {
      const centre = panes.find(lens => !lens.side)!;
      expect(centre.z).toBeLessThan(cab.z);
      expect(centre.y).toBeGreaterThan(cab.eye);
    }
    for (const [i, p] of panes.entries()) {
      expect(p.left + p.width).toBeLessThanOrEqual(288);
      expect(p.bottom + p.height).toBeLessThanOrEqual(240);
      for (const q of panes.slice(0, i))
        expect(
          p.left + p.width <= q.left ||
            q.left + q.width <= p.left ||
            p.bottom + p.height <= q.bottom ||
            q.bottom + q.height <= p.bottom,
        ).toBe(true);
    }
  }
});

test('both coach mirrors sit beyond the pillars and their lower glass covers the blind spot', () => {
  for (const kind of ['city', 'intercity'] as const) {
    const lenses = fittedMirrors(routeBusModel(kind));
    const { length, width } = SHAPES[kind],
      eye = driverSeat(kind);
    expect(lenses).toHaveLength(4);
    for (const side of [-1, 1]) {
      const [top, low] = lenses.filter(l => l.side === side);
      expect(low!.down).toBeGreaterThan(top!.down);
      expect(low!.horizontal).toBeGreaterThan(top!.horizontal);
      expect(low!.y + low!.halfHeight).toBeLessThan(top!.y - top!.halfHeight);
      expect(top!.slope).toBeGreaterThan(0);
      if (side > 0) {
        const edge = eye.x + ((top!.x - eye.x) * (eye.z + length / 2)) / (eye.z - top!.z);
        expect(edge).toBeLessThan(width / 2 - 0.1);
      }
    }
    const bus = rearBusModel(kind);
    expect(bus.id).toBe(routeBusModel(kind));
    expect(bus.levels).toHaveLength(1);
    expect(bus.levels[0]!.count).toBeGreaterThan(bus.levels[0]!.solid);
    expect(bus.indices.length / 3).toBeLessThan(3500);
    expect(bus.row.every(Number.isFinite)).toBe(true);
  }
});

test('the rear frustum follows the rolled body, looks back, and reverses the image once', () => {
  const view = createPageView(),
    p = new Float64Array(3);
  const lens = fittedMirrors('jetta')[0]!;
  for (const yaw of [0, 1.3, Math.PI, -2.61]) {
    const m = Matrix.RotationYawPitchRoll(yaw, 0.05, 0.22).setTranslationFromFloats(
      914,
      23,
      -204,
    ).m;
    aimMirror(view, m, lens);
    const dot = (a: ArrayLike<number>, b: ArrayLike<number>) =>
      a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
    expect(dot(view.up, view.forward)).toBeCloseTo(0, 6);
    expect(dot(view.right, view.forward)).toBeCloseTo(0, 6);
    expect(dot(view.right, m)).toBeCloseTo(-1, 6);
    mirrorPosition(p, m, { ...lens, z: lens.z + 10 });
    expect(mirrorVisible(view, p, lens)).toBe(true);
    mirrorPosition(p, m, { ...lens, z: lens.z - 10 });
    expect(mirrorVisible(view, p, lens)).toBe(false);
    mirrorPosition(p, m, { ...lens, x: lens.x - 1.6, z: lens.z + 8 });
    const clip = (row: number) =>
      p.reduce((v, c, i) => v + (c - view.eye[i]!) * view.viewProjection[4 * i + row]!, 0);
    expect(-clip(0) / clip(3)).toBeLessThan(0);
  }
});

function setup(ok = true) {
  const tiles: number[][] = [];
  let displays = 0;
  const gl = fakeGl({
    FRAMEBUFFER_COMPLETE: 1,
    checkFramebufferStatus: () => Number(ok),
    viewport: (...args: number[]) => tiles.push(args),
    drawArrays: () => displays++,
  });
  const frame = createFrameBlock(gl),
    memory = createMemoryLedger(),
    features = createFeatureList();
  const context = {
    gl,
    frame,
    memory,
    features,
    programs: [],
    scans: [],
  } as unknown as CityContext;
  const matrix = Matrix.Identity();
  const mesh = { computeWorldMatrix: () => matrix } as unknown as Mesh;
  let occupied = false;
  const layer = createDrivingMirrors(
    context,
    () => (occupied ? { mesh, model: 'jetta' } : null),
    () => undefined,
    true,
  );
  const view = createPageView();
  const step = layerMapUpdates([layer], view, () => {});
  return {
    step,
    layer,
    view,
    matrix,
    memory,
    features,
    frame,
    tiles,
    enter: (on = true) => (occupied = on),
    displays: () => displays,
  };
}

test('lazy allocation, one capture per frame, pace limits, leaving cockpit and teleporting', () => {
  const timer = spyOn(performance, 'now').mockReturnValue(0);
  try {
    const t = setup();
    expect(t.step()).toBe(false);
    t.enter();
    t.view.planes[3] = -1;
    expect(t.step()).toBe(false);
    expect(t.memory.total()).toBe(0);
    t.view.planes[3] = 0;
    for (let i = 0; i < 3; i++) {
      expect(t.step()).toBe(true);
      expect(t.tiles).toHaveLength(i + 1);
    }
    expect(t.step()).toBe(false);
    expect(t.memory.total()).toBe(405 * 1024);
    t.layer.draw!(t.view);
    expect(t.displays()).toBe(3);
    t.features.all[0]!.apply(1);
    timer.mockReturnValue(51);
    expect(t.step()).toBe(false);
    timer.mockReturnValue(101);
    expect(t.step()).toBe(true);
    t.matrix.setTranslationFromFloats(500, 3, 200);
    t.layer.draw!(t.view);
    expect(t.displays()).toBe(3);
    expect(t.step()).toBe(true);
    t.enter(false);
    expect(t.step()).toBe(false);
    t.enter();
    t.layer.draw!(t.view);
    expect(t.displays()).toBe(3);
    t.features.all[0]!.apply(2);
    expect(t.step()).toBe(false);
    t.layer.dispose();
    expect(t.memory.total()).toBe(0);
  } finally {
    timer.mockRestore();
  }
});

test('a failed rear draw restores the camera and a missing target stays off', () => {
  const t = setup();
  t.enter();
  t.frame.values[FRAME.eye] = 16;
  const saved = t.frame.values.slice();
  expect(() =>
    t.layer.updateMap!(t.view, () => {
      throw new Error('test');
    }),
  ).toThrow('test');
  expect(t.frame.values).toEqual(saved);
  t.layer.draw!(t.view);
  expect(t.displays()).toBe(0);
  const b = setup(false);
  b.enter();
  expect(b.step()).toBe(true);
  expect(b.step()).toBe(false);
  expect(b.memory.total()).toBe(0);
});

test('continuous steering cannot starve the rear view or force two updates in a frame', () => {
  const order: string[] = [];
  const layer = (name: string): CityLayer => ({
    ready: () => true,
    updateMap: () => !!order.push(name),
    dispose() {},
  });
  const step = layerMapUpdates(
    [layer('shadow'), { ready: () => true, dispose() {} }, layer('mirror')],
    createPageView(),
    () => {},
  );
  for (let i = 0; i < 4; i++) step();
  expect(order).toEqual(['shadow', 'mirror', 'shadow', 'mirror']);
});
