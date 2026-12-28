// The folding hard roof of the convertible: which pieces of the shell move, and how they travel
// into the boot. The model tool marks the pieces, the vertex shader moves them. Pure.

/** Written into the spare bits of the part class byte (car-parts.ts) and of the vertex code. */
export const ROOF_PIECE = { none: 0, front: 1, rear: 2, window: 3, lid: 4 } as const;
export type RoofPiece = Exclude<keyof typeof ROOF_PIECE, 'none'>;
/** Values of a piece in one part class byte. */
export const ROOF_PIECES = 8;
/** Steps between a closed (0) and an open (1) roof in the row of a car. */
export const ROOF_STEPS = 1000;

const FOLDING = new Set(['cabriolet']);
export const hasFoldingRoof = (model: string | undefined): boolean =>
  model !== undefined && FOLDING.has(model);

type Interval = readonly [from: number, to: number];
interface Path {
  /** Axis across the car the piece turns about, m. */
  pivot: readonly [y: number, z: number];
  /** Whole turn, rad; negative lifts the front edge. */
  turn: number;
  /** Where the pivot ends up, m. */
  shift: readonly [y: number, z: number];
  /** Extra height in the middle of the way, m. */
  lift: number;
  /** Shares of the whole folding in which the piece leaves, and in which it returns. */
  leaves: Interval;
  returns?: Interval;
}

const PATHS: Readonly<Record<Exclude<RoofPiece, 'window'>, Path>> = {
  front: { pivot: [1.37, 0.1], turn: 0, shift: [-0.58, 1.43], lift: 0.72, leaves: [0.34, 0.82] },
  rear: { pivot: [1.02, 1.34], turn: -3.05, shift: [-0.1, -0.34], lift: 0.06, leaves: [0.22, 0.66] },
  lid: { pivot: [1, 2.09], turn: -1.42, shift: [0, 0], lift: 0, leaves: [0.04, 0.3], returns: [0.8, 1] },
}; // prettier-ignore

/** The side windows sink along their lean until nothing stands above the belt, m. */
const WINDOW = { top: 1.43, belt: 0.965, lean: 0.5, leaves: [0, 0.2] } as const;

const f = (value: number): string => value.toFixed(5);
const eased = ([from, to]: Interval): string => `smoothstep(${f(from)}, ${f(to)}, t)`;

const branch = (piece: RoofPiece, body: string): string =>
  `if (piece == ${ROOF_PIECE[piece]}) { ${body} }`;

function pathGlsl(piece: keyof typeof PATHS): string {
  const { pivot, turn, shift, lift, leaves, returns } = PATHS[piece];
  return branch(
    piece,
    `float s = ${eased(leaves)}${returns ? ` - ${eased(returns)}` : ''};
    pivot = vec2(${pivot.map(f)}); angle = ${f(turn)} * s;
    move = vec2(${shift.map(f)}) * s + vec2(${f(lift)} * sin(3.14159265 * s), 0.0);`,
  );
}

/** `foldRoof`: moves a point and its normal; `t` 0 closed … 1 open. */
export const ROOF_GLSL = `
void foldRoof(int piece, float t, inout vec3 p, inout vec3 n) {
  if (piece == ${ROOF_PIECE.window}) {
    float top = mix(${f(WINDOW.top)}, ${f(WINDOW.belt)}, ${eased(WINDOW.leaves)});
    float drop = max(0.0, p.y - top);
    p.y -= drop;
    p.x += sign(p.x) * ${f(WINDOW.lean)} * drop;
    return;
  }
  vec2 pivot = vec2(0.0), move = vec2(0.0);
  float angle = 0.0;
  ${(['front', 'rear', 'lid'] as const).map(pathGlsl).join('\n  ')}
  float s = sin(angle), c = cos(angle);
  vec2 q = p.yz - pivot;
  p.yz = pivot + move + vec2(c * q.x + s * q.y, c * q.y - s * q.x);
  n.yz = vec2(c * n.y + s * n.z, c * n.z - s * n.y);
}
`;

const ease = ([from, to]: Interval, t: number): number => {
  const k = Math.min(1, Math.max(0, (t - from) / (to - from)));
  return k * k * (3 - 2 * k);
};

/** The same way for tests and tools: where a point (y, z) of a piece is, m. */
export function roofPoint(
  piece: keyof typeof PATHS,
  t: number,
  y: number,
  z: number,
): [y: number, z: number] {
  const { pivot, turn, shift, lift, leaves, returns } = PATHS[piece];
  const s = ease(leaves, t) - (returns ? ease(returns, t) : 0);
  const [sin, cos] = [Math.sin(turn * s), Math.cos(turn * s)];
  const [a, b] = [y - pivot[0], z - pivot[1]];
  return [
    pivot[0] + shift[0] * s + lift * Math.sin(Math.PI * s) + cos * a + sin * b,
    pivot[1] + shift[1] * s + cos * b - sin * a,
  ];
}
