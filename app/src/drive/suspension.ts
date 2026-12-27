// The suspension of a car: what the potholes take from it, how a worn one drives and what the
// garage gives back. Pure.

/** Share of a whole suspension that the hardest blow of a pothole takes. */
export const HARDEST_WEAR = 0.015;
/** Above this health a car drives like new. */
export const FELT_BELOW = 0.6;
/** Repair: ₴ for each hundredth, and how many of them a second. */
export const REPAIR_PRICE = 1;
export const REPAIR_PER_S = 25;

/** A car on its last springs turns its nose so far to each side, rad; length of a weave, m. */
const WEAVE_RAD = 0.045;
const WEAVE_M = 55;
/** Slower than this the weave fades away, m/s. */
const WEAVE_FROM_MPS = 8;
/** What a worn damper keeps of its strength. */
const DAMPER_LEFT = 0.3;

/** `blow` 0…1: twice as hard costs four times as much, so slow driving spares the car. */
export const wornBy = (health: number, blow: number): number =>
  Math.max(0, health - HARDEST_WEAR * blow * blow);

/** How far a car is from driving like new: 0 = not at all, 1 = no suspension left. */
export const slackOf = (health: number): number =>
  Math.min(1, Math.max(0, (FELT_BELOW - health) / FELT_BELOW));

/**
 * Where the nose points after `distance` metres of road, off the way it is steered, rad. An angle
 * and not a turn of the wheel: the car wanders in its lane and never leaves it by itself.
 */
export const weave = (slack: number, distance: number, speed: number): number =>
  WEAVE_RAD *
  slack *
  Math.min(1, speed / WEAVE_FROM_MPS) *
  Math.sin((distance / WEAVE_M) * Math.PI * 2);

/** Share of the damping left. */
export const dampingOf = (slack: number): number => 1 - (1 - DAMPER_LEFT) * slack;

/** Hundredths missing from a whole suspension, as shown and as paid for. */
export const missing = (health: number): number =>
  Math.max(0, Math.ceil(100 - health * 100 - 1e-6));
