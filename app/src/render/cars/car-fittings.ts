// Fixed fittings are baked once in the car worker, sharing the body's draw and damage transform.
import { PANEL_COLUMNS, PANEL_ROWS } from './cabin-instruments';
import { COLUMN_RANGE_M, LENS_UV_RADIUS } from './car-format';
import { clearFootwell, glazeScreen, clearWagonCabin } from './clear-cabin';
import { coachwork } from './coachwork';
import { alignCorollaLamps } from './corolla-trim';
import { modelTrim } from './model-trim';
import { partClassByte, type PartClass } from '../../traffic/car-parts';
import type { CarGeometryData } from '../../traffic/car-wheels';
import { classicGrille, dusterTrim } from './fleet-trim';
import { tuckApron } from './jetta-bumper';
import { jettaTrim, seatPlates } from './jetta-trim';
import { addOptics } from './car-optics';
import { lightbarZ } from '../../police/lightbar';

export type Point = readonly [number, number, number];

type Corners = readonly [Point, Point, Point, Point];
// A lens has its own UVs for the reflector and the projected beam.
type Aperture = readonly [centreX: number, centreY: number, radiusX: number, radiusY: number];

export class Fittings {
  private extraUvs: number[] = [];
  private positions: number[] = [];
  private normals: number[] = [];
  private colours: number[] = [];
  private indices: number[] = [];

  /** Supply outside-facing corners in mathematical order. WebGL takes the reverse winding. */
  face(
    part: PartClass,
    rgb: number,
    a: Point,
    b: Point,
    c: Point,
    d?: Point,
    edgeNormals?: readonly [Point, Point] | Corners,
    aperture?: Aperture,
  ): void {
    const base = this.positions.length / 3;
    const u = b[0] - a[0],
      v = b[1] - a[1],
      w = b[2] - a[2];
    const x = c[0] - a[0],
      y = c[1] - a[1],
      z = c[2] - a[2];
    const nx = v * z - w * y,
      ny = w * x - u * z,
      nz = u * y - v * x;
    const length = Math.hypot(nx, ny, nz);
    for (const point of d ? [a, b, c, d] : [a, b, c]) {
      if (aperture) {
        const [cx, cy, rx, ry] = aperture;
        // Reserve (0,0) for ordinary fittings. Negative UVs skip the model atlas.
        this.extraUvs.push(
          this.positions.length / 3,
          -1.5 - (LENS_UV_RADIUS * (point[0] - cx)) / rx,
          -1.5 - (LENS_UV_RADIUS * (point[1] - cy)) / ry,
        );
      }
      this.positions.push(...point);
      if (edgeNormals?.length === 4)
        this.normals.push(...edgeNormals[this.positions.length / 3 - base - 1]!);
      else if (edgeNormals) this.normals.push(...edgeNormals[point === a || point === d ? 0 : 1]);
      else this.normals.push(nx / length, ny / length, nz / length);
      this.colours.push(rgb >> 16, (rgb >> 8) & 255, rgb & 255, partClassByte(part));
    }
    this.indices.push(base, base + 2, base + 1);
    if (d) this.indices.push(base, base + 3, base + 2);
  }

  /** Use the spare UV pair to encode the pivot in the plane of the steering wheel. */
  column(
    rgb: number,
    pivotX: number,
    pivotU: number,
    a: Point,
    b: Point,
    c: Point,
    d?: Point,
    normals?: Corners,
  ) {
    const from = this.positions.length / 3;
    this.face('column', rgb, a, b, c, d, normals);
    for (let i = 0; i < (d ? 4 : 3); i++)
      this.extraUvs.push(from + i, -1.5 - pivotX * 0.25, -1 - pivotU / COLUMN_RANGE_M);
  }

  /** Across and up a continuous cloth panel between the two side bolsters. */
  cloth(rgb: number, quad: Corners, normals: Corners, bottom: number, top: number) {
    const from = this.positions.length / 3;
    this.face('cloth', rgb, ...quad, normals);
    for (let i = 0; i < 4; i++) {
      const v = i === 0 || i === 3 ? bottom : top;
      this.extraUvs.push(
        from + i,
        -2 + (i < 2 ? 0.98 : 0.02) / PANEL_COLUMNS,
        -2 + (0.04 + v * 0.92) / PANEL_ROWS,
      );
    }
  }

