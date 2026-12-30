// The hens of one yard: they scratch behind the house, run from whoever comes in and flutter over
// what is too fast, and never leave the plot. Pure.
import { chance } from '../../render/city/ground-map/plan-math';
import type { Plot } from '../../render/city/ground-map/plan-types';
import {
  between,
  createBird,
  graze,
  openWay,
  settle,
  turn,
  walk,
  type Bird,
  type Ground,
  type Random,
  type Spot,
} from './bird';
import { gapTo, liftOver, lookAway, worst, type Threat } from './danger';

export const HEN_COATS = 4;
/** Share of the yards with hens, and of those with a cock among them. */
const KEEPERS = 0.4;
const WITH_COCK = 0.7;
/** The run behind the house, m: along the street and away from it. */
const RUN_M = 11;
const RUN_DEPTH_M = 9;
const FROM_HOUSE_M = 0.9;
const FROM_FENCE_M = 0.9;
const SMALLEST_M = 4;

const WALK_MPS = 0.45;
const RUN_MPS = 3.2;
/** A hen that flies: up at this speed, down by its weight. */
const HOP_MPS = 5.6;
const FALL = 6.5;
const FLY_MPS = 4;

export interface Coop {
  /** Middle of the run. */
  x: number;
  z: number;
  hens: number;
  cock: boolean;
  /** Is a place inside the run? */
  holds(x: number, z: number): boolean;
  /** Any place in it. */
  any(random: Random): Spot;
}

/** The hens of a plot; the same plot always answers the same. Null: none are kept. */
export function coopOf(plot: Plot): Coop | null {
  const { ux, uz, vx, vz, left, right, back, halfB, seed } = plot;
  if (chance(seed, 7301) > KEEPERS) return null;
  const s0 = Math.max(left + FROM_FENCE_M, -RUN_M / 2);
  const s1 = Math.min(right - FROM_FENCE_M, RUN_M / 2);
  const b0 = halfB + FROM_HOUSE_M;
  const b1 = Math.min(back - FROM_FENCE_M, b0 + RUN_DEPTH_M);
  if (s1 - s0 < SMALLEST_M || b1 - b0 < SMALLEST_M) return null;
  const at = (s: number, b: number): Spot => ({
    x: plot.x + ux * s + vx * b,
    z: plot.z + uz * s + vz * b,
  });
  return {
    ...at((s0 + s1) / 2, (b0 + b1) / 2),
    hens: 3 + Math.floor(chance(seed, 7302) * 3),
    cock: chance(seed, 7303) < WITH_COCK,
    holds(x, z) {
      const dx = x - plot.x;
      const dz = z - plot.z;
      const s = dx * ux + dz * uz;
      const b = dx * vx + dz * vz;
      return s >= s0 && s <= s1 && b >= b0 && b <= b1;
    },
    any: random => at(between(random, s0, s1), between(random, b0, b1)),
  };
}

export interface HenYard {
  readonly birds: readonly Bird[];
  /** True: one of them took fright now. */
  update(dt: number, threats: readonly Threat[]): boolean;
  /**
   * Fences and sheds may arrive after the hens: puts those that stand in one elsewhere in the run.
   * False: there is no room.
   */
  rehome(): boolean;
}

