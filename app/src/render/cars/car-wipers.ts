// Parked rubber and raised steel arms. The existing UV pair holds the spindle X and
// blade height above the glass. Only moving wipers need to read the profile on the GPU.
import { partClassByte } from '../../traffic/car-parts';
import type { CarGeometryData } from '../../traffic/car-wheels';
import { WINDSCREENS } from './car-windscreens';

export const SPINDLE_M = 0.015;
export const LIFT_SCALE_M = 0.08;

/** Distance along the outward normal. Same bilinear interpolation as the vertex shader. */
export function windscreenDepth(row: Float32Array, x: number, u: number): number {
  const i = Math.min(3, (3 * Math.abs(x)) / row[4]!);
  const j = Math.max(0, Math.min(5, (5 * u) / row[5]!));
  const a = Math.min(2, Math.floor(i)),
    b = Math.min(4, Math.floor(j));
  const cell = 8 + b * 4 + a;
  const across = (k: number) => row[k]! + (i - a) * (row[k + 1]! - row[k]!);
  const low = across(cell);
  return low + (j - b) * (across(cell + 4) - low) + x * row[6]!;
}

export function carWipers(id: string): CarGeometryData | undefined {
  const screen = WINDSCREENS[id];
  if (!screen) return;
  const half = screen[4]!,
    rise = screen[5]!;
  const upY = screen[2]!,
    upZ = screen[3]!;
  const positions: number[] = [],
    normals: number[] = [],
    colours: number[] = [],
    indices: number[] = [],
    uvs: number[] = [];
  const sweep = screen[7]!;
  const offset = sweep > 2 ? 0.019 : 0.039;
  const build = (pivot: number, reach: number, park = 0) => {
    const cos = Math.cos(park),
      sin = Math.sin(park);
    // A rounded triangular section with a raised ridge. The strips share their vertices.
    const rail = (arm: boolean, steps: number) => {
      const start = positions.length / 3;
      const vertex = (r: number, t: number, lift: number, side: number) => {
        const x = pivot + cos * r - sin * t,
          u = SPINDLE_M + sin * r + cos * t;
        const d = windscreenDepth(screen, x, u) + lift;
        positions.push(x, screen[0]! + upY * u + upZ * d, screen[1]! + upZ * u - upY * d);
        const top = side === 0 ? 1 : 0.23;
        normals.push(-sin * side, upY * cos * side + upZ * top, upZ * cos * side - upY * top);
        const value = arm ? (side === 0 ? 63 : 36) : side === 0 ? 42 : 19;
        colours.push(value, value + 2, value + 5, partClassByte('wiper'));
        uvs.push(-1.5 - pivot * 0.25, -1 - lift / LIFT_SCALE_M);
      };
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const r = reach * (arm ? t * 0.54 : 0.08 + 0.92 * t);
        const centre = arm ? t * offset : offset + (t - 0.5) * 0.018;
        const lift = arm ? [0.002, 0.019, 0.012][i]! : 0.003;
        const width = arm ? 0.014 - 0.007 * t : 0.009;
        vertex(r, centre - width, lift, -1);
        vertex(
          r,
          centre,
          lift + (arm ? 0.019 - 0.008 * t : 0.012 + 0.004 * Math.sin(t * Math.PI)),
          0,
        );
        vertex(r, centre + width, lift, 1);
        if (i === 0) continue;
        const at = start + (i - 1) * 3;
        for (let k = 0; k < 3; k++) {
          const a = at + k,
            b = at + ((k + 1) % 3);
          indices.push(a, a + 3, b + 3, a, b + 3, b);
        }
      }
      const end = start + steps * 3;
      indices.push(start, start + 1, start + 2, end, end + 2, end + 1);
    };
    // Long blades and strongly crowned glass need two more bends to stay outside the pane.
    rail(false, reach > 0.73 || id === 'inster' || id === 'smart' ? 6 : 4);
    rail(true, 2);
  };
  if (sweep < 0)
    build(-0.91 * half, rise - 0.04, 1.44); // pickup, rests along the driver's pillar
  else if (sweep > 2)
    build(0, Math.min(half, rise) - 0.026); // one centre-mounted blade
  else {
    const reach = Math.min(0.907 * half, rise - 0.025);
    build(-0.902 * half, reach);
    build(0.04 * half, reach * 0.958);
  }
  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    colours: new Uint8Array(colours),
    uvs: new Float32Array(uvs),
    indices: new Uint32Array(indices),
    wheels: null,
  };
}
