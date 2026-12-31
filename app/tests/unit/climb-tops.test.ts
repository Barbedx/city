import { expect, test } from 'bun:test';
import CAR_TOPS from '../../src/drive/car-tops.json';
import { boxShape, CAR_RIM_M, carTop } from '../../src/drive/car-tops';
import { climbWorld } from '../../src/drive/climb-world';
import { createCityCollision, boxFromPose } from '../../src/drive/city-collision';
import { createHelicopterWorld } from '../../src/drive/helicopter-obstacles';
import { createLowRoofs, lowRoofs } from '../../src/drive/low-roofs';
import { createCityWalker, WALKER_RADIUS_M } from '../../src/drive/onfoot';
import { roofHeights } from '../../src/drive/roof-walk';
import { facesOf, topOf, type TopBody } from '../../src/drive/tops';
import { createWaterField } from '../../src/drive/water-field';
import { BUTTON, type PlayerState } from '../../src/game/state';

const flat = (): number => 0;
const DT = 1 / 30;
const stand = { forward: 0, strafe: 0, seq: 1, yaw: 0, buttons: 0 };
const nowhere = boxFromPose(500, 500, 0, 1, 1);

/** A gable roof over x −3…3, z −4…4 with walls at ±2.5 and ±3.5, as a tile draws it. */
function gable(eave: number, ridge: number) {
  const roof = {
    material: 'roof_slate_tex',
    positions: Float32Array.from([
      ...[-3, eave, -4, -3, eave, 4, 0, ridge, 4, 0, ridge, -4],
      ...[3, eave, -4, 3, eave, 4],
    ]),
    indices: Uint16Array.from([0, 1, 2, 0, 2, 3, 4, 3, 2, 4, 2, 5]),
  };
  const row = [-2.5, -3.5, 2.5, -3.5, 2.5, 3.5, -2.5, 3.5, 0, ridge];
  return { roof, row };
}

function town(house: ReturnType<typeof gable> | null, bodies: TopBody[] = [], anew = false) {
  const buildings = house ? [house.row] : [];
  const city = createCityCollision({
    terrain: { x0: -2000, z0: -2000, cell: 2000, n: 3, heights: [0, 0, 0].map(() => [0, 0, 0]) },
    buildings,
  });
  const drawn = createLowRoofs();
  drawn.set('a', house && lowRoofs([house.roof], flat));
  const world = climbWorld(
    createHelicopterWorld({ surface: { buildings }, groundAt: flat, drawnRoof: drawn.topAt }),
    (_x, _z, _r, visit) => bodies.forEach(body => visit(anew ? { ...body } : body)),
  );
  const w = createCityWalker(
    city,
    createWaterField(),
    flat,
    () => 1,
    undefined,
    () => ({
      roofs: world,
      heights: () => roofHeights(world, { x: 500, y: 0, z: 500, yaw: 0 }, nowhere),
    }),
  );
  const press = (yaw: number, seconds = 3): PlayerState[] => {
    const way = [w.step({ ...stand, yaw, buttons: BUTTON.JUMP }, DT)];
    for (let t = 0; t < seconds; t += DT) way.push(w.step({ ...stand, yaw }, DT));
    return way;
  };
  const go = (yaw: number, seconds: number, forward = 1): PlayerState[] => {
    const way: PlayerState[] = [];
    for (let t = 0; t < seconds; t += DT) way.push(w.step({ ...stand, yaw, forward }, DT));
    return way;
  };
  return { city, w, press, go };
}
const smoothWay = (way: PlayerState[], most = 0.4): void => {
  for (let i = 1; i < way.length; i++) {
    const [p, q] = [way[i - 1]!, way[i]!];
    expect(Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z)).toBeLessThan(most);
  }
};
const EAST = -Math.PI / 2;
const WEST = Math.PI / 2;

