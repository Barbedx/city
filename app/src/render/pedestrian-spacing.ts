// Predict encounters along the pavement. Decisions run at 5 Hz; offsets ease every frame.
import type { SimPed } from './pedestrian-sim';

const CELL_M = 5;
const PERIOD_S = 0.2;
const PASS_M = 0.43;
const LOOK_S = 1.6;
const ACTIVE_M = 55;
const bucket = (x: number, z: number) => (Math.imul(x, 73856093) ^ Math.imul(z, 19349663)) & 255;
const ordinary = (p: SimPed) =>
  !p.guest && !p.officer && !p.deed && !p.knock && !p.crossing && !p.movement && !p.hurryS;

export function pavementSpacing() {
  const cells = new Int32Array(256);
  const nearby: SimPed[] = [];
  const next: number[] = [];
  let due = 0;
  return (people: Map<number, SimPed>, dt: number, x: number, z: number) => {
    due -= dt;
    if (dt <= 0 || due > 0) return;
    due += PERIOD_S;
    cells.fill(-1);
    nearby.length = 0;
    for (const p of people.values()) {
      p.mood.passM = 0;
      if (!ordinary(p) || Math.abs(x - p.x) > ACTIVE_M || Math.abs(z - p.z) > ACTIVE_M) continue;
      const key = bucket(Math.floor(p.x / CELL_M), Math.floor(p.z / CELL_M));
      next[nearby.length] = cells[key]!;
      cells[key] = nearby.length;
      nearby.push(p);
    }
    for (const p of nearby) {
      if (p.mood.waitS > 0 || p.mood.company === 'walk') continue;
      const ux = p.laneX * p.dir,
        uz = p.laneZ * p.dir;
      const ix = Math.floor(p.x / CELL_M),
        iz = Math.floor(p.z / CELL_M);
      let closest = CELL_M;
      for (let i = ix - 1; i <= ix + 1; i++)
        for (let j = iz - 1; j <= iz + 1; j++) {
          for (let k = cells[bucket(i, j)]!; k >= 0; k = next[k]!) {
            const q = nearby[k]!;
            if (q === p || Math.abs(p.y - q.y) > 1) continue;
            const dx = q.x - p.x,
              dz = q.z - p.z;
            const ahead = dx * ux + dz * uz;
            if (ahead <= 0 || ahead >= closest) continue;
            const side = -uz * dx + ux * dz + p.mood.shiftM * p.dir;
            if (Math.abs(side) > 0.8) continue;
            const other = q.walking ? q.speed * q.dir * (q.laneX * ux + q.laneZ * uz) : 0;
            if (other >= p.speed || ahead > (p.speed - other) * LOOK_S + 0.7) continue;
            closest = ahead;
            // Keep right in a head-on encounter. Give stationary people a full berth.
            p.mood.passM =
              p.dir * (Math.abs(side) < 0.15 || side < 0 ? 1 : -1) * (other < 0 ? PASS_M : 0.78);
          }
        }
    }
  };
}
