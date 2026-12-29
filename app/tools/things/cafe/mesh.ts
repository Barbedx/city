// Flat painted faces of one model: every face keeps its own corners, so edges stay crisp.
import { Document, NodeIO } from '@gltf-transform/core';
import { areaNormal, cross, dot, sub, unit, type Triangle, type Vec3 } from '../../cars/soup';
import { skyAccess } from '../../cars/visibility';

/** A face of the canvas takes the paint of the instance: its own colour is only light and dark. */
export const CANVAS = 'canvas';
/** A scanned surface of the town by its name in the model kit, laid on in metres. */
export interface Scan {
  scan: string;
}
export type Paint = number | typeof CANVAS | Scan;

const UP: Vec3 = [0, 1, 0];
const isScan = (paint: Paint): paint is Scan => typeof paint === 'object';

/** Light that reaches a corner the sky does not see. */
const DARKEST = 0.43;

const linear = (hex: number): Vec3 =>
  [16, 8, 0].map(shift => {
    // Exactly sRGB: the game reads the name of the canvas back from its colour.
    const v = ((hex >> shift) & 255) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  }) as Vec3;

export class Mesh {
  readonly #triangles: Triangle[] = [];
  readonly #paints: Paint[] = [];

  get count(): number {
    return this.#triangles.length;
  }

  /** A convex face, counter-clockwise from its front. */
  face(paint: Paint, ...points: Vec3[]): void {
    for (let i = 2; i < points.length; i++) {
      const corners = [points[0]!, points[i - 1]!, points[i]!].map(p => ({
        p,
        n: [0, 0, 0],
        uv: [0, 0],
      })) as Triangle['corners'];
      const triangle: Triangle = { corners, material: 'paint', image: -1 };
      const normal = unit(areaNormal(triangle));
      for (const corner of corners) corner.n = normal;
      this.#triangles.push(triangle);
      this.#paints.push(paint);
    }
  }

  /** Both sides of a cloth: a second layer below the first has a shade of its own. */
  cloth(paint: Paint, lining: Paint, ...points: Vec3[]): void {
    this.face(paint, ...points);
    const [a, b, c] = points as [Vec3, Vec3, Vec3];
    const n = unit(cross(sub(b, a), sub(c, a)));
    const inside = points.map(p => p.map((v, i) => v - 0.012 * n[i]!) as Vec3);
    this.face(lining, ...inside.reverse());
  }

  /** A box around `middle` (its bottom), turned by `yaw`; `slant` moves the top along its z. */
  box(
    paint: Paint,
    [x, y, z]: Vec3,
    [w, h, d]: Vec3,
    { yaw = 0, slant = 0, bottom = false }: { yaw?: number; slant?: number; bottom?: boolean } = {},
  ): void {
    const [cos, sin] = [Math.cos(yaw), Math.sin(yaw)];
    const at = (i: number, j: number, k: number): Vec3 => {
      const u = i * (w / 2);
      const v = k * (d / 2) + j * slant;
      return [x + u * cos + v * sin, y + j * h, z - u * sin + v * cos];
    };
    this.face(paint, at(-1, 0, 1), at(1, 0, 1), at(1, 1, 1), at(-1, 1, 1));
    this.face(paint, at(1, 0, -1), at(-1, 0, -1), at(-1, 1, -1), at(1, 1, -1));
    this.face(paint, at(1, 0, 1), at(1, 0, -1), at(1, 1, -1), at(1, 1, 1));
    this.face(paint, at(-1, 0, -1), at(-1, 0, 1), at(-1, 1, 1), at(-1, 1, -1));
    this.face(paint, at(-1, 1, 1), at(1, 1, 1), at(1, 1, -1), at(-1, 1, -1));
    if (bottom) this.face(paint, at(-1, 0, -1), at(1, 0, -1), at(1, 0, 1), at(-1, 0, 1));
  }