test('a pitched roof with eaves: up from under them, over the ridge and down again', () => {
  const { w, press, go } = town(gable(2.4, 3.9));
  w.place(-2.95, 0, EAST);
  expect(w.climbAhead()).toBe('up');
  const way = press(EAST);
  smoothWay(way);
  // Never inside the wall below the eave, and never under the slope beyond it.
  for (const p of way) if (p.x > -2.8) expect(p.y).toBeGreaterThan(2.4 + (p.x + 3) * 0.5 - 0.3);
  expect(way.at(-1)!.grounded).toBeTrue();
  expect(way.at(-1)!.y).toBeCloseTo(2.4 + (way.at(-1)!.x + 3) * 0.5, 1);
  const over = go(EAST, 0.8);
  smoothWay(over);
  const top = over.at(-1)!;
  expect(top.x).toBeGreaterThan(0);
  expect(top.y).toBeCloseTo(3.9 - top.x * 0.5, 1);
  // To the eave on the other side.
  while (w.get().x < 2.4) go(EAST, DT);
  expect(w.climbAhead()).toBe('down');
  const down = press(EAST);
  smoothWay(down);
  expect(down.at(-1)!.y).toBeCloseTo(0, 1);
  expect(down.at(-1)!.x).toBeGreaterThan(3 + WALKER_RADIUS_M);
  expect(w.aloft()).toBeFalse();
  expect(w.takeFall()?.drop ?? 0).toBeLessThan(0.5);
});

test('what can not be climbed says why, and the arms reach up for a moment', () => {
  const tell = (house: ReturnType<typeof gable> | null, bodies: TopBody[] = [], x = -3.5) => {
    const { w, press } = town(house, bodies);
    w.place(x, 0, EAST);
    expect(w.climbAhead()).toBeNull();
    const way = press(EAST, 1.5);
    expect(way.some(p => (p.climb?.grip ?? 0) > 0.5)).toBe(house !== null || bodies.length > 0);
    expect(way.at(-1)!.climb ?? null).toBeNull();
    expect(way.at(-1)!.grounded).toBeTrue();
    const bar = w.takeRefusal();
    expect(w.takeRefusal()).toBeNull();
    return bar;
  };
  expect(tell(gable(4.6, 6))).toMatchObject({ bar: 'high' });
  expect(tell(gable(4.6, 6))!.height).toBeCloseTo(4.6, 1);
  expect(tell(gable(2.4, 7.4))!.bar).toBe('steep');
  const post: TopBody = { shape: boxShape(0.9, 0.9, 1.2), x: -2.4, y: 0, z: 0, yaw: 0, rimM: 0.2 };
  post.shape = { ...post.shape, tops: post.shape.tops.map((_, i) => (i % 3 ? NaN : 1.2)) };
  expect(tell(null, [post])!.bar).toBe('small');
  const leaves: TopBody = {
    shape: boxShape(3, 3, 2),
    x: -1,
    y: 0,
    z: 0,
    yaw: 0,
    rimM: 0.2,
    weak: true,
  };
  expect(tell(null, [leaves])!.bar).toBe('small');
  // An open field is worth no word.
  expect(tell(null)).toBeNull();
});

const car = (model: string, open = false): TopBody => ({
  ...carTop('sedan', model, open),
  x: 0,
  y: 0,
  z: 0,
  yaw: 0,
  rimM: CAR_RIM_M,
});

test('every car of the town from every side: up, about on it and down', () => {
  const manifest = require('../../public/assets/cars/manifest.json') as {
    models: { id: string }[];
  };
  for (const { id } of manifest.models) expect(CAR_TOPS.models).toHaveProperty(id);
  for (const name of Object.keys(CAR_TOPS.models)) {
    const body = car(name.replace('/open', ''), name.endsWith('/open'));
    const { city, w, press, go } = town(null, [body]);
    const [side, front] = [facesOf(body)[0]!, facesOf(body)[3]!];
    city.addRuntime(1, boxFromPose(0, 0, 0, side.half, front.half));
    for (const [face, { x, z, nx, nz }] of facesOf(body).entries()) {
      const yaw = Math.atan2(nx, nz);
      const start = (): void => {
        w.place(x + nx * 0.5, z + nz * 0.5, yaw);
        smoothWay(press(yaw));
        expect(w.aloft()).toBeTrue();
        const at = w.get();
        expect(at.grounded).toBeTrue();
        expect(at.y).toBeCloseTo(topOf(body, at.x, at.z)!, 1);
      };
      start();
      expect(w.get().y).toBeGreaterThan(0.55);
      // Whichever way one walks: always on the car or on the street beside it, never inside.
      for (const turn of [face, face + 4]) {
        start();
        const way = go((turn * Math.PI) / 4, 2.2);
        smoothWay(way, 0.75);
        const { x: ax, y, z: az } = way.at(-1)!;
        const top = topOf(body, ax, az);
        if (w.aloft()) expect(Math.abs(y - top!)).toBeLessThan(0.1);
        else {
          expect(y).toBeLessThan(0.05);
          expect(city.collideVehicles(ax, y, az, WALKER_RADIUS_M - 0.02).hit).toBeFalse();
        }
      }
    }
  }
});

