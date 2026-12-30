// What a bird is afraid of. Cars are seen by the time they need to arrive, people by their pace,
// so every bird is gone before anything can touch it. Pure.
import type { Bird } from './bird';

export interface Threat {
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  /** Half sizes of a car with its nose along `yaw`; null for a person. */
  car: { yaw: number; halfLength: number; halfWidth: number; height: number } | null;
  /** The player. Birds hardly mind the people who pass by all day. */
  hunter: boolean;
}

/** A car is due in less than this: up, s. */
export const WARNING_S = 1.9;
/** The road a car may take: beside its body, and more of it further ahead. */
const BESIDE_M = 1.3;
const CONE = 0.14;
const TOO_NEAR_CAR_M = 1.6;
/** Somebody who stands is let this near, somebody who runs is not, m and m per m/s. */
const NEAR_HUNTER_M = 1.7;
const HUNTER_PACE_S = 0.85;
const PASSER_M = 0.9;
/** Further above or below it is somebody on a roof or a bridge, m. */
const LEVEL_M = 5;
const STANDING_MPS = 0.4;

/** Distance from the outline of a car, m; 0 inside. */
export function gapTo(threat: Threat, x: number, z: number): number {
  const dx = x - threat.x;
  const dz = z - threat.z;
  if (!threat.car) return Math.hypot(dx, dz);
  const { yaw, halfLength, halfWidth } = threat.car;
  const along = Math.abs(dx * Math.sin(yaw) + dz * Math.cos(yaw)) - halfLength;
  const across = Math.abs(dx * Math.cos(yaw) - dz * Math.sin(yaw)) - halfWidth;
  return Math.hypot(Math.max(along, 0), Math.max(across, 0));
}

/** 0 no danger, up to 1 at the last moment. */
export function danger(threat: Threat, bird: Pick<Bird, 'x' | 'z' | 'ground' | 'nerve'>): number {
  if (Math.abs(threat.y - bird.ground) > LEVEL_M) return 0;
  const gap = gapTo(threat, bird.x, bird.z);
  const speed = Math.hypot(threat.vx, threat.vz);
  if (!threat.car) {
    const reach = threat.hunter
      ? (NEAR_HUNTER_M + Math.max(0, speed - 1) * HUNTER_PACE_S) * bird.nerve
      : PASSER_M * bird.nerve;
    return gap < reach ? 1 - (0.6 * gap) / reach : 0;
  }
  if (speed < STANDING_MPS) return gap < 0.4 ? 1 : 0;
  if (gap < TOO_NEAR_CAR_M) return 1;
  const dx = bird.x - threat.x;
  const dz = bird.z - threat.z;
  const ahead = (dx * threat.vx + dz * threat.vz) / speed;
  if (ahead <= 0) return 0;
  const beside = Math.abs(dx * threat.vz - dz * threat.vx) / speed;
  const { halfLength, halfWidth } = threat.car;
  if (beside > halfWidth + BESIDE_M + CONE * ahead) return 0;
  const due = Math.max(0, ahead - halfLength) / speed;
  const warning = WARNING_S * Math.max(1, bird.nerve);
  return due < warning ? 1 - (0.8 * due) / warning : 0;
}

/** Writes the way out into the bird: aside from the path of a car, straight away from a person. */
export function lookAway(threat: Threat, bird: Bird): void {
  let x = bird.x - threat.x;
  let z = bird.z - threat.z;
  const speed = Math.hypot(threat.vx, threat.vz);
  if (threat.car && speed > STANDING_MPS) {
    const across = (x * threat.vz - z * threat.vx) / speed;
    const side = across < 0 ? -1 : 1;
    x = (threat.vz / speed) * side;
    z = (-threat.vx / speed) * side;
  }
  const length = Math.hypot(x, z) || 1;
  bird.awayX = x / length;
  bird.awayZ = z / length;
}

/** The threat a bird has to answer now, and how near the last moment is. */
export function worst(
  threats: readonly Threat[],
  bird: Bird,
): { threat: Threat; share: number } | null {
  let found: Threat | null = null;
  let most = 0;
  for (const threat of threats) {
    const share = danger(threat, bird);
    if (share > most) {
      most = share;
      found = threat;
    }
  }
  return found && { threat: found, share: most };
}

/** Space over the roof that belongs to the car, m. */
const OVER_ROOF_M = 0.25;

/** The last guard, for a car that jumps or turns on the spot: the bird is above its roof. */
export function liftOver(threats: readonly Threat[], bird: Bird): boolean {
  for (const threat of threats) {
    if (!threat.car || gapTo(threat, bird.x, bird.z) > 0.2) continue;
    const top = threat.y + threat.car.height + OVER_ROOF_M;
    if (bird.y >= top || bird.y < threat.y - 1) continue;
    bird.y = top;
    bird.vy = Math.max(bird.vy, 1);
    bird.flying = true;
    return true;
  }
  return false;
}
