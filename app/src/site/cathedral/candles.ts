import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { PlayerState } from '../../game/state';
import { COUNTER, HOLDERS, toLocal, toWorld, walkable, yawOf, type Point } from './plan';
import type { CathedralWalker } from './walker';
import { clipCamera } from './view';

export const CANDLE_UAH = 10;
const REACH_M = 1.35;
const TRAY_M = 1.18;
const IGNITE_S = 2.32;
export const WICK_M = 0.328;
const GRASP_M = 0.095;
const STEM_M = WICK_M - GRASP_M;
const UP = new Vector3(0, 1, 0);
// Both the model and the offering animation use this ring of burning candles.
export const LIGHTING_RING = Array.from({ length: 12 }, (_, i) => ({
  u: 0.18 * Math.cos((i * Math.PI) / 6),
  v: 0.18 * Math.sin((i * Math.PI) / 6),
  top: 1.408 + 0.027 * Math.cos(i * 5),
}));
const RELEASE_S = 3.45;
const END_S = 6;
const KEY = 'bell.cathedral.candle';
const smooth = (x: number) => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};
export interface CandleHost {
  pay(price: number): boolean;
  say(text: string): void;
  pose(time: number | null): void;
  hand(out: Vector3, rotation: Quaternion): Vector3 | null;
  view(shot: { eye: Vector3; aim: Vector3 } | null): void;
  look(yaw: number): void;
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null;
}

/** The walker ends up close enough to reach the near rim, on the side they came from. */
function approach(from: Point, placed: ReadonlyMap<number, Point>) {
  let index = -1,
    distance = REACH_M;
  HOLDERS.forEach((s, i) => {
    const gap = Math.hypot(s.u - from.u, s.v - from.v);
    if (!placed.has(i) && gap < distance) {
      distance = gap;
      index = i;
    }
  });
  const stand = HOLDERS[index];
  if (!stand) return null;
  const d = Math.hypot(stand.u - from.u, stand.v - from.v);
  if (d < 0.5) return null;
  const du = (stand.u - from.u) / d,
    dv = (stand.v - from.v) / d;
  const reach = Math.min(d, stand.r + 0.34);
  const at = (forward: number, right = 0) => ({
    u: stand.u + du * forward - dv * right,
    v: stand.v + dv * forward + du * right,
  });
  for (let m = reach; m < d; m += 0.05) {
    const p = at(-m);
    if (!walkable(p.u, p.v, 0.3)) return null;
  }
  const socket = at(-0.222, 0.088);
  const desired = at(-0.16, 0.09);
  const gap = (p: Point) => Math.hypot(stand.u + p.u - desired.u, stand.v + p.v - desired.v);
  const flame = LIGHTING_RING.reduce((a, b) => (gap(b) < gap(a) ? b : a));
  const source = new Vector3(stand.u + flame.u, flame.top + 0.028, stand.v + flame.v);
  return { index, d, reach, at, socket, source, yaw: yawOf(du, dv) };
}

