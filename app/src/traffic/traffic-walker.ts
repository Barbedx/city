// Pure "is the walker in my way?" look-ahead for traffic: along the car's own ribbon, so bends,
// turns at junctions and U-turns are seen as they will be driven. No Babylon imports.
import { strikesPerson, type ImpactPoint, type MovingBody } from '../drive/impact-geometry';
import { LANE_OFFSET_M } from './traffic-graph';
import { RIBBON_STEP_M, type Ribbon } from './traffic-ribbon';

/** Comfortable braking for a person: 14 m/s stops in ~33 m. */
export const WALKER_BRAKE_MPS2 = 3;
/** The nose rests this far before the walker's centre, m. */
export const WALKER_STOP_GAP_M = 1.5;
const WALKER_RADIUS_M = 0.38;
/** Extra side room on the kerb side; small, so pavement walkers do not stop cars. */
const KERB_MARGIN_M = 0.15;
/** Towards the centre line the whole half lane counts, so someone on the line is respected. */
const CENTRE_REACH_M = LANE_OFFSET_M + 0.1;
/** A road height further than this from the walker's soles is another level (bridge), m. */
const SAME_LEVEL_M = 1.5;
/** A resting car stays put for a walker this far beyond its nose, m. */
const HOLD_AHEAD_M = WALKER_STOP_GAP_M + 0.5;
/** Halvings of one step when looking for the first contact: under 1 cm at any frame rate. */
const CONTACT_HALVINGS = 8;
/** A way within about 45° of the street passes its gates. */
const ACROSS_COS = 0.7;

export interface BumperCar {
  x: number;
  y: number;
  z: number;
  yaw: number;
  length: number;
  width: number;
}

/** Metres the car may still travel before resting in front of the walker (Infinity: clear). */
export function walkerRoom(
  ribbon: Ribbon,
  travel: number,
  car: BumperCar,
  walker: ImpactPoint,
): number {
  const half = car.length / 2;
  const reach = (ribbon.end - 1) * RIBBON_STEP_M - travel;
  const nearX = walker.x - car.x;
  const nearZ = walker.z - car.z;
  if (nearX * nearX + nearZ * nearZ > reach * reach) return Number.POSITIVE_INFINITY;
  const kerbReach = car.width / 2 + WALKER_RADIUS_M + KERB_MARGIN_M;
  for (let k = Math.max(Math.floor(travel / RIBBON_STEP_M), ribbon.first); k < ribbon.end; k++) {
    const dx = walker.x - ribbon.x(k);
    const dz = walker.z - ribbon.z(k);
    const hx = ribbon.hx(k);
    const hz = ribbon.hz(k);
    const along = dx * hx + dz * hz;
    const side = dz * hx - dx * hz; // positive towards the kerb
    const distance = k * RIBBON_STEP_M - travel + along;
    // A walker the nose already passed (beside, behind, inside) never holds the car.
    if (
      Math.abs(along) <= RIBBON_STEP_M &&
      distance > half &&
      side <= kerbReach &&
      side >= -CENTRE_REACH_M &&
      Math.abs(walker.y - ribbon.y(k)) <= SAME_LEVEL_M
    ) {
      return Math.max(0, distance - half - WALKER_STOP_GAP_M);
    }
  }
  return Number.POSITIVE_INFINITY;
}

/**
 * Distance along the lane to the finite line across the road. On a skewed
 * approach the nearer bumper corner reaches it before the centre. Signals
 * only face one way; pedestrians can cross in either direction.
 */
export function ribbonDistance(
  ribbon: Ribbon,
  travel: number,
  at: { x: number; z: number; hx: number; hz: number; half: number },
  oneWay: boolean,
  halfWidth = 0,
  halfLength = 0,
  shift = 0,
): number {
  const first = Math.max(Math.floor(travel / RIBBON_STEP_M) - 1, ribbon.first);
  let before = 0,
    beforeSide = 0,
    beforeWay = 0;
  for (let k = first; k < ribbon.end; k++) {
    // Follow the bumper, not the centre: a tight turn can carry just
    // the front of a long vehicle through the line.
    const hx = ribbon.hx(k),
      hz = ribbon.hz(k);
    const dx = at.x - (ribbon.x(k) + halfLength * hx - shift * hz);
    const dz = at.z - (ribbon.z(k) + halfLength * hz + shift * hx);
    const way = hx * at.hx + hz * at.hz;
    const corner = halfWidth * Math.abs(hx * at.hz - hz * at.hx);
    const gap = dx * at.hx + dz * at.hz - (way >= 0 ? corner : -corner);
    const side = dz * at.hx - dx * at.hz;
    if (k > first && gap * before <= 0 && gap !== before) {
      const positive = before > gap;
      const faces = positive ? Math.max(beforeWay, way) : -Math.min(beforeWay, way);
      if ((positive || !oneWay) && faces >= ACROSS_COS) {
        const t = before / (before - gap);
        const across = beforeSide + t * (side - beforeSide);
        const ahead = (k - 1 + t) * RIBBON_STEP_M - travel;
        if (ahead >= -RIBBON_STEP_M && Math.abs(across) <= at.half + halfWidth) return ahead;
      }
    }
    before = gap;
    beforeSide = side;
    beforeWay = way;
  }
  return Infinity;
}

/** True while the walker is under the car or just in front of its bumper. */
export function inBumperZone(car: BumperCar, walker: ImpactPoint): boolean {
  const dx = walker.x - car.x;
  const dz = walker.z - car.z;
  // Nose points at −z locally, as in the drive yaw.
  const fx = -Math.sin(car.yaw);
  const fz = -Math.cos(car.yaw);
  const along = dx * fx + dz * fz;
  const side = dz * fx - dx * fz;
  return (
    along >= -car.length / 2 - WALKER_RADIUS_M &&
    along <= car.length / 2 + HOLD_AHEAD_M &&
    Math.abs(side) <= car.width / 2 + WALKER_RADIUS_M + KERB_MARGIN_M &&
    Math.abs(walker.y - car.y) <= SAME_LEVEL_M
  );
}

/**
 * Smallest share of a step at which the sweep touches the walker, or null if it never does.
 * `poseAt` writes the end of the partial step into `body.to`.
 */
export function contactShare(
  body: MovingBody,
  walker: ImpactPoint,
  poseAt: (share: number) => void,
): number | null {
  if (!strikesPerson(body, walker)) return null;
  let low = 0;
  let high = 1;
  for (let i = 0; i < CONTACT_HALVINGS; i++) {
    const middle = (low + high) / 2;
    poseAt(middle);
    if (strikesPerson(body, walker)) high = middle;
    else low = middle;
  }
  return high;
}
