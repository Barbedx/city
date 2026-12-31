import {
  clear,
  distance,
  findSeat,
  floorAt,
  occupied,
  release,
  stillHere,
  type Actor,
  type Ground,
} from './seats';

/** The renderer needs only the weight and the seat above the virtual floor. */
export interface Sitting {
  share: number;
  height: number;
  dangling: boolean;
}
export interface Body extends Actor {
  sitting?: Sitting | null;
  mantle?: import('./mantle').MantlePose | null;
  tuck?: number;
  climb?: import('./climb-over').Climbing | null;
}
export interface Plan {
  kind: 'sit' | 'jump' | 'mantle' | 'climb';
  readonly facing?: number;
  step(dt: number): boolean;
  cancel(immediate?: boolean): void;
}
const WALK_MPS = 1.55,
  TURN_S = 0.32,
  LOWER_S = 0.55,
  CHECK_S = 0.18;

export function sit(w: Ground, a: Body, scale: number, r: number): Plan | null {
  const choice = findSeat(w, a, scale, r);
  if (!choice) return null;
  const { seat: c, route } = choice;
  const deck = c.support.kind === 'deck';
  const stand = c.stand;
  const floor = floorAt(w, stand, a.y);
  let turning = 0,
    t = 0,
    rising = false,
    done = false,
    check = CHECK_S;
  const finish = () => {
    release(w, c);
    a.sitting = null;
    done = true;
    return false;
  };
  const cancel = (immediate = false) => {
    if (done) return;
    if (immediate || t === 0) finish();
    else rising = true;
  };
  return {
    kind: 'sit',
    facing: c.yaw,
    cancel,
    step(dt) {
      if (done) return false;
      check += dt;
      if (check >= CHECK_S) {
        check = 0;
        if (!stillHere(w, c)) return finish();
      }
      if (t === 1 && !rising) return true;
      const next = route[0];
      if (next) {
        const d = distance(a, next),
          f = d > 0 ? Math.min(1, (WALK_MPS * dt) / d) : 1;
        const p = { x: a.x + (next.x - a.x) * f, z: a.z + (next.z - a.z) * f };
        const y = floorAt(w, p, a.y);
        if (Math.abs(y - a.y) > 0.18 || !clear(w, p, y, r)) return finish();
        if (d > 0.01) a.yaw = Math.atan2(a.x - next.x, a.z - next.z);
        Object.assign(a, p, { y });
        if (f === 1) route.shift();
        return true;
      }
      if (turning < TURN_S) {
        const delta = c.yaw - a.yaw;
        a.yaw +=
          Math.atan2(Math.sin(delta), Math.cos(delta)) * Math.min(1, dt / (TURN_S - turning));
        turning += dt;
        return true;
      }
      if (
        t === 0 &&
        (!stillHere(w, c) || !clear(w, c, c.y, r, c.source) || !clear(w, c.feet, c.y, r, c.source))
      )
        return finish();
      if (rising && t === 1 && !clear(w, stand, floor, r)) {
        const dx = Math.cos(c.yaw) * 0.55,
          dz = -Math.sin(c.yaw) * 0.55;
        const side = [1, -1]
          .map(i => ({ x: stand.x + i * dx, z: stand.z + i * dz }))
          .find(
            p =>
              Math.abs(floorAt(w, p, floor) - floor) < 0.1 &&
              !w.wet(p.x, p.z) &&
              clear(w, p, floor, r) &&
              !occupied(w.city, c, p),
          );
        if (!side) return true;
        Object.assign(stand, side);
      }
      t = Math.min(1, Math.max(0, t + (rising ? -dt : dt) / LOWER_S));
      const share = t * t * (3 - 2 * t);
      // From above, move to the lip before lowering the feet over it.
      const travel = deck ? 1 - (1 - share) ** 2 : share;
      const overhang = c.support.overhang ?? 0;
      a.x = stand.x + (c.x - Math.sin(c.yaw) * overhang - stand.x) * travel;
      a.z = stand.z + (c.z - Math.cos(c.yaw) * overhang - stand.z) * travel;
      a.y = deck ? floor + (c.y - floor) * travel : floor;
      a.yaw = c.yaw;
      if (t === 0) return finish();
      a.sitting = {
        share,
        height: c.y - a.y + (c.support.rim ?? 0),
        dangling: deck || c.y - floor > 0.53 * scale,
      };
      return true;
    },
  };
}
