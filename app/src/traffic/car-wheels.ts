// Real wheels for the licensed cars: the baked ones never turned. A lathed tyre, a stamped steel
// rim with holes, a brake disc behind it and a hub cap; the vertex shader rolls and steers them.
import { bodyDropM, partClassByte, WHEEL_KIND, type PartClass } from './car-parts';

export interface WheelSpec {
  /** Middle of the tyre from the car's centre line, m. */
  x: number;
  z: number;
  radius: number;
  width: number;
}

export interface CarGeometryData {
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array | null;
  /** RGBA 0…255: tint and part class. */
  colours: Uint8Array;
  /** Wheel centre and WHEEL_KIND per vertex. */
  wheels: Float32Array | null;
  indices: Uint32Array;
}

type Rgb = readonly [number, number, number];
const TYRE: Rgb = [26, 26, 28];
const TREAD: Rgb = [20, 20, 21];
const STEEL: Rgb = [176, 180, 186];
const DISC: Rgb = [120, 116, 112];
const INSIDE: Rgb = [14, 14, 15];

/** Segments around the axle for each level of detail. */
const AROUND = [36, 16, 10] as const;
const RIM_SHARE = 0.68;

class WheelSoup {
  readonly positions: number[] = [];
  readonly normals: number[] = [];
  readonly colours: number[] = [];
  readonly indices: number[] = [];

  /** Dished, split alloy spokes. The machined face and dark return are separate facets. */
  spokes(face: number, rim: number, count: number, wide: boolean, graphite: boolean) {
    const point = (x: number, r: number, a: number) =>
      [x, r * Math.cos(a), r * Math.sin(a)] as const;
    type Point = ReturnType<typeof point>;
    const panel = (a: Point, b: Point, c: Point, d: Point, shade: Rgb) => {
      const base = this.positions.length / 3;
      const ux = b[0] - a[0],
        uy = b[1] - a[1],
        uz = b[2] - a[2];
      const vx = c[0] - a[0],
        vy = c[1] - a[1],
        vz = c[2] - a[2];
      const x = uy * vz - uz * vy,
        y = uz * vx - ux * vz,
        z = ux * vy - uy * vx;
      const length = Math.hypot(x, y, z);
      for (const p of [a, b, c, d]) {
        this.positions.push(...p);
        this.normals.push(x / length, y / length, z / length);
        this.colours.push(...shade, partClassByte('rim'));
      }
      this.indices.push(base, base + 2, base + 1, base, base + 3, base + 2);
    };
    for (let i = 0; i < count; i++)
      for (const side of [-1, 1]) {
        const phi = (2 * Math.PI * i) / count;
        const root = phi + side * 0.115,
          tip = phi + side * (wide ? 0.12 : 0.21);
        const spread = wide ? 0.107 : 0.084;
        const corners = (depth: number) =>
          [
            point(face - 0.017 - depth, rim * 0.29, root - 0.11),
            point(face - depth, rim * 0.94, tip - spread),
            point(face - depth, rim * 0.94, tip + spread),
            point(face - 0.017 - depth, rim * 0.29, root + 0.11),
          ] as const;
        const [a, b, c, d] = corners(0);
        const [e, f, g, h] = corners(0.025);
        // Two chamfers catch a moving highlight on either edge of a spoke.
        const bevel = (p: Point, q: Point): Point => [
          p[0] + 0.003,
          p[1] * 0.82 + q[1] * 0.18,
          p[2] * 0.82 + q[2] * 0.18,
        ];
        const l = bevel(a, d),
          r = bevel(d, a),
          u = bevel(b, c),
          v = bevel(c, b);
        panel(a, b, u, l, [170, 181, 197]);
        panel(l, u, v, r, graphite ? [102, 116, 132] : [232, 235, 240]);
        panel(r, v, c, d, [192, 203, 219]);
        panel(e, f, b, a, [60, 64, 70]);
        panel(d, c, g, h, [60, 64, 70]);
      }
  }

  /** Turns a profile piece (x, r) → (x, r) around the axle; `keep` leaves holes. */
  band(
    around: number,
    from: readonly [number, number],
    to: readonly [number, number],
    part: PartClass,
    colour: Rgb,
    keep: (segment: number) => boolean = () => true,
    cy = 0,
    cz = 0,
  ): void {
    const [dx, dr] = [to[0] - from[0], to[1] - from[1]];
    const length = Math.hypot(dx, dr) || 1;
    // Profiles run from the inner side of the tyre outwards over the tread: outside is on the left.
    const [nx, nr] = [-dr / length, dx / length];
    const base = this.positions.length / 3;
    for (let i = 0; i <= around; i++) {
      const angle = (i / around) * Math.PI * 2;
      const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
      for (const [x, r] of [from, to]) {
        this.positions.push(x, cy + r * cos, cz + r * sin);
        this.normals.push(nx, nr * cos, nr * sin);
        this.colours.push(...colour, partClassByte(part));
      }
    }
    // Clockwise seen from outside, like every mesh of the right-handed scene.
    for (let i = 0; i < around; i++) {
      if (!keep(i)) continue;
      const a = base + i * 2;
      if (from[1] > 0) this.indices.push(a, a + 1, a + 2);
      if (to[1] > 0) this.indices.push(a + 1, a + 3, a + 2);
    }
  }
}

