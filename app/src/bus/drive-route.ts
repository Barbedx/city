// A timetable places buses entering the simulation. Once active, the route supplies targets;
// the same DriveMode as a player car determines whether and how far the bus actually moves.
import type { DriveMode } from '../drive/drive';
import {
  DOOR_DELAY_S,
  DOOR_S,
  DWELL_S,
  TERMINAL_DWELL_S,
  type BusState,
  type Line,
} from './timetable';

const clamp = (n: number): number => Math.max(-1, Math.min(1, n));
const direction = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
const STOP_M = 1.4;
const BRAKE_MPS2 = 1.8;
const LOOK_M = 5;
const PROBE_STEP_M = 0.28;

export function driveBusRoute(line: Line, initial: BusState, drive: DriveMode) {
  const { path, route } = line;
  const dwell = (i: number): number => (route.stops[i]!.terminal ? TERMINAL_DWELL_S : DWELL_S);
  let next = initial.next;
  let stopS = route.stops[next]!.s;
  let progress = initial.s;
  if (stopS < progress) stopS += path.length;
  let waiting = initial.stop === null ? null : initial.left;
  let state = initial;

  return {
    state: () => state,
    step(dt: number, blocked: boolean) {
      const car = drive.pose();
      // Local search preserves the route branch at crossings and never jumps to a parallel street.
      let best = progress;
      let gap = Infinity;
      const limit = Math.min(stopS, progress + Math.max(0.8, Math.abs(car.speed) * dt + 1.1));
      for (let s = progress; s <= limit + 1e-6; s += PROBE_STEP_M) {
        const p = path.at(s);
        const distance = Math.hypot(p.x - car.x, p.z - car.z);
        if (distance < gap) [best, gap] = [s, distance];
      }
      progress = best;
      const stop = path.at(stopS);
      const distance = Math.hypot(stop.x - car.x, stop.z - car.z);
      if (
        waiting === null &&
        stopS - progress < 3 &&
        distance < STOP_M &&
        Math.abs(car.speed) < 0.6
      )
        waiting = dwell(next);
      if (waiting !== null) {
        waiting = Math.max(0, waiting - dt);
        if (waiting === 0) {
          next = (next + 1) % route.stops.length;
          const s = route.stops[next]!.s;
          stopS = s + path.length * (Math.floor((stopS - s) / path.length) + 1);
          waiting = null;
        }
      }
      const look = Math.min(stopS, progress + LOOK_M + Math.abs(car.speed) * 0.35);
      const aim = path.at(look);
      const angle = direction(Math.atan2(car.x - aim.x, car.z - aim.z) - car.yaw);
      const bend = Math.abs(direction(path.pose(look).yaw - path.pose(progress).yaw));
      const room = Math.max(0, stopS - progress - 0.65);
      const target =
        waiting !== null || blocked
          ? 0
          : Math.min(
              path.limit(progress),
              12 / (1 + bend * 2.1),
              Math.sqrt(2 * BRAKE_MPS2 * room),
            ) * Math.max(0.24, Math.cos(angle));
      const pedal = clamp((target - car.speed) * 0.55);
      drive.update(dt, pedal, target > 0 ? clamp(-angle * 2) : 0, false, target === 0);
      const after = drive.pose();
      const doors =
        waiting === null
          ? 0
          : Math.max(
              0,
              Math.min(
                1,
                (dwell(next) - waiting - DOOR_DELAY_S) / DOOR_S,
                (waiting - DOOR_DELAY_S) / DOOR_S,
              ),
            );
      state = {
        s: progress,
        speed: after.speed,
        stop: waiting === null ? null : next,
        next,
        doors,
        left: waiting ?? Math.max(0, stopS - progress) / Math.max(1, target),
      };
    },
  };
}
