import { expect, test } from 'bun:test';
import { createCityCollision, type CollisionSurface } from '../../src/drive/city-collision';
import { climbOver, fenceLimit, roofLimit } from '../../src/drive/context/climb-over';
import type { FenceThing } from '../../src/drive/fences';
import { createHelicopterWorld } from '../../src/drive/helicopter-obstacles';
import { createCityWalker, WALKER_RADIUS_M } from '../../src/drive/onfoot';
import { createWaterField } from '../../src/drive/water-field';
import { BUTTON } from '../../src/game/state';
import { createOfficer } from '../../src/render/pedestrian-officers';
import type { SimPed } from '../../src/render/pedestrian-sim';
import FLAT_ROOFS from '../../src/drive/flat-roofs.json';

const flat = (): number => 0;
const DT = 1 / 30;
const stand = { forward: 0, strafe: 0, seq: 1, yaw: 0, buttons: 0 };
/** Across the way of somebody who looks to -z. */
const panel = (height: number, cz = -1, cx = 0): FenceThing => ({
  key: `fence:${cx}:${cz}`,
  kind: 'fence',
  minY: 0,
  maxY: height,
  box: { cx, cz, hu: 1.5, hv: 0.06, ux: 1, uz: 0, vx: 0, vz: 1 },
});
// A row in the list of roofs measured from the drawn map, so that the test house has a flat one.
const [RX, RZ] = (FLAT_ROOFS as number[][]).find(r => r[2] === 0) as [number, number];
const CX = RX / 10;
const CZ = RZ / 10;
const house = (top: number, dx = 0, dz = 0): number[] => {
  const [a, b, c, d] = [CX - 2 + dx, CX + 2 + dx, CZ - 3 + dz, CZ + 3 + dz];
  return [a, c, b, c, b, d, a, d, 0, top];
};

function town(
  things: FenceThing[] = [],
  buildings: number[][] = [],
  scale = 1,
  free = true,
  regionFences: number[][] = [],
) {
  const surface: Partial<CollisionSurface> = { buildings, regionFences };
  const city = createCityCollision({
    terrain: { x0: -20000, z0: -20000, cell: 20000, n: 2, heights: [0, 0, 0].map(() => [0, 0, 0]) },
    buildings: [],
    ...surface,
  });
  city.setThings((_x, _z, _r, visit) => things.forEach(visit));
  const world = createHelicopterWorld({ surface: { buildings }, groundAt: flat });
  const heights = () => ({
    deckEdges: world.deckEdges!,
    floorAt: (x: number, z: number, y: number) => world.roofAt(x, z, y)?.top ?? null,
    push: world.walkPush,
  });
  const w = createCityWalker(
    city,
    createWaterField(),
    flat,
    () => scale,
    undefined,
    () => (free ? { roofs: world, heights } : null),
  );
  const press = (yaw = 0, seconds = 4) => {
    const way = [w.step({ ...stand, yaw, buttons: BUTTON.JUMP }, DT)];
    for (let t = 0; t < seconds; t += DT) way.push(w.step({ ...stand, yaw }, DT));
    return way;
  };
  return { city, world, w, press };
}

test('over a fence: never through it, no jerk, unhurt on the other side', () => {
  for (const height of [0.6, 1.3, 1.9, 2.4]) {
    const { w, press } = town([panel(height)]);
    w.place(0, 0, 0);
    expect(w.climbAhead()).toBe('over');
    expect(w.get().z).toBe(0);
    const way = press();
    let last = way[0]!;
    for (const p of way) {
      if (Math.abs(p.z + 1) < 0.2) expect(p.y).toBeGreaterThan(height - 0.3);
      expect(Math.hypot(p.x - last.x, p.y - last.y, p.z - last.z)).toBeLessThan(0.36);
      last = p;
    }
    expect(last.z).toBeLessThan(-1.4);
    expect(last.y).toBeCloseTo(0, 1);
    expect(last.grounded).toBeTrue();
    expect(last.climb).toBeNull();
    expect(w.clambering()).toBeFalse();
    expect(w.takeFall()?.drop ?? 0).toBeLessThan(0.1);
    // And back again.
    w.place(0, -2, Math.PI);
    expect(press(Math.PI).at(-1)!.z).toBeGreaterThan(-0.6);
  }
});