  panel(k: number, x: number, y: number, z: number, w: number, h: number) {
    const from = this.positions.length / 3;
    this.face(
      'panel',
      0xffffff,
      [x - w / 2, y - h / 2, z],
      [x + w / 2, y - h / 2, z],
      [x + w / 2, y + h / 2, z],
      [x - w / 2, y + h / 2, z],
    );
    for (let i = 0; i < 4; i++)
      this.extraUvs.push(
        from + i,
        ((k % PANEL_COLUMNS) + (i === 1 || i === 2 ? 0.99 : 0.01)) / PANEL_COLUMNS,
        (Math.floor(k / PANEL_COLUMNS) + (i < 2 ? 0.98 : 0.02)) / PANEL_ROWS,
      );
  }

  /** Plain panel parts pivot in the XY plane. U also holds the instrument number. */
  needle(dial: number, x: number, y: number, quad: Corners) {
    const from = this.vertexCount;
    this.face('panel', 0xff582b, ...quad);
    for (let i = 0; i < 4; i++)
      this.extraUvs.push(from + i, -1 - (dial + (x + 1) * 0.5) * 0.25, -1 - y * 0.5);
  }
  get vertexCount() {
    return this.positions.length / 3;
  }

  geometry(): CarGeometryData {
    return this.attach({
      positions: new Float32Array(),
      normals: new Float32Array(),
      uvs: null,
      colours: new Uint8Array(),
      indices: new Uint32Array(),
      wheels: null,
    });
  }

  box(
    part: PartClass,
    colour: number,
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
    depth: number,
  ): void {
    const p = (i: number, j: number, k: number): Point => [
      x + (i * width) / 2,
      y + (j * height) / 2,
      z + (k * depth) / 2,
    ];
    for (const s of [-1, 1]) {
      this.face(part, colour, p(-s, -1, s), p(s, -1, s), p(s, 1, s), p(-s, 1, s));
      this.face(part, colour, p(s, -1, s), p(s, -1, -s), p(s, 1, -s), p(s, 1, s));
      this.face(part, colour, p(-1, s, s), p(1, s, s), p(1, s, -s), p(-1, s, -s));
    }
  }

  attach(body: CarGeometryData): CarGeometryData {
    if (!this.indices.length) return body;
    const base = body.positions.length / 3;
    const positions = new Float32Array(body.positions.length + this.positions.length);
    const normals = new Float32Array(positions.length);
    const colours = new Uint8Array(body.colours.length + this.colours.length);
    const indices = new Uint32Array(body.indices.length + this.indices.length);
    const uvs = new Float32Array((positions.length / 3) * 2);
    positions.set(body.positions);
    positions.set(this.positions, body.positions.length);
    normals.set(body.normals);
    normals.set(this.normals, body.normals.length);
    colours.set(body.colours);
    colours.set(this.colours, body.colours.length);
    indices.set(body.indices);
    this.indices.forEach((v, i) => (indices[body.indices.length + i] = base + v));
    if (body.uvs) uvs.set(body.uvs);
    // Negative UVs tell the packer these faces have their own colour.
    uvs.fill(-1, base * 2);
    for (let i = 0; i < this.extraUvs.length; i += 3) {
      const offset = 2 * (base + this.extraUvs[i]!);
      uvs[offset] = this.extraUvs[i + 1]!;
      uvs[offset + 1] = this.extraUvs[i + 2]!;
    }
    return { positions, normals, colours, indices, uvs, wheels: null };
  }
}

