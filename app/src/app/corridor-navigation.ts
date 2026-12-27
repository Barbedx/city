import raw from './corridor-atlas.json';
import { DEFAULT_CITY_MAP_BOUNDS, type CityMapBounds, type CityPlace } from '../drive/city-places';

type Point = readonly [number, number];
export type CorridorName = 'poltava' | 'sumy';
type Atlas = {
  route: Point[];
  access?: Record<string, Point[]>;
  places: [number, string, number, number, number][];
  roads: [number, number[]][];
};
export const corridorAtlas = raw as unknown as Record<CorridorName, Atlas>;
export const inOkhtyrkaMap = (x: number, z: number) => {
  const { x0, z0, size } = DEFAULT_CITY_MAP_BOUNDS;
  return x >= x0 && x <= x0 + size && z >= z0 && z <= z0 + size;
};

export const CORRIDOR_BOUNDS: CityMapBounds = { x0: -36000, z0: -68000, size: 152000, px: 8192 };

export interface RoutePoint {
  x: number;
  z: number;
  yaw: number;
  metres: number;
  distance: number;
}
export class CorridorRoute {
  readonly length: number;
  readonly segments: {
    x: number;
    z: number;
    dx: number;
    dz: number;
    length: number;
    start: number;
  }[] = [];
  constructor(points: readonly Point[]) {
    let start = 0;
    for (let i = 1; i < points.length; i++) {
      const [x, z] = points[i - 1]!;
      const [bx, bz] = points[i]!;
      const dx = bx - x,
        dz = bz - z;
      const length = Math.hypot(dx, dz);
      if (!length) continue;
      this.segments.push({ x, z, dx, dz, length, start });
      start += length;
    }
    this.length = start;
  }

  at(metres: number): RoutePoint {
    const m = Math.max(0, Math.min(this.length, metres));
    const seg = this.segments.find(s => s.start + s.length >= m)!;
    const t = (m - seg.start) / seg.length;
    return {
      x: seg.x + seg.dx * t,
      z: seg.z + seg.dz * t,
      yaw: Math.atan2(-seg.dx, -seg.dz),
      metres: m,
      distance: 0,
    };
  }

  nearest(x: number, z: number): RoutePoint {
    let best = this.at(0);
    best.distance = Infinity;
    for (const seg of this.segments) {
      const t = Math.max(
        0,
        Math.min(1, ((x - seg.x) * seg.dx + (z - seg.z) * seg.dz) / seg.length ** 2),
      );
      const px = seg.x + seg.dx * t,
        pz = seg.z + seg.dz * t;
      const distance = Math.hypot(px - x, pz - z);
      if (distance < best.distance)
        best = {
          x: px,
          z: pz,
          yaw: Math.atan2(-seg.dx, -seg.dz),
          metres: seg.start + seg.length * t,
          distance,
        };
    }
    return best;
  }
}

export const corridorRoutes = {
  poltava: new CorridorRoute(corridorAtlas.poltava.route),
  sumy: new CorridorRoute(corridorAtlas.sumy.route),
};

const index = new Map<number, CityPlace & { radius: number; corridor: CorridorName }>();
for (const corridor of ['poltava', 'sumy'] as const) {
  for (const [id, name, x, z, radius] of corridorAtlas[corridor].places) {
    if (index.has(id)) continue;
    index.set(id, {
      id: `corridor-${id}`,
      name,
      x,
      z,
      radius,
      corridor,
      kind: 'village',
      category: 'settlement',
      subtitle: 'Населений пункт',
      distanceM: Math.hypot(x, z),
    });
  }
}
export const corridorPlaces = [...index.values()].sort((a, b) => a.distanceM - b.distanceM);

export function corridorSettlement(x: number, z: number): string | null {
  return (
    corridorPlaces
      .map(p => ({ p, distance: Math.hypot(p.x - x, p.z - z) }))
      .filter(({ p, distance }) => distance <= p.radius)
      .sort((a, b) => a.distance - b.distance)[0]?.p.name ?? null
  );
}

export function corridorLanding(place: CityPlace) {
  const target = corridorPlaces.find(p => p.id === place.id);
  if (!target) return null;
  const { corridor } = target;
  const branch = corridorAtlas[corridor].access?.[target.name];
  const position =
    branch && branch.length >= 2
      ? new CorridorRoute(branch).nearest(target.x, target.z)
      : corridorRoutes[corridor].nearest(target.x, target.z);
  return { ...position, corridor };
}

const roads = Object.values(corridorAtlas).flatMap(({ roads }) =>
  roads.map(([major, path]) => {
    const xs = path.filter((_, i) => i % 2 === 0);
    const zs = path.filter((_, i) => i % 2 === 1);
    return {
      major,
      path,
      minX: Math.min(...xs),
      maxX: Math.max(...xs),
      minZ: Math.min(...zs),
      maxZ: Math.max(...zs),
    };
  }),
);

export function paintCorridorRoads(
  ctx: CanvasRenderingContext2D,
  project: (x: number, z: number) => { sx: number; sy: number },
  area: { minX: number; maxX: number; minZ: number; maxZ: number },
  detailed: boolean,
): void {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const visible = roads.filter(
    r => r.minX <= area.maxX && r.maxX >= area.minX && r.minZ <= area.maxZ && r.maxZ >= area.minZ,
  );
  for (const major of detailed ? [0, 1] : [1]) {
    ctx.beginPath();
    for (const { path, major: kind } of visible) {
      if (kind !== major) continue;
      for (let i = 0; i < path.length; i += 2) {
        const { sx, sy } = project(path[i]!, path[i + 1]!);
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
    }
    ctx.lineWidth = major ? 2.4 : 1.4;
    ctx.strokeStyle = major ? '#dfc168' : '#a0ae9b';
    ctx.stroke();
  }
  for (const { route, access } of Object.values(corridorAtlas)) {
    for (const path of [route, ...Object.values(access ?? {})]) {
      ctx.beginPath();
      path.forEach(([x, z], i) => {
        const { sx, sy } = project(x, z);
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      });
      ctx.lineWidth = detailed ? 3.6 : 2.1;
      ctx.strokeStyle = '#ffdd83';
      ctx.stroke();
    }
  }
  ctx.restore();
}