test('a car that drives off under somebody drops them on the street', () => {
  for (const speed of [1, 5, 14]) {
    const body = car('jetta');
    const { city, w, press } = town(null, [body]);
    const place = (): void => {
      body.moving = body.z !== 0;
      city.setRuntime(1, boxFromPose(body.x, body.z, 0, 2.33, 0.9));
    };
    city.addRuntime(1, boxFromPose(0, 0, 0, 2.33, 0.9));
    w.place(1.4, 0.3, WEST);
    press(WEST);
    expect(w.get().y).toBeGreaterThan(1.2);
    for (let t = 0; t < 8; t += DT) {
      body.z -= speed * DT;
      place();
      const p = w.step({ ...stand, yaw: WEST }, DT);
      expect(Number.isFinite(p.x + p.y + p.z)).toBeTrue();
    }
    const end = w.get();
    expect(w.aloft()).toBeFalse();
    expect(end.grounded).toBeTrue();
    expect(end.y).toBeCloseTo(0, 1);
    expect(Math.hypot(end.x, end.z)).toBeLessThan(4);
  }
});

test('nobody climbs a moving car, and one that starts lets go of the climber', () => {
  const body = car('gazelle');
  const { city, w, press } = town(null, [body]);
  city.addRuntime(1, boxFromPose(0, 0, 0, 2.4, 0.82));
  w.place(1.3, 0.5, WEST);
  body.moving = true;
  expect(w.climbAhead()).toBeNull();
  body.moving = false;
  expect(w.climbAhead()).toBe('up');
  press(WEST, 0.4);
  expect(w.clambering()).toBeTrue();
  body.moving = true;
  for (let i = 0; i < 40; i++) w.step({ ...stand, yaw: WEST }, DT);
  expect(w.clambering()).toBeFalse();
  expect(w.get().grounded).toBeTrue();
  expect(w.get().y).toBeCloseTo(0, 1);
});

test('the game describes a car anew on every look: one that starts, or is gone, holds nobody', () => {
  for (const kind of ['starts', 'jumps', 'gone', 'stays'] as const) {
    let car1 = car('gazelle');
    const cars = [car1];
    // Never the same object twice, as in stand-tops.ts.
    const { city, w, press } = town(null, cars, true);
    city.addRuntime(1, boxFromPose(0, 0, 0, 2.4, 0.82));
    w.place(1.3, 0.5, WEST);
    press(WEST, 0.4);
    expect(w.clambering()).toBeTrue();
    if (kind === 'gone') cars.length = 0;
    else if (kind !== 'stays')
      cars[0] = car1 = { ...car1, z: kind === 'starts' ? -0.02 : -9, moving: kind === 'starts' };
    if (kind !== 'stays') city.setRuntime(1, boxFromPose(0, -9, 0, 2.4, 0.82));
    for (let i = 0; i < 90; i++) w.step({ ...stand, yaw: WEST }, DT);
    expect(w.clambering()).toBeFalse();
    expect(w.get().grounded).toBeTrue();
    expect(w.aloft()).toBe(kind === 'stays');
    if (kind !== 'stays') {
      expect(w.get().y).toBeCloseTo(0, 1);
      // Let go where the hands were, not carried on to the middle of nothing.
      expect(w.get().x).toBeGreaterThan(1);
    } else expect(w.get().y).toBeGreaterThan(1.5);
  }
});

