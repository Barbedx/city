import { expect, test } from 'bun:test';
import { createCityCollision } from '../../src/drive/city-collision';
import { createCityWalker } from '../../src/drive/onfoot';
import { createWaterField } from '../../src/drive/water-field';
import type { FenceThing } from '../../src/drive/fences';
import { BUTTON } from '../../src/game/state';

const panel = (height: number): FenceThing => ({
  kind: 'fence',
  minY: 0,
  maxY: height,
  box: { cx: 0, cz: -1, ux: 1, uz: 0, vx: 0, vz: 1, hu: 2, hv: 0.06 },
});
function setup(things: FenceThing[], buildings: number[][] = []) {
  const city = createCityCollision({
    terrain: {
      x0: -20,
      z0: -20,
      cell: 40,
      n: 1,
      heights: [
        [0, 0],
        [0, 0],
      ],
    },
    buildings,
  });
  city.setThings((_x, _z, _r, visit) => things.forEach(visit));
  const w = createCityWalker(city, createWaterField(), () => 0);
  w.place(0, 0, 0);
  const step = (forward = 0, buttons = 0) =>
    w.step({ seq: 0, yaw: 0, strafe: 0, forward, buttons }, 1 / 30);
  const advance = (n: number, forward = 0) => {
    for (let i = 0; i < n; i++) step(forward);
    return w.get();
  };
  step(1, BUTTON.JUMP);
  return { city, w, step, advance };
}
test('grasp, pull up, balance on a 2 m fence and walk off without opening a hole', () => {
  const { w, city, advance } = setup([panel(2)]);
  expect(advance(12).mantle).toBeTruthy();
  const top = advance(60);
  expect(top.grounded).toBeTrue();
  expect(top.y).toBeCloseTo(2.01);
  expect(top.z).toBeCloseTo(-1);
  expect(city.collideCircle(0, -1, 0.38).hit).toBeTrue();
  const after = advance(40, 1);
  expect(after.z).toBeLessThan(-2);
  expect(after.y).toBeCloseTo(0.01);
  expect(w.takeFall()?.drop).toBeCloseTo(2);
});
test('walk along the top of a wide static ledge before leaving it', () => {
  const { advance } = setup([], [[-2, -1, 2, -1, 2, -4, -2, -4, 0, 1.6]]);
  expect(advance(60).y).toBeCloseTo(1.61);
  expect(advance(10, 1).y).toBeCloseTo(1.61);
  expect(advance(40, 1).y).toBeCloseTo(0.01);
});
test('no climb through a beam, through a nearer fence, or above 2 m', () => {
  const beam = { ...panel(3), kind: 'beam', minY: 2.2 };
  const nearer = { ...panel(2.4), box: { ...panel(2).box, cz: -0.65 } };
  for (const things of [[panel(2.02)], [panel(1.8), beam], [panel(1.8), nearer]]) {
    const { advance } = setup(things);
    expect(advance(60, 1).z).toBeGreaterThan(-1);
  }
});
test('lost support cancels the hold even after reaching the top', () => {
  for (const ticks of [12, 60]) {
    const { city, advance } = setup([panel(1.7)]);
    expect(advance(ticks).y).toBeGreaterThan(0.1);
    city.setThings(null);
    const p = advance(60);
    expect(p.y).toBeCloseTo(0.01);
    expect(p.mantle).toBeFalsy();
  }
});
test('a sloping fence uses the visible ribs inside its static wall, not the downhill end', () => {
  const wall = [[-3, -0.725, 3, -0.725, 3, -1.275, -3, -1.275, -0.5, 1.4]];
  const ribs = [-1, 0, 1].map(i => ({
    ...panel(1.95 + i * 0.02),
    box: { ...panel(1).box, cx: i * 0.33, hu: 0.06 },
  }));
  const { advance } = setup(ribs, wall);
  expect(advance(60).y).toBeCloseTo(1.96);
  expect(advance(32, 1).z).toBeLessThan(-2);
  expect(setup([{ ...ribs[1]!, maxY: 2.08 }], wall).advance(60).y).toBeCloseTo(0.01);
});
