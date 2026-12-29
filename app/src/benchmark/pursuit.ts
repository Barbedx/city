import { view, type Ground } from './course';
import {
  flight,
  heroLane,
  heroMetres,
  heroPose,
  route,
  IMPACT_S,
  GATE_M,
  patrolPose,
  vanMetres,
  followLane,
} from './stunts';

export function pursuitShot(t: number, ground: Ground) {
  const m = heroMetres(t),
    lane = heroLane(t),
    hero = heroPose(t);
  const lift = (p: { x: number; z: number }, h: number) => ({ ...p, y: ground(p.x, p.z) + h });
  const at = (ahead: number, side: number, h: number) => lift(route(m + ahead, side), h);
  const lead = lift(hero, 0.9);
  // Start on the bumper. The reverse reveals the blue lights, then we drop
  // back along the column to see the crew through the windscreen.
  if (t < 2.7)
    return view(at(-4.5 - 1.75 * t, lane - 1.45 + t, 0.48 + 0.82 * t), at(t, lane, 0.88), 0.96);
  if (t < 4.4)
    return view(at(5.4, -2.9 + 1.3 * (t - 2.7), 1.83 - 0.54 * (t - 2.7)), at(-4, 1.2, 1.14), 0.72);
  if (t < 6.45) {
    const v = vanMetres(t),
      u = t - 4.4;
    return view(
      lift(route(v + 4.7, -1 + u * 1.67), 1.58),
      lift(route(v + 0.7, followLane(v)), 1.42),
      0.68,
    );
  }
  // The outside of the first bend, then pick up the tail as it steps out.
  if (t < 8.5) return view(lift(route(0, 6.6), 3.7 - (t - 6.45)), lead, 0.96);
  if (t < 10) return view(at(-6.5, -1.7 + 1.2 * (t - 8.5), 0.59), at(1, lane, 0.87), 0.98);
  if (t < 12.7) {
    const a = flight(t, 0),
      u = t - 10;
    return view(at(9 - 6 * u, -33, a.height + 7), at(-10, -10, 11), 1.02);
  }
  if (t < 13.85) return view(at(-5.9, lane, 2.18), at(6, 0, 0.91), 1.04);
  if (t < 15.62) {
    const u = t - 13.85;
    return view(lift(route(140, -6.4), 1.02 + u * 1.34), lead, 0.92);
  }
  if (t < 16.85) return view(at(-7.5, -0.35, 3.6), at(7, lane, 0.83), 1.09);
  if (t < 18.25) return view(at(4.7, 3.75, 0.52), at(-1, 0.36, 1.03), 1.09);
  if (t < 20.55)
    return view(at(-17 + 4 * (t - 18.25), 1, 38 - 6 * (t - 18.25)), at(-3, 0, 1), 1.01);
  if (t < 22.75) return view(at(-5.8, 3.15, 0.78), at(2, 0.46, 1.11), 1.08);
  // Compress the gap with a long lens, then carry the audience through it.
  if (t < 24.25) return view(at(-8.6, 1.7, 2.86), at(9, 1.4, 0.73), 0.66);
  if (t < 25.63) return view(at(6, 1.45, 0.47 + (t - 24.25) * 0.47), at(-1, 1.32, 1.02), 0.83);
  // Stay with the pursuing car, not the hero. Keep the impact in a single shot.
  if (t < 29) {
    const u = t - IMPACT_S,
      kick = u < 0 ? 0 : 0.34 * Math.exp(-6 * u);
    const eye = lift(
      route(GATE_M + 10 + u * 2.4, -3.8 + kick * Math.sin(u * 85)),
      3.7 + 0.94 * u + kick * Math.cos(u * 67),
    );
    return view(eye, lift(patrolPose(t, 0), 0.87), 0.74 + 0.15 * Math.max(0, u));
  }
  if (t < 31.3) return view(at(6.7, 3.65 - (t - 29) * 2.65, 0.82), at(-3, lane, 1.22), 0.78);
  const u = t - 31.3;
  return view(at(-7 - 17 * u, 1, 2.2 + 6.4 * u * u), at(1 - 5 * u, lane, 1 + u), 1.1);
}
