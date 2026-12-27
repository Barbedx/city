import { routeBetween, type Point, type RoadRow } from '../police/route';
import { ARMS } from './engagement';
import { bound, wrap } from './flight';

export const LENGTH_M = 6.54;
export const WIDTH_M = 3.42;
export const TRACK_M = 1.37;
export const HINGE_M = 1.98;
export const BARREL_M = 5.57;
const LANE_M = 1.78;
const JOIN_M = 71;
const NEAR_M = 45;
const RETIRE_M = 180;
const HALT_M = 27;
const CRUISE_MPS = 11;
const DRIVE_MPS2 = 3.2;
const BRAKE_MPS2 = 6;
const TRACK_RAD_S = 0.94;
const TURRET_RAD_S = 1.35;
const LIFT_RAD_S = 1.48;
const CLEAR_RAD = 0.212;
const REPLAN_S = 2.8;
const WAYPOINT_M = 4;
const STREETS = /^(primary|secondary|tertiary|residential|unclassified|trunk)$/;

export type Heading = Point & { yaw: number };
export type Tank = Heading & {
  y: number;
  pitch: number;
  roll: number;
  bearing: number;
  elevation: number;
  speed: number;
  leftM: number;
  rightM: number;
  path: Point[];
  planInS: number;
  length: number;
  width: number;
  vx: number;
  vz: number;
};

export const range = (p: Point, q: Point) => Math.hypot(p.x - q.x, p.z - q.z);
export const bearing = (p: Point, q: Point) => Math.atan2(p.x - q.x, p.z - q.z);
export const beyondContact = (tank: Tank, goal: Point) => range(tank, goal) > RETIRE_M;

/** Look up the street nearest the approach point, including long straight
 * sections with no vertices for hundreds of metres. Try a different direction
 * when the preferred lane is busy. */
export function deploy(
  roads: readonly RoadRow[],
  goal: Heading,
  fits: (p: Heading) => boolean,
): Tank | null {
  const c = Math.cos(goal.yaw),
    s = Math.sin(goal.yaw);
  const hits: (Heading & { score: number })[] = [];
  for (const [kind, line] of roads) {
    if (!STREETS.test(kind)) continue;
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1]!,
        b = line[i]!;
      const ax = a[0]!,
        az = a[1]!,
        bx = b[0]!,
        bz = b[1]!;
      if (
        goal.x < Math.min(ax, bx) - JOIN_M ||
        goal.x > Math.max(ax, bx) + JOIN_M ||
        goal.z < Math.min(az, bz) - JOIN_M ||
        goal.z > Math.max(az, bz) + JOIN_M
      )
        continue;
      const ex = bx - ax,
        ez = bz - az,
        d2 = ex * ex + ez * ez;
      if (d2 < 1) continue;
      // The intersections of the segment with an arrival circle.
      const offsetX = goal.x - ax,
        offsetZ = goal.z - az;
      const t = (offsetX * ex + offsetZ * ez) / d2;
      const delta = Math.sqrt(
        Math.max(0, (JOIN_M ** 2 - (offsetX - t * ex) ** 2 - (offsetZ - t * ez) ** 2) / d2),
      );
      for (const root of [t - delta, t + delta]) {
        const u = Math.max(0, Math.min(1, root));
        const dx = ax + ex * u - goal.x,
          dz = az + ez * u - goal.z;
        const far = Math.hypot(dx, dz);
        if (far < NEAR_M || far > JOIN_M + 1) continue;
        const yaw = ex * dx + ez * dz > 0 ? Math.atan2(ex, ez) : Math.atan2(-ex, -ez);
        hits.push({
          x: goal.x + dx + Math.cos(yaw) * LANE_M,
          z: goal.z + dz - Math.sin(yaw) * LANE_M,
          yaw,
          score:
            Math.abs(JOIN_M - far) +
            (dx * s + dz * c) * 0.46 +
            Math.abs(dx * Math.cos(yaw) - dz * Math.sin(yaw)) * 0.72,
        });
        if (root > 1 || delta === 0) break;
      }
    }
  }
  hits.sort((a, b) => a.score - b.score);
  const found = hits.slice(0, 32).find(fits);
  if (!found) return null;
  const { x, z, yaw } = found;
  return {
    x,
    z,
    yaw,
    y: 0,
    pitch: 0,
    roll: 0,
    bearing: bearing(found, goal),
    elevation: 0,
    speed: 0,
    leftM: 0,
    rightM: 0,
    path: [],
    planInS: 0,
    length: LENGTH_M,
    width: WIDTH_M,
    vx: 0,
    vz: 0,
  };
}

