// One bird of the square or of a yard: where it is, what its body does, and how it moves. Pure.

export type BirdKind = 'pigeon' | 'hen' | 'cock';

export interface Bird {
  readonly kind: BirdKind;
  /** Colouring, a row of its kind in bird-shapes.ts. */
  readonly coat: number;
  /** 0.75-1.3: how early it is afraid; also its size and pace. */
  readonly nerve: number;
  x: number;
  y: number;
  z: number;
  /** Faces (-sin yaw, -cos yaw), as everything in the game. */
  yaw: number;
  vx: number;
  vy: number;
  vz: number;
  /** Height of the ground below, m. */
  ground: number;
  flying: boolean;
  /** 0 folded, 1 spread. */
  wings: number;
  /** Radians of the beat of the wings and of the steps. */
  beat: number;
  /** Leans to its left in the air, radians. */
  lean: number;
  stride: number;
  /** 0 looks ahead, 1 has its beak on the ground. */
  peck: number;
  /** Seconds until the next decision, and where the feet want to go. */
  wait: number;
  goal: Spot | null;
  /** Seconds until it reacts to a fright; negative: calm. */
  startle: number;
  /** What it runs or flies from: a direction, not longer than 1. */
  awayX: number;
  awayZ: number;
}

export interface Spot {
  x: number;
  z: number;
}

export type Random = () => number;

/** The town as the birds know it. */
export interface Ground {
  /** Null while the place is not loaded. */
  heightAt(x: number, z: number): number | null;
  /** A bird can stand here: no wall, no fence, no thing, no carriageway. */
  free(x: number, z: number): boolean;
}

export const between = (random: Random, from: number, to: number): number =>
  from + random() * (to - from);

export function createBird(kind: BirdKind, coat: number, at: Spot, random: Random): Bird {
  return {
    kind,
    coat,
    nerve: between(random, 0.75, 1.3),
    x: at.x,
    y: 0,
    z: at.z,
    yaw: random() * Math.PI * 2,
    vx: 0,
    vy: 0,
    vz: 0,
    ground: 0,
    flying: false,
    wings: 0,
    beat: random() * 6,
    lean: 0,
    stride: random() * 6,
    peck: 0,
    wait: random() * 2,
    goal: null,
    startle: -1,
    awayX: 0,
    awayZ: 0,
  };
}

const STEP_M = 0.3;

/** No fence and no wall on the straight way. */
export function openWay(ground: Ground, from: Spot, to: Spot): boolean {
  const way = Math.hypot(to.x - from.x, to.z - from.z);
  const steps = Math.max(1, Math.ceil(way / STEP_M));
  for (let i = 1; i <= steps; i++)
    if (
      !ground.free(from.x + ((to.x - from.x) * i) / steps, from.z + ((to.z - from.z) * i) / steps)
    )
      return false;
  return true;
}

/** Turns towards the direction of x, z by at most `most` radians. */
export function turn(bird: Bird, x: number, z: number, most: number): number {
  const wanted = Math.atan2(-x, -z);
  const off = Math.atan2(Math.sin(wanted - bird.yaw), Math.cos(wanted - bird.yaw));
  bird.yaw += Math.min(Math.max(off, -most), most);
  return Math.abs(off);
}

/** Radians of a step per metre: small birds trip along. */
const STRIDE_PER_M = { pigeon: 38, hen: 21, cock: 18 } as const;
const TURN_PER_S = 7;

/** Walks to the goal; true when it is there. */
export function walk(bird: Bird, pace: number, dt: number): boolean {
  const { goal } = bird;
  if (!goal) return true;
  const dx = goal.x - bird.x;
  const dz = goal.z - bird.z;
  const left = Math.hypot(dx, dz);
  const step = Math.min(left, pace * dt);
  if (left < 0.03) {
    bird.goal = null;
    return true;
  }
  // First the turn, then the way: birds do not slide sideways.
  const off = turn(bird, dx, dz, TURN_PER_S * dt * Math.max(1, pace));
  if (off < 1 || pace > 1.5) {
    bird.x += (dx / left) * step;
    bird.z += (dz / left) * step;
    bird.stride += step * STRIDE_PER_M[bird.kind];
  }
  bird.peck = Math.max(0, bird.peck - dt * 6);
  return false;
}

/** Bends down and up again while the feet stand. */
export function graze(bird: Bird, clock: number, dt: number): void {
  // Two or three quick pecks, then a look round.
  const phase = (clock * 0.9 * bird.nerve + bird.coat * 1.7 + bird.nerve * 40) % 4;
  const down = phase < 2.6 ? 0.55 + 0.45 * Math.sin(phase * 14) : 0;
  bird.peck += (down - bird.peck) * Math.min(1, dt * 14);
}

/** Stands on the ground with folded wings. */
export function settle(bird: Bird, height: number): void {
  bird.flying = false;
  bird.y = bird.ground = height;
  bird.vx = bird.vy = bird.vz = 0;
}
