import { CELL_M, type Cell, type Evidence } from '../../src/build/inventory';
import { type Pt } from '../../src/build/geometry';
import { bounds, insidePolygon } from '../../src/build/polygon';

// A line intersects the cell iff its parameter interval survives clipping on both axes.
function crosses(a: Pt, b: Pt, left: number, top: number) {
  let from = 0,
    to = 1;
  for (const axis of [0, 1] as const) {
    const t = (axis ? top : left) - a[axis];
    const d = b[axis] - a[axis];
    if (d === 0) {
      if (t > 0 || t < -CELL_M) return false;
    } else {
      const u = t / d,
        v = (t + CELL_M) / d;
      from = Math.max(from, Math.min(u, v));
      to = Math.min(to, Math.max(u, v));
    }
  }
  return from <= to;
}
function touches({ shape, points }: Evidence, x: number, z: number) {
  if (shape === 'point') return true;
  if (shape === 'area' && insidePolygon([x + CELL_M / 2, z + CELL_M / 2], points)) return true;
  for (let i = shape === 'area' ? 0 : 1; i < points.length; i++) {
    if (crosses(points[i ? i - 1 : points.length - 1]!, points[i]!, x, z)) return true;
  }
  return false;
}
export class Grid {
  private cells = new Map<string, Cell>();
  private at(x: number, z: number) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) throw Error('Invalid inventory coordinate');
    const key = `${x},${z}`;
    let cell = this.cells.get(key);
    if (!cell) this.cells.set(key, (cell = [x, z, 0, 0, 0, []]));
    return cell;
  }
  count([x, z]: Pt, kind: 'generated' | 'imported' | 'unknown') {
    const cell = this.at(Math.floor(x / CELL_M), Math.floor(z / CELL_M));
    cell[kind === 'generated' ? 2 : kind === 'imported' ? 3 : 4]++;
  }
  finish(records: Evidence[]) {
    records.forEach((r, index) => {
      if (!r.points.length) return;
      if (r.points.some(([x, z]) => ![x, z].every(v => Number.isFinite(v) && Math.abs(v) < 100000)))
        throw Error(`Invalid footprint ${r.id}`);
      const box = bounds(r.points);
      for (let x = Math.floor(box.minX / CELL_M); x <= Math.floor(box.maxX / CELL_M); x++) {
        for (let z = Math.floor(box.minZ / CELL_M); z <= Math.floor(box.maxZ / CELL_M); z++) {
          if (touches(r, x * CELL_M, z * CELL_M)) this.at(x, z)[5].push(index);
        }
      }
    });
    return [...this.cells.values()].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  }
}
