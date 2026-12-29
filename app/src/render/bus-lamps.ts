import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { BusShape } from '../bus/seats';
import type { BusDetails } from './bus-details';
import type { Colour } from './bus-parts';
import { vanBulb, vanLightDepth } from './minibus-nose';
import { HEAD_M } from './bus-windows';

const DARK: Colour = [0.058, 0.062, 0.068];
const EDGE: Colour = [0.193, 0.217, 0.237];
const METAL: Colour = [0.548, 0.598, 0.639];
const SILVER: Colour = [0.898, 0.928, 0.966];
const CLEAR: Colour = [0.78, 0.832, 0.858];
const RED: Colour = [0.731, 0.042, 0.018];
const AMBER: Colour = [1, 0.456, 0.012];
const WARM: Colour = [1, 0.903, 0.69];

const REFLECTOR_M = 0.078;
const LENS_M = 0.104;
const BLINK_M = 0.056;
const CORE_STEPS = 12;
const STILL_MPS = 0.1;
const BRAKE_MPS2 = 0.7;
const RELEASE_S = 0.14;
type Circuit = 'dipped' | 'main' | 'stop' | 'reverse' | 'marker';

function positions(
  shape: BusShape,
  visit: (x: number, y: number, d: number, r: number, c: Circuit) => void,
) {
  const { floor, van, width } = shape;
  for (const s of [-1, 1]) {
    for (const d of [-1, 1]) {
      const rear = d > 0;
      if (van) {
        const edge = width / 2;
        if (rear) {
          visit((edge - 0.075) * s, 1.1, d, 0.075, 'stop');
          visit((edge - 0.075) * s, 0.98, d, 0.06, 'reverse');
        } else {
          const bulb = vanBulb(shape);
          visit(bulb.x * s, bulb.y, d, 0.053, 'dipped');
        }
        continue;
      }
      const y = floor + (rear ? 0.167 : 0.218);
      visit(0.952 * s, y, d, 0.077, rear ? 'stop' : 'dipped');
      visit(0.787 * s, y, d, 0.064, rear ? 'reverse' : 'main');
      visit(1.078 * s, floor + HEAD_M + 0.096, d, 0.034, 'marker');
    }
  }
}

export function housings(m: BusDetails, shape: BusShape) {
  const end = shape.length / 2;
  for (const s of [-1, 1])
    for (const d of [-1, 1]) {
      const pitch = d < 0 ? 0 : Math.PI;
      const y = shape.floor + (d > 0 ? 0.167 : 0.218);
      m.pad(DARK, EDGE, [s * 0.932, y, d * (end + 0.045)], 0.511, 0.248, 0.055, pitch);
      m.pad(AMBER, DARK, [s * 1.104, y, d * (end + 0.081)], 0.114, 0.186, BLINK_M, pitch);
      for (let i = -1; i <= 1; i++)
        m.boxes.push([
          [0.83, 0.24, 0.013],
          0.006,
          0.115,
          0.008,
          s * 1.104 + i * 0.017,
          y,
          d * (end + 0.11),
        ]);
    }
  positions(shape, (x, y, d, r, c) => {
    const rim = c === 'marker' ? (d < 0 ? AMBER : RED) : c === 'stop' ? RED : CLEAR;
    const base = c === 'marker' ? 0 : REFLECTOR_M;
    // A flared reflector, chrome lip, gasket and convex lens.
    m.turn(
      [x, y, d * end],
      [0, 0, d],
      c === 'marker' ? 8 : 16,
      [
        [r * 1.08, base - 0.009, 0, DARK],
        [r * 1.08, base + 0.009, 0.55, METAL],
        [r * 0.97, base + 0.016, 0.975, SILVER],
        [r * 0.86, base + 0.005, 0.92, EDGE],
        [r * 0.785, base + 0.012, 0.44, rim],
        [r * 0.678, base + 0.021, 0.719, rim],
        [r * 0.49, base + 0.025, 1, rim],
      ],
      true,
    );
  });
}

/** Bright centres use one white texel inside the LED-board atlas. The signs,
 * plates and lamps still share one draw, including when a coach backs up. */
export function filaments(data: VertexData, shape: BusShape, u: number, v: number) {
  const pos = data.positions as number[],
    norm = data.normals as number[];
  const idx = data.indices as number[],
    uv = data.uvs as number[];
  const circuits: { base: number; light: Circuit; d: number }[] = [];
  positions(shape, (x, y, d, r, light) => {
    if (light === 'main') return;
    const base = pos.length / 3;
    circuits.push({ base, light, d });
    const depth = shape.van ? 0.022 : light === 'marker' ? 0.026 : LENS_M;
    for (let i = -1; i < CORE_STEPS; i++) {
      const radius = i < 0 ? 0 : r * 0.582;
      const angle = (Math.PI * 2 * i) / CORE_STEPS;
      const dx = radius * Math.cos(angle) * d,
        dy = radius * Math.sin(angle);
      const face = shape.van && d < 0 ? -vanLightDepth(shape, x + dx, y + dy) : depth;
      pos.push(x + dx, y + dy, d * (shape.length / 2 + face + (i < 0 ? 0.009 : 0)));
      norm.push(0, 0, d);
      uv.push(u, v);
      if (i >= 0) idx.push(base, base + 1 + ((i + 1) % CORE_STEPS), base + 1 + i);
    }
  });
  const color = new Float32Array((pos.length / 3) * 4).fill(1);
  // The retroreflective number plates sit below the lit destination signs.
  // Leave them dimmer than the bulbs that flank them.
  for (let i = 0; i < circuits[0]!.base; i++) {
    if (pos[3 * i + 1]! < shape.floor) color.fill(0.7, i * 4, i * 4 + 3);
  }
  data.colors = color;
  let previous = NaN;
  let hold = 0;
  let mask = -1;
  return (mesh: Mesh, lit: boolean, speed?: number) => {
    const current = speed === undefined ? NaN : Math.abs(speed);
    // Carry a braking pulse between simulation ticks. A steady cruising
    // speed after deceleration must release the brake lamps.
    const dt = Math.min(0.25, mesh.getEngine().getDeltaTime() / 1000 || 1 / 60);
    if (!(current <= previous)) hold = 0;
    else if (previous - current > dt * BRAKE_MPS2) hold = RELEASE_S;
    else hold = Math.max(0, hold - dt);
    const braking = current < STILL_MPS || hold > 0;
    previous = current;
    const reverse = speed !== undefined && speed < -STILL_MPS;
    const night = lit && speed !== undefined;
    const next = +night + +braking * 2 + +reverse * 4;
    if (next === mask) return;
    mask = next;
    for (const { base, light, d } of circuits) {
      const on = light === 'reverse' ? reverse : light === 'stop' ? night || braking : night;
      const brake = light === 'stop' && braking;
      const rgb =
        light === 'marker' ? (d < 0 ? AMBER : RED) : light === 'stop' ? RED : on ? WARM : CLEAR;
      const hot = brake
        ? 3.86
        : on
          ? light === 'marker'
            ? 1.68
            : light === 'stop'
              ? 1.56
              : 2.41
          : light === 'stop'
            ? 0.68
            : 0.53;
      for (let i = 0; i <= CORE_STEPS; i++) {
        const gain = i === 0 ? hot : hot * (on ? 0.623 : 0.829);
        for (let j = 0; j < 3; j++) color[(base + i) * 4 + j] = gain * rgb[j]!;
      }
    }
    mesh.updateVerticesData('color', color);
  };
}
