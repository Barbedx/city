import { onRoad, track, view, type Ground } from './course';

// Distance along the road is the shared clock of the stunt drivers and the camera.
const CRUISE_MPS = 22;
export const heroMetres = (t: number) => CRUISE_MPS * t;
export const heroLane = (t: number) => 1.63 + 0.23 * Math.sin(1.3 * t);
export const patrolMetres = (t: number, i: number) =>
  heroMetres(t) - 10 - 15 * i + 1.6 * Math.sin(1.43 * t + i);
export const patrolLane = (t: number, i: number) => 1.48 + 0.29 * Math.sin(1.05 * t + i);
export const passAtS = [12, 16, 22, 25] as const;
export function armourMetres(t: number, i: number) {
  const speed = i < 2 ? 11 : 7;
  return heroMetres(t) + (passAtS[i]! - t) * (CRUISE_MPS - speed);
}
export function flight(t: number, i: number) {
  const phase = t * 0.36 + i * Math.PI;
  return {
    m: heroMetres(t) + 11 * Math.sin(phase) - 8 - i * 13,
    lane: (i ? 1 : -1) * (15 + 3 * Math.sin(0.53 * t)),
    height: 17 + 7 * i + 3 * Math.cos(phase),
    bank: 0.18 * Math.sin(phase),
  };
}
export function pursuitShot(t: number, ground: Ground) {
  const m = heroMetres(t);
  const lane = heroLane(t);
  const base = track(m, lane),
    y = ground(base.x, base.z);
  const at = (ahead: number, side: number, h: number) => onRoad(ground, m + ahead, side, h);
  const sky = (ahead: number, side: number, h: number) => ({ ...track(m + ahead, side), y: y + h });
  // Tracking rig descends into the wake; reverse cut reveals the first pair of pursuers.
  if (t < 3.8) return view(at(-14 + 2 * t, 0.6 * t, 8 - 1.54 * t), at(3, lane, 1), 0.83);
  if (t < 5.3) {
    const u = t - 3.8;
    return view(at(5 + u, 3.1 - u * 2, 0.78 + 0.23 * u), at(-8, 0, 1.3), 0.69);
  }
  if (t < 7.3) {
    const u = t - 5.3,
      patrol = patrolMetres(t, 0) - m;
    return view(
      at(patrol + 5 - 3.8 * u, -2.25, 0.56 + 0.61 * u),
      at(patrol, patrolLane(t, 0), 1.05),
      0.96,
    );
  }
  // Moving alongside the inspection van, then rack the composition up to the helicopter.
  if (t < 10) {
    const u = t - 7.3;
    return view(at(-20 + 2.6 * u, -2.8, 1.25), at(-17, 1.45, 1.36), 0.95);
  }
  if (t < 13.4) {
    const u = t - 10;
    return view(at(-8 + u * 2, 3.9, 2.45), at((12 - t) * 7, -0.65, 1.48), 1.19);
  }
  if (t < 17.8) {
    const a = flight(t, 0),
      u = t - 13.4;
    return view(
      sky(a.m - m + 15 - u * 2.6, a.lane - 17, a.height + 8 + 0.7 * u),
      sky(a.m - m + 2, a.lane * 0.57, a.height * 0.77),
      1.06,
    );
  }
  if (t < 20.7) return view(sky(-19 + 6 * (t - 17.8), 1, 47 - 4 * (t - 17.8)), at(-8, 0, 1), 1.07);
  // Low pass beside the tracks. The second tank crosses a locked-off roadside camera.
  if (t < 23.6) {
    const u = t - 20.7;
    return view(at(6 - u * 2.5, 3.8, 0.62 + 0.14 * u), at((22 - t) * 5, -0.8, 1.38), 1.24);
  }
  if (t < 26.5) {
    const u = t - 25;
    return view(
      onRoad(ground, heroMetres(25) + 4, 4.1, 1.06),
      at(0, lane * 0.35, 1.15),
      0.91 + 0.15 * Math.cos(2 * u),
    );
  }
  if (t < 30) {
    const u = t - 26.5;
    return view(at(8 - u, 1 - u, 1.18), at(-4, 1, 1.1 + u * 0.62), 0.86);
  }
  const u = t - 30;
  return view(sky(-8 - 12 * u, 0, 3 + 3.6 * u * u), at(-3 * u, lane, 1 + 2 * u), 1.06);
}
