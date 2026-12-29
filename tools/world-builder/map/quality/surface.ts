// Independent double-precision sampler over the decoded, visible triangles. Do not
// use the game's collision grid here: omitted materials and float rounding matter.
export type Point = [number, number];
export type Mesh = { positions: ArrayLike<number>; indices?: ArrayLike<number> | null };
const CELL_M = 24;
const KEY_STRIDE = 1_000_000;
export class Surface {
  private cells = new Map<number, number[]>();
  private faces: number[] = [];
  add({ positions: p, indices }: Mesh, x0 = 0, z0 = 0) {
    const n = indices?.length ?? p.length / 3;
    if (n % 3) throw Error('Incomplete face');
    for (let i = 0; i < n; i += 3) {
      const a = (indices?.[i] ?? i) * 3,
        b = (indices?.[i + 1] ?? i + 1) * 3,
        c = (indices?.[i + 2] ?? i + 2) * 3;
      const x = p[a]! + x0,
        y = p[a + 1]!,
        z = p[a + 2]! + z0;
      const u = p[b]! + x0 - x,
        v = p[b + 2]! + z0 - z,
        w = p[c]! + x0 - x,
        t = p[c + 2]! + z0 - z;
      const h = p[b + 1]! - y,
        k = p[c + 1]! - y,
        det = u * t - v * w;
      if (!Number.isFinite(x + y + z + h + k + det)) throw Error('Nonfinite face');
      if (Math.abs(det) < 1e-7) continue;
      const id = this.faces.length;
      this.faces.push(x, y, z, u, v, w, t, h, k, det);
      const left = Math.floor((x + Math.min(0, u, w)) / CELL_M),
        right = Math.floor((x + Math.max(0, u, w)) / CELL_M);
      const top = Math.floor((z + Math.min(0, v, t)) / CELL_M),
        bottom = Math.floor((z + Math.max(0, v, t)) / CELL_M);
      if ((right - left + 1) * (bottom - top + 1) > 10000)
        throw Error(`Unbounded face at ${x},${z}`);
      for (let ix = left; ix <= right; ix++)
        for (let iz = top; iz <= bottom; iz++) {
          const key = ix * KEY_STRIDE + iz;
          let cell = this.cells.get(key);
          if (!cell) this.cells.set(key, (cell = []));
          cell.push(id);
        }
    }
  }
  height(x: number, z: number, ceiling = Infinity) {
    const cell = this.cells.get(Math.floor(x / CELL_M) * KEY_STRIDE + Math.floor(z / CELL_M));
    if (!cell) return null;
    const p = this.faces;
    let best = -Infinity;
    for (const i of cell) {
      const dx = x - p[i]!,
        dz = z - p[i + 2]!;
      const a = (dx * p[i + 6]! - dz * p[i + 5]!) / p[i + 9]!;
      if (a < -1e-7 || a > 1.0000001) continue;
      const b = (dz * p[i + 3]! - dx * p[i + 4]!) / p[i + 9]!;
      if (b >= -1e-7 && a + b <= 1.0000001) {
        const y = p[i + 1]! + a * p[i + 7]! + b * p[i + 8]!;
        if (y <= ceiling) best = Math.max(best, y);
      }
    }
    return best === -Infinity ? null : best;
  }
  // Interior probes catch spans over hollows even with all three corners correct.
  visit(probe: (x: number, y: number, z: number) => void, edges = false) {
    const p = this.faces;
    for (let i = 0; i < p.length; i += 10) {
      const at = (a: number, b: number) =>
        probe(
          p[i]! + a * p[i + 3]! + b * p[i + 5]!,
          p[i + 1]! + a * p[i + 7]! + b * p[i + 8]!,
          p[i + 2]! + a * p[i + 4]! + b * p[i + 6]!,
        );
      at(1 / 3, 1 / 3);
      if (edges) {
        at(0.5, 0);
        at(0, 0.5);
        at(0.5, 0.5);
      }
    }
  }
}
