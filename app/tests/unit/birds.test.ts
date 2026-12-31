// Pigeons and hens: nobody can hit one, hens stay in their yard, the flock comes back, and they do
// not move as one.
import { describe, expect, test } from 'bun:test';
import type { Bird, Ground } from '../../src/nature/birds/bird';
import { gapTo, type Threat } from '../../src/nature/birds/danger';
import { coopOf, createHenYard, type Coop } from '../../src/nature/birds/hens';
import { createFlock } from '../../src/nature/birds/pigeons';
import { USPENSKA } from '../../src/nature/birds/squares';
import { COATS } from '../../src/render/city/birds/bird-coats';
import { sizeAt } from '../../src/render/city/birds/bird-layer';
import { birdVertices, ROLES, VERTEX_FLOATS } from '../../src/render/city/birds/bird-shapes';
import type { Plot } from '../../src/render/city/ground-map/plan-types';

const DT = 1 / 30;
const flat: Ground = { heightAt: () => 20, free: () => true };

/** Repeatable chance. */
function dice(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const car = (x: number, z: number, heading: number, mps: number, height = 1.5): Threat => ({
  x,
  y: 20,
  z,
  vx: -Math.sin(heading) * mps,
  vz: -Math.cos(heading) * mps,
  car: {
    yaw: heading,
    halfLength: height > 2 ? 6 : 2.2,
    halfWidth: height > 2 ? 1.25 : 0.9,
    height,
  },
  hunter: true,
});
const person = (x: number, z: number, vx = 0, vz = 0): Threat => ({
  ...{ x, y: 20, z, vx, vz },
  car: null,
  hunter: true,
});
const touched = (threat: Threat, bird: Bird): boolean =>
  gapTo(threat, bird.x, bird.z) === 0 && bird.y < threat.y + threat.car!.height;

const plot = (over: Partial<Plot> = {}): Plot => ({
  ...{ house: 0, x: 100, z: 50, ux: 0.6, uz: 0.8, vx: -0.8, vz: 0.6 },
  ...{ left: -9, right: 9, front: -8, back: 28, halfS: 5, halfB: 4, road: -12 },
  ...{ sharedLeft: true, sharedRight: true, gate: 6, drive: null, driveKind: 0, seed: 1 },
  ...over,
});
const keeper = (): Coop => {
  for (let seed = 1; ; seed++) {
    const coop = coopOf(plot({ seed }));
    if (coop?.cock) return coop;
  }
};

describe('pigeons', () => {
  test('a car at any speed from any side touches none', () => {
    for (const mps of [3, 8, 15, 25, 45])
      for (const height of [1.5, 3.2])
        for (let side = 0; side < 8; side++) {
          const random = dice(side * 100 + mps);
          const flock = createFlock(USPENSKA, flat, 14, false, random)!;
          for (let i = 0; i < 60; i++) flock.update(DT, [], false);
          const at = flock.birds[0]!;
          const heading = (side / 8) * Math.PI * 2;
          const [fx, fz] = [-Math.sin(heading), -Math.cos(heading)];
          const from = 4 * mps + 25;
          let up = 0;
          const [x0, z0] = [at.x - fx * from, at.z - fz * from];
          for (let t = 0; t < 8 + 50 / mps; t += DT) {
            const threat = car(x0 + fx * mps * t, z0 + fz * mps * t, heading, mps, height);
            flock.update(DT, [threat], false);
            up = Math.max(up, flock.birds.filter(b => b.flying).length);
            for (const bird of flock.birds) expect(touched(threat, bird)).toBe(false);
          }
          expect(up).toBeGreaterThan(0);
        }
  });

  test('somebody who runs sends them up, not in one moment; they come back elsewhere', () => {
    const flock = createFlock(USPENSKA, flat, 14, false, dice(5))!;
    expect(flock.birds.length).toBe(14);
    const { x, z } = flock.birds[0]!;
    const starts = new Set<number>();
    let runner = person(x - 20, z);
    for (let i = 0; i < 150; i++) {
      const before = flock.birds.map(b => b.flying);
      runner = person(Math.min(x, x - 20 + i * DT * 5), z, 5);
      flock.update(DT, [runner], false);
      flock.birds.forEach((b, k) => b.flying && !before[k] && starts.add(i));
    }
    expect(flock.birds.every(b => b.flying)).toBe(true);
    expect(starts.size).toBeGreaterThan(4);
    let highest = 0;
    let landed = 0;
    for (let i = 0; i < 45 / DT && landed < 14; i++) {
      flock.update(DT, [person(x, z)], false);
      highest = Math.max(highest, ...flock.birds.map(b => b.y));
      landed = flock.birds.filter(b => !b.flying).length;
    }
    expect(highest).toBeGreaterThan(29);
    expect(landed).toBe(14);
    for (const bird of flock.birds) {
      expect(bird.y).toBe(20);
      expect(Math.hypot(bird.x - x, bird.z - z)).toBeGreaterThan(8);
    }
  });

  test('somebody who stands or strolls past at a distance leaves them alone', () => {
    const flock = createFlock(USPENSKA, flat, 10, false, dice(8))!;
    const { x, z } = flock.birds[0]!;
    for (let i = 0; i < 300; i++) flock.update(DT, [person(x + 14, z, 0, 1.4)], false);
    expect(flock.birds.some(b => b.flying)).toBe(false);
  });

  test('they keep to the places that are free, and move', () => {
    const free = (x: number, z: number): boolean => Math.abs(z - 339) < 12 && x > 545;
    const flock = createFlock(USPENSKA, { ...flat, free }, 14, true, dice(2))!;
    // They came through the air from far away.
    expect(Math.hypot(flock.birds[0]!.x - 552, flock.birds[0]!.z - 339)).toBeGreaterThan(100);
    for (let i = 0; i < 60 / DT; i++) {
      flock.update(DT, [], false);
      for (const b of flock.birds) if (!b.flying) expect(free(b.x, b.z)).toBe(true);
    }
    expect(flock.birds.some(b => !b.flying)).toBe(true);
    const yaws = new Set(flock.birds.map(b => b.yaw.toFixed(1)));
    expect(yaws.size).toBeGreaterThan(5);
  });

  test('in the evening the flock flies off', () => {
    const flock = createFlock(USPENSKA, flat, 8, false, dice(4))!;
    for (let i = 0; i < 40 / DT && !flock.gone(); i++) flock.update(DT, [], true);
    expect(flock.gone()).toBe(true);
  });

  test('nothing appears before the ground is there', () => {
    expect(createFlock(USPENSKA, { ...flat, heightAt: () => null }, 8, false, dice(1))).toBeNull();
  });
});

describe('hens', () => {
  test('two yards in five keep them, always the same ones', () => {
    let keepers = 0;
    for (let seed = 0; seed < 1000; seed++) {
      const coop = coopOf(plot({ seed }));
      expect(!!coopOf(plot({ seed }))).toBe(!!coop);
      if (coop) keepers++;
    }
    expect(keepers).toBeGreaterThan(330);
    expect(keepers).toBeLessThan(470);
    expect(coopOf(plot({ seed: 3, back: 6 }))).toBeNull();
  });

  test('hunted and overrun they stay in the run, off the fence, and nothing touches them', () => {
    const coop = keeper();
    for (let round = 0; round < 12; round++) {
      const random = dice(round);
      // A shed in the middle of the yard.
      const free = (x: number, z: number): boolean => Math.hypot(x - coop.x, z - coop.z) > 1.2;
      const yard = createHenYard(coop, { ...flat, free }, 6, random)!;
      const ran = new Set<Bird>();
      for (let i = 0; i < 40 / DT; i++) {
        const t = i * DT;
        const threats: Threat[] = [];
        if (t < 15) {
          const hen = yard.birds[i % yard.birds.length]!;
          threats.push(person(hen.x + 1, hen.z + Math.sin(t), 3));
        } else if (t < 30) {
          const heading = round + Math.floor(t / 5);
          const s = ((t % 5) - 2.5) * (3 + round * 2);
          threats.push(
            car(
              coop.x - Math.sin(heading) * s,
              coop.z - Math.cos(heading) * s,
              heading,
              3 + round * 2,
            ),
          );
        }
        yard.update(DT, threats);
        for (const hen of yard.birds) {
          expect(coop.holds(hen.x, hen.z)).toBe(true);
          expect(free(hen.x, hen.z)).toBe(true);
          if (threats[0]?.car) expect(touched(threats[0], hen)).toBe(false);
          if (hen.goal || hen.flying) ran.add(hen);
        }
      }
      expect(ran.size).toBe(yard.birds.length);
      expect(yard.birds.every(b => !b.flying)).toBe(true);
    }
  });

  test('a shed that arrives after them pushes them out, but not off the yard', () => {
    const coop = keeper();
    let shed: Bird | null = null;
    const free = (x: number, z: number): boolean => !shed || Math.hypot(x - at.x, z - at.z) > 1;
    const yard = createHenYard(coop, { ...flat, free }, 6, dice(9))!;
    const at = { x: yard.birds[1]!.x, z: yard.birds[1]!.z };
    const others = yard.birds.filter(b => Math.hypot(b.x - at.x, b.z - at.z) > 1);
    const before = others.map(b => [b.x, b.z]);
    shed = yard.birds[1]!;
    expect(yard.rehome()).toBe(true);
    for (const hen of yard.birds) {
      expect(free(hen.x, hen.z)).toBe(true);
      expect(coop.holds(hen.x, hen.z)).toBe(true);
    }
    expect(others.map(b => [b.x, b.z])).toEqual(before);
  });

  test('a yard without any room is given up', () => {
    let full = false;
    const yard = createHenYard(keeper(), { ...flat, free: () => !full }, 6, dice(9))!;
    full = true;
    expect(yard.rehome()).toBe(false);
  });

  test('one cock at most', () => {
    const yard = createHenYard(keeper(), flat, 6, dice(3))!;
    expect(yard.birds.filter(b => b.kind === 'cock').length).toBe(1);
  });
});

test('the bodies stand on the ground and have a colour for every role', () => {
  const v = birdVertices();
  expect(v.length % VERTEX_FLOATS).toBe(0);
  expect(v.length / VERTEX_FLOATS / 3).toBeLessThan(1200);
  for (let i = 0; i < v.length; i += VERTEX_FLOATS) {
    expect(v[i + 1]!).toBeGreaterThanOrEqual(0);
    expect(v[i + 7]!).toBeLessThan(ROLES);
    expect(Math.hypot(v[i + 3]!, v[i + 4]!, v[i + 5]!)).toBeCloseTo(1, 4);
  }
  for (const coats of Object.values(COATS)) {
    expect(coats.length).toBe(4);
    for (const coat of coats) expect(coat.length).toBe(ROLES);
  }
});

test('birds grow out of nothing at the end of sight', () => {
  expect(sizeAt(90, 90)).toBe(0);
  expect(sizeAt(84, 90)).toBeCloseTo(0.5);
  expect(sizeAt(50, 90)).toBe(1);
});
