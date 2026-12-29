// Swept contact tests between moving vehicle bodies and people, or two bodies, over one step.
// Footprints are full oriented rectangles (long axis local Z, yaw as in drive); height is
// filtered along the same step. Time of impact is found by conservative advancement, so fast
// steps do not tunnel, turning bodies are followed and corner near-misses stay misses.
// Pure maths, no Babylon and no allocation per test.

export interface ImpactPoint {
  x: number;
  /** Soles or road surface under the object. */
  y: number;
  z: number;
}

export interface ImpactPose extends ImpactPoint {
  yaw: number;
}

export interface MovingBody {
  /** Which traffic car this is, when the traffic lists its cars. */
  index?: number;
  /** Nobody drives it any more. */
  wrecked?: boolean;
  /** A patrol driver, never the player. */
  police?: boolean;
  /** Only local driving substeps can generate a driving offence. */
  localDriver?: boolean;
  from: ImpactPose;
  to: ImpactPose;
  length: number;
  width: number;
  height: number;
}

export const PERSON_RADIUS = 0.38;
export const PERSON_HEIGHT = 1.75;
/** Ground speed below which a car is treated as stationary, m/s. */
export const MIN_IMPACT_SPEED_MPS = 0.3;
/** Vertical settlement is not motion; a turn counts by the travel of the footprint corners. */
export function movesForImpact(
  from: ImpactPose,
  to: ImpactPose,
  { length, width }: Pick<MovingBody, 'length' | 'width'>,
  dt: number,
): boolean {
  if (!(dt > 0)) return false;
  const least = MIN_IMPACT_SPEED_MPS * dt;
  return (
    Math.hypot(to.x - from.x, to.z - from.z) >= least ||
    Math.abs(turn(from.yaw, to.yaw)) * (Math.hypot(length, width) / 2) >= least
  );
}

/** A gap this small counts as contact (m). */
const CONTACT = 0.005;
/** Bounds the advancement loop; only long grazing passes a few millimetres off get near it. */
const MAX_ADVANCES = 4096;

/** Shortest signed turn from `a` to `b`. */
function turn(a: number, b: number): number {
  return Math.atan2(Math.sin(b - a), Math.cos(b - a));
}

/** True when the segment (x0, z0)→(x1, z1) comes within `reach` of the origin. */
function segmentNear(x0: number, z0: number, x1: number, z1: number, reach: number): boolean {
  const dx = x1 - x0;
  const dz = z1 - z0;
  const l2 = dx * dx + dz * dz;
  const t = l2 > 0 ? Math.max(0, Math.min(1, -(x0 * dx + z0 * dz) / l2)) : 0;
  const x = x0 + dx * t;
  const z = z0 + dz * t;
  return x * x + z * z <= reach * reach;
}

/** Part of the step in which `dy` (linear from `dy0` to `dy1`) stays within [lo, hi]. */
const span = { start: 0, end: 1 };
function verticalSpan(dy0: number, dy1: number, lo: number, hi: number): boolean {
  span.start = 0;
  span.end = 1;
  const rate = dy1 - dy0;
  if (rate === 0) return dy0 >= lo && dy0 <= hi;
  const a = (lo - dy0) / rate;
  const b = (hi - dy0) / rate;
  span.start = Math.max(0, Math.min(a, b));
  span.end = Math.min(1, Math.max(a, b));
  return span.start <= span.end;
}

/** A falling pedestrian needs a strike from the car, not just overlapping
 * silhouettes. Trains and ordinary solid-body tests retain full contact. */
export function strikesPerson(
  body: MovingBody,
  from: ImpactPoint,
  to = from,
  height = PERSON_HEIGHT,
) {
  return hitsPerson(body, from, to, PERSON_RADIUS, height, true);
}

