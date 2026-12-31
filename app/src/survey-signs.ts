import type { SurveyGeometry } from './survey-materials';

// art_streets.py stores one record per sign: foot XYZ, face normal XZ + 1, atlas cell, plate, 0.
export const SIGN = 50;
/** Earth over the asphalt of a lane (art_streets.py). */
export const EARTH = 51;
export const SIGN_FIELDS = 8;
const COLUMNS = 4;
const ROWS = 8;
/** One group per picture: whole cells first, then the quarters of the plate cell, turned. */
const CELL = 64;
const PLATE = CELL + COLUMNS * ROWS;
const PLATES = 12;
const PLATE_CELL = { column: 3, row: 7 };
const RING_CELL = 29;
const STEEL = 28;
const GUTTER = 2 / 256;
const POST_M = 0.045;
const FACE_M = 0.07;
const BACK_M = 0.055;
const TOP_M = 2.8;
/** Centre above the ground and size of a sign and of the plate under it, m. */
const FACE = { centre: 2.35, size: 0.85 };
const UNDER = { centre: 1.58, size: 0.55 };

export const isSign = (kind: number) => kind >= CELL && kind < PLATE + PLATES;

/** Texture corners of the two triangles left-right-top, in the order of `quad`. */
export function signUV(kind: number, vertex: number, result: number[]) {
  const corner = [0, 1, 2, 0, 2, 3][vertex % 6]!;
  let [u, v] = [corner === 1 || corner === 2 ? 1 : 0, corner >= 2 ? 0 : 1];
  let [column, row, part] = [(kind - CELL) % COLUMNS, Math.floor((kind - CELL) / COLUMNS), 1];
  if (kind >= PLATE) {
    const picture = Math.floor((kind - PLATE) / 4);
    // A picture turned clockwise shows at each corner the one that came before it.
    const from = (corner + (kind - PLATE)) % 4;
    [u, v] = [from === 1 || from === 2 ? 1 : 0, from >= 2 ? 0 : 1];
    part = 0.5;
    column = PLATE_CELL.column + (picture % 2) / 2;
    row = PLATE_CELL.row + Math.floor(picture / 2) / 2;
  }
  const inside = (t: number) => (GUTTER + t * (1 - 2 * GUTTER)) * part;
  result.push((column + inside(u)) / COLUMNS, 1 - (row + inside(v)) / ROWS);
}

/** Outlines of the backs, -1..1, so a sign seen from behind is grey metal and not a mirrored face. */
const round = Array.from({ length: 12 }, (_, i): [number, number] => {
  const a = (i / 12) * Math.PI * 2;
  return [Math.cos(a) * 0.93, Math.sin(a) * 0.93];
});
const SQUARE: [number, number][] = [
  [-0.93, -0.93],
  [0.93, -0.93],
  [0.93, 0.93],
  [-0.93, 0.93],
];
const OUTLINES: Record<number, [number, number][]> = {
  0: round,
  1: round,
  2: [
    [-0.92, -0.81],
    [0.92, -0.81],
    [0, 0.89],
  ],
  3: SQUARE,
  4: [
    [-0.92, 0.78],
    [0, -0.86],
    [0.92, 0.78],
  ],
  5: round,
  7: round,
  29: round,
};
const DIAMOND: [number, number][] = [
  [0, -0.93],
  [0.93, 0],
  [0, 0.93],
  [-0.93, 0],
];

export function streetSigns(
  groups: SurveyGeometry,
  values: Uint16Array,
  adapt?: (kind: number, positions: number[]) => number[],
) {
  const push = (kind: number, points: number[]) => {
    const batch = groups.get(kind) ?? [];
    batch.push(...points);
    groups.set(kind, batch);
  };
  for (let i = 0; i < values.length; i += SIGN_FIELDS) {
    const x = values[i]! / 50,
      ground = values[i + 1]! / 100,
      z = values[i + 2]! / 50;
    const nx = values[i + 3]! / 1000 - 1,
      nz = values[i + 4]! / 1000 - 1;
    const cell = values[i + 5]!,
      plate = values[i + 6]!;
    if (Math.abs(Math.hypot(nx, nz) - 1) > 0.01 || cell >= COLUMNS * ROWS || plate > PLATES + 1)
      throw Error('Invalid survey sign');
    // The cut at Okhtyrka moves or drops the foot; the whole sign follows it.
    const foot = [x, ground, z, x + 0.02, ground, z, x, ground, z + 0.02];
    const fitted = adapt ? adapt(SIGN, foot) : foot;
    if (fitted.length !== foot.length || fitted[0] !== x || fitted[2] !== z) continue;
    const y = fitted[1]!;
    // To the right of the driver who looks at the face.
    const [rx, rz] = [nz, -nx];
    const at = (across: number, up: number, out: number) => [
      x + rx * across + nx * out,
      y + up,
      z + rz * across + nz * out,
    ];
    const face = (kind: number, { centre, size }: typeof FACE) => {
      const h = size / 2;
      const [a, b, c, d] = [at(-h, centre - h, FACE_M), at(h, centre - h, FACE_M), at(h, centre + h, FACE_M), at(-h, centre + h, FACE_M)] as const; // prettier-ignore
      push(kind, [...a, ...b, ...c, ...a, ...c, ...d]);
    };
    const back = (outline: [number, number][], { centre, size }: typeof FACE) => {
      const p = outline.map(([u, v]) => at((u * size) / 2, centre + (v * size) / 2, BACK_M));
      for (let k = 1; k + 1 < p.length; k++) push(STEEL, [...p[0]!, ...p[k + 1]!, ...p[k]!]);
    };
    face(CELL + cell, FACE);
    back(OUTLINES[cell] ?? DIAMOND, FACE);
    if (plate === 1) {
      face(CELL + RING_CELL, UNDER);
      back(round, UNDER);
    } else if (plate) {
      face(PLATE + plate - 2, UNDER);
      back(SQUARE, UNDER);
    }
    const ring = [at(-POST_M, 0, -POST_M), at(POST_M, 0, -POST_M), at(POST_M, 0, POST_M), at(-POST_M, 0, POST_M)]; // prettier-ignore
    for (let k = 0; k < 4; k++) {
      const p = ring[k]!,
        q = ring[(k + 1) % 4]!;
      const [low, high] = [y - 0.45, y + TOP_M];
      const a = [p[0]!, low, p[2]!],
        b = [q[0]!, low, q[2]!],
        c = [q[0]!, high, q[2]!],
        d = [p[0]!, high, p[2]!];
      push(STEEL, [...a, ...b, ...c, ...a, ...c, ...d]);
    }
  }
}
