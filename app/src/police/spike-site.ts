// Pick a single lane on the road ahead, with clear pavement on the other
// side. Cross streets, tight bends and places without loaded road data fail.
import type { RoadRow } from './route';

export type StripPose = { x: number; y: number; z: number; yaw: number };
export interface StripSite extends StripPose {
  grade: number;
}
export const STRIP_HALF_M = 1.48;
const LANE_M = 1.65;
const CROSSING_M = 8;
const MAX_TURN_RAD = 0.235;
const MIN_LEAD_M = 56;
const WARNING_S = 3.5;
const ROAD = /^(primary|secondary|tertiary|unclassified|residential|trunk)$/;
const ROAD_LIMIT_M = 4.5;
const MAX_GRADE = 0.116;
type Height = (x: number, z: number) => number | null;

/** Project the predicted path onto nearby road segments. Compare with
 * squared distances so a trial needs no point objects or per-edge roots. */
function laneAt(
  roads: readonly RoadRow[],
  car: StripPose,
  lead: number,
  level: Height,
): StripSite | null {
  const aheadX = -Math.sin(car.yaw),
    aheadZ = -Math.cos(car.yaw);
  const px = car.x + aheadX * lead,
    pz = car.z + aheadZ * lead;
  let best = ROAD_LIMIT_M ** 2;
  let x = 0,
    z = 0,
    rx = 0,
    rz = 0;
  for (const [kind, line] of roads) {
    if (!ROAD.test(kind)) continue;
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1]!,
        b = line[i]!;
      const ax = a[0]!,
        az = a[1]!,
        ex = b[0]! - ax,
        ez = b[1]! - az;
      const squared = ex * ex + ez * ez;
      if (squared < 0.01) continue;
      const t = Math.max(0, Math.min(1, ((px - ax) * ex + (pz - az) * ez) / squared));
      const qx = ax + t * ex,
        qz = az + t * ez;
      const d = (qx - px) ** 2 + (qz - pz) ** 2;
      if (d > CROSSING_M ** 2) continue;
      const along = (ex * aheadX + ez * aheadZ) / Math.sqrt(squared);
      if (Math.abs(along) < 0.8) return null;
      if (d >= best || Math.abs(along) < Math.cos(MAX_TURN_RAD)) continue;
      const inv = Math.sign(along) / Math.sqrt(squared);
      rx = -ez * inv;
      rz = ex * inv;
      best = d;
      x = qx;
      z = qz;
    }
  }
  if (best === ROAD_LIMIT_M ** 2) return null;
  const lateral = (px - x) * rx + (pz - z) * rz;
  const offset = lateral < -0.3 ? -LANE_M : LANE_M;
  if (Math.abs(lateral - offset) > STRIP_HALF_M + 0.55) return null;
  if (level(x - offset * rx, z - offset * rz) === null) return null;
  x += offset * rx;
  z += offset * rz;
  const y = level(x, z),
    left = level(x - STRIP_HALF_M * rx, z - STRIP_HALF_M * rz),
    right = level(x + STRIP_HALF_M * rx, z + STRIP_HALF_M * rz);
  if (y === null || left === null || right === null) return null;
  const grade = (right - left) / (2 * STRIP_HALF_M);
  if (Math.abs(grade) > MAX_GRADE || Math.abs((left + right) / 2 - y) > 0.055) return null;
  return { x, y, z, yaw: Math.atan2(-rz, rx), grade };
}

export function spikeSite(roads: readonly RoadRow[], car: StripPose, speed: number, level: Height) {
  const lead = Math.max(MIN_LEAD_M, WARNING_S * speed);
  return laneAt(roads, car, lead, level) ?? laneAt(roads, car, lead + 17, level);
}

export function stripRelative(at: StripPose, strip: StripSite) {
  const dx = strip.x - at.x,
    dz = strip.z - at.z;
  return {
    ahead: -dx * Math.sin(strip.yaw) - dz * Math.cos(strip.yaw),
    side: dx * Math.cos(strip.yaw) - dz * Math.sin(strip.yaw),
  };
}
