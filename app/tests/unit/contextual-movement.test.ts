import { expect, test } from 'bun:test';
import { createCityCollision, type CollisionSurface } from '../../src/drive/city-collision';
import { createCityWalker, type CityWalker } from '../../src/drive/onfoot';
import { createWaterField } from '../../src/drive/water-field';
import type { FenceThing } from '../../src/drive/fences';
import { createHelicopterWorld } from '../../src/drive/helicopter-obstacles';
import { BUTTON } from '../../src/game/state';
import { jump } from '../../src/drive/context/jump';
import { sit } from '../../src/drive/context/sit';
import { createPedestrianSim } from '../../src/render/pedestrian-sim';
import type { PedestrianSurface } from '../../src/render/pedestrian-network';

const input = { forward: 0, strafe: 0, seq: 1, yaw: 0, buttons: 0 };
const flat = (_x: number, _z: number) => 0;
const ground = (extra: Partial<CollisionSurface> = {}) =>
  createCityCollision({
    terrain: {
      x0: -100,
      z0: -100,
      cell: 50,
      n: 4,
      heights: Array.from({ length: 5 }, () => [0, 0, 0, 0, 0]),
    },
    buildings: [],
    ...extra,
  });
const panel = (height: number, cz = -1): FenceThing => ({
  kind: 'fence',
  minY: 0,
  maxY: height,
  box: { cx: 0, cz, hu: 2, hv: 0.06, ux: 1, uz: 0, vx: 0, vz: 1 },
});
const bench: FenceThing = {
  ...panel(0.46, 0),
  kind: 'bench',
  key: 'board',
  parkBench: true,
  minY: -0.05,
  box: { ...panel(0, 0).box, hu: 0.85, hv: 0.2 },
};
function scene(...things: FenceThing[]) {
  const city = ground();
  city.setThings((_x, _z, _r, visit) => things.forEach(visit));
  return { city, floor: flat, wet: (_x: number, _z: number) => false };
}
function actor(z = -1.5) {
  return { x: 0, y: 0, z, yaw: Math.PI };
}
function advance(w: CityWalker, n = 100) {
  for (let i = 0; i < n; i++) w.step(input, 1 / 30);
  return w.get();
}
function walker(city = ground(), size = 1) {
  const w = createCityWalker(city, createWaterField(), flat, () => size);
  w.place(0, -1.5, Math.PI);
  return w;
}

test('two sizes share a board, rise, release their strips and lose the support on unload', () => {
  const { city } = scene(bench);
  const a = walker(city),
    b = walker(city, 0.78);
  expect(a.sit()).toBeTrue();
  expect(b.sit()).toBeTrue();
  const first = advance(a),
    second = advance(b);
  expect(first.sitting?.share).toBe(1);
  expect(second.sitting?.dangling).toBeTrue();
  expect(Math.abs(first.x - second.x)).toBeGreaterThan(0.4);
  a.stand();
  expect(advance(a).z).toBeLessThan(-0.55);
  expect(a.sitting()).toBeFalse();
  expect(a.sit()).toBeTrue();
  city.setThings(null);
  advance(a);
  advance(b);
  expect(a.sitting() || b.sitting()).toBeFalse();
});
test('does not sit through a fence or on unknown props and cancels approach on input', () => {
  expect(walker(scene(bench, panel(1.2, -1)).city).sit()).toBeFalse();
  expect(walker(scene({ ...bench, parkBench: false }).city).sit()).toBeFalse();
  const w = walker(scene(bench).city);
  expect(w.sit()).toBeTrue();
  w.step({ ...input, forward: 1 }, 1 / 30);
  expect(w.sitting()).toBeFalse();
});
test('goes round the backrest', () => {
  const w = walker(scene(bench).city);
  w.place(0, 1.1, 0);
  expect(w.sit()).toBeTrue();
  expect(advance(w, 160).sitting?.share).toBe(1);
});
for (const height of [0.3, 0.9, 1, 2.1, NaN])
  test(`fence ${height} m: only an approved leap clears the panel`, () => {
    const { city } = scene(panel(height));
    const w = walker(city);
    w.place(0, 0, 0);
    let top = 0;
    for (let i = 0; i < 38; i++) {
      const p = w.step({ ...input, forward: 1, buttons: BUTTON.JUMP }, 1 / 30);
      if (Math.abs(p.z + 1) < 0.43) expect(p.y).toBeGreaterThan(height);
      top = Math.max(top, p.y);
      expect(city.collideCircle(0, -1, 0.38).hit).toBeTrue();
    }
    expect(w.get().z < -1.5).toBe(height <= 1);
    if (height === 0.3) expect(top).toBeLessThan(0.55);
  });
