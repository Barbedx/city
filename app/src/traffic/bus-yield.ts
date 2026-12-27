import { rectangleGap } from '../drive/impact-geometry';
import type { PeopleGrid } from './people-grid';
import { createArmScanner, type TrafficObstacles } from './traffic-arms';
import type { BodyTable } from './traffic-bodies';
import type { TrafficCar } from './traffic-car';
import { poseOnRibbon } from './traffic-pose';
import { RIBBON_STEP_M } from './traffic-ribbon';

const GIVE_WAY_S = 2.5;
const REVERSE_MPS = 0.9;
const MAX_BACK_M = 9;
const CLEAR_M = 0.52;
const RESUME_S = 1.5;
const QUEUE_GAP_M = 2;
const EMPTY_M = 1;
const FOLLOW_S = 0.48;
const ROLL_MPS = 1;
const NEAR_COACH_M = 13;
const PARALLEL_COS = 0.7;
const PAST_M = 2;
const MOVING_MPS = 0.2;
const STEER_RUN_M = 1;
const KERB_SLOPE = 0.3;
const CHECK_M = 18;
const SIDE_M = 0.03;

export function createBusYield(total: number, bodies: BodyTable, people: PeopleGrid) {
  const given = new Float32Array(total);
  const asked = new Float32Array(total);
  const pause = new Float32Array(total);

  const arms = createArmScanner();
  function reset(index: number) {
    given[index] = asked[index] = pause[index] = 0;
  }
  // Give a stopped bus room at a tight turn. Only a short queue close enough
  // to obstruct the first car should move, and only with a clear path behind.
  function leaveRoom(
    car: TrafficCar,
    index: number,
    dt: number,
    obstacles: TrafficObstacles | null = null,
  ) {
    let blocker = -1;
    if (car.wait >= GIVE_WAY_S && car.blocker >= 0) {
      for (let j = total; j < bodies.count; j++)
        if (bodies.scheduled[j]?.giveWay === index) {
          blocker = j;
          break;
        }
    }
    const lead = car.blocker;
    const queue =
      car.wait >= GIVE_WAY_S &&
      lead >= 0 &&
      lead < total &&
      asked[lead]! > 0 &&
      bodies.distance(lead, car.x, car.z) < car.length / 2 + QUEUE_GAP_M;
    const stuck = blocker >= 0 || queue || asked[index]! > 0;
    asked[index] = blocker >= 0 || queue ? FOLLOW_S : Math.max(0, asked[index]! - dt);
    if (!stuck) {
      if (car.currentSpeed > ROLL_MPS) given[index] = 0;
      if (pause[index]! > 0 || given[index]! > 0) {
        for (let j = total; j < bodies.count; j++) {
          if (bodies.loose[j] || bodies.scheduled[j]?.reservedBy) continue;
          const dx = car.x - bodies.x[j]!,
            dz = car.z - bodies.z[j]!;
          if (dx * dx + dz * dz > NEAR_COACH_M ** 2) continue;
          const hx = bodies.hx[j]!,
            hz = bodies.hz[j]!;
          if (hx * bodies.hx[index]! + hz * bodies.hz[index]! > PARALLEL_COS) continue;
          if (hx * dx + hz * dz < -bodies.halfLength[j]!) continue;
          if (dx * bodies.hx[index]! + dz * bodies.hz[index]! > PAST_M) continue;
          car.shiftWanted = Math.max(car.shiftWanted, car.shift);
          if (bodies.vx[j]! ** 2 + bodies.vz[j]! ** 2 > MOVING_MPS ** 2) pause[index] = RESUME_S;
        }
      }
      pause[index] = Math.max(0, pause[index]! - dt);
      return pause[index]! > 0;
    }
    if (car.wait < GIVE_WAY_S || car.currentSpeed !== 0 || car.held) return pause[index]! > 0;
    const step = Math.min(dt * REVERSE_MPS, MAX_BACK_M - given[index]!);
    if (step <= 0 || car.travel - step < car.ribbon.first * RIBBON_STEP_M + car.length / 2)
      return pause[index]! > 0;
    if (
      obstacles &&
      arms.scan(obstacles, car.x, car.z, -bodies.hx[index]!, -bodies.hz[index]!) <=
        car.length / 2 + CLEAR_M + step
    )
      return false;
    const before = car.travel;
    const oldShift = car.shift;
    const oldSlope = car.shiftSlope;
    car.shiftSlope *= Math.max(0, 1 - step / STEER_RUN_M);
    car.travel -= step;
    const k = Math.floor(car.travel / RIBBON_STEP_M);
    const room = Math.min(car.ribbon.room(k), car.ribbon.room(k + 1));
    if (!queue) car.shift = Math.max(oldShift, Math.min(room, oldShift + step * KERB_SLOPE));
    poseOnRibbon(car);
    bodies.set(index, car);
    bodies.halfLength[index]! += CLEAR_M;
    let clear = !people.some(car.x, car.z, car.length / 2 + EMPTY_M, () => true);
    for (let other = 0; other < bodies.count && clear; other++) {
      if (other === index) continue;
      if (
        Math.abs(bodies.x[other]! - car.x) > CHECK_M ||
        Math.abs(bodies.z[other]! - car.z) > CHECK_M
      )
        continue;
      const coach = bodies.scheduled[other];
      if (coach?.reservedBy) continue;
      if (coach) {
        if (rectangleGap(coach.x - car.x, coach.z - car.z, car.yaw, car, coach.yaw, coach) < SIDE_M)
          clear = false;
      } else if (bodies.overlap(index, other)) clear = false;
    }
    if (!clear) {
      car.travel = before;
      car.shift = oldShift;
      car.shiftSlope = oldSlope;
      poseOnRibbon(car);
    } else {
      given[index]! += step;
      pause[index] = RESUME_S;
    }
    bodies.set(index, car);
    return clear || pause[index]! > 0;
  }
  return { leaveRoom, reset };
}
