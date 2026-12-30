// The flock of a square: pecks and walks, goes up in front of whoever comes, circles over the
// square and lands where it is calm. Pure.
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
import type { Square } from './squares';
import { liftOver, lookAway, worst, type Threat } from './danger';

export const PIGEON_COATS = 4;
const WALK_MPS = 0.55;
const HURRY_MPS = 1.1;
const FLY_MPS = 9.5;
/** The first second of a flight: steep and to the side, m/s. */
const RISE_MPS = 4.6;
const ASIDE_MPS = 4.5;
const RISING_S = 1.3;
/** Height over the square, m. */
const LOW_M = 11;
const HIGH_M = 17;
/** The flock stays up for so long, s. */
const UP_FROM_S = 9;
const UP_TO_S = 18;
/** Nobody nearer than this to a place where it lands, m. */
const CALM_M = 13;
/** Not all at once: the last ones start so much later, s. */
const LATEST_S = 0.35;
/** One goes up, those around it follow, m. */
const CATCHING_M = 3;

type Phase = 'ground' | 'rise' | 'circle' | 'land' | 'leave';
interface Pigeon extends Bird {
  phase: Phase;
  /** Seconds in the phase. */
  spent: number;
  /** Own place in the circle: radius, height, extra seconds in the air. */
  lane: number;
  height: number;
  late: number;
  landing: Spot | null;
}

export interface Flock {
  readonly birds: readonly Bird[];
  /** `out`: the birds have to leave the square, as in the evening. True: a bird went up now. */
  update(dt: number, threats: readonly Threat[], out: boolean): boolean;
  /** All of them have flown off. */
  gone(): boolean;
}

