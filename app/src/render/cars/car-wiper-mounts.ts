// Keep the distant model intact. Only the nearest LOD exchanges the fixed wiper islands for
// articulated arms. The four older shells share their material with sheet metal and glass.
import { partClassByte } from '../../traffic/car-parts';
import type { CarGeometryData } from '../../traffic/car-wheels';

// Fixed assemblies in the source files, in mm. Check the expected number of faces so a
// replacement asset with different trim keeps its own blades until it has been fitted.
type Mount = readonly [
  faces: number,
  x: number,
  y: number,
  z: number,
  X: number,
  Y: number,
  Z: number,
];
const MOUNTS: Readonly<Record<string, Mount>> = {
  vaz2107: [298, -571, 984, -1071, 356, 1072, -908],
  vaz2104: [470, -557, 1056, -1124, 550, 1201, -1004],
  nexia: [1399, -524, 930, -978, 672, 1024, -813],
  octavia: [467, -624, 902, -1189, 656, 989, -994],
  bogdan: [838, -804, 1168, -3707, 786, 1475, -3644],
  jetta: [44, -555, 1050, -939, 555, 1166, -815],
  inster: [44, -503, 1075, -1023, 503, 1217, -915],
  enyaq: [44, -587, 1130, -980, 587, 1264, -839],
  jimny: [44, -462, 1146, -622, 462, 1302, -581],
  microlino: [44, -434, 938, -972, 434, 1110, -887],
  smart: [44, -516, 1017, -620, 516, 1163, -515],
  'octavia-combi': [44, -567, 1005, -892, 567, 1130, -756],
  'passat-b3': [44, -532, 973, -902, 532, 1098, -773],
  cabriolet: [44, -553, 1013, -965, 553, 1118, -849],
  'police-duster': [44, -562, 1161, -792, 562, 1332, -699],
  'police-corolla': [44, -552, 948, -927, 552, 1097, -790],
};
const EDGE_MM = 4;

/** The meshes split vertices at material and normal seams. Flood from the surrounding
 * body across coincident positions as well, so no keyed section of its skin is removed. */
export function withoutFixedWipers(body: CarGeometryData, id: string): CarGeometryData | null {
  const mount = MOUNTS[id];
  if (!mount) return body;
  const [faces, x, y, z, X, Y, Z] = mount;
  const { positions: p, colours, indices } = body;
  const part = partClassByte(
    ['vaz2107', 'vaz2104', 'nexia', 'bogdan'].includes(id) ? 'body' : 'trim',
  );
  const inside = new Uint8Array(p.length / 3);
  for (let v = 0; v < inside.length; v++) {
    if (colours[v * 4 + 3] !== part) continue;
    const a = p[3 * v]! * 1000,
      b = p[3 * v + 1]! * 1000,
      c = p[3 * v + 2]! * 1000;
    if (
      a >= x - EDGE_MM &&
      a <= X + EDGE_MM &&
      b >= y - EDGE_MM &&
      b <= Y + EDGE_MM &&
      c >= z - EDGE_MM &&
      c <= Z + EDGE_MM
    )
      inside[v] = 1;
  }
  const candidates: number[] = [];
  const attached = new Set<number>();
  // Three signed 16-bit coordinates in 0.1 mm units, exact in a JS number.
  const key = (v: number) =>
    Math.round(p[v * 3]! * 1e4) +
    Math.round(p[v * 3 + 1]! * 1e4) * 65536 +
    Math.round(p[v * 3 + 2]! * 1e4) * 4294967296;
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i]!,
      b = indices[i + 1]!,
      c = indices[i + 2]!;
    if (inside[a] && inside[b] && inside[c]) candidates.push(i);
    else {
      if (inside[a]) attached.add(key(a));
      if (inside[b]) attached.add(key(b));
      if (inside[c]) attached.add(key(c));
    }
  }
  if (candidates.length > faces) {
    for (;;) {
      const size = attached.size;
      for (const i of candidates) {
        const a = key(indices[i]!),
          b = key(indices[i + 1]!),
          c = key(indices[i + 2]!);
        if (attached.has(a) || attached.has(b) || attached.has(c)) attached.add(a).add(b).add(c);
      }
      if (size === attached.size) break;
    }
  }
  const remove = candidates.filter(i => !attached.has(key(indices[i]!)));
  if (remove.length !== faces) return null;
  const kept = new Uint32Array(indices.length - faces * 3);
  let first = 0,
    at = 0;
  for (const i of remove) {
    kept.set(indices.subarray(first, i), at);
    at += i - first;
    first = i + 3;
  }
  kept.set(indices.subarray(first), at);
  return { ...body, indices: kept };
}
