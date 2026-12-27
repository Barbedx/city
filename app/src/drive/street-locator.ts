// Nearest named street lookup over drive.json's street polylines, shared by replays and the
// place name. Grid buckets keep the query local without a vector road index.

export interface StreetLocator {
  nearest(x: number, z: number): string | null;
}

export interface StreetSource {
  streets?: [string, number[][]][];
  regionStreets?: [string, number[][]][];
}

interface Segment {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  name: string;
}

const STREET_CELL = 120;
const STREET_NEAR = 28;
const STREET_KEEP = 45;

export function createStreetLocator(surface: StreetSource): StreetLocator {
  const segments: Segment[] = [];
  const buckets = new Map<string, number[]>();
  const bucketKey = (ix: number, iz: number): string => `${ix},${iz}`;
  for (const [name, points] of [...(surface.streets ?? []), ...(surface.regionStreets ?? [])]) {
    for (let i = 1; i < points.length; i++) {
      const [ax, az] = points[i - 1] as [number, number];
      const [bx, bz] = points[i] as [number, number];
      if (Math.hypot(bx - ax, bz - az) < 0.5) continue;
      const index = segments.push({ ax, az, bx, bz, name }) - 1;
      const minX = Math.floor((Math.min(ax, bx) - STREET_KEEP) / STREET_CELL);
      const maxX = Math.floor((Math.max(ax, bx) + STREET_KEEP) / STREET_CELL);
      const minZ = Math.floor((Math.min(az, bz) - STREET_KEEP) / STREET_CELL);
      const maxZ = Math.floor((Math.max(az, bz) + STREET_KEEP) / STREET_CELL);
      for (let ix = minX; ix <= maxX; ix++) {
        for (let iz = minZ; iz <= maxZ; iz++) {
          const key = bucketKey(ix, iz);
          const bucket = buckets.get(key);
          if (bucket) bucket.push(index);
          else buckets.set(key, [index]);
        }
      }
    }
  }

  let streetName: string | null = null;
  return {
    nearest(x, z) {
      const ix = Math.floor(x / STREET_CELL);
      const iz = Math.floor(z / STREET_CELL);
      // Each segment was indexed with the full keep radius on every side. Neighbouring
      // buckets only add duplicate segments or ones too far away to affect this result.
      const bucket = buckets.get(bucketKey(ix, iz));
      if (!bucket) return null;
      let best: string | null = null;
      let bestSq = Infinity;
      for (const index of bucket) {
        const s = segments[index]!;
        const ex = s.bx - s.ax;
        const ez = s.bz - s.az;
        const lengthSq = ex * ex + ez * ez;
        const t = Math.min(Math.max(((x - s.ax) * ex + (z - s.az) * ez) / lengthSq, 0), 1);
        const distanceSq = (x - (s.ax + ex * t)) ** 2 + (z - (s.az + ez * t)) ** 2;
        // At a shared endpoint keep the current street until the player leaves it.
        if (distanceSq < bestSq || (distanceSq === bestSq && s.name === streetName)) {
          bestSq = distanceSq;
          best = s.name;
        }
      }
      if (bestSq <= STREET_NEAR ** 2) return (streetName = best);
      if (streetName === best && bestSq <= STREET_KEEP ** 2) return streetName;
      return null;
    },
  };
}
