// A walker already on top can turn back towards the same lip used for a pull-up.
import type { WalkerHeights } from '../onfoot';
import { REACH_M, stays } from './climb-edges';
import { sides, slopes } from './climb-slopes';
import type { Actor, Contact } from './seats';

export function edgeSeats(roof: WalkerHeights, a: Actor, scale: number, r: number) {
  const seats: Contact[] = [];
  const inset = 0.16 * scale;
  const width = 0.5 * scale;
  const add = (x: number, z: number, nx: number, nz: number, holds?: () => boolean) => {
    const d = Math.hypot(x - a.x, z - a.z);
    if (
      d > REACH_M ||
      seats.some(
        s =>
          Math.hypot(s.x - x, s.z - z) < 0.06 &&
          nx * Math.sin(s.yaw) + nz * Math.cos(s.yaw) < -0.95,
      )
    )
      return;
    const y = roof.floorAt(x, z, a.y + 0.25);
    if (y === null || Math.abs(y - a.y) > 0.65) return;
    // Both hips need support, and the knees must clear the outside of the edge.
    for (const side of [-width / 2, width / 2]) {
      const sx = x + nz * side,
        sz = z - nx * side;
      const h = roof.floorAt(sx, sz, y + 0.2);
      if (h === null || Math.abs(h - y) > 0.2) return;
      const outside = roof.floorAt(sx + nx * 0.4 * scale, sz + nz * 0.4 * scale, y + 0.25);
      if (outside !== null && outside > y - 0.25 * scale) return;
    }
    const yaw = Math.atan2(-nx, -nz);
    seats.push({
      x,
      y,
      z,
      yaw,
      width,
      ...(holds && { holds }),
      source: null,
      stand: { x: a.x, z: a.z },
      feet: { x: x + nx * 0.45 * scale, z: z + nz * 0.45 * scale },
      score: d - 0.35 * Math.cos(yaw - a.yaw),
      support: { kind: 'deck', key: 'grip', x, y, z, yaw, width, depth: inset * 2 },
    });
  };
  const b = roof.mantleBox;
  if (b) {
    // A thin fence supports the hips on its centre line, not 16 cm behind it.
    const face = (nx: number, nz: number, depth: number, half: number) => {
      if (half < width / 2) return;
      const u = (a.x - b.cx) * nz - (a.z - b.cz) * nx;
      if (Math.abs(u) > half - width / 2) return;
      for (const sign of [-1, 1]) {
        const m = sign * Math.max(0, depth - inset);
        add(b.cx + nz * u + nx * m, b.cz - nx * u + nz * m, nx * sign, nz * sign);
      }
    };
    face(b.ux, b.uz, b.hu, b.hv);
    face(b.vx, b.vz, b.hv, b.hu);
  }
  const roofs = roof.roofs;
  if (roofs) {
    // Intent only. Look around as well as ahead: after climbing the edge is behind us.
    for (let i = 0; i < 8; i++) {
      const yaw = a.yaw + (i * Math.PI) / 4,
        dx = -Math.sin(yaw),
        dz = -Math.cos(yaw);
      const edges = sides(roofs, a, r, dx, dz, true);
      edges.push(...slopes(roofs, a, r, dx, dz, true, a.y + 0.5));
      for (const e of edges)
        add(
          e.x - e.nx * inset,
          e.z - e.nz * inset,
          e.nx,
          e.nz,
          e.body ? () => stays(roofs, e.body!) : undefined,
        );
    }
  }
  return seats.sort((u, v) => u.score - v.score);
}