test('low roofs: walls, balconies and tall houses stay out, limits choose the lower one', () => {
  const { roof } = gable(2.4, 3.9);
  expect(lowRoofs([{ ...roof, material: 'balcony_slab' }], flat)).toBeNull();
  expect(lowRoofs([roof], () => -7)).toBeNull();
  const drawn = createLowRoofs();
  drawn.set('low', lowRoofs([roof], flat));
  drawn.set('high', lowRoofs([gable(5, 5.5).roof], flat));
  expect(drawn.topAt(-1, 0)).toBeCloseTo(5 + 1 / 3, 2);
  expect(drawn.topAt(-1, 0, 4)).toBeCloseTo(3.4, 2);
  expect(drawn.topAt(-1, 0, 2)).toBeNull();
  drawn.set('high', null);
  expect(drawn.topAt(-1, 0)).toBeCloseTo(3.4, 2);
});

test('a bumper that stands out of the drawn body does not end a climb half way', () => {
  for (const model of ['vaz2107', 'samara', 'jetta', 'microlino']) {
    const body: TopBody = { ...carTop('sedan', model), x: 0, y: 0, z: 0, yaw: 0, rimM: CAR_RIM_M };
    const { city, w, press } = town(null, [body]);
    for (const out of [0.04, 0.06]) {
      const [side, , back] = facesOf(body);
      city.setRuntime(1, boxFromPose(0, 0, 0, back!.z + out, side!.x + out));
      for (const { x, z, nx, nz } of facesOf(body))
        for (let away = 0.45; away < 0.8; away += 0.05) {
          const yaw = Math.atan2(nx, nz);
          w.place(x + nx * away, z + nz * away, yaw);
          expect(w.climbAhead()).toBe('up');
          expect(press(yaw, 2).at(-1)!.y).toBeGreaterThan(0.3);
          expect(w.aloft()).toBeTrue();
        }
    }
  }
});

test('a drawn sloping eave is a seat just after pulling up', () => {
  const { w, press, go } = town(gable(2.4, 3.9));
  w.place(-2.95, 0, EAST);
  press(EAST);
  expect(w.aloft()).toBeTrue();
  expect(w.sit()).toBeTrue();
  go(0, 1.6, 0);
  expect(w.get().sitting?.dangling).toBeTrue();
  expect(w.get().x).toBeCloseTo(-2.84, 1);
  w.stand();
  go(0, 1, 0);
  expect(w.aloft()).toBeTrue();
  expect(w.get().grounded).toBeTrue();
});

test('a shed and a stationary vehicle have seats on their climbable edges', () => {
  for (const body of [
    { ...car('gazelle'), shape: boxShape(3, 4, 2) },
    car('gazelle'),
    car('jetta'),
  ]) {
    const { w, press, go } = town(null, [body]);
    w.place(body.shape.x0 + body.shape.nx * body.shape.cell + 0.5, 0.3, WEST);
    press(WEST);
    expect(w.aloft()).toBeTrue();
    expect(w.sit()).toBeTrue();
    go(WEST, 1.6, 0);
    expect(w.get().sitting?.dangling).toBeTrue();
    body.moving = true;
    go(WEST, 0.4, 0);
    expect(w.sitting()).toBeFalse();
  }
});

test('sit from below climbs to the eave; cancelling leaves the normal landing', () => {
  for (const cancel of [false, true]) {
    const { w, go } = town(gable(2.4, 3.9));
    w.place(-2.95, 0, EAST);
    expect(w.sit()).toBeTrue();
    go(EAST, 0.25, 0);
    expect(w.clambering()).toBeTrue();
    if (cancel) w.stand();
    go(EAST, 4, 0);
    expect(w.aloft()).toBeTrue();
    expect(w.sitting()).toBe(!cancel);
    expect(w.get().grounded).toBeTrue();
  }
});
