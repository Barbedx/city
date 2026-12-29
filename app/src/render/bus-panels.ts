// The continuous skirt and its wheel openings, in the same mesh as the windows and cabin.
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { WING_M, vanWingHeight } from './minibus-nose';
import { COWL_M } from './bus-windows';
import { busAxles } from '../bus/ground';
import type { BusShape } from '../bus/seats';
import type { Colour } from './bus-parts';

export const WHEEL_M = 0.48;
export const wheelRadius = (shape: BusShape) => (shape.van ? 0.356 : WHEEL_M);
const ARCH_STEPS = 10;
const RUBBER: Colour = [0.048, 0.052, 0.061];
const RETURN_M = 0.11;

type Point = readonly [number, number, number];
type Span = readonly [number, number];

export function busPanels(
  shape: BusShape,
  right: Span[],
  sill: number,
  colour: Colour,
  left: Span[] = [[-shape.length / 2, shape.length / 2]],
): VertexData {
  const { width, length } = shape;
  const floor = shape.floor;
  const axles = busAxles(length);
  const radius = wheelRadius(shape),
    arch = radius + 0.075;
  const positions: number[] = [],
    normals: number[] = [],
    indices: number[] = [],
    colours: number[] = [];
  const bottom = Math.max(0.19, floor - 0.31);
  const top = floor + sill;
  function side(s: number, spans: Span[]) {
    const sheet = (s * width) / 2;
    function quad(a: Point, b: Point, c: Point, d: Point, rgb: Colour, normal: Point) {
      const start = positions.length / 3;
      for (const p of [a, b, c, d]) {
        positions.push(...p);
        normals.push(...normal);
        const shade = 0.63 + 0.37 * Math.min(1, (p[1] - bottom) / (top - bottom));
        colours.push(rgb[0] * shade, rgb[1] * shade, rgb[2] * shade, 1);
      }
      if (s > 0) indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
      else indices.push(start, start + 2, start + 1, start, start + 3, start + 2);
    }
    const head = vanWingHeight(length);
    const upper = (z: number) =>
      shape.van
        ? Math.min(
            top,
            head + (Math.max(0, z + length / 2 - WING_M) * (top - head)) / (COWL_M - WING_M),
          )
        : top;
    function panel(z0: number, y0: number, z1: number, y1: number) {
      if (z0 !== z1)
        quad(
          [sheet, y0, z0],
          [sheet, y1, z1],
          [sheet, upper(z1), z1],
          [sheet, upper(z0), z0],
          colour,
          [s, 0, 0],
        );
      // Rolled moulding around the opening and a dark inward return into the wheel well.
      const length = Math.hypot(z1 - z0, y1 - y0);
      if (!length) return;
      const dy = (z1 - z0) / length,
        dz = (y0 - y1) / length;
      const edge: Point = [sheet + s * 0.016, y0, z0],
        end: Point = [sheet + s * 0.016, y1, z1];
      const lip = 0.035;
      quad(
        edge,
        end,
        [sheet, y1 + lip * dy, z1 + lip * dz],
        [sheet, y0 + lip * dy, z0 + lip * dz],
        RUBBER,
        [s, 0, 0],
      );
      quad([sheet - s * RETURN_M, y0, z0], [sheet - s * RETURN_M, y1, z1], end, edge, RUBBER, [
        0,
        -dy,
        -dz,
      ]);
    }
    for (const [edge, to] of spans) {
      const from = shape.van ? Math.max(edge, -length / 2 + WING_M) : edge;
      let start = from;
      const withinSpan = (a: number, h0: number, b: number, h1: number) => {
        if (a === b) {
          if (a >= from && a <= to) panel(a, h0, a, h1);
          return;
        }
        const z0 = Math.max(a, from);
        const z1 = Math.min(b, to);
        if (z1 <= z0) return;
        const rise = (h1 - h0) / (b - a);
        const at = (z: number) => h0 + (z - a) * rise;
        const cowl = COWL_M - length / 2;
        if (shape.van && z0 < cowl && z1 > cowl) {
          panel(z0, at(z0), cowl, at(cowl));
          panel(cowl, at(cowl), z1, at(z1));
        } else panel(z0, at(z0), z1, at(z1));
      };
      for (const axle of axles) {
        if (axle + arch < from || axle - arch > to) continue;
        let z = axle - arch,
          y = radius;
        withinSpan(start, bottom, z, bottom);
        withinSpan(z, bottom, z, y);
        for (let i = 1; i <= ARCH_STEPS; i++) {
          const angle = (Math.PI * i) / ARCH_STEPS;
          const nextZ = axle - arch * Math.cos(angle),
            nextY = radius + arch * Math.sin(angle);
          withinSpan(z, y, nextZ, nextY);
          z = nextZ;
          y = nextY;
        }
        withinSpan(z, y, z, bottom);
        start = z;
      }
      withinSpan(start, bottom, to, bottom);
    }
  }
  side(-1, left);
  side(1, right);
  const result = new VertexData();
  result.positions = new Float32Array(positions);
  result.normals = new Float32Array(normals);
  result.indices = new Uint16Array(indices);
  result.colors = new Float32Array(colours);
  return result;
}