  /** A stroke of a brush on a wall: `right` runs along the wall, up is up. */
  stroke(
    paint: Paint,
    middle: Vec3,
    right: Vec3,
    points: readonly (readonly [number, number])[],
    width: number,
  ): void {
    const place = (u: number, v: number): Vec3 => [
      middle[0] + right[0] * u,
      middle[1] + v,
      middle[2] + right[2] * u,
    ];
    for (let i = 1; i < points.length; i++) {
      const [ax, ay] = points[i - 1]!;
      const [bx, by] = points[i]!;
      const long = Math.hypot(bx - ax, by - ay);
      const [ex, ey] = [(((bx - ax) / long) * width) / 2, (((by - ay) / long) * width) / 2];
      this.face(
        paint,
        place(ax - ex + ey, ay - ey - ex),
        place(bx + ex + ey, by + ey - ex),
        place(bx + ex - ey, by + ey + ex),
        place(ax - ex - ey, ay - ey + ex),
      );
    }
  }

  async glb(title: string, canvas: string): Promise<Uint8Array> {
    const corners = this.#triangles.flatMap(t => t.corners);
    const light = skyAccess(
      this.#triangles,
      corners.map(c => c.p),
      corners.map(c => c.n),
    );
    const doc = new Document();
    const buffer = doc.createBuffer();
    const mesh = doc.createMesh(title);
    const nameOf = (paint: Paint): string =>
      isScan(paint) ? paint.scan : paint === CANVAS ? canvas : 'paint';
    for (const name of new Set(this.#paints.map(nameOf))) {
      const positions: number[] = [];
      const normals: number[] = [];
      const colours: number[] = [];
      const places: number[] = [];
      const indices: number[] = [];
      const scanned = this.#paints.some(paint => isScan(paint) && paint.scan === name);
      const seen = new Map<string, number>();
      corners.forEach(({ p, n }, i) => {
        const paint = this.#paints[Math.floor(i / 3)]!;
        if (nameOf(paint) !== name) return;
        const shade = DARKEST + (1 - DARKEST) * light[i]!;
        const colour = (typeof paint === 'number' ? linear(paint) : [1, 1, 1]).map(v =>
          Math.round(255 * v * shade),
        );
        const key = [...p, ...n].map(v => v.toFixed(4)).join() + colour.join();
        let at = seen.get(key);
        if (at === undefined) {
          seen.set(key, (at = seen.size));
          positions.push(...p);
          normals.push(...n);
          colours.push(...colour, 255);
          // Along the wall and up it; a roof is measured along its slope.
          const right = Math.abs(n[1]) > 0.999 ? ([1, 0, 0] as Vec3) : unit(cross(UP, n));
          places.push(dot(p, right), dot(p, cross(n, right)));
        }
        indices.push(at);
      });
      if (!indices.length) continue;
      const material = doc
        .createMaterial(name)
        .setMetallicFactor(0)
        .setRoughnessFactor(0.8)
        .setDoubleSided(true);
      const hex = name.split('__')[1];
      if (hex) material.setBaseColorFactor([...linear(parseInt(hex, 16)), 1]);
      const attribute = (
        array: Float32Array<ArrayBuffer> | Uint8Array<ArrayBuffer> | Uint16Array<ArrayBuffer>,
        type: 'VEC2' | 'VEC3' | 'VEC4' | 'SCALAR',
      ) => doc.createAccessor().setBuffer(buffer).setType(type).setArray(array);
      const primitive = doc
        .createPrimitive()
        .setMaterial(material)
        .setAttribute('POSITION', attribute(new Float32Array(positions), 'VEC3'))
        .setAttribute('NORMAL', attribute(new Float32Array(normals), 'VEC3'))
        .setIndices(attribute(new Uint16Array(indices), 'SCALAR'));
      // The game takes a part with colours for a painted one: scans bring their place instead.
      if (scanned)
        primitive.setAttribute('TEXCOORD_0', attribute(new Float32Array(places), 'VEC2'));
      else
        primitive.setAttribute(
          'COLOR_0',
          attribute(new Uint8Array(colours), 'VEC4').setNormalized(true),
        );
      mesh.addPrimitive(primitive);
    }
    doc.createScene().addChild(doc.createNode(title).setMesh(mesh));
    return new NodeIO().writeBinary(doc);
  }
}
