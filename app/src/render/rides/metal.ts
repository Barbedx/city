// Workshop coordinates: [right, height, forward], metres. Only the finished parts use game -Z.
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
export type Point = [number, number, number];
const tau = Math.PI * 2;
const colours = new Map<number, number[]>();
const vector = ([x, y, f]: Point) => new Vector3(x, y, -f);
export class Part {
  private pos: number[] = [];
  private rgb: number[] = [];
  private tri: number[] = [];
  private strip(c: number, n: number, rows: number, point: (i: number, t: number) => Point) {
    let paint = colours.get(c);
    if (!paint) {
      paint = [(c >> 16) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255, 1];
      colours.set(c, paint);
    }
    for (let i = 0; i < rows; i++) {
      const start = this.pos.length / 3;
      for (let j = 0; j < n; j++) {
        const [x, y, f] = point(i, (j * tau) / n);
        this.pos.push(x, y, -f);
        this.rgb.push(...paint);
        if (!i) continue;
        const a = start + j,
          b = start + ((j + 1) % n);
        this.tri.push(a - n, b - n, a, a, b - n, b);
      }
    }
  }
  // Longitudinal coachwork, back to front. Stations: forward, centre height, half width, half height.
  shell(c: number, profile: [number, number, number, number][], x = 0, round = 0.65, n = 12) {
    const curve = (v: number) => Math.sign(v) * Math.abs(v) ** round;
    this.strip(c, n, profile.length, (i, t) => {
      const [f, y, w, h] = profile[i]!;
      return [x + w * curve(Math.cos(t)), y + h * curve(Math.sin(t)), f];
    });
  }
  oval(c: number, [x, y, f]: Point, w: number, h: number, l: number) {
    this.shell(
      c,
      Array.from({ length: 9 }, (_, i) => {
        const t = ((i - 4) * Math.PI) / 8;
        return [f + l * Math.sin(t), y, w * Math.cos(t), h * Math.cos(t)];
      }),
      x,
      1,
    );
  }
  rod(c: number, a: Point, b: Point, r: number, n = 8, end = r) {
    const dir = vector(b).subtract(vector(a)).normalize();
    const u = Vector3.Cross(
      dir,
      Math.abs(dir.y) > 0.9 ? Vector3.Right() : Vector3.Up(),
    ).normalize();
    const v = Vector3.Cross(u, dir);
    this.strip(c, n, 4, (i, t) => {
      const [x, y, f] = i < 2 ? a : b;
      const size = i === 1 ? r : i === 2 ? end : 0;
      const l = size * Math.cos(t),
        m = size * Math.sin(t);
      return [x + u.x * l + v.x * m, y + u.y * l + v.y * m, f - u.z * l - v.z * m];
    });
  }
  pipe(c: number, r: number, ...p: Point[]) {
    for (let i = 1; i < p.length; i++) this.rod(c, p[i - 1]!, p[i]!, r);
  }
  // A swept tyre, rim or mudguard. Start/end measured from the top towards the front.
  hoop(
    c: number,
    [x, y, f]: Point,
    r: number,
    width: number,
    h: number,
    start = 0,
    end = tau,
    n = 36,
  ) {
    this.strip(c, 8, n + 1, (i, t) => {
      const a = start + ((end - start) * i) / n,
        d = r + h * Math.sin(t);
      return [x + width * Math.cos(t), y + d * Math.cos(a), f + d * Math.sin(a)];
    });
  }
  finish(centre: Point) {
    const data = new VertexData(),
      pivot = vector(centre);
    for (let i = 0; i < this.pos.length; i += 3) {
      this.pos[i]! -= pivot.x;
      this.pos[i + 1]! -= pivot.y;
      this.pos[i + 2]! -= pivot.z;
    }
    data.positions = this.pos;
    data.indices = this.tri;
    data.colors = this.rgb;
    const normals: number[] = [];
    VertexData.ComputeNormals(this.pos, this.tri, normals);
    data.normals = normals;
    return { data, pivot };
  }
}
