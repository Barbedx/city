// Survey layer 7: flat roof triangles and wall pairs A,B,topA; topA,B,topB.
// The road cut can move roof fragments to the end of the layer. Do not reorder
// triangles: the facade stream addresses them by their original index.
const MIN_WALL_M = 2.4;
const BASEMENT_M = 0.5;
const TOLERANCE_M = 0.03; // Survey vertices are quantised to centimetres.
type Height = (x: number, z: number) => number | null;
interface RoofMove {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  eaves: number;
  dy: number;
}

// Group wall tops and roof triangles by shared XYZ vertices. Use the original
// three uint16 coordinates as a single exact integer key (48 bits).
function roofGroups(p: number[]) {
  const parent = new Map<number, number>();
  const key = (i: number) =>
    (Math.round(p[i]! * 50) * 65536 + Math.round(p[i + 1]! * 100)) * 65536 +
    Math.round(p[i + 2]! * 50);
  function root(k: number) {
    while (parent.has(k)) {
      const next = parent.get(k)!;
      if (parent.has(next)) parent.set(k, parent.get(next)!);
      k = next;
    }
    return k;
  }
  const group = (i: number) => root(key(i));
  for (let i = 0; i < p.length; i += 9) {
    // Only horizontal edges join a roof, never the bases of two buildings.
    if (p[i + 1] !== p[i + 7]) continue;
    const a = group(i),
      c = group(i + 6);
    if (c !== a) parent.set(c, a);
    if (p[i + 1] === p[i + 4]) {
      const b = group(i + 3);
      if (b !== a) parent.set(b, a);
    }
  }
  return group;
}

export function groundBuildings(p: number[], height: Height, paving?: Height) {
  const walls: number[] = [];
  const oldBases: number[] = [],
    grades: number[] = [];
  let needsRoof = false;
  for (let i = 0; i < p.length; i += 9) {
    if (p[i + 1] === p[i + 4] && p[i + 1] === p[i + 7]) continue;
    if (i + 18 > p.length || p[i] !== p[i + 6] || p[i + 2] !== p[i + 8] || p[i + 7] !== p[i + 16])
      continue;
    walls.push(i);
    for (const k of [i, i + 3]) {
      const old = p[k + 1]! + BASEMENT_M;
      oldBases.push(old);
      const x = p[k]!,
        z = p[k + 2]!;
      const road = paving?.(x, z);
      const y = height(x, z) ?? road ?? old;
      // The footing reaches the soil, even when only part of the wall borders a raised road.
      const grade = Math.max(y, road ?? y);
      grades.push(grade);
      if (Math.abs(y - old) > TOLERANCE_M) {
        p[k + 1] = y - BASEMENT_M;
        if (k !== i) p[i + 13] = p[k + 1]!;
        needsRoof = true;
      }
      if (grade - y > TOLERANCE_M || p[i + 7]! - grade < MIN_WALL_M - TOLERANCE_M) needsRoof = true;
    }
    i += 9;
  }
  if (!needsRoof) return [];
  const group = roofGroups(p);
  const roofs = new Map<number, RoofMove & { oldHigh: number; high: number }>();
  let j = 0;
  for (const i of walls) {
    const id = group(i + 6);
    let r = roofs.get(id);
    if (!r) {
      r = {
        x0: Infinity,
        z0: Infinity,
        x1: -Infinity,
        z1: -Infinity,
        eaves: p[i + 7]!,
        dy: 0,
        oldHigh: -Infinity,
        high: -Infinity,
      };
      roofs.set(id, r);
    }
    for (const k of [i, i + 3]) {
      r.oldHigh = Math.max(r.oldHigh, oldBases[j]!);
      r.high = Math.max(r.high, grades[j++]!);
      r.x0 = Math.min(r.x0, p[k]!);
      r.x1 = Math.max(r.x1, p[k]!);
      r.z0 = Math.min(r.z0, p[k + 2]!);
      r.z1 = Math.max(r.z1, p[k + 2]!);
    }
  }
  const moves: RoofMove[] = [];
  for (const r of roofs.values()) {
    const dy = Math.max(MIN_WALL_M + r.high - r.eaves, r.high - r.oldHigh);
    if (Math.abs(dy) > TOLERANCE_M) {
      r.dy = dy;
      moves.push(r);
    }
  }
  if (moves.length)
    for (let i = 0; i < p.length; i += 3) {
      const roof = roofs.get(group(i));
      if (roof) p[i + 1] = p[i + 1]! + roof.dy;
    }
  return moves;
}

// The optional pitched roof comes in a separate material stream. Its eaves
// overhang the walls and legacy packages leave a 23 cm gap below them.
export function fitPitchedRoofs(points: number[], moves: ReturnType<typeof groundBuildings>) {
  if (!moves.length) return;
  for (let i = 0; i < points.length; i += 9) {
    const y = Math.min(points[i + 1]!, points[i + 4]!, points[i + 7]!);
    const x = (points[i]! + points[i + 3]! + points[i + 6]!) / 3;
    const z = (points[i + 2]! + points[i + 5]! + points[i + 8]!) / 3;
    const move = moves.find(
      r =>
        x >= r.x0 - 0.2 &&
        x <= r.x1 + 0.2 &&
        z >= r.z0 - 0.2 &&
        z <= r.z1 + 0.2 &&
        y >= r.eaves - 0.35 &&
        y <= r.eaves + 0.25,
    );
    if (move) for (const j of [1, 4, 7]) points[i + j] = points[i + j]! + move.dy;
  }
}
