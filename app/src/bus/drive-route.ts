// The timetable and the driver agree on a speed and an axle path. DriveMode
// checks the sweep of the entire vehicle before the trip clock can advance.
import type { DriveMode } from '../drive/drive';
import { busAxles } from './ground';
import type { Path, PathPose } from './path';
import type { BusState } from './timetable';

const LOOK_M = 2.5;
const STEER_LIMIT_RAD = 0.5;

export function driveBusRoute(
  drive: DriveMode,
  path: Path,
  length: number,
  at: PathPose,
  next: BusState,
) {
  const { s, speed } = next;
  const [front, back] = busAxles(length);
  const direction = path.reversing(s) ? -1 : 1;
  const angle = path.pose(s + LOOK_M).yaw - path.pose(s - LOOK_M).yaw;
  const curvature = (direction * Math.atan2(Math.sin(angle), Math.cos(angle))) / (2 * LOOK_M);
  const steer = -Math.atan((back - front) * curvature) / STEER_LIMIT_RAD;
  return drive.followLane(at, direction * speed, Math.max(-1, Math.min(1, steer)));
}