test('a fence over one metre still rejects an unaided leap', () => {
  expect(jump(scene(panel(1.01)), actor(0), 1, 0.38, 0, -4)).toBeNull();
});
test('angled crossing, a coincident village segment, second panel, drop, water, side and missing panel', () => {
  const world = scene(panel(1));
  const attempt = (w = world, vx = 0) => jump(w, actor(0), 1, 0.38, vx, -4);
  expect(attempt(world, 1)).not.toBeNull();
  expect(attempt(scene(panel(0.5), panel(1, -1.9)))).toBeNull();
  expect(attempt({ ...world, floor: (_x: number, z: number) => (z < -1.6 ? -1 : 0) })).toBeNull();
  expect(attempt({ ...world, wet: (_x: number, z: number) => z < -1.6 })).toBeNull();
  expect(attempt(world, 12)).toBeNull();
  expect(attempt(scene())).toBeNull();
  const city = ground({ regionFences: [[-3, -1, 3, -1]] });
  const wall = panel(1);
  city.setThings((_x, _z, _r, visit) => visit(wall));
  expect(attempt({ ...world, city })).not.toBeNull();
});
test('disk, short step, thin wall and pool lip with a wet footwell', () => {
  const row = {
    key: 'stump',
    kind: 'disk' as const,
    x: 0,
    z: 0,
    y: 0.43,
    width: 0.7,
    depth: 0.7,
    yaw: 0,
  };
  expect(walker(ground({ supports: [row] })).sit()).toBeTrue();
  expect(walker(ground({ supports: [{ ...row, kind: 'slab', y: 0.22 }] })).sit()).toBeTrue();
  expect(walker(ground({ supports: [{ ...row, kind: 'slab', depth: 0.1 }] })).sit()).toBeFalse();
  const city = ground({ supports: [{ ...row, kind: 'deck', y: 0, width: 8, depth: 0.6 }] });
  const person = actor(1);
  const plan = sit(
    { city, floor: (_x, z) => (z < -0.3 ? -1 : 0), wet: (_x, z) => z < -0.3 },
    person,
    1,
    0.38,
  );
  expect(plan).not.toBeNull();
  for (let i = 0; i < 90; i++) plan!.step(1 / 30);
  expect(person.z).toBeGreaterThan(-0.3);
  plan!.cancel();
  for (let i = 0; i < 25; i++) plan!.step(1 / 30);
  expect(person.z).toBeGreaterThan(0);
});
test('walkable roof: sit inside the edge, stand back on the same roof, reject a shared seam', () => {
  const row = [-8, 0, 8, 0, 8, 12, -8, 12, 0, 27.7];
  for (const seam of [false, true]) {
    const world = createHelicopterWorld({
      surface: { buildings: seam ? [row, [-8, -10, 8, -10, 8, 0, -8, 0, 0, 27.7]] : [row] },
      groundAt: flat,
    });
    const w = walker();
    w.placeAloft(0, 27.85, 1, 0, {
      deckEdges: world.deckEdges!,
      floorAt: (x, z, y) => world.roofAt(x, z, y)?.top ?? null,
      push: world.walkPush,
    });
    expect(w.sit()).toBe(!seam);
    if (seam) continue;
    const p = advance(w);
    expect(p.sitting?.dangling).toBeTrue();
    expect(p.z).toBeCloseTo(0.16);
    w.stand();
    expect(advance(w).z).toBeGreaterThan(0.5);
    expect(w.aloft()).toBeTrue();
  }
});
test('NPCs plan only once per long stop and defer after two attempts per step', () => {
  const city = ground();
  let asked = 0;
  city.thingsNear = () => {
    asked++;
  };
  const sim = crowd(city);
  sim.force(6);
  sim.update(0, 0, 0, 0);
  const peds = Array.from(sim.values());
  expect(peds.length).toBe(6);
  for (const p of peds) Object.assign(p.mood, { waitS: 10, company: 'none', follows: false });
  for (const n of [2, 4, 6, 6, 6]) {
    sim.update(1 / 30, 0, 0, 0);
    expect(asked).toBe(n);
  }
});