// The three grille blades follow the slope and crown of the nose, clear of the badge.
function grille(mesh: Fittings): void {
  // One recessed housing behind the blades and medallion. Seat it against
  // the existing panel at its rake, including the centre between the blades.
  const back = (x: number, y: number): Point => [x, y, -2.293 + 0.18 * x * x + 0.443 * (y - 0.636)];
  const half = 0.429;
  const segments = 3;
  for (let i = -segments; i < segments; i++) {
    const a = (half * i) / segments,
      b = (half * (i + 1)) / segments;
    mesh.face('trim', 0x10141b, back(a, 0.559), back(a, 0.708), back(b, 0.708), back(b, 0.559));
  }
  for (const [y, z] of [
    [0.587, -2.306],
    [0.637, -2.285],
    [0.687, -2.26],
  ] as const) {
    const edge = (x: number, dy: number, depth: number): Point => [
      x,
      y + dy,
      z + 0.18 * x * x + 0.44 * dy - depth,
    ];
    for (const side of [-1, 1]) {
      const step = (half - 0.076) / segments;
      for (let i = 0; i < segments; i++) {
        const x = side * (0.076 + i * step);
        const a = Math.min(x, x + side * step),
          b = Math.max(x, x + side * step);
        mesh.face(
          'chrome',
          0xd6e0e9,
          edge(a, -0.006, 0.015),
          edge(a, 0.006, 0.013),
          edge(b, 0.006, 0.013),
          edge(b, -0.006, 0.015),
        );
        for (const s of [-1, 1]) {
          const m = s > 0 ? a : b,
            n = s > 0 ? b : a;
          mesh.face(
            'trim',
            s > 0 ? 0x81909b : 0x20232b,
            edge(m, s * 0.006, -0.005),
            edge(n, s * 0.006, -0.005),
            edge(n, s * 0.006, s > 0 ? 0.013 : 0.015),
            edge(m, s * 0.006, s > 0 ? 0.013 : 0.015),
          );
        }
      }
    }
  }
}

function patrolBar(mesh: Fittings, roof: number, z: number, close: boolean): void {
  mesh.box('trim', 0x252933, 0, roof + 0.036, z, 1.08, 0.026, 0.275);
  mesh.box('chrome', 0xe8ecf1, 0, roof + 0.082, z, 0.14, 0.067, 0.25);
  for (const s of [-1, 1]) {
    mesh.box('trim', 0x20242a, s * 0.37, roof - 0.017, z, 0.09, 0.09, 0.19);
    mesh.box('gloss', s < 0 ? 0xbd0921 : 0x044fbc, s * 0.3, roof + 0.081, z, 0.46, 0.064, 0.244);
    if (!close) continue;
    for (const face of [-1, 1])
      for (let i = 0; i < 5; i++)
        mesh.box(
          'gloss',
          s < 0 ? 0xff4340 : 0x49aaff,
          s * (0.12 + i * 0.09),
          roof + 0.081,
          z + face * 0.123,
          0.071,
          0.034,
          0.006,
        );
  }
  if (close) mesh.box('chrome', 0x999fa9, 0, roof + 0.117, z, 1.06, 0.009, 0.25);
}

/** Body only, before adding the spinning wheels. Dimensions are in metres. */
/** Lamps, grille and trim of the near models on their own. */
export function carTrim(id: string): CarGeometryData {
  const mesh = new Fittings();
  addOptics(mesh, id, true);
  nearTrim(mesh, id);
  if (id === 'jetta') jettaTrim(mesh, false);
  return mesh.geometry();
}

function nearTrim(mesh: Fittings, id: string): void {
  modelTrim(mesh, id);
  coachwork(mesh, id);
  if (id === 'police-duster') dusterTrim(mesh);
  if (id === 'vaz2107') classicGrille(mesh);
  if (id === 'jetta') grille(mesh);
}

export function fitBody(
  body: CarGeometryData,
  id: string,
  height: number,
  level: number,
  finest = 0,
): CarGeometryData {
  const patrol = id === 'police-duster' || id === 'police-corolla';
  const jetta = id === 'jetta' && level <= 1;
  const lean = finest === 1 && level === 1;
  if (id === 'vaz2104') body = clearWagonCabin(body);
  body = glazeScreen(clearFootwell(body, id), id);
  /** The second level comes next to the first in one picture: the same lamps, grille and trim. */
  const twin = level === 0 || (level === 1 && finest === 0);
  if (!twin && !patrol && !jetta && !lean) return body;
  const mesh = new Fittings();
  if (lean || twin) addOptics(mesh, id, lean);
  if (twin) nearTrim(mesh, id);
  if (jetta) jettaTrim(mesh, level === 0);
  if (patrol) patrolBar(mesh, height, lightbarZ(id), level === 0);
  const fitted = mesh.attach(body);
  if (id === 'police-corolla') alignCorollaLamps(fitted);
  if (id === 'jetta') seatPlates(fitted);
  if (jetta && level === 0) tuckApron(fitted, body.positions.length);
  return fitted;
}
