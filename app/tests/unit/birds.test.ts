// Pigeons: nobody can hit one, the flock comes back, and they do not move as one.
import { describe, expect, test } from 'bun:test';
import type { Bird, Ground } from '../../src/nature/birds/bird';
import { gapTo, type Threat } from '../../src/nature/birds/danger';
import { createFlock } from '../../src/nature/birds/pigeons';
import { USPENSKA } from '../../src/nature/birds/squares';
import { COATS } from '../../src/render/city/birds/bird-coats';
import { sizeAt } from '../../src/render/city/birds/bird-layer';
import { birdVertices, ROLES, VERTEX_FLOATS } from '../../src/render/city/birds/bird-shapes';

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
