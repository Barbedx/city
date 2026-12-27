// Fixed fittings are made in local metres. They join the surrounding mesh and
// use its vertex paint, without a Babylon object or draw call per part.
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { busBoxes, type Box, type Colour } from './bus-parts';

export type Patch = readonly [u: number, v: number, spanU: number, spanV: number];
type Point = readonly [number, number, number];
/** Radius, distance along the axis, axial component of the normal and paint. */
type Profile = readonly [number, number, number, Colour];

export class BusDetails {
  readonly boxes: Box[] = [];
  private readonly mapped: [number, number, number][] = [];
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly colours: number[] = [];
  private readonly indices: number[] = [];

  private vertex(
    x: number,
    y: number,
    z: number,
    nx: number,
    ny: number,
    nz: number,
    rgb: Colour,
    brightness = 1,
  ) {
    this.positions.push(x, y, z);
    this.normals.push(nx, ny, nz);
    this.colours.push(rgb[0] * brightness, rgb[1] * brightness, rgb[2] * brightness, 1);
  }

  /** Flat or gently curved coachwork. The outward hint makes mirrored faces light alike. */
  panel(paint: Colour, a: Point, b: Point, c: Point, d: Point, out: Point) {
    const ux = b[0] - a[0],
      uy = b[1] - a[1],
      uz = b[2] - a[2];
    const vx = d[0] - a[0],
      vy = d[1] - a[1],
      vz = d[2] - a[2];
    const x = uy * vz - uz * vy,
      y = uz * vx - ux * vz,
      z = ux * vy - uy * vx;
    const length = Math.hypot(x, y, z);
    if (length < 1e-8) return;
    const direction = (x * out[0] + y * out[1] + z * out[2] < 0 ? -1 : 1) / length;
    const start = this.positions.length / 3;
    for (const p of [a, b, c, d])
      this.vertex(p[0], p[1], p[2], x * direction, y * direction, z * direction, paint);
    if (direction > 0) this.indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
    else this.indices.push(start, start + 2, start + 1, start, start + 3, start + 2);
  }

  private join(start: number, count: number) {
    for (let i = 0; i < count; i++) {
      const a = start + i,
        b = start + ((i + 1) % count);
      this.indices.push(a, a + count, b, b, a + count, b + count);
    }
  }

  private cap(start: number, count: number, reverse: boolean) {
    for (let i = 1; i < count - 1; i++)
      this.indices.push(start, start + i + (reverse ? 1 : 0), start + i + (reverse ? 0 : 1));
  }

  /** Revolve a profile around a unit vector. A closed contour can come back to
   * the first ring for a hollow tyre or a steering wheel. */
  turn(
    [x, y, z]: Point,
    [nx, ny, nz]: Point,
    steps: number,
    profile: readonly Profile[],
    caps = false,
  ) {
    const start = this.positions.length / 3;
    const length = Math.hypot(nx, nz);
    const ax = length ? nz / length : 1,
      az = length ? -nx / length : 0;
    const bx = ny * az,
      by = nz * ax - nx * az,
      bz = -ny * ax;
    for (let k = 0; k < profile.length; k++) {
      const [radius, d, n, colour] = profile[k]!;
      const tangent = Math.sqrt(1 - n * n);
      for (let i = 0; i < steps; i++) {
        const angle = (Math.PI * 2 * i) / steps;
        const c = Math.cos(angle),
          s = Math.sin(angle);
        const u = ax * c + bx * s,
          v = by * s,
          w = az * c + bz * s;
        this.vertex(
          x + d * nx + radius * u,
          y + d * ny + radius * v,
          z + d * nz + radius * w,
          n * nx + tangent * u,
          n * ny + tangent * v,
          n * nz + tangent * w,
          colour,
        );
      }
      if (k) this.join(start + (k - 1) * steps, steps);
    }
    if (caps) {
      this.cap(start, steps, false);
      this.cap(start + (profile.length - 1) * steps, steps, true);
    }
  }

  tube(colour: Colour, r: number, a: Point, b: Point, steps = 6) {
    const x = b[0] - a[0],
      y = b[1] - a[1],
      z = b[2] - a[2];
    const d = Math.hypot(x, y, z);
    this.turn(a, [x / d, y / d, z / d], steps, [
      [r, 0, 0, colour],
      [r, d, 0, colour],
    ]);
  }

  /** Upholstery with a visible rim, softened corners and a raised pad facing -z.
   * Pitch tips the top towards +z. A quarter turn lays the pad face up. */
  pad(
    face: Colour,
    rim: Colour,
    [x, y, z]: Point,
    w: number,
    h: number,
    d: number,
    pitch = 0,
    patch?: Patch,
  ) {
    const start = this.positions.length / 3;
    const co = Math.cos(pitch),
      si = Math.sin(pitch);
    const r = Math.min(w * 0.17, h * 0.21, 0.064);
    const corners = [
      [-1, 1, 1, 0],
      [-1, 1, 0, 1],
      [-1, -1, 0, 1],
      [-1, -1, 1, 0],
      [1, -1, 1, 0],
      [1, -1, 0, 1],
      [1, 1, 0, 1],
      [1, 1, 1, 0],
    ] as const;
    const edge = Math.min(0.024, r * 0.68);
    for (let k = 0; k < 3; k++) {
      const offset = k === 2 ? edge : 0;
      const back = d * (k === 0 ? 0.5 : k === 1 ? -0.22 : -0.5);
      const n = k === 0 ? 0.982 : k === 1 ? -0.24 : -0.985;
      const radial = Math.sqrt(1 - n * n);
      for (const [sx, sy, dx, dy] of corners) {
        const u = sx * (w / 2 - offset - dx * (r - offset * 0.6));
        const v = sy * (h / 2 - offset - dy * (r - offset * 0.6));
        const nx = sx * dy * radial,
          ny = sy * dx * radial;
        if (patch)
          this.mapped.push([
            this.positions.length / 3,
            patch[0] + patch[2] * (0.5 + u / w),
            patch[1] + patch[3] * (0.5 + v / h),
          ]);
        this.vertex(
          x + u,
          y + co * v - si * back,
          z + si * v + co * back,
          nx,
          co * ny - si * n,
          si * ny + co * n,
          k === 2 ? face : rim,
          sy > 0 ? 1 : 0.73,
        );
      }
      if (k) this.join(start + (k - 1) * corners.length, corners.length);
    }
    this.cap(start, 8, true);
    this.cap(start + 16, 8, false);
  }

  data() {
    const data = new VertexData();
    data.positions = new Float32Array(this.positions);
    data.normals = new Float32Array(this.normals);
    data.colors = new Float32Array(this.colours);
    data.indices = new Uint16Array(this.indices);
    if (this.boxes.length) data.merge(busBoxes(this.boxes), true);
    if (this.mapped.length) {
      data.uvs = new Float32Array((data.positions!.length / 3) * 2);
      for (const [i, u, v] of this.mapped) {
        data.uvs[i * 2] = u;
        data.uvs[i * 2 + 1] = v;
      }
    }
    return data;
  }
}
