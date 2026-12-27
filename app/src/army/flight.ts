// A short search pass over the last sighting, then a wide turn out of sight.
// The helicopter cannot teleport to regain contact after losing a fast car.
import type { Point } from '../police/route';
import type { Position } from './engagement';

const ENTER_M = 114;
const FLY_M = 35;
const ORBIT_M = 41;
const SEARCH_M = 56;
const ORBIT_RAD_S = 0.32;
const MAX_MPS = 30;
const FOLLOW_S = 1.18;
const CLIMB_MPS = 9;
const MAX_TURN_RAD_S = 1.35;
const BANK_RAD = 0.28;
const PASS_S = 23;
const LEAVE_S = 12;
const OUT_M = 157;
const ROOF_MARGIN_M = 12;

export type Flight = Position & {
  yaw: number;
  pitch: number;
  roll: number;
  vx: number;
  vz: number;
  phase: number;
  elapsedS: number;
  searching: boolean;
};

export function launch(at: Point, yaw: number, groundY: number): Flight {
  const phase = yaw + 0.51;
  return {
    x: at.x - Math.sin(phase) * ENTER_M,
    z: at.z - Math.cos(phase) * ENTER_M,
    y: groundY + FLY_M,
    yaw: phase + Math.PI,
    pitch: 0,
    roll: 0,
    vx: 0,
    vz: 0,
    phase,
    elapsedS: 0,
    searching: true,
  };
}

export const wrap = (delta: number) => Math.atan2(Math.sin(delta), Math.cos(delta));
export const bound = (x: number, max: number) => Math.max(-max, Math.min(x, max));

export function fly(
  f: Flight,
  dt: number,
  goal: Point,
  seen: boolean,
  groundY: number,
  roofY: number,
) {
  f.elapsedS = (f.elapsedS + dt) % (PASS_S + LEAVE_S);
  f.searching = f.elapsedS < PASS_S;
  if (f.searching) f.phase += dt * ORBIT_RAD_S;
  const radius = !f.searching ? OUT_M : seen ? ORBIT_M : SEARCH_M;
  const dx = goal.x - Math.sin(f.phase) * radius - f.x;
  const dz = goal.z - Math.cos(f.phase) * radius - f.z;
  const velocity = Math.min(MAX_MPS / (Math.hypot(dx, dz) || 1), 1 / FOLLOW_S);
  const weight = 1 - Math.exp(-dt * 2);
  f.vx += (dx * velocity - f.vx) * weight;
  f.vz += (dz * velocity - f.vz) * weight;
  f.x += f.vx * dt;
  f.z += f.vz * dt;
  const height = Math.max(
    groundY + FLY_M + Math.sin(f.elapsedS * 0.9) * 1.3,
    roofY + ROOF_MARGIN_M,
  );
  f.y += bound((height - f.y) * weight, CLIMB_MPS * dt);
  const heading = f.searching ? Math.atan2(f.x - goal.x, f.z - goal.z) : f.phase;
  const turn = wrap(heading - f.yaw);
  f.yaw += bound(turn, MAX_TURN_RAD_S * dt);
  const side = Math.cos(f.yaw) * f.vx - Math.sin(f.yaw) * f.vz;
  const forward = -Math.sin(f.yaw) * f.vx - Math.cos(f.yaw) * f.vz;
  f.roll += (bound(-side * 0.011 + turn * 0.11, BANK_RAD) - f.roll) * weight;
  f.pitch += (bound(-forward * 0.008, 0.23) - f.pitch) * weight;
}

/** A building only screens the player where the ray actually goes through
 * the roof or wall. A low shed under the aircraft should not hide a whole street. */
export function airSight(
  from: Position,
  to: Position,
  roof: (x: number, z: number) => number | null,
) {
  const n = Math.ceil(Math.hypot(from.x - to.x, from.z - to.z));
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const top = roof(to.x + (from.x - to.x) * t, to.z + (from.z - to.z) * t);
    if (top !== null && top > to.y + t * (from.y - to.y)) return false;
  }
  return true;
}
