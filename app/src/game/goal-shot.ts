// A football, one goal and what happens between them. Pure and in its own fixed steps, so that a
// shot ends the same whatever the frame rate. Places are measured from the middle of the goal line:
// `along` into the goal, `across` to the right of somebody who faces it, `up` from its foot, m.

/** Radius of a football, m. */
export const BALL_M = 0.11;
/** What the map builds: the inner half of a post, the height of the bar's middle, the net, m. */
const POST_M = 0.06;
const BAR_M = 2.44;
const NET = { from: 0.05, to: 1.65 } as const;
/** Half of the painted line: the whole ball must be past the whole line, m. */
const LINE_M = 0.12;

const STEP_S = 1 / 480;
const GRAVITY = 9.81;
/** Share of the speed left after a blow on the woodwork, on the grass and on the net. */
const WOOD_BACK = 0.62;
const GRASS_BACK = 0.55;
const GRASS_ALONG = 0.82;
const NET_BACK = 0.05;
const NET_ALONG = 0.35;
/** The ball rolls instead of hopping below this, m/s, and slows down by so much, m/s². */
const HOP_MPS = 0.7;
const ROLL_MPS2 = 1.6;
const STOPPED_MPS = 0.25;
/** A ball that still flies about after so long will not score, s. */
const LONGEST_S = 6;
/** Coming back from the woodwork this fast, m/s, it will not turn round. */
const BACK_MPS = 0.5;

export interface Spot {
  along: number;
  across: number;
  up: number;
}
export interface Goal {
  x: number;
  y: number;
  z: number;
  /** Into the goal. */
  ox: number;
  oz: number;
  /** Between the middles of the posts, m. */
  width: number;
}

/** The goal a row of the map's colliders stands for: its first and last corners are the posts. */
export function goalOfRow(row: readonly number[]): Goal {
  const [ax, az, bx, bz, , , dx, dz, y] = row as [number, number, ...number[]];
  const deep = Math.hypot(bx! - ax, bz! - az);
  return {
    x: (ax + dx!) / 2,
    y: y!,
    z: (az + dz!) / 2,
    ox: (bx! - ax) / deep,
    oz: (bz! - az) / deep,
    width: Math.hypot(dx! - ax, dz! - az),
  };
}

/** Finds the goal whose collider stands around (x, z); null on a map without it. */
export function findGoal(rows: readonly (readonly number[])[], x: number, z: number): Goal | null {
  for (const row of rows) {
    const cx = (row[0]! + row[2]! + row[4]! + row[6]!) / 4;
    const cz = (row[1]! + row[3]! + row[5]! + row[7]!) / 4;
    if (Math.hypot(cx - x, cz - z) > 4 || Math.abs(row[9]! - row[8]! - BAR_M) > 0.1) continue;
    const goal = goalOfRow(row);
    if (goal.width > 3 && goal.width < 9) return goal;
  }
  return null;
}

export const toWorld = (goal: Goal, { along, across, up }: Spot) => ({
  x: goal.x + goal.ox * along - goal.oz * across,
  y: goal.y + up,
  z: goal.z + goal.oz * along + goal.ox * across,
});

/** Inner edges of the woodwork, m. */
export const mouthOf = (width: number) => ({ half: width / 2 - POST_M, top: BAR_M - POST_M });

export type Ending = 'goal' | 'wide' | 'over' | 'wood' | 'short';
export interface Shot {
  readonly at: Spot;
  /** Null while the ball is on its way; a goal is counted once. */
  readonly ending: Ending | null;
  /** Middle of the ball when it last came to the goal line. */
  readonly crossing: Spot | null;
  /** By how much the ball missed the mouth, m. */
  readonly missedBy: number;
  /** Blows on the woodwork so far. */
  readonly knocks: number;
  /** Lets time pass; the ball goes on after the ending, into the net or away. */
  update(dt: number): void;
}

const clamp = (n: number, low: number, high: number): number => Math.min(high, Math.max(low, n));

/** The ball passes `aim` when it leaves with `planned` m/s; the same way with `kick`, m/s each way. */
export function launch(from: Spot, aim: Spot, kick: number, planned: number): Spot {
  const along = aim.along - from.along;
  const across = aim.across - from.across;
  const far = Math.hypot(along, across);
  const rise = aim.up - from.up;
  const v2 = planned * planned;
  const root = v2 * v2 - GRAVITY * (GRAVITY * far * far + 2 * rise * v2);
  // Out of reach: 45 degrees go farthest.
  const slope = root > 0 ? (v2 - Math.sqrt(root)) / (GRAVITY * far) : 1;
  const level = kick / Math.hypot(1, slope);
  return { along: (level * along) / far, across: (level * across) / far, up: level * slope };
}