function crowd(city: ReturnType<typeof ground>) {
  return createPedestrianSim(city, {
    roads: [
      [
        'residential',
        [
          [-90, 0],
          [90, 0],
        ],
      ],
    ],
    regionRoads: [],
  } as unknown as PedestrianSurface);
}

test('NPC reserves a single chair against the player and releases on disposal', () => {
  const city = ground(),
    sim = crowd(city);
  sim.force(1);
  sim.update(0, 0, 0, 0);
  const [p] = Array.from(sim.values());
  if (!p) throw Error('missing pedestrian');
  const chair = { ...bench, box: { ...bench.box, cx: p.x, cz: p.z + 1.2, hu: 0.32 } };
  city.setThings((_x, _z, _r, visit) => visit(chair));
  Object.assign(p.mood, { waitS: 12, company: 'none', follows: false });
  const a = walker(city);
  a.place(p.x, p.z, Math.PI);
  for (let i = 0; i < 90; i++) sim.update(1 / 30, 0, 0, 0);
  expect(p.sitting?.share).toBe(1);
  expect(a.sit()).toBeFalse();
  sim.dispose();
  expect(a.sit()).toBeTrue();
});

test('a hurrying pedestrian crosses a low panel then continues along the pavement', () => {
  const city = ground(),
    sim = crowd(city);
  sim.force(1);
  sim.update(0, 0, 0, 0);
  const [p] = Array.from(sim.values());
  if (!p) throw Error('missing pedestrian');
  Object.assign(p.mood, { waitS: 0, company: 'none', follows: false });
  p.hurryS = 5;
  p.dir = p.s < p.path.total / 2 ? 1 : -1;
  const dx = p.laneX * p.dir,
    dz = p.laneZ * p.dir;
  const wall = panel(0.6);
  Object.assign(wall.box, { cx: p.x + dx, cz: p.z + dz, ux: dz, uz: -dx, vx: dx, vz: dz });
  city.setThings((_x, _z, _r, visit) => visit(wall));
  let jumped = false;
  for (let i = 0; i < 50; i++) {
    sim.update(1 / 30, 0, 0, 0);
    jumped ||= (p.tuck ?? 0) > 0;
  }
  expect(jumped).toBeTrue();
  expect((p.x - wall.box.cx) * dx + (p.z - wall.box.cz) * dz).toBeGreaterThan(1);
  expect(p.movement).toBeUndefined();
});

test('a low beam or a car obstructs the jump; a late obstruction does not snap to landing', () => {
  const beam = { ...panel(2.6), kind: 'beam', minY: 2.4 };
  expect(jump(scene(panel(1), beam), actor(0), 1, 0.38, 0, -4)).toBeNull();
  const w = scene(panel(1));
  const a = actor(0);
  const leap = jump(w, a, 1, 0.38, 0, -4)!;
  expect(leap.step(0.1)).toBeTrue();
  w.city.setWalkingVehicles([
    { to: { x: 0, y: 0, z: -2.8, yaw: Math.PI / 2 }, height: 1.8, width: 1.6, length: 4 },
  ]);
  expect(jump(w, actor(0), 1, 0.38, 0, -4)).toBeNull();
  for (let i = 0; i < 40; i++) leap.step(1 / 30);
  expect(a.z).toBeGreaterThan(-1.7);
  expect(a.y).toBeGreaterThan(0);
});

test('sits on the drawn roof rim, then stands on the lower deck', () => {
  // A 1 m rail above a deck about 30 cm below the collider top in flat-roofs.json, centred at (-1351.2, 25.7).
  const world = createHelicopterWorld({
    surface: { buildings: [[-1356.2, 20.7, -1346.2, 20.7, -1346.2, 30.7, -1356.2, 30.7, 0, 15]] },
    groundAt: flat,
  });
  expect(world.roofAt(-1351.2, 21)?.flat).toBeTrue();
  const w = walker(
    ground({
      terrain: {
        x0: -1400,
        z0: 0,
        n: 1,
        cell: 100,
        heights: [
          [0, 0],
          [0, 0],
        ],
      },
    }),
  );
  w.placeAloft(-1351.2, 14.7, 21.7, 0, {
    deckEdges: world.deckEdges!,
    floorAt: (x, z, y) => world.roofAt(x, z, y)?.top ?? null,
    push: world.walkPush,
  });
  expect(w.sit()).toBeTrue();
  const p = advance(w);
  expect(p.sitting).toEqual({ share: 1, height: expect.closeTo(1, 1), dangling: true });
  expect(p.z).toBeCloseTo(20.86);
  w.stand();
  expect(advance(w).z).toBeGreaterThan(21);
  expect(w.aloft()).toBeTrue();
});

