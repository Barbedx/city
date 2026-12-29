// Distance along the route is the shared clock. Integrating the speed keys keeps cuts,
// gear changes and the speed ramp independent of the display's refresh rate.
const SPEED = [
  [0, 24],
  [5, 28],
  [7, 12],
  [8, 12],
  [10, 26.75],
  [12, 26.75],
  [14, 10],
  [15, 10],
  [17, 26],
  [20, 31],
  [23.6, 32],
  [24.6, 5],
  [26.3, 5],
  [27, 29],
  [34, 33],
] as const;
export function heroMetres(t: number) {
  let m = -176;
  for (let i = 1; i < SPEED.length; i++) {
    const [a, v] = SPEED[i - 1]!,
      [b, w] = SPEED[i]!;
    const dt = Math.min(t, b) - a;
    m += dt * (v + (0.5 * (w - v) * dt) / (b - a));
    if (t <= b) break;
  }
  return m;
}
export function smooth(x: number, a: number, b: number) {
  const u = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return u * u * (3 - 2 * u);
}
const pulse = (x: number, centre: number, width: number) =>
  1 - smooth(Math.abs(x - centre), 0, width);

// Surveyed intersections from drive.json, rounded by quadratic fillets. m=0 is
// the left turn onto the cross street, m=140 the right turn onto the arterial.
const ROAD = [
  [-226, 786.8, 235.9, 0],
  [-106, 719.4, 133.1, 15],
  [0, 657.1, 47.5, 13],
  [18.7, 638.4, 47.7, 5],
  [140, 517.7, 61.8, 10],
  [356, 525.7, -154.3, 12],
  [800, 545.8, -597.7, 0],
] as const;
export function route(m: number, lane: number) {
  let i = 1;
  while (i < ROAD.length - 1 && m > ROAD[i]![0] + ROAD[i]![3]) i++;
  const [a, ax, az] = ROAD[i - 1]!,
    [b, bx, bz, r] = ROAD[i]!;
  let dx = (bx - ax) / (b - a),
    dz = (bz - az) / (b - a);
  let x = bx + (m - b) * dx,
    z = bz + (m - b) * dz;
  if (r && m > b - r) {
    const [c, cx, cz] = ROAD[i + 1]!;
    const u = (m - b + r) / (2 * r),
      k = (cx - bx) / (c - b) - dx,
      l = (cz - bz) / (c - b) - dz;
    x += r * u * u * k;
    z += r * u * u * l;
    dx += u * k;
    dz += u * l;
  }
  const yaw = Math.atan2(-dx, -dz);
  return { x: x + lane * Math.cos(yaw), z: z - lane * Math.sin(yaw), yaw };
}
export const IMPACT_S = 26.4;
export const GATE_M = heroMetres(25);
export const passAtS = [17.4, 19.4, 22.1, 25] as const;
// Slow the oncoming vehicles with the same clock as the hero through the gap.
export function armourMetres(t: number, i: number) {
  const pass = heroMetres(passAtS[i]!);
  return pass + (pass - heroMetres(t)) * (i < 2 ? 0.38 : 0.24);
}
export const patrolMetres = (t: number, i: number) =>
  i
    ? heroMetres(t) - 34
    : t < IMPACT_S
      ? GATE_M - 2 + heroMetres(t) - heroMetres(IMPACT_S)
      : GATE_M - 2 + 11 * (1 - (1 - Math.min(1, (t - IMPACT_S) / 1.65)) ** 2);
export const vanMetres = (t: number) => heroMetres(t) - 22;
export function heroLane(t: number) {
  const m = heroMetres(t);
  return (
    1.38 +
    0.17 * Math.sin(m / 17) -
    1.63 * pulse(m, 140, 24) -
    2.48 * pulse(m, 77, 30) +
    1.16 * pulse(m, GATE_M - 17, 14) +
    0.13 * pulse(m, GATE_M, 6) -
    2.8 * pulse(m, GATE_M + 60, 42)
  );
}
export function drift(t: number) {
  const m = heroMetres(t);
  return 0.46 * pulse(m, 1, 16) - 0.62 * pulse(m, 141, 15) + 0.16 * pulse(m, 153, 9);
}
export function heroPose(t: number) {
  const p = route(heroMetres(t), heroLane(t));
  const before = route(heroMetres(t - 0.02), heroLane(t - 0.02));
  const after = route(heroMetres(t + 0.02), heroLane(t + 0.02));
  const slip = drift(t);
  p.yaw = Math.atan2(before.x - after.x, before.z - after.z) + slip;
  return {
    ...p,
    steer: -0.72 * slip + 0.21 * pulse(heroMetres(t), -11, 8) - 0.25 * pulse(heroMetres(t), 130, 7),
  };
}
export function followLane(m: number) {
  return (
    1.34 -
    1.46 * pulse(m, 140, 22) -
    1.33 * smooth(m, GATE_M + 1, GATE_M + 11) * (1 - smooth(m, GATE_M + 12, GATE_M + 32))
  );
}
export function followPose(m: number) {
  const p = route(m, followLane(m));
  const a = route(m - 0.15, followLane(m - 0.15)),
    b = route(m + 0.15, followLane(m + 0.15));
  p.yaw = Math.atan2(a.x - b.x, a.z - b.z);
  return p;
}
export function patrolPose(t: number, i: number) {
  const m = patrolMetres(t, i);
  if (i) return followPose(m);
  const lane =
    1.32 -
    1.6 * pulse(m, 140, 25) +
    1.12 * smooth(m, GATE_M - 36, GATE_M - 6) +
    1.14 * smooth(t, IMPACT_S, IMPACT_S + 0.84);
  const p = route(m, lane);
  p.yaw -= 3.55 * (1 - (1 - smooth(t, IMPACT_S, IMPACT_S + 1.72)) ** 2);
  return p;
}
export function flight(t: number, i: number) {
  const phase = t * 0.36 + i * Math.PI;
  // Fly a wider chord across the turns instead of snapping sideways with the cars.
  const m = heroMetres(t) + 11 * Math.sin(phase) - 8 - i * 13;
  const a = route(m - 35, 0),
    b = route(m + 35, 0),
    p = route(m, 0);
  const yaw = Math.atan2(a.x - b.x, a.z - b.z),
    side = i ? 20 : -17;
  return {
    x: p.x + side * Math.cos(yaw),
    z: p.z - side * Math.sin(yaw),
    yaw,
    height: 18 + 8 * i + 3 * Math.cos(phase),
    bank: 0.18 * Math.sin(phase),
  };
}