/** `ground`: height of the grass over the foot of the goal. */
export function createShot(
  width: number,
  from: Spot,
  speed: Spot,
  ground: (along: number, across: number) => number = () => 0,
): Shot {
  const at = { ...from };
  const v = { ...speed };
  const half = width / 2;
  const mouth = mouthOf(width);
  let ending: Ending | null = null;
  let crossing: Spot | null = null;
  let missedBy = 0;
  let knocks = 0;
  let left = 0;
  let timeS = 0;
  let inNet = false;
  let touching = false;

  /** Bounces off a box; true when they touch. */
  const box = (
    a0: number,
    a1: number,
    c: number,
    u0: number,
    u1: number,
    back: number,
    slide = 1,
  ): boolean => {
    const da = at.along - clamp(at.along, a0, a1);
    const dc = at.across - clamp(at.across, -c, c);
    const du = at.up - clamp(at.up, u0, u1);
    return push(da, dc, du, back, slide);
  };
  const push = (da: number, dc: number, du: number, back: number, slide: number): boolean => {
    const far = Math.hypot(da, dc, du);
    if (far >= BALL_M || far === 0) return false;
    const n = { along: da / far, across: dc / far, up: du / far };
    const into = v.along * n.along + v.across * n.across + v.up * n.up;
    for (const k of ['along', 'across', 'up'] as const) {
      at[k] += n[k] * (BALL_M - far);
      if (into < 0) v[k] = (v[k] - into * n[k]) * slide - into * back * n[k];
    }
    return true;
  };
  const post = (side: number): boolean => {
    const da = at.along - clamp(at.along, -POST_M, POST_M);
    const dc = at.across - clamp(at.across, side * half - POST_M, side * half + POST_M);
    const du = at.up - clamp(at.up, 0, BAR_M);
    return push(da, dc, du, WOOD_BACK, 1);
  };
  const net = (): void => {
    if (!inNet) {
      const open = Math.abs(at.across) < half && at.up < BAR_M && at.along <= NET.from;
      if (!open) box(NET.from, NET.to, half, 0, BAR_M, NET_BACK, NET_ALONG);
      return;
    }
    const caught = (k: 'along' | 'across' | 'up', low: number, high: number): void => {
      const to = clamp(at[k], low, high);
      if (to === at[k]) return;
      at[k] = to;
      for (const other of ['along', 'across', 'up'] as const)
        v[other] *= other === k ? -NET_BACK : NET_ALONG;
    };
    caught('along', -Infinity, NET.to - BALL_M);
    caught('across', BALL_M - half, half - BALL_M);
    caught('up', -Infinity, BAR_M - BALL_M);
  };
  const grass = (): void => {
    const floor = ground(at.along, at.across) + BALL_M;
    if (at.up > floor) return;
    at.up = floor;
    if (v.up < -HOP_MPS) {
      v.up *= -GRASS_BACK;
      v.along *= GRASS_ALONG;
      v.across *= GRASS_ALONG;
      return;
    }
    v.up = 0;
    const speedNow = Math.hypot(v.along, v.across);
    const kept = speedNow > 0 ? Math.max(0, 1 - (ROLL_MPS2 * STEP_S) / speedNow) : 0;
    v.along *= kept;
    v.across *= kept;
  };
  const judge = (before: number): void => {
    if (before < 0 && at.along >= 0) {
      crossing = { ...at };
      const over = at.up + BALL_M - mouth.top;
      const wide = Math.abs(at.across) + BALL_M - mouth.half;
      missedBy = Math.max(wide > 0 ? wide : over, 0);
    }
    if (inNet && at.along - BALL_M > LINE_M) ending = 'goal';
    else if (at.along - BALL_M > LINE_M) {
      if (knocks > 0 || !crossing) ending = 'wood';
      else ending = Math.abs(crossing.across) + BALL_M > mouth.half ? 'wide' : 'over';
    }
    if (knocks > 0 && v.along < -BACK_MPS) ending ??= 'wood';
    if (ending) return;
    const still = v.up === 0 && Math.hypot(v.along, v.across) < STOPPED_MPS;
    if (still || timeS > LONGEST_S) ending = knocks ? 'wood' : 'short';
  };

  const step = (): void => {
    timeS += STEP_S;
    const before = at.along;
    v.up -= GRAVITY * STEP_S;
    for (const k of ['along', 'across', 'up'] as const) at[k] += v[k] * STEP_S;
    const inMouth = Math.abs(at.across) < half && at.up < BAR_M;
    if (at.along <= NET.from) inNet = false;
    else if (before <= NET.from && inMouth) inNet = true;
    let wood = false;
    for (const side of [-1, 1]) wood = post(side) || wood;
    wood = box(0, 2 * POST_M, half + POST_M, BAR_M - POST_M, BAR_M + POST_M, WOOD_BACK) || wood;
    if (wood && !touching) knocks++;
    touching = wood;
    net();
    grass();
    if (!ending) judge(before);
  };

  return {
    at,
    get ending() {
      return ending;
    },
    get crossing() {
      return crossing;
    },
    get missedBy() {
      return missedBy;
    },
    get knocks() {
      return knocks;
    },
    update(dt) {
      left += dt;
      // The rest waits for the next frame: the steps never depend on how the time is cut.
      while (left >= STEP_S) {
        left -= STEP_S;
        step();
      }
    },
  };
}
