// Fixed graduations live on the seat atlas. The two pointers share the existing
// route board mesh and its white texel, as well as a single upload with the blades.
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { cabOffset, DRIVER_X_M, routeBusModel, SHAPES } from '../bus/seats';
import type { BusKind } from '../bus/types';
import { engineHz, engineLoad } from '../drive/engine-speed';
import type { BusDetails } from './bus-details';
import { CAR_SPECS } from '../drive/car-specs';

export const DASH = {
  width: 0.46,
  height: 0.167,
  depth: 0.044,
  y: 0.873,
  fromNose: 0.498,
  rake: 0.384,
  widthPx: 224,
  heightPx: 54,
  spacingPx: 48,
};
const C = Math.cos(DASH.rake),
  S = Math.sin(DASH.rake);
const SPACING_M = (DASH.width * DASH.spacingPx) / DASH.widthPx;
const START = Math.PI * 0.75,
  SWEEP = Math.PI * 1.5;
const RANGE_M = 2.45;
const LIMIT_KMH = 120,
  LIMIT_RPM = 3000;
const RPM_PER_HZ = 20; // six-cylinder four-stroke diesel
const TICKS = 24;

// The bezel, spindle and pointer all use the same local origin and tilt.
export function gaugeBezels(m: BusDetails, floor: number, front: number) {
  const d = DASH.depth * 0.5;
  const axis = [0, S, C] as const;
  const edge = [0.52, 0.55, 0.57] as const;
  const cap = [0.21, 0.23, 0.26] as const;
  for (const sign of [-1, 1]) {
    const centre = [
      DRIVER_X_M + sign * SPACING_M,
      floor + DASH.y + d * S,
      front + DASH.fromNose + d * C,
    ] as const;
    m.turn(centre, axis, 24, [
      [0.061, -0.002, 0, edge],
      [0.0595, 0.004, 0.8, edge],
      [0.058, 0.001, -0.8, cap],
    ]);
    m.turn(
      centre,
      axis,
      8,
      [
        [0.006, -0.001, 0, cap],
        [0.005, 0.006, 0.93, edge],
      ],
      true,
    );
  }
}

export function busScales(pen: CanvasRenderingContext2D) {
  const aspect = (DASH.height * DASH.widthPx) / (DASH.width * DASH.heightPx);
  for (const side of [-1, 1]) {
    const x = 128 + side * DASH.spacingPx;
    const max = side === 1 ? LIMIT_KMH : LIMIT_RPM / 100;
    pen.save();
    pen.translate(x, 219);
    pen.scale(aspect, 1);
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    pen.font = 'bold 5px sans-serif';
    pen.fillStyle = '#efe6d3';
    pen.fillText(side === 1 ? 'км/год' : '×100', 0, 8, 18);
    for (let n = 0; n <= TICKS; n++) {
      const a = START + (SWEEP * n) / TICKS;
      pen.fillStyle = side < 0 && n > 20 ? '#ff6439' : '#f3edc6';
      const major = n % 4 === 0;
      for (let i = 0; i < (major ? 4 : 2); i++)
        pen.fillRect((18 - i) * Math.cos(a) - 0.45, (18 - i) * Math.sin(a) - 0.45, 0.9, 1);
      if (major) pen.fillText(String((n * max) / TICKS), 11 * Math.cos(a), 11 * Math.sin(a), 8.5);
    }
    pen.restore();
  }
}

export function busNeedles(data: VertexData, kind: BusKind, u: number, v: number) {
  const shape = SHAPES[kind],
    mass = CAR_SPECS[routeBusModel(kind)]!.mass;
  const pos = data.positions as number[],
    norm = data.normals as number[];
  const uv = data.uvs as number[],
    idx = data.indices as number[];
  const start = pos.length;
  for (let needle = 0; needle < 2; needle++) {
    const first = pos.length / 3;
    for (let i = 0; i < 4; i++) {
      pos.push(0, 0, 0);
      norm.push(0, S, C);
      uv.push(u, v);
    }
    idx.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }
  const depth = DASH.depth * 0.5 + 0.003;
  const offset = cabOffset(shape);
  const cx = DRIVER_X_M + offset.x;
  const cy = offset.y + shape.floor + DASH.y + depth * S;
  const cz = offset.z + DASH.fromNose - shape.length / 2 + depth * C;
  const scan = (RANGE_M + Math.hypot(cx, cz)) ** 2;
  function point(side: number, reading: number) {
    const a = START + SWEEP * reading,
      c = Math.cos(a),
      s = Math.sin(a);
    let i = start + (side < 0 ? 0 : 12);
    const out = data.positions!;
    for (let j = 0; j < 4; j++) {
      const tip = j === 1 || j === 2;
      const length = tip ? 0.051 : -0.008;
      const edge = (j < 2 ? -1 : 1) * (tip ? 0.0012 : 0.0025);
      const down = s * length + c * edge;
      out[i++] = cx + side * SPACING_M + c * length - s * edge;
      out[i++] = cy - C * down;
      out[i++] = cz + S * down;
    }
  }
  let pace = 0,
    rpm = 0;
  return {
    park() {
      const colours = data.colors as Float32Array;
      for (let i = 0; i < 8; i++) colours.set([2.4, 0.15, 0.035, 1], (start / 3 + i) * 4);
      point(-1, 0);
      point(1, 0);
    },
    update(root: Mesh, speed?: number, throttle?: number) {
      const eye = root.getScene().activeCamera?.globalPosition;
      if (!eye) return false;
      const dx = eye.x - root.position.x,
        dz = eye.z - root.position.z;
      if (dx * dx + dz * dz > scan) return false;
      const c = Math.cos(root.rotation.y),
        s = Math.sin(root.rotation.y);
      if (
        (dx - c * cx - s * cz) ** 2 +
          (dz + s * cx - c * cz) ** 2 +
          (eye.y - root.position.y - cy) ** 2 >
        RANGE_M ** 2
      )
        return false;
      // Sub-tick changes smaller than a quarter of a pixel do not need an upload.
      const kmh = Math.min(LIMIT_KMH, Math.round(Math.abs(speed ?? 0) * 3.6 * 4) / 4);
      const revs =
        speed === undefined
          ? 0
          : Math.min(
              LIMIT_RPM,
              Math.round((engineHz(speed, mass, engineLoad(speed, throttle)) * RPM_PER_HZ) / 5) * 5,
            );
      if (kmh === pace && rpm === revs) return false;
      pace = kmh;
      rpm = revs;
      point(-1, rpm / LIMIT_RPM);
      point(1, pace / LIMIT_KMH);
      return true;
    },
  };
}