/** One wheel around the origin, outer face towards +x. */
function wheelSoup(
  { radius: r, width }: WheelSpec,
  level: number,
  model: string,
  detailed: boolean,
): WheelSoup {
  const soup = new WheelSoup();
  // Spend the Jetta's close-up budget on the visible split spokes, not tread under the arches.
  const compact = model === 'jetta' && level === 0;
  const around = compact ? 28 : detailed ? 60 : AROUND[Math.min(level, AROUND.length - 1)]!;
  const half = width / 2;
  const alloy =
    /^(jetta|octavia|octavia-combi|enyaq|inster|smart|jimny|cabriolet|police-corolla)$/.test(model);
  const offRoad = model === 'jimny' || model === 'police-duster';
  const rim = r * (offRoad ? 0.624 : alloy ? 0.735 : RIM_SHARE);
  if (level >= 2) {
    soup.band(around, [-half, r], [half, r], 'tyre', TREAD);
    soup.band(around, [half, r], [half, rim], 'tyre', TYRE);
    soup.band(around, [half, rim], [half - 0.02, 0], 'rim', STEEL);
    return soup;
  }
  const shoulder = 0.022;
  soup.band(around, [-half, rim], [-half, r - shoulder], 'tyre', INSIDE);
  soup.band(around, [-half, r - shoulder], [-half + shoulder, r], 'tyre', TYRE);
  let start = -half + shoulder;
  if (level === 0 && !compact) {
    for (const groove of [-0.46, 0, 0.46]) {
      const at = groove * (half - shoulder);
      soup.band(around, [start, r], [at - 0.005, r], 'tyre', TREAD);
      soup.band(around, [at - 0.005, r], [at, r - 0.007], 'tyre', INSIDE);
      soup.band(around, [at, r - 0.007], [at + 0.005, r], 'tyre', INSIDE);
      start = at + 0.005;
    }
  }
  soup.band(around, [start, r], [half - shoulder, r], 'tyre', TREAD);
  soup.band(around, [half - shoulder, r], [half, r - shoulder], 'tyre', TYRE);
  if (detailed && !compact) {
    // Rounded sidewall, recessed bead and machined rim lip.
    const middle = (r - shoulder + rim) / 2;
    soup.band(around, [half, r - shoulder], [half + 0.004, middle], 'tyre', TYRE);
    soup.band(around, [half + 0.004, middle], [half, rim + 0.007], 'tyre', TYRE);
    soup.band(around, [half, rim + 0.007], [half - 0.006, rim + 0.003], 'tyre', INSIDE);
    soup.band(around, [half - 0.006, rim + 0.003], [half - 0.004, rim], 'chrome', STEEL);
  } else soup.band(around, [half, r - shoulder], [half - 0.004, rim], 'tyre', TYRE);
  soup.band(around, [half - 0.004, rim], [half - 0.014, rim * 0.93], 'chrome', STEEL);
  if (level === 0 && alloy) {
    soup.band(around, [half - 0.014, rim * 0.93], [half - 0.074, rim * 0.88], 'rim', INSIDE);
    const spokes =
      model === 'octavia-combi' ? 7 : model === 'octavia' || model === 'police-corolla' ? 6 : 5;
    soup.spokes(
      half - 0.01,
      rim,
      spokes,
      /enyaq|inster|smart|jimny/.test(model),
      /jetta|enyaq|jimny/.test(model),
    );
    soup.band(around, [half - 0.04, rim * 0.33], [half - 0.013, rim * 0.29], 'rim', STEEL);
  } else {
    soup.band(around, [half - 0.014, rim * 0.93], [half - 0.05, rim * 0.86], 'rim', STEEL);
    const holes = (segment: number): boolean =>
      level > 0 || (detailed ? segment % 5 >= 2 : segment % 3 !== 0);
    soup.band(around, [half - 0.05, rim * 0.86], [half - 0.03, rim * 0.64], 'rim', STEEL, holes);
    soup.band(around, [half - 0.03, rim * 0.64], [half - 0.013, rim * 0.29], 'rim', STEEL);
  }
  if (level === 0) {
    soup.band(around, [half - 0.073, rim * 0.89], [half - 0.073, rim * 0.76], 'disc', INSIDE);
    soup.band(around, [half - 0.068, rim * 0.76], [half - 0.068, 0], 'disc', DISC);
    const bolts = /^(vaz|samara|nexia|passat-b3|smart|inster)/.test(model)
      ? 4
      : /^(bogdan|gazelle)$/.test(model)
        ? 6
        : model === 'tavria'
          ? 3
          : 5;
    for (let i = 0; i < bolts; i++) {
      const angle = (2 * Math.PI * i) / bolts;
      const y = rim * 0.21 * Math.cos(angle),
        z = rim * 0.21 * Math.sin(angle);
      soup.band(6, [half - 0.012, 0.009], [half, 0.007], 'chrome', STEEL, undefined, y, z);
      soup.band(6, [half, 0.007], [half, 0], 'rim', DISC, undefined, y, z);
    }
  }
  soup.band(around, [half - 0.013, rim * 0.29], [half - 0.012, rim * 0.14], 'rim', DISC);
  soup.band(around, [half - 0.012, rim * 0.14], [half, rim * 0.12], 'chrome', STEEL);
  soup.band(around, [half, rim * 0.12], [half, 0], 'rim', INSIDE);
  return soup;
}