export function hitsPerson(
  body: MovingBody,
  from: ImpactPoint,
  to: ImpactPoint = from,
  radius = PERSON_RADIUS,
  height = PERSON_HEIGHT,
  strike = false,
): boolean {
  const a = body.from;
  const b = body.to;
  const x0 = from.x - a.x;
  const z0 = from.z - a.z;
  const x1 = to.x - b.x;
  const z1 = to.z - b.z;
  const hl = body.length / 2;
  const hw = body.width / 2;
  const corner = Math.hypot(hl, hw);
  // Broad phase: crowds are mostly far away.
  if (!segmentNear(x0, z0, x1, z1, corner + radius + CONTACT)) return false;
  if (!verticalSpan(a.y - from.y, b.y - to.y, -body.height, height)) return false;
  const spin = turn(a.yaw, b.yaw);
  /** Most the gap can close over the whole step. */
  const bound = Math.hypot(x1 - x0, z1 - z0) + Math.abs(spin) * corner;
  let t = span.start;
  for (let i = 0; i < MAX_ADVANCES; i++) {
    const yaw = a.yaw + spin * t;
    const sin = Math.sin(yaw);
    const cos = Math.cos(yaw);
    const x = x0 + (x1 - x0) * t;
    const z = z0 + (z1 - z0) * t;
    const along = Math.max(0, Math.abs(x * sin + z * cos) - hl);
    const across = Math.max(0, Math.abs(x * cos - z * sin) - hw);
    const gap = Math.hypot(along, across) - radius;
    if (gap <= CONTACT) {
      if (!strike) return true;
      // At first contact project the vehicle's own velocity (including yaw)
      // onto the outward normal. Walking into a receding rear corner is harmless.
      const u = x * sin + z * cos,
        v = x * cos - z * sin;
      const dx = b.x - a.x,
        dz = b.z - a.z;
      const forward = dx * sin + dz * cos - spin * v;
      const side = dx * cos - dz * sin + spin * u;
      const speed = Math.hypot(forward, side);
      if (speed < 1e-9) return false;
      const du = along * Math.sign(u),
        dv = across * Math.sign(v);
      if (along || across) return du * forward + dv * side > 0.55 * speed * (gap + radius);
      // Already touching inside the box: only the advancing face counts.
      return hl - Math.abs(u) < hw - Math.abs(v)
        ? Math.sign(u) * forward > 0.55 * speed
        : Math.sign(v) * side > 0.55 * speed;
    }
    if (bound === 0) return false;
    t += gap / bound;
    if (!(t <= span.end)) return false;
  }
  return false;
}

/** Largest separation of two rectangles over their four edge normals; never above the distance. */
export function rectangleGap(
  x: number,
  z: number,
  yawA: number,
  a: Pick<MovingBody, 'length' | 'width'>,
  yawB: number,
  b: Pick<MovingBody, 'length' | 'width'>,
): number {
  const sa = Math.sin(yawA);
  const ca = Math.cos(yawA);
  const sb = Math.sin(yawB);
  const cb = Math.cos(yawB);
  const cos = Math.abs(sa * sb + ca * cb);
  const sin = Math.abs(sa * cb - ca * sb);
  const al = a.length / 2;
  const aw = a.width / 2;
  const bl = b.length / 2;
  const bw = b.width / 2;
  return Math.max(
    Math.abs(x * sa + z * ca) - al - bl * cos - bw * sin,
    Math.abs(x * ca - z * sa) - aw - bl * sin - bw * cos,
    Math.abs(x * sb + z * cb) - bl - al * cos - aw * sin,
    Math.abs(x * cb - z * sb) - bw - al * sin - aw * cos,
  );
}

export function bodiesHit(a: MovingBody, b: MovingBody): boolean {
  const x0 = b.from.x - a.from.x;
  const z0 = b.from.z - a.from.z;
  const x1 = b.to.x - a.to.x;
  const z1 = b.to.z - a.to.z;
  const cornerA = Math.hypot(a.length, a.width) / 2;
  const cornerB = Math.hypot(b.length, b.width) / 2;
  if (!segmentNear(x0, z0, x1, z1, cornerA + cornerB + CONTACT)) return false;
  if (!verticalSpan(a.from.y - b.from.y, a.to.y - b.to.y, -a.height, b.height)) return false;
  const spinA = turn(a.from.yaw, a.to.yaw);
  const spinB = turn(b.from.yaw, b.to.yaw);
  const bound =
    Math.hypot(x1 - x0, z1 - z0) + Math.abs(spinA) * cornerA + Math.abs(spinB) * cornerB;
  let t = span.start;
  for (let i = 0; i < MAX_ADVANCES; i++) {
    const gap = rectangleGap(
      x0 + (x1 - x0) * t,
      z0 + (z1 - z0) * t,
      a.from.yaw + spinA * t,
      a,
      b.from.yaw + spinB * t,
      b,
    );
    if (gap <= CONTACT) return true;
    if (bound === 0) return false;
    t += gap / bound;
    if (!(t <= span.end)) return false;
  }
  return false;
}
