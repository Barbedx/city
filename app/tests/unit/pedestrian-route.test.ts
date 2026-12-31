import { expect, test } from 'bun:test';
import type { CityCollision } from '../../src/drive/city-collision';
import { createMood } from '../../src/render/pedestrian-behaviour';
import type { SidewalkPath } from '../../src/render/pedestrian-network';
import { pavementLinks, streetDestinations } from '../../src/render/pedestrian-route';
import { pavementSpacing } from '../../src/render/pedestrian-spacing';
import type { SimPed } from '../../src/render/pedestrian-sim';

function path(x: number): SidewalkPath {
  return {
    xs: [x, x + 15],
    zs: [0, 0],
    total: 15,
    cum: [0, 15],
    minX: x,
    maxX: x + 15,
    minZ: 0,
    maxZ: 0,
    kind: 'footway',
  };
}
function walker(x: number, dir: 1 | -1 = 1) {
  return {
    path: path(0),
    x,
    y: 0,
    z: 0,
    s: x,
    laneX: 1,
    laneZ: 0,
    dir,
    mood: createMood(),
    walking: true,
    speed: 1.3,
  } as SimPed;
}
test('links only touchable, clear pavement ends', () => {
  const ped = walker(14.8),
    next = path(15.1);
  const link = pavementLinks([ped.path, next, path(17)]);
  expect(link(ped, () => true)?.path).toBe(next);
  expect(link(ped, x => x < 15.4)).toBeUndefined();
});
test('a kiosk becomes a stop at arrival, not after turning away', () => {
  const ped = walker(1);
  const plan = (ped.mood.plan = {
    goal: 'shopping',
    remaining: 18,
    returning: false,
    stopS: 7,
    party: null,
    group: 1,
    character: 'private',
  });
  const goals = streetDestinations({
    thingsNear: (_x: number, _z: number, _r: number, visit: Function) =>
      visit({ kind: 'kiosk', box: { cx: 6, cz: 2 } }),
    isClear: () => true,
  } as unknown as CityCollision);
  expect(goals.distance(ped)).toBe(5);
  ped.dir = -1;
  expect(goals.distance(ped)).toBe(Infinity);
  expect(plan.returning).toBe(false);
  goals.begin();
  ped.dir = 1;
  goals.distance(ped);
  ped.s = 6;
  expect(goals.distance(ped)).toBe(0);
  expect(ped.mood.waitS).toBe(7);
  expect(goals.distance(ped)).toBe(Infinity);
});
test('oncoming walkers make room on opposite sides, but not across levels', () => {
  const a = walker(4),
    b = walker(7, -1),
    update = pavementSpacing(),
    people = new Map([
      [1, a],
      [2, b],
    ]);
  update(people, 0.01, 0, 0);
  expect(a.mood.passM * b.mood.passM).toBeLessThan(0);
  b.y = 4;
  update(people, 0.2, 0, 0);
  expect(a.mood.passM).toBe(0);
});

test('a displaced driver keeps the address, avoids the blocked branch and stops by the kerb', () => {
  const ped = walker(14.8);
  ped.guest = true;
  ped.mood.plan = {
    goal: 'meeting',
    group: 4,
    party: null,
    character: 'private',
    remaining: 140,
    stopS: 7,
    returning: false,
    destination: { node: 2, x: 155, z: 0 },
  };
  const direct = { ...path(15), xs: [15, 175], total: 160, cum: [0, 160] };
  const aside = { ...path(15), xs: [15, 15], zs: [0, 15] };
  const link = pavementLinks([ped.path, direct, aside]);
  expect(link(ped, () => true)?.path).toBe(direct);
  expect(link(ped, (x, z) => z > 0 || x < 135)?.path).toBe(aside);
  const goals = streetDestinations({} as CityCollision);
  expect(goals.distance(ped)).toBe(Infinity);
  expect(ped.mood.plan.destination?.x).toBe(155);
  ped.x = 148;
  expect(goals.distance(ped)).toBe(0);
  expect(ped.mood.waitS).toBe(7);
  expect(ped.mood.plan.returning).toBe(true);
});
