import { rectangleGap } from '../drive/impact-geometry';
import { AXLE_SHARE } from './traffic-pose';
import type { RoadBody } from './traffic-bodies';
import type { Ribbon, RibbonSample } from './traffic-ribbon';

export const CORNER_REACH_M = 15;
const STEP_M = 0.45;
const GAP_M = 0.16;
const SLOW_M = 5;

const front: RibbonSample = { x: 0, z: 0, y: 0, hx: 0, hz: -1, bank: 0 };
const back: RibbonSample = { ...front };
const pose: RibbonSample = { ...front };
const body = { width: 0, length: 0 };

/** The centre of the lane can clear a turning coach while a rear corner
 * still swings towards it. Use both axles and only reject a closing gap. */
export function cornerGap(
  ribbon: Ribbon,
  nose: number,
  shift: number,
  width: number,
  length: number,
  bus: RoadBody,
  distance2: number,
) {
  if (distance2 > (length / 2 + bus.length / 2 + SLOW_M) ** 2) return Infinity;
  body.length = length;
  body.width = width;
  const travel = nose - length / 2;
  let previous = 0;
  for (let d = 0; d <= SLOW_M; d += STEP_M) {
    ribbon.sample(travel + d, pose);
    ribbon.sample(travel + d + AXLE_SHARE * length, front);
    ribbon.sample(travel + d - AXLE_SHARE * length, back);
    const yaw = Math.atan2(back.x - front.x, back.z - front.z);
    const gap = rectangleGap(
      bus.x - pose.x + pose.hz * shift,
      bus.z - pose.z - pose.hx * shift,
      yaw,
      body,
      bus.yaw,
      bus,
    );
    if (d > 0 && gap < GAP_M && gap < previous) return d - STEP_M;
    previous = gap;
  }
  return Infinity;
}