type Ground = (x: number, z: number) => number;

export function settle(t: Tank, ground: Ground) {
  const c = Math.cos(t.yaw),
    s = Math.sin(t.yaw);
  const y = (side: number, forward: number) =>
    ground(t.x + side * c - forward * s, t.z - side * s - forward * c);
  const wheelbase = 5.1;
  const front = y(0, wheelbase / 2),
    back = y(0, -wheelbase / 2);
  t.y = (front + back) * 0.5;
  t.pitch = Math.atan2(front - back, wheelbase);
  t.roll = Math.atan2(y(TRACK_M, 0) - y(-TRACK_M, 0), TRACK_M * 2);
}

/** Hull and turret have separate turn rates. Track lengths are signed even
 * during a stationary pivot. A blocked move never contributes tread travel. */
export function drive(
  t: Tank,
  dt: number,
  goal: Point,
  direct: boolean,
  roads: readonly RoadRow[],
  fits: (at: Heading) => boolean,
) {
  t.planInS -= dt;
  const far = range(t, goal);
  if (direct) t.path.length = 0;
  else if (t.planInS <= 0) {
    t.path = routeBetween(roads, t, goal) ?? [];
    t.planInS = REPLAN_S;
  }
  while (t.path.length && range(t, t.path[0]!) < WAYPOINT_M) t.path.shift();
  const toward = t.path[0] ?? goal;
  const angle = wrap(bearing(t, toward) - t.yaw);
  const wants = Math.max(0, Math.min(CRUISE_MPS, (far - (direct ? HALT_M : WAYPOINT_M)) * 0.9));
  const moving = wants > 0 && (direct || t.path.length > 0);
  const desired = moving ? wants * Math.max(0, Math.cos(angle)) ** 2 : 0;
  t.speed += bound(desired - t.speed, (desired > t.speed ? DRIVE_MPS2 : BRAKE_MPS2) * dt);
  const turn = moving ? bound(angle, TRACK_RAD_S * dt) : 0;
  const yaw = t.yaw + turn,
    step = t.speed * dt;
  const x = t.x - Math.sin(yaw) * step,
    z = t.z - Math.cos(yaw) * step;
  if ((step > 0 || turn !== 0) && !fits({ x, z, yaw })) {
    t.speed = t.vx = t.vz = 0;
    return;
  }
  t.vx = -Math.sin(yaw) * t.speed;
  t.vz = -Math.cos(yaw) * t.speed;
  t.leftM += step - turn * TRACK_M;
  t.rightM += step + turn * TRACK_M;
  t.x = x;
  t.z = z;
  t.yaw = yaw;
}

export function aim(t: Tank, dt: number, goal: Point, y: number) {
  const turn = wrap(bearing(t, goal) - t.bearing);
  t.bearing += bound(turn, TURRET_RAD_S * dt);
  // Raise the barrel inside the blind zone. The car can pass directly
  // under the overhang before its bumper reaches the front of the hull.
  const distance = range(t, goal);
  const close = distance < ARMS.tank.minM;
  const elevation = close ? CLEAR_RAD : bound(Math.atan2(y - t.y - HINGE_M, distance), 0.2);
  t.elevation += bound(elevation - t.elevation, dt * (close ? LIFT_RAD_S : 0.49));
}
