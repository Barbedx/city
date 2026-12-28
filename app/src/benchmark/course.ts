import { yawPitchFromForward } from '../camera/pose';
import { CENTRE, toWorld } from '../site/cathedral/plan';

// Wall-clock seconds of actual footage, excluding pre-roll between locations.
export const COURSE = [
  ['centre', 'Центр Охтирки', 6],
  ['walk', 'На тротуарі', 7],
  ['junction', 'Година пік', 7],
  ['speed', '100 км/год', 8],
  ['forest', 'Над лісом', 6],
  ['flight', 'Панорама міста', 7],
  ['rain', 'Нічна злива', 9],
  ['cathedral', 'Покровський собор', 7],
  ['chase', 'Перехоплення', 34],
] as const;
export type Chapter = (typeof COURSE)[number];
export type SceneId = Chapter[0];
export type Point = { x: number; y: number; z: number };
export type Ground = (x: number, z: number) => number;

// Surveyed centreline of the long straight through the city. Positive lane is on the right.
const ROAD = [
  [507.3, 237],
  [514, 139],
  [517.7, 61.8],
  [525.7, -154.3],
  [545.8, -597.7],
] as const;
export function track(m: number, lane: number) {
  const z = 210 - m;
  const i = ROAD.findIndex(p => p[1] <= z);
  const end = i < 1 ? (i === 0 ? 1 : ROAD.length - 1) : i;
  const [ax, az] = ROAD[end - 1]!;
  const [bx, bz] = ROAD[end]!;
  const slope = (bx - ax) / (az - bz);
  return { x: ax + (az - z) * slope + lane, z, yaw: -Math.atan(slope) };
}
export function view(eye: Point, aim: Point, fov = 0.84) {
  return { ...eye, ...yawPitchFromForward([aim.x - eye.x, aim.y - eye.y, aim.z - eye.z]), fov };
}
export function onRoad(ground: Ground, m: number, lane: number, height: number) {
  const at = track(m, lane);
  return { ...at, y: ground(at.x, at.z) + height };
}
export function cityShot(id: Exclude<SceneId, 'chase'>, t: number, ground: Ground) {
  const at = (x: number, z: number, h: number) => ({ x, z, y: ground(x, z) + h });
  switch (id) {
    case 'centre':
      return view(at(565 - 4 * t, 397 - 4 * t, 36 - 4 * t), at(536, 338, 3));
    case 'walk':
      return view(
        at(526 + 1.55 * t, 381 - 0.78 * t, 1.65 + 0.035 * Math.sin(10 * t)),
        at(551, 365, 1.6),
      );
    case 'junction':
      return view(
        at(562 + 23 * Math.sin(t * 0.24), 384 + 21 * Math.cos(t * 0.24), 25 - t * 1.55),
        at(535, 337, 1),
        1.04,
      );
    case 'speed':
    case 'rain': {
      const m = (id === 'speed' ? 0 : 230) + (t * 100) / 3.6;
      return view(onRoad(ground, m - 7, 1.4, 2.45), onRoad(ground, m + 7, 1.5, 0.95), 1.02);
    }
    case 'forest':
      return view(at(-1480 + 21 * t, 4150, 27 - 1.2 * t), at(-1430 + 21 * t, 4138, 7), 1);
    case 'flight':
      return view(at(180 + t * 36, 780 + t * 25, 130 - 6 * t), at(300, 1260, 12), 1.04);
    case 'cathedral': {
      const floor = ground(CENTRE.x, CENTRE.z);
      return view(
        { ...toWorld(-7 + 1.65 * t, 0.36 * Math.cos(0.67 * t)), y: floor + 2.4 - 0.11 * t },
        { ...toWorld(9, 0), y: floor + 1.53 + 2 * Math.exp(-1.2 * t) },
      );
    }
  }
}
