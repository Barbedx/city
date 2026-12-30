import { CAR_CABINS, carpetHeight } from '../../traffic/car-cabin';
import { bodyDropM, partClassByte } from '../../traffic/car-parts';
import type { CarGeometryData } from '../../traffic/car-wheels';

// The 2104 shell closes the whole greenhouse with a horizontal panel at the
// belt line. Its fixed binnacle and steering assembly float above that panel. Keep
// both on distant models, where they contribute to the shade behind the glass.
export function clearWagonCabin(body: CarGeometryData): CarGeometryData {
  const { indices, positions: p, colours } = body;
  const inside = new Uint8Array(p.length / 3);
  const sheet = partClassByte('body');
  for (let i = 0; i < inside.length; i++) {
    if (colours[4 * i + 3] !== sheet) continue;
    const x = p[3 * i]!,
      y = p[3 * i + 1]!,
      z = p[3 * i + 2]!;
    if (Math.abs(x) < 0.788 && y > 1.037 && y < 1.044 && z > -0.963 && z < 1.945) inside[i] = 1;
    if (x > -0.646 && x < -0.18 && y > 1.016 && y < 1.235 && z > -0.76 && z < -0.587) inside[i] = 2;
    if (Math.abs(x) < 0.647 && y > 0.945 && y < 1.185 && z > -1.033 && z < -0.769) inside[i] = 3;
  }
  const clean = new Uint32Array(indices.length);
  let count = 0,
    shelf = 0,
    wheel = 0,
    dash = 0;
  for (let k = 0; k < indices.length; k += 3) {
    const a = indices[k]!,
      b = indices[k + 1]!,
      c = indices[k + 2]!;
    const part = inside[a];
    const binnacle = part === 3 && Math.max(p[a * 3 + 2]!, p[b * 3 + 2]!, p[c * 3 + 2]!) >= -0.84;
    if (part && (part !== 3 || binnacle) && inside[b] === part && inside[c] === part) {
      if (part === 1) shelf++;
      else if (part === 2) wheel++;
      else dash++;
    } else {
      clean[count++] = a;
      clean[count++] = b;
      clean[count++] = c;
    }
  }
  // Recognise the coarse, full and smoothed meshes. Never cut into a newer shell.
  if (!(
    (shelf === 7 && wheel === 13 && dash === 24) ||
    (shelf === 14 && ((wheel === 104 && dash === 51) || (wheel === 120 && dash === 55)))
  ))
    return body;
  return { ...body, indices: clean.subarray(0, count) };
}

// Upper corners of the dark box baked by tools/cars/details.ts to close the arches.
// Half length and top in metres, before suspension drop. The detailed cabin has its own floor.
const CORE: Record<string, [number, number]> = {
  vaz2107: [1.651, 0.589],
  vaz2101: [1.616, 0.542],
  vaz2104: [1.832, 0.634],
  samara: [1.583, 0.515],
  tavria: [1.434, 0.607],
  nexia: [1.818, 0.562],
  octavia: [1.826, 0.681],
  gazelle: [1.98, 0.803],
};
const TOLERANCE_M = 0.002;
const BELOW_CARPET_M = 0.015;

export function clearFootwell(body: CarGeometryData, id: string): CarGeometryData {
  const core = CORE[id];
  const cabin = CAR_CABINS[id];
  if (!core || !cabin) return body;
  const { positions: p, colours, indices } = body;
  const [end, top] = core;
  const floor = carpetHeight(cabin) + bodyDropM(id) - BELOW_CARPET_M;
  const trim = partClassByte('trim');
  for (let i = 0; i < p.length; i += 3) {
    if (colours[(i / 3) * 4 + 3] !== trim) continue;
    if (
      Math.abs(Math.abs(p[i + 2]!) - end) < TOLERANCE_M &&
      Math.abs(p[i + 1]! - top) < TOLERANCE_M
    )
      p[i + 1] = floor;
  }
  if (id !== 'nexia') return body;
  // A separate double-sided shelf at the belt line on the original Nexia.
  const shelf = (v: number) =>
    Math.abs(p[3 * v + 1]! - 0.7407) < TOLERANCE_M &&
    Math.abs(p[3 * v]!) < 0.81 &&
    p[3 * v + 2]! > -0.9 &&
    p[3 * v + 2]! < 1.67;
  const clean = new Uint32Array(indices.length);
  let n = 0;
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i]!,
      b = indices[i + 1]!,
      c = indices[i + 2]!;
    if (shelf(a) && shelf(b) && shelf(c)) continue;
    clean[n++] = a;
    clean[n++] = b;
    clean[n++] = c;
  }
  return n === indices.length - 12 ? { ...body, indices: clean.subarray(0, n) } : body;
}

/** The seal of a windscreen is this near its edge, a panel across it is not, m. */
const SEAL_M = 0.1;
const PANEL_WIDTH_M = 0.5;
/** Glass in the open, sRGB (GLASS_TINT of car-pack.ts). */
const GLASS_SHADE = 14;

/** The coarsest Samara and Octavia have a dark panel for a windscreen: make it glass. */
export function glazeScreen(body: CarGeometryData, id: string): CarGeometryData {
  const cabin = CAR_CABINS[id];
  if (!cabin) return body;
  const { positions: p, colours, indices } = body;
  const trim = partClassByte('trim');
  const panels: number[] = [];
  for (let i = 0; i < indices.length; i += 3) {
    const corners = indices.subarray(i, i + 3);
    if (colours[corners[0]! * 4 + 3] !== trim) continue;
    const reach = (axis: number): [number, number] => {
      const values = Array.from(corners, v => p[v * 3 + axis]!);
      return [Math.min(...values), Math.max(...values)];
    };
    const [left, right] = reach(0);
    const [low, high] = reach(1);
    if (right - left >= PANEL_WIDTH_M && low <= cabin.eye - SEAL_M && high >= cabin.eye + SEAL_M)
      panels.push(i);
  }
  if (!panels.length) return body;
  // Corners of their own: the seal keeps those it shares with the panel.
  const from = panels.flatMap(i => [...indices.subarray(i, i + 3)]);
  const first = p.length / 3;
  const grown = <T extends Float32Array | Uint8Array>(values: T, size: number): T => {
    const out = new (values.constructor as new (length: number) => T)(
      values.length + from.length * size,
    );
    out.set(values);
    from.forEach((v, k) =>
      out.set(values.subarray(v * size, (v + 1) * size), values.length + k * size),
    );
    return out;
  };
  const made = {
    ...body,
    positions: grown(p, 3),
    normals: grown(body.normals, 3),
    uvs: body.uvs && grown(body.uvs, 2),
    colours: grown(colours, 4),
    wheels: body.wheels && grown(body.wheels, 4),
    indices: indices.slice(),
  };
  const glass = [GLASS_SHADE, GLASS_SHADE, GLASS_SHADE, partClassByte('glass')];
  from.forEach((_, k) => made.colours.set(glass, (first + k) * 4));
  panels.forEach((i, k) =>
    made.indices.set(
      [0, 1, 2].map(j => first + k * 3 + j),
      i,
    ),
  );
  return made;
}