/** A wheel around the origin, outer face towards +x. */
interface Wheel {
  readonly positions: ArrayLike<number>;
  readonly normals: ArrayLike<number>;
  readonly colours: ArrayLike<number>;
  readonly indices: ArrayLike<number>;
}

/**
 * The body with its four wheels, each vertex knowing the axle it turns around. `own`: the wheel
 * of the model itself; without it one is turned on the lathe.
 */
export function withWheels(
  body: CarGeometryData,
  wheels: { front: WheelSpec; rear: WheelSpec },
  level: number,
  own?: Pick<CarGeometryData, 'positions' | 'normals' | 'colours' | 'uvs' | 'indices'>,
  model = '',
  detailed = false,
): CarGeometryData {
  const pieces = [wheels.front, wheels.rear].flatMap((spec, axle) => {
    const soup: Wheel = own ?? wheelSoup(spec, level, model, detailed && level === 0);
    return [1, -1].map(side => ({ spec, soup, side, front: axle === 0 }));
  });
  const bodyVertices = body.positions.length / 3;
  const vertices = pieces.reduce((n, { soup }) => n + soup.positions.length / 3, bodyVertices);
  const triangles = pieces.reduce((n, { soup }) => n + soup.indices.length, body.indices.length);
  const out = {
    positions: new Float32Array(vertices * 3),
    normals: new Float32Array(vertices * 3),
    uvs: new Float32Array(vertices * 2),
    colours: new Uint8Array(vertices * 4),
    wheels: new Float32Array(vertices * 4),
    indices: new Uint32Array(triangles),
  };
  out.positions.set(body.positions);
  const drop = bodyDropM(model);
  if (drop) for (let i = 1; i < body.positions.length; i += 3) out.positions[i]! -= drop;
  out.normals.set(body.normals);
  if (body.uvs) out.uvs.set(body.uvs);
  out.colours.set(body.colours);
  out.indices.set(body.indices);
  for (let i = 0; i < bodyVertices; i++) out.wheels[i * 4 + 3] = WHEEL_KIND.none;
  let vertex = bodyVertices;
  let index = body.indices.length;
  for (const { spec, soup, side, front } of pieces) {
    const { positions, normals, colours, indices } = soup;
    const centre = [side * spec.x, spec.radius, spec.z];
    const kind = front ? WHEEL_KIND.front : WHEEL_KIND.rear;
    const count = positions.length / 3;
    for (let i = 0; i < count; i++) {
      // The left wheel is the right one turned by half a turn around the vertical axis.
      const turn = [side, 1, side];
      for (let c = 0; c < 3; c++) {
        const at = (vertex + i) * 3 + c;
        out.positions[at] = positions[i * 3 + c]! * turn[c]! + centre[c]!;
        out.normals[at] = normals[i * 3 + c]! * turn[c]!;
      }
      out.wheels.set(centre, (vertex + i) * 4);
      out.wheels[(vertex + i) * 4 + 3] = kind;
    }
    out.colours.set(colours, vertex * 4);
    if (own?.uvs) out.uvs.set(own.uvs, vertex * 2);
    for (let i = 0; i < indices.length; i++) out.indices[index++] = indices[i]! + vertex;
    vertex += count;
  }
  return out;
}