test('the height that can be climbed follows the size of the hero', () => {
  for (const scale of [0.6, 0.8, 1]) {
    for (const [height, way] of [
      [fenceLimit(scale) - 0.02, 'over'],
      [fenceLimit(scale) + 0.02, null],
    ] as const) {
      // prettier-ignore
      const { w } = town([panel(height)], [], scale);
      w.place(0, 0, 0);
      expect(w.climbAhead()).toBe(way);
    }
    for (const [height, way] of [
      [roofLimit(scale) - 0.02, 'up'],
      [roofLimit(scale) + 0.02, null],
    ] as const) {
      // prettier-ignore
      const { w } = town([], [house(height)], scale);
      w.place(CX, CZ + 3.6, 0);
      expect(w.climbAhead()).toBe(way);
    }
    // The ordinary yard fence and garage of the town are for everybody.
    expect(fenceLimit(scale)).toBeGreaterThan(2);
    expect(roofLimit(scale)).toBeGreaterThan(3.6);
  }
});

test('no room, no look at it, water, an unknown height or handcuffs: an ordinary jump', () => {
  const ahead = (things: FenceThing[], yaw = 0, z = 0, free = true) => {
    const { w } = town(things, [], 1, free);
    w.place(0, z, yaw);
    return w.climbAhead();
  };
  expect(ahead([panel(1.8)])).toBe('over');
  expect(ahead([panel(1.8)], Math.PI)).toBeNull();
  expect(ahead([panel(1.8)], 0, 2)).toBeNull();
  expect(ahead([panel(1.8), panel(1.8, -1.9)])).toBeNull();
  expect(ahead([panel(NaN)])).toBeNull();
  expect(ahead([panel(1.8)], 0, 0, false)).toBeNull();
  const { city } = town([panel(1.8)]);
  const wet = (_x: number, z: number) => z < -1.2;
  const body = { x: 0, y: 0, z: 0, yaw: 0 };
  expect(climbOver({ city, floor: flat, wet }, null, body, 1, WALKER_RADIUS_M, 0, -1)).toBeNull();
  // A drop behind the fence is no place to land.
  const pit = (_x: number, z: number) => (z < -1.2 ? -3 : 0);
  const dry = { city, floor: pit, wet: () => false };
  expect(climbOver(dry, null, body, 1, WALKER_RADIUS_M, 0, -1)).toBeNull();
});

test('beside a post the body moves clear of it, and a run of panels has no dead places', () => {
  for (let x = -1.4; x <= 1.4; x += 0.2) {
    const { w, press } = town([panel(1.7, -1, -1.5), panel(1.7, -1, 1.5)]);
    w.place(x, -0.55, 0);
    expect(w.climbAhead()).toBe('over');
    expect(press().at(-1)!.z).toBeLessThan(-1.4);
  }
});

test('a panel taken by a car while somebody hangs on it lets them down', () => {
  const things = [panel(2.2)];
  const { w, press } = town(things);
  w.place(0, 0, 0);
  press(0, 0.5);
  expect(w.clambering()).toBeTrue();
  things.length = 0;
  for (let i = 0; i < 40; i++) w.step(stand, DT);
  expect(w.clambering()).toBeFalse();
  expect(w.get().grounded).toBeTrue();
});

test('onto a garage and down again: outside the wall until the feet are over it', () => {
  for (const scale of [0.6, 1]) {
    const { w, press } = town([], [house(3.6)], scale);
    w.place(CX, CZ + 3.7, 0);
    expect(w.climbAhead()).toBe('up');
    for (const p of press()) if (p.z < CZ + 3.2) expect(p.y).toBeGreaterThan(3.3);
    expect(w.aloft()).toBeTrue();
    expect(w.get().y).toBeCloseTo(3.61, 1);
    expect(w.get().grounded).toBeTrue();
    // It can walk there, and the way down starts at the edge only.
    expect(w.climbAhead()).toBeNull();
    for (let i = 0; i < 2; i++) w.step({ ...stand, forward: 1, yaw: Math.PI }, DT);
    w.step({ ...stand, yaw: Math.PI }, DT);
    expect(w.climbAhead()).toBe('down');
    const way = press(Math.PI);
    for (const p of way) if (p.z < CZ + 3.2) expect(p.y).toBeGreaterThan(3.3);
    expect(w.aloft()).toBeFalse();
    expect(w.get().y).toBeCloseTo(0, 1);
    expect(w.takeFall()?.drop ?? 0).toBeLessThan(0.1);
  }
});