/** `arriving`: they come through the air, because the square is in sight. Null: nothing loaded. */
export function createFlock(
  square: Square,
  ground: Ground,
  count: number,
  arriving: boolean,
  random: Random,
  /** The player: the flock already feeds at the place nearest to them, but not at their feet. */
  seenFrom: Spot = square,
): Flock | null {
  let spot = square.spots[0]!;
  let clock = 0;
  /** Seconds the flock still wants to stay up. */
  let aloft = arriving ? 4 : 0;
  let turning = random() < 0.5 ? 1 : -1;

  const place = (around: Spot & { radius: number }): Spot | null => {
    for (let i = 0; i < 12; i++) {
      const angle = random() * Math.PI * 2;
      const far = Math.sqrt(random()) * around.radius;
      const at = { x: around.x + Math.cos(angle) * far, z: around.z + Math.sin(angle) * far };
      if (ground.free(at.x, at.z) && ground.heightAt(at.x, at.z) !== null) return at;
    }
    return null;
  };
  if (square.spots.every(({ x, z }) => ground.heightAt(x, z) === null)) return null;
  const away = (at: Spot): number => {
    const far = Math.hypot(at.x - seenFrom.x, at.z - seenFrom.z);
    return far < CALM_M ? far + 1000 : far;
  };
  if (!arriving) spot = [...square.spots].sort((a, b) => away(a) - away(b))[0]!;

  const birds: Pigeon[] = [];
  const from = random() * Math.PI * 2;
  for (let i = 0; i < count; i++) {
    const at = arriving ? square : place(spot);
    if (!at) continue;
    const bird: Pigeon = {
      ...createBird('pigeon', Math.floor(random() * PIGEON_COATS), at, random),
      phase: 'ground',
      spent: 0,
      lane: square.ring + between(random, -5, 4),
      height: between(random, LOW_M, HIGH_M),
      late: random() * 5,
      landing: null,
    };
    settle(bird, ground.heightAt(at.x, at.z) ?? ground.heightAt(spot.x, spot.z) ?? 0);
    if (arriving) {
      const angle = from + between(random, -0.12, 0.12);
      const far = between(random, 105, 125);
      bird.x = square.x + Math.cos(angle) * far;
      bird.z = square.z + Math.sin(angle) * far;
      bird.y = bird.ground + HIGH_M + 12 + random() * 5;
      bird.flying = true;
      bird.wings = 1;
      bird.phase = 'circle';
    }
    birds.push(bird);
  }
  if (!birds.length) return null;

  const calm = (at: Spot, threats: readonly Threat[]): boolean =>
    threats.every(t => (!t.hunter && !t.car) || Math.hypot(t.x - at.x, t.z - at.z) > CALM_M);

  /** The next feeding place: a calm one, rather another than the last. */
  function choose(threats: readonly Threat[]): boolean {
    const quiet = square.spots.filter(at =>
      calm(
        at,
        threats.filter(t => t.hunter),
      ),
    );
    const others = quiet.filter(at => at !== spot);
    const list = others.length ? others : quiet;
    if (!list.length) return false;
    spot = list[Math.floor(random() * list.length)]!;
    return true;
  }

  function takeOff(bird: Pigeon): void {
    bird.phase = 'rise';
    bird.spent = 0;
    bird.startle = -1;
    bird.flying = true;
    bird.goal = null;
    bird.landing = null;
    bird.peck = 0;
    const askew = between(random, -0.6, 0.6);
    const [c, s] = [Math.cos(askew), Math.sin(askew)];
    bird.vx = (bird.awayX * c - bird.awayZ * s) * ASIDE_MPS;
    bird.vz = (bird.awayX * s + bird.awayZ * c) * ASIDE_MPS;
    bird.vy = RISE_MPS * between(random, 0.95, 1.2);
  }

  /** Steers the flight towards a velocity. */
  function steer(bird: Pigeon, x: number, y: number, z: number, dt: number, grip = 1.8): void {
    const share = Math.min(1, dt * grip);
    bird.vx += (x - bird.vx) * share;
    bird.vy += (y - bird.vy) * share;
    bird.vz += (z - bird.vz) * share;
  }

  function fly(bird: Pigeon, dt: number, out: boolean, threats: readonly Threat[]): void {
    bird.spent += dt;
    const dx = bird.x - square.x;
    const dz = bird.z - square.z;
    const far = Math.hypot(dx, dz) || 1;
    const [ox, oz] = [dx / far, dz / far];
    if (bird.phase === 'rise') {
      if (bird.spent > RISING_S) bird.phase = 'circle';
    } else if (bird.phase === 'circle' || bird.phase === 'leave') {
      const climb = Math.min(Math.max((bird.ground + bird.height - bird.y) * 0.8, -3), 4);
      if (bird.phase === 'leave')
        steer(
          bird,
          ox * FLY_MPS,
          Math.max(climb, bird.y < bird.ground + 26 ? 3 : 0),
          oz * FLY_MPS,
          dt,
        );
      else {
        // Round the square, and back to the own lane.
        const pull = Math.min(Math.max((bird.lane - far) * 0.12, -1), 1);
        const round = Math.sqrt(Math.max(0, 1 - pull * pull)) * turning;
        const pace = FLY_MPS * (0.94 + 0.08 * bird.nerve);
        steer(bird, (ox * pull - oz * round) * pace, climb, (oz * pull + ox * round) * pace, dt);
        if (out) bird.phase = 'leave';
        else if (aloft + bird.late * 0.4 <= 0 && bird.spent > 3) {
          bird.landing = place(spot);
          if (bird.landing) bird.phase = 'land';
          // No room there after all: the next one looks elsewhere.
          else spot = square.spots[Math.floor(random() * square.spots.length)]!;
        }
      }
    } else if (bird.landing) {
      const { x, z } = bird.landing;
      const tx = x - bird.x;
      const tz = z - bird.z;
      const left = Math.hypot(tx, tz);
      const over = bird.y - (ground.heightAt(x, z) ?? bird.ground);
      if (
        out ||
        !calm(
          bird.landing,
          threats.filter(t => t.hunter),
        )
      ) {
        bird.phase = out ? 'leave' : 'circle';
        bird.spent = 0;
        aloft = Math.max(aloft, 4);
      } else {
        const pace = Math.min(FLY_MPS, 0.7 + left * 0.8);
        // Glides down to a point over the place, then flutters onto it.
        const sink = left > 2 ? (left * 0.42 + 0.6 - over) * 1.4 : -Math.max(0.5, over * 1.2);
        const [wx, wz] = left > 0.05 ? [(tx / left) * pace, (tz / left) * pace] : [0, 0];
        steer(bird, wx, Math.min(Math.max(sink, -4.5), 3), wz, dt, 4);
        if (over < 0.06 && left < 1.2) {
          if (ground.free(bird.x, bird.z)) {
            settle(bird, ground.heightAt(bird.x, bird.z) ?? bird.ground);
            bird.phase = 'ground';
            bird.wait = random() * 1.5;
          } else bird.phase = 'circle';
          return;
        }
      }
    }
    const lean = bird.phase === 'circle' ? -0.35 * turning : 0;
    bird.lean += (lean - bird.lean) * Math.min(1, dt * 2);
    bird.x += bird.vx * dt;
    bird.y += bird.vy * dt;
    bird.z += bird.vz * dt;
    const below = ground.heightAt(bird.x, bird.z);
    if (below !== null) bird.ground = below;
    bird.y = Math.max(bird.y, bird.ground + 0.02);
    turn(bird, bird.vx, bird.vz, dt * 6);
    bird.wings += (1 - bird.wings) * Math.min(1, dt * 14);
    // Hard work upwards and before the landing, glides in between.
    const glides = bird.phase === 'circle' && Math.sin(clock * 0.9 + bird.late * 2.5) > 0.35;
    bird.beat += dt * (glides ? 0 : bird.phase === 'rise' ? 52 : 38);
  }

  function stand(bird: Pigeon, dt: number): void {
    bird.wings = Math.max(0, bird.wings - dt * 5);
    const height = ground.heightAt(bird.x, bird.z);
    if (height !== null) bird.y = bird.ground = height;
    bird.wait -= dt;
    if (bird.goal) {
      walk(bird, bird.startle >= 0 ? HURRY_MPS : WALK_MPS * bird.nerve, dt);
      return;
    }
    graze(bird, clock, dt);
    if (bird.wait > 0) return;
    bird.wait = between(random, 1, 5);
    if (random() < 0.3) return;
    const angle = bird.yaw + between(random, -1.3, 1.3);
    const step = between(random, 0.3, 1.6);
    const to = { x: bird.x - Math.sin(angle) * step, z: bird.z - Math.cos(angle) * step };
    const back = Math.hypot(to.x - spot.x, to.z - spot.z) > spot.radius;
    if (back) {
      to.x = bird.x + (spot.x - bird.x) * 0.25;
      to.z = bird.z + (spot.z - bird.z) * 0.25;
    }
    if (openWay(ground, bird, to)) bird.goal = to;
  }

  return {
    birds,
    gone: () =>
      birds.every(b => b.phase === 'leave' && Math.hypot(b.x - square.x, b.z - square.z) > 120),
    update(dt, threats, out) {
      clock += dt;
      aloft -= dt;
      let started = false;
      for (const bird of birds) {
        if (bird.phase !== 'ground') {
          fly(bird, dt, out, threats);
          liftOver(threats, bird);
          continue;
        }
        const fright = worst(threats, bird);
        if (fright) {
          lookAway(fright.threat, bird);
          // The nearer the end, the less time to think.
          const delay = random() * LATEST_S * (1 - fright.share);
          if (bird.startle < 0) bird.startle = delay;
        } else if (out && bird.startle < 0) {
          bird.startle = random() * 3;
          bird.awayX = -Math.sin(bird.yaw);
          bird.awayZ = -Math.cos(bird.yaw);
        }
        if (bird.startle >= 0) {
          bird.startle -= dt;
          if (bird.startle < 0) {
            takeOff(bird);
            liftOver(threats, bird);
            started = true;
            const spooked = !!fright && (fright.threat.hunter || !!fright.threat.car);
            if (spooked && aloft < UP_FROM_S * 0.5) {
              aloft = between(random, UP_FROM_S, UP_TO_S);
              turning = random() < 0.5 ? 1 : -1;
              choose(threats);
            }
            if (spooked)
              for (const other of birds)
                if (
                  other.phase === 'ground' &&
                  other.startle < 0 &&
                  Math.hypot(other.x - bird.x, other.z - bird.z) < CATCHING_M
                ) {
                  other.startle = between(random, 0.05, LATEST_S);
                  other.awayX = bird.awayX;
                  other.awayZ = bird.awayZ;
                }
            continue;
          }
        }
        stand(bird, dt);
        liftOver(threats, bird);
        if (bird.flying) takeOff(bird);
      }
      if (
        aloft <= 0 &&
        !calm(
          spot,
          threats.filter(t => t.hunter),
        ) &&
        birds.some(b => b.flying)
      )
        if (!choose(threats)) aloft = 3;
      return started;
    },
  };
}
