// The body on its way over an edge: both palms on it, the legs step up the wall.
import { changeAct, type CrowdPose, type CrowdRig } from './crowd-pose';
import { hasClip } from './people-clips';

/** Where the edge is for the body as drawn this frame, m. */
export interface ClimbStep {
  ahead: number;
  up: number;
  grip: number;
  rise: number;
}

/** The climbing clip goes two rungs up in one loop (Humans, build/ladder.py), m and s. */
const CYCLE_M = 0.64;
const CYCLE_S = 0.9;
/** The moment of the loop for feet `rise` metres over the foot of the climb. */
export const climbTime = (rise: number): number => {
  const loop = 0.25 + (rise - 0.13) / CYCLE_M;
  return (loop - Math.floor(loop)) * CYCLE_S;
};

/** From the middle of the body to each palm, m. */
const PALM_SIDE_M = 0.24;

export function climbPose(rig: CrowdRig, pose: CrowdPose, climb: ClimbStep): void {
  const { ahead, up, grip, rise } = climb;
  if (hasClip(rig.clips, 'ladder_climb')) {
    if (pose.act !== 'ladder_climb') changeAct(pose, 'ladder_climb');
    pose.actS = climbTime(rise);
    pose.actWeight = grip;
  }
  const hand = (left: boolean) => ({
    x: (left ? 1 : -1) * PALM_SIDE_M * pose.scale,
    y: up,
    z: ahead,
    left,
    weight: grip,
  });
  pose.target = hand(true);
  pose.secondTarget = hand(false);
}

export function dropHands(pose: CrowdPose): void {
  pose.target = pose.secondTarget = undefined;
}