test('a roof with a wall on it, a pitched one and a running leap', () => {
  const { w } = town([], [house(3.6), house(9, 0, 3.2 - 6)]);
  w.place(CX, CZ + 3.7, 0);
  expect(w.climbAhead()).toBe('up');
  const taken = town([], [house(3.6), house(9)]);
  taken.w.place(CX, CZ + 3.7, 0);
  expect(taken.w.climbAhead()).toBeNull();
  const pitched = town([], [house(3.6, 30, 30)]);
  pitched.w.place(CX + 30, CZ + 33.7, 0);
  expect(pitched.w.climbAhead()).toBeNull();
  const run = town([], [house(3.6)]);
  run.w.placeAloft(CX, 3.6, CZ + 2.5, Math.PI, {
    floorAt: (x, z, y) => run.world.roofAt(x, z, y)?.top ?? null,
    push: run.world.walkPush,
  });
  run.w.step({ ...stand, yaw: Math.PI, forward: 1, buttons: BUTTON.JUMP | BUTTON.SPRINT }, DT);
  expect(run.w.clambering()).toBeFalse();
  expect(run.w.get().vy).toBeGreaterThan(2);
});

test('an officer in a chase climbs the fence, a patrol does not', () => {
  for (const mps of [6, 1.3]) {
    const { city } = town([panel(1.8)]);
    const ped = {
      ...{ id: 1, variantId: 6, x: 0, y: 0, z: 0, yaw: 0, distanceWalked: 0 },
      ...{
        walking: false,
        running: false,
        knock: null,
        deed: { kind: 'scene', clip: null, atS: 0 },
      },
    } as unknown as SimPed;
    const officer = createOfficer(ped, {
      network: null as never,
      collision: city,
      groundAt: flat,
      remove() {},
    });
    let held = false;
    for (let i = 0; i < 120; i++) {
      officer.walkTo(0, -4, mps, DT);
      held ||= ped.deed?.clip === 'ladder_climb';
      if (mps > 3 && Math.abs(ped.z + 1) < 0.15) expect(ped.y).toBeGreaterThan(1.4);
    }
    if (mps > 3) {
      expect(ped.z).toBeLessThan(-3.5);
      expect(held).toBeTrue();
      expect(ped.deed?.clip).toBeNull();
    } else expect(held).toBeFalse();
  }
});

test('boards, plinth, posts and the line of the yard are one fence, as high as its highest part', () => {
  const layer = (kind: string, height: number, cz: number, hv: number, hu = 1.5, cx = 0) => {
    const { box, ...rest } = panel(height, cz, cx);
    return { ...rest, key: `${kind}:${cx}:${cz}`, kind, box: { ...box, hu, hv } };
  };
  const fence = [
    panel(1.8),
    layer('masonry', 0.4, -1.03, 0.12),
    layer('fence', 2.1, -0.95, 0.04),
    layer('fence', 2.2, -1, 0.15, 0.15, 0.2),
  ];
  const line = [[-30, -1.07, 30, -1.07]];
  const { w, press } = town(fence, [], 1, true, line);
  w.place(0, 0, 0);
  expect(w.climbAhead()).toBe('over');
  const way = press();
  expect(Math.max(...way.map(p => p.y))).toBeGreaterThan(2.15);
  expect(way.at(-1)!.z).toBeLessThan(-1.4);
  expect(way.at(-1)!.grounded).toBeTrue();

  // Together too high; and another yard's line across the way is no layer of it.
  const high = town([...fence, layer('fence', 2.9, -1.05, 0.04)], [], 1, true, line);
  high.w.place(0, 0, 0);
  expect(high.w.climbAhead()).toBeNull();
  const corner = town(fence, [], 1, true, [...line, [0, -1.1, 0, -20]]);
  corner.w.place(0, 0, 0);
  expect(corner.w.climbAhead()).toBeNull();
});