/** Null where nothing is loaded yet or no hen finds a place. */
export function createHenYard(
  coop: Coop,
  town: Ground,
  most: number,
  random: Random,
): HenYard | null {
  const ground: Ground = {
    heightAt: town.heightAt,
    free: (x, z) => coop.holds(x, z) && town.free(x, z),
  };
  const birds: Bird[] = [];
  let clock = 0;
  /** A free place, in the same part of the yard as `mate`: nothing may stand between them. */
  function room(mate: Bird | undefined): (Spot & { height: number }) | null {
    const at = coop.any(random);
    const height = ground.heightAt(at.x, at.z);
    if (height === null || !ground.free(at.x, at.z)) return null;
    return mate && !openWay(ground, mate, at) ? null : { ...at, height };
  }
  const count = Math.min(most, coop.hens + Number(coop.cock));
  for (let tries = 0; birds.length < count && tries < 40; tries++) {
    const at = room(birds[0]);
    if (!at) continue;
    const cock = coop.cock && !birds.length;
    const bird = createBird(cock ? 'cock' : 'hen', Math.floor(random() * HEN_COATS), at, random);
    settle(bird, at.height);
    birds.push(bird);
  }
  if (!birds.length) return null;

  /** The farthest open place on the way out of a few that are tried. */
  function refuge(bird: Bird, threats: readonly Threat[], far: number): Spot | null {
    const escape = Math.atan2(bird.awayZ, bird.awayX);
    let best: Spot | null = null;
    let most = -Infinity;
    for (let i = 0; i < 9; i++) {
      const angle =
        escape + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.55 + between(random, -0.2, 0.2);
      const step = far * between(random, 0.6, 1);
      const to = { x: bird.x + Math.cos(angle) * step, z: bird.z + Math.sin(angle) * step };
      if (!openWay(ground, bird, to)) continue;
      const room = threats.reduce((least, t) => Math.min(least, gapTo(t, to.x, to.z)), 12);
      const score = room - Math.ceil(i / 2) * 0.3;
      if (score > most) {
        most = score;
        best = to;
      }
    }
    return best;
  }

  function flutter(bird: Bird, to: Spot | null): void {
    bird.flying = true;
    bird.vy = HOP_MPS;
    const airborne = (2 * HOP_MPS) / FALL;
    const dx = to ? to.x - bird.x : 0;
    const dz = to ? to.z - bird.z : 0;
    const way = Math.hypot(dx, dz) || 1;
    const pace = Math.min(FLY_MPS, way / airborne);
    bird.vx = (dx / way) * pace;
    bird.vz = (dz / way) * pace;
    bird.goal = null;
    bird.peck = 0;
  }

  function fly(bird: Bird, dt: number, threats: readonly Threat[]): void {
    bird.vy -= FALL * dt;
    const x = bird.x + bird.vx * dt;
    const z = bird.z + bird.vz * dt;
    // Not even in the air over the fence.
    if (ground.free(x, z)) {
      bird.x = x;
      bird.z = z;
    } else bird.vx = bird.vz = 0;
    if (bird.vx || bird.vz) turn(bird, bird.vx, bird.vz, dt * 8);
    bird.ground = ground.heightAt(bird.x, bird.z) ?? bird.ground;
    bird.y += bird.vy * dt;
    bird.wings += (1 - bird.wings) * Math.min(1, dt * 14);
    bird.beat += dt * 46;
    liftOver(threats, bird);
    if (bird.y <= bird.ground) settle(bird, bird.ground);
  }

  return {
    birds,
    rehome() {
      const stands = (b: Bird): boolean => b.flying || ground.free(b.x, b.z);
      for (const bird of birds) {
        if (stands(bird)) continue;
        const mate = birds.find(b => b !== bird && stands(b));
        let at: ReturnType<typeof room> = null;
        for (let tries = 0; !at && tries < 40; tries++) at = room(mate);
        if (!at) return false;
        bird.x = at.x;
        bird.z = at.z;
        bird.goal = null;
        settle(bird, at.height);
      }
      return true;
    },
    update(dt, threats) {
      clock += dt;
      let frightened = false;
      for (const bird of birds) {
        if (bird.flying) {
          fly(bird, dt, threats);
          continue;
        }
        bird.wings = Math.max(0, bird.wings - dt * 5);
        const height = ground.heightAt(bird.x, bird.z);
        if (height !== null) bird.y = bird.ground = height;
        const fright = worst(threats, bird);
        bird.startle -= dt;
        if (fright && bird.startle < 0) {
          lookAway(fright.threat, bird);
          bird.startle = between(random, 0.35, 0.7);
          frightened ||= fright.threat.hunter;
          const to = refuge(bird, threats, fright.threat.hunter ? 5 : 2);
          // Too fast to run from, or nowhere to run to.
          const quick = fright.threat.car || (fright.share > 0.75 && random() < 0.5) || !to;
          if (quick && (fright.threat.car || fright.threat.hunter)) flutter(bird, to);
          else bird.goal = to;
          if (bird.flying) continue;
        }
        if (bird.goal) {
          walk(bird, bird.startle > 0 || fright ? RUN_MPS : WALK_MPS * bird.nerve, dt);
          liftOver(threats, bird);
          continue;
        }
        graze(bird, clock, dt);
        liftOver(threats, bird);
        bird.wait -= dt;
        if (bird.wait > 0) continue;
        bird.wait = between(random, 1.5, 7);
        const angle = random() * Math.PI * 2;
        const step = between(random, 0.4, 2.8);
        const to = { x: bird.x + Math.cos(angle) * step, z: bird.z + Math.sin(angle) * step };
        if (openWay(ground, bird, to)) bird.goal = to;
      }
      return frightened;
    },
  };
}
