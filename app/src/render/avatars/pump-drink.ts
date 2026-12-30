// Drinking at a street pump: one hand holds the lever down, the other one is a cup under the spout
// and goes to the mouth twice. Palm targets in metres of the person: +x to their left, y from the
// feet, z ahead. The person stands at the side of the pump with the spout at one hand.
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { CrowdPose } from './crowd-pose';
import { openHand } from './meal-grip';

/** Two places of the pump as the person sees them, and the moment, s. */
export interface PumpMoment {
  timeS: number;
  /** The spout is at the left hand, the lever at the right one. */
  spoutLeft: boolean;
  /** Mouth of the spout, and the end of the lever where the hand lies, m. */
  spout: readonly [x: number, y: number, z: number];
  lever: readonly [x: number, y: number, z: number];
}

export const PUMP_TIMES = {
  /** The lever goes down and comes up again. */
  press: 0.95,
  release: 4.7,
  /** The water comes a moment later and runs out after the lever. */
  water: 1.35,
  dry: 4.95,
  end: 5.8,
} as const;
/** The palm is at the mouth from the first to the second moment, s. */
export const SIPS = [
  [2.35, 2.85],
  [4.0, 4.55],
] as const;
const RISE_S = 0.5;
/** The palm waits this far below the mouth of the spout, m. */
const UNDER_M = 0.035;
/** Length from the shoulder to the cupped palm, a share of the body height; a little less than stretched. */
const ARM = 0.27;
const LEAST_RAD = 0.3;
const DEEPEST_RAD = 1.15;

/** Middle of the palm from the wrist, along the fingers and out of the palm, shares of the height. */
const PALM = new Vector3(0.05, 0.016, 0);
const hands = (f: (out: number) => Vector3, p: (out: number) => Vector3) =>
  ([1, -1] as const).map(out => {
    const fingers = f(out).normalize();
    const up = p(out);
    up.subtractInPlace(fingers.scale(Vector3.Dot(up, fingers))).normalize();
    return { fingers, up };
  });
type Pair = [Quaternion, Quaternion];
const turnsOf = (list: ReturnType<typeof hands>): Pair =>
  list.map(({ fingers, up }, i) => openHand(i === 0, fingers, up)) as Pair;
/** Left, right: under the spout the palm is open to the sky and the fingers point ahead. */
const cupped = turnsOf(
  hands(
    out => new Vector3(-0.35 * out, -0.2, 1),
    () => new Vector3(0, 1, 0),
  ),
);
/** At the mouth the fingers point across the face and the palm is open to the lips. */
const raised = turnsOf(
  hands(
    out => new Vector3(-out, 0.3, 0.1),
    () => new Vector3(0, 0.75, -0.66),
  ),
);
/** From the axes of `PALM` to the hand at rest. */
const rest = ([true, false] as const).map(left =>
  Quaternion.Inverse(openHand(left, new Vector3(1, 0, 0), new Vector3(0, 1, 0))),
) as Pair;

const ease = (from: number, to: number, t: number): number => {
  const x = Math.max(0, Math.min(1, (t - from) / (to - from)));
  return x * x * (3 - 2 * x);
};
const mix = (a: number, b: number, share: number): number => a + (b - a) * share;

/** 0 = the palm is under the spout, 1 = at the mouth. */
export const sipShare = (t: number): number =>
  SIPS.reduce(
    (sum, [from, to]) => sum + ease(from - RISE_S, from, t) - ease(to, to + RISE_S, t),
    0,
  );

/** How far the lever is down, 0-1. */
export const leverShare = (t: number): number =>
  ease(PUMP_TIMES.press, PUMP_TIMES.press + 0.3, t) -
  ease(PUMP_TIMES.release, PUMP_TIMES.release + 0.25, t);

/** The least bend of the back at which the palm of this body gets under the spout, rad. */
export function stoopFor(height: number, [x, y, z]: PumpMoment['spout']): number {
  for (let bend = LEAST_RAD; bend < DEEPEST_RAD; bend += 0.03) {
    // The shoulder comes down and forward with the back.
    const up = height * (0.785 - 0.03 * bend - 0.095 * bend * bend);
    const ahead = height * (0.013 + 0.2 * bend);
    const reach = Math.hypot(Math.abs(x) - 0.11 * height, up - (y - UNDER_M), z - ahead);
    if (reach < ARM * height) return bend;
  }
  return DEEPEST_RAD;
}

export function drinkAtPump(pose: CrowdPose, height: number, moment: PumpMoment): void {
  const { timeS: t, spoutLeft, spout, lever } = moment;
  const come = ease(0.35, 0.9, t);
  const go = ease(PUMP_TIMES.dry, PUMP_TIMES.end, t);
  const sip = sipShare(t);
  const low = stoopFor(height, spout);
  const stoop = mix(low, Math.min(low, 0.34), sip) * come * (1 - go);
  pose.stoop += stoop;
  pose.lookPitch += 0.25 * come * (1 - go) * (1 - sip);
  // Where the lips are at this bend of the back; the palm stops right before them.
  const lipY = height * (0.897 - 0.06 * stoop - 0.11 * stoop * stoop);
  const lipZ = height * (0.095 + 0.265 * stoop);
  const grip = Quaternion.Slerp(cupped[spoutLeft ? 0 : 1], raised[spoutLeft ? 0 : 1], sip);
  // The target is the wrist: the middle of the palm is ahead of it and lies a little over it.
  const palm = PALM.scale(height).applyRotationQuaternionInPlace(
    grip.multiply(rest[spoutLeft ? 0 : 1]),
  );
  pose.target = {
    left: spoutLeft,
    exact: true,
    grip,
    weight: come * (1 - go),
    x: mix(spout[0], 0, sip) - palm.x,
    y: mix(spout[1] - UNDER_M, lipY - 0.012, sip) - palm.y,
    z: mix(spout[2], lipZ + 0.02, sip) - palm.z,
  };
  const hold = come * (1 - ease(PUMP_TIMES.release + 0.2, PUMP_TIMES.end, t));
  pose.secondTarget = {
    left: !spoutLeft,
    exact: true,
    weight: hold,
    x: lever[0],
    y: lever[1],
    z: lever[2],
  };
}