test('step back from a close board before sitting', () => {
  const w = walker(scene(bench).city);
  w.place(0, -0.33, Math.PI);
  expect(w.sit()).toBeTrue();
  expect(advance(w).sitting?.share).toBe(1);
});

for (const [x, bed] of [
  [0, 0],
  [1, 0],
  [0, 1.7],
] as const)
  test(`jump the bridge railing at x=${x} into ${(2 - bed).toFixed(1)} m water`, () => {
    const city = ground({
      buildings: [-2, 0].map(a => [a, -1.09, a + 2, -1.09, a + 2, -0.91, a, -0.91, 3.6, 5.2]),
      railings: [[-2, 4, -1, 0, 4, -1, 2, 4, -1]],
      // At the seam, include the broad driving shoulder beyond the rail.
      bridges: x === 0 ? [[2.3, -5, 0, 4, 5, 0, 4]] : [],
    });
    const water = createWaterField();
    water.addTile('lake', new Float32Array([-20, 2, -1, 20, 2, -1, 0, 2, -20]));
    const hero = createCityWalker(city, water, (_, z) => (z >= -1 ? 4 : bed));
    hero.place(x, 0, 0);
    for (let i = 0; i < 12; i++) hero.step({ ...input, forward: 1 }, 1 / 30);
    expect(hero.get().z).toBeGreaterThan(-1);
    hero.step({ ...input, forward: 1, buttons: BUTTON.JUMP }, 1 / 30);
    const landed = advance(hero);
    expect(landed.z).toBeLessThan(x === 0 ? -3.25 : -1.5);
    expect(landed.swimming).toBe(bed === 0);
    expect(hero.takeFall()?.wet).toBeTrue();
    expect(city.collideCircle(x, -1, 0.38).hit).toBeTrue();
  });

test('a shelter admits sitting from the open front only, until destroyed', () => {
  const city = ground({
    supports: [
      { kind: 'backed', key: 'shelter:17', x: 0, z: 0, y: 0.46, yaw: 0, width: 2.3, depth: 0.34 },
    ],
  });
  const shelter = {
    ...panel(2.5, -0.34),
    kind: 'shelter',
    box: { ...panel(0, -0.34).box, hv: 0.8 },
  };
  city.setThings((_x, _z, _r, visit) => visit(shelter));
  const hero = walker(city);
  hero.place(0, 1, 0);
  expect(hero.sit()).toBeFalse();
  hero.place(0, -1, Math.PI);
  expect(hero.sit()).toBeTrue();
  expect(advance(hero).sitting?.share).toBe(1);
  city.setThings(null);
  advance(hero);
  expect(hero.sitting()).toBeFalse();
  expect(hero.sit()).toBeFalse();
});

test('sits beyond the projecting cornice facing Uspenska Square and returns to the deck', () => {
  const row = [618.7, 379.82, 630.35, 322.63, 617.14, 319.94, 605.49, 377.12, 27.27, 40.21];
  const world = createHelicopterWorld({ surface: { buildings: [row] }, groundAt: flat });
  const w = walker(
    ground({
      terrain: {
        x0: 500,
        z0: 250,
        cell: 50,
        n: 4,
        heights: Array.from({ length: 5 }, () => [0, 0, 0, 0, 0]),
      },
    }),
  );
  w.placeAloft(612.3, 39.9, 348.73, 1.37, {
    deckEdges: world.deckEdges!,
    floorAt: (x, z, y) => world.roofAt(x, z, y)?.top ?? null,
    push: world.walkPush,
  });
  expect(w.sit()).toBeTrue();
  const p = advance(w);
  // Wall midpoint x=611.315. The lip extends 26 cm, hips sit 16 cm behind it.
  expect(p.x).toBeCloseTo(611.22, 1);
  expect(p.sitting?.height).toBeCloseTo(0.06);
  w.stand();
  expect(advance(w).x).toBeGreaterThan(611.7);
  expect(w.aloft()).toBeTrue();
});
