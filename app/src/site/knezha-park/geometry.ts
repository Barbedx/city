// One vertex-coloured batch per viewing distance. All points in city metres.
import { addBar, type Point } from '../../render/bridge-railing-geometry';

export class Batch {
  readonly positions: number[] = [];
  readonly indices: number[] = [];
  readonly colors: number[] = [];
  private paint(rgb: number) {
    const r = (rgb >> 16) / 255,
      g = ((rgb >> 8) & 255) / 255,
      b = (rgb & 255) / 255;
    while (this.colors.length * 3 < this.positions.length * 4) this.colors.push(r, g, b, 1);
  }
  bar(a: Point, b: Point, size: number, rgb: number) {
    addBar(this.positions, this.indices, a, b, size);
    this.paint(rgb);
  }
  quad(a: Point, b: Point, c: Point, d: Point, rgb: number, far = rgb) {
    const i = this.positions.length / 3;
    this.positions.push(...a, ...b);
    this.paint(rgb);
    this.positions.push(...c, ...d);
    this.indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
    this.paint(far);
  }
  /** End sections, left and right at the top. */
  slab(a: Point, b: Point, c: Point, d: Point, depth: number, rgb: number, edge = rgb) {
    const down = ([x, y, z]: Point): Point => [x, y - depth, z];
    this.quad(a, b, c, d, rgb);
    for (const [p, q] of [
      [a, b],
      [b, c],
      [c, d],
      [d, a],
    ] as const)
      this.quad(p, down(p), down(q), q, edge);
    this.quad(down(d), down(c), down(b), down(a), edge);
  }
  box([x, y, z]: Point, w: number, h: number, d: number, rgb: number) {
    const point = (u: number, v: number): Point => [x + (u * w) / 2, y + h / 2, z + (v * d) / 2];
    this.slab(point(-1, -1), point(-1, 1), point(1, 1), point(1, -1), h, rgb);
  }
  line(points: Point[], size: number, rgb: number) {
    for (let i = 1; i < points.length; i++) this.bar(points[i - 1]!, points[i]!, size, rgb);
  }
}