export function createCandles(host: CandleHost) {
  let carrying = false;
  try {
    carrying = host.storage?.getItem(KEY) === '1';
  } catch {
    /* Session only. */
  }
  function carry(on: boolean) {
    carrying = on;
    try {
      if (on) host.storage?.setItem(KEY, '1');
      else host.storage?.removeItem(KEY);
    } catch {
      /* Session only. */
    }
  }
  const placed = new Map<number, Point>();
  let shot: NonNullable<ReturnType<typeof approach>> | null = null;
  let time = 0;
  const wrist = new Vector3(),
    rotation = new Quaternion();
  const nearCounter = ({ u, v }: Point) =>
    Math.hypot(u - Math.max(COUNTER.u0, Math.min(u, COUNTER.u1)), v - COUNTER.v0) < REACH_M;
  function finish() {
    if (!shot) return;
    host.pose(null);
    host.view(null);
    host.look(shot.yaw);
    shot = null;
  }
  function target(state: PlayerState) {
    if (shot) return null;
    const here = toLocal(state.x, state.z);
    if (!carrying && nearCounter(here)) return 'buy';
    if (!carrying) return null;
    return approach(here, placed);
  }
  return {
    finish,
    canAct: (state: PlayerState) => !!target(state),
    hint(state: PlayerState) {
      if (shot) return null;
      const dest = target(state);
      if (dest === 'buy') return `Свічкова лавка · G — купити свічку за ${CANDLE_UAH} ₴`;
      if (dest) return 'G — запалити й поставити свічку';
      const { u, v } = toLocal(state.x, state.z);
      const spots = carrying
        ? HOLDERS.filter((_, i) => !placed.has(i))
        : [{ u: COUNTER.u0 + 0.9, v: COUNTER.v0 }];
      if (!spots.length) return null;
      const nearest = spots.reduce((a, b) =>
        Math.hypot(a.u - u, a.v - v) < Math.hypot(b.u - u, b.v - v) ? a : b,
      );
      const angle = yawOf(nearest.u - u, nearest.v - v) - state.yaw;
      const arrow = '↑↖←↙↓↘→↗'[((Math.round((angle * 4) / Math.PI) % 8) + 8) % 8];
      return `${carrying ? 'До вільного свічника' : 'Свічкова лавка'} ${arrow} ${Math.ceil(Math.hypot(nearest.u - u, nearest.v - v))} м`;
    },
    action(state: PlayerState) {
      const dest = target(state);
      if (!dest) return;
      if (dest === 'buy') {
        if (placed.size === HOLDERS.length)
          return host.say('Ви вже поставили свічки на всіх свічниках');
        if (!host.pay(CANDLE_UAH)) return host.say('Не вистачає грошей на свічку');
        carry(true);
        host.say('Свічка у вас. Підійдіть до свічника');
        return;
      }
      shot = dest;
      time = 0;
      host.look(shot.yaw);
    },
    step(walker: CathedralWalker, dt: number) {
      if (!shot) return false;
      time += dt;
      const { at, d, reach, yaw, index, socket } = shot;
      const foot = at(-d + (d - reach) * smooth(time / 0.8));
      walker.place(foot.u, foot.v, yaw);
      host.pose(time);
      const floor = walker.get().y;
      const point = (forward: number, right: number, y: number) => {
        const p = at(forward, right),
          w = toWorld(p.u, p.v);
        return new Vector3(w.x, floor + y, w.z);
      };
      // Push in from over the shoulder, arc around the right hand, pull back for the bow.
      const close = smooth(time / 2.7) - smooth((time - 3.55) / 2.35);
      const aim = point(-0.42, 0.04, 1.15 + 0.18 * close);
      const eye = point(
        -1.72 + 1.65 * close + (0.32 * time) / END_S,
        1.55 - 0.69 * close,
        1.84 - 0.28 * close,
      );
      host.view({ aim, eye: clipCamera(aim, eye) });
      if (time >= RELEASE_S && carrying) {
        placed.set(index, socket);
        carry(false);
      }
      if (time >= END_S) finish();
      return true;
    },
    // Called after pose evaluation. The candle follows the actual wrist, then settles in its socket.
    display(index: number, floor: number) {
      const still = placed.get(index);
      if (still) return { ...still, y: TRAY_M, lit: true, axis: UP };
      if (!shot || shot.index !== index || time < 0.78) return null;
      const palm = host.hand(wrist, rotation);
      if (!palm) return null;
      const { u, v } = toLocal(palm.x, palm.z);
      const mix = smooth((time - 2.85) / (RELEASE_S - 2.85));
      const lean = smooth((time - 1.51) / 0.72) * (1 - smooth((time - 2.43) / 0.45));
      const palmCentre = new Vector3(u, palm.y - floor - 0.055, v);
      // Tip the wax about the grasp, not its base. Close the last few centimetres of IK error
      // at contact (shorter avatars have a shorter reach), then straighten it before release.
      const axis = Vector3.Lerp(UP, shot.source.subtract(palmCentre).normalize(), lean).normalize();
      const grip = Vector3.Lerp(palmCentre, shot.source.subtract(axis.scale(STEM_M)), lean);
      const base = grip.subtract(axis.scale(GRASP_M));
      return {
        u: base.x + (shot.socket.u - base.x) * mix,
        v: base.z + (shot.socket.v - base.z) * mix,
        y: base.y + (TRAY_M - base.y) * mix,
        axis,
        lit: time >= IGNITE_S,
      };
    },
  };
}
export type Candles = ReturnType<typeof createCandles>;
