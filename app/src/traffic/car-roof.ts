// The folding hard roof of the convertible: which pieces of the shell move, and how they travel
// into the boot. The model tool marks the pieces, the vertex shader moves them. Pure.

/** Written into the spare bits of the part class byte (car-parts.ts) and of the vertex code. */
export const ROOF_PIECE = {
  none: 0,
  front: 1,
  rear: 2,
  window: 3,
  lid: 4,
  arm: 5,
  brace: 6,
} as const;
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
  /** Share of its width it gives up to pass between the sides of the body. */
  squeeze?: number;
  /** Carried level on a pair of links instead of turning: from their lower to their upper joint, m. */
  link?: readonly [y: number, z: number];
  /** Shares of the whole folding in which the piece leaves, and in which it returns. */
  leaves: Interval;
  returns?: Interval;
}

/** The two links on each side that carry the front panel: joints on the body, link, turn, time. */
const LINK = [0.395, -0.727] as const;
export const ROOF_LINKS = { arm: [0.95, 0.8], brace: [0.95, 0.99], link: LINK } as const;
const SWING = { turn: -2.753, shift: [0, 0], lift: 0, leaves: [0.34, 0.82] } as const;

const PATHS: Readonly<Record<Exclude<RoofPiece, 'window'>, Path>> = {
  front: { ...SWING, pivot: [0, 0], link: LINK, squeeze: 0.06 },
  arm: { ...SWING, pivot: ROOF_LINKS.arm },
  brace: { ...SWING, pivot: ROOF_LINKS.brace },
  rear: { pivot: [1.004, 1.02], turn: -2.427, shift: [-0.316, 0.268], lift: 0.05, squeeze: 0.1, leaves: [0.22, 0.66] },
  lid: { pivot: [0.98, 2.02], turn: -1.75, shift: [0, 0], lift: 0, leaves: [0.04, 0.3], returns: [0.8, 1] },
}; // prettier-ignore

/** The side windows sink along their lean until nothing stands above the belt, m. */
const WINDOW = { top: 1.43, belt: 0.965, lean: 0.5, leaves: [0, 0.2] } as const;

/** The shelf behind the seats slides under the lid before the lid rises, front edge z, m. */
const SHELF = { out: 1.06, in: 1.345, leaves: [0, 0.05], returns: [0.93, 1] } as const;

const f = (value: number): string => value.toFixed(5);
const eased = ([from, to]: Interval): string => `smoothstep(${f(from)}, ${f(to)}, t)`;

const branch = (piece: RoofPiece, body: string): string =>
  `if (piece == ${ROOF_PIECE[piece]}) { ${body} }`;

function pathGlsl(piece: keyof typeof PATHS): string {
  const { pivot, turn, shift, lift, link, squeeze, leaves, returns } = PATHS[piece];
  return branch(
    piece,
    `float s = ${eased(leaves)}${returns ? ` - ${eased(returns)}` : ''};
    pivot = vec2(${pivot.map(f)}); angle = ${f(turn)} * s;
    move = vec2(${shift.map(f)}) * s + vec2(${f(lift)} * sin(3.14159265 * s), 0.0);
    ${squeeze ? `p.x *= 1.0 - ${f(squeeze)} * s;` : ''}
    ${link ? `move += roofTurn(vec2(${link.map(f)}), angle) - vec2(${link.map(f)}); angle = 0.0;` : ''}`,
  );
}

/** `foldRoof`: moves a point and its normal; `t` 0 closed … 1 open. */
export const ROOF_GLSL = `
vec2 roofTurn(vec2 q, float angle) {
  float s = sin(angle), c = cos(angle);
  return vec2(c * q.x + s * q.y, c * q.y - s * q.x);
}
void foldRoof(int piece, float t, inout vec3 p, inout vec3 n) {
  if (piece == ${ROOF_PIECE.window}) {
    float top = mix(${f(WINDOW.top)}, ${f(WINDOW.belt)}, ${eased(WINDOW.leaves)});
    float drop = max(0.0, p.y - top);
    p.y -= drop;
    p.x += sign(p.x) * ${f(WINDOW.lean)} * drop;
    return;
  }
  if (piece == ${ROOF_PIECE.lid}) {
    float away = ${eased(SHELF.leaves)} - ${eased(SHELF.returns)};
    p.z = max(p.z, mix(${f(SHELF.out)}, ${f(SHELF.in)}, away));
  }
  vec2 pivot = vec2(0.0), move = vec2(0.0);
  float angle = 0.0;
  ${(['front', 'rear', 'lid', 'arm', 'brace'] as const).map(pathGlsl).join('\n  ')}
  p.yz = pivot + move + roofTurn(p.yz - pivot, angle);
  n.yz = roofTurn(n.yz, angle);
}
`;

const ease = ([from, to]: Interval, t: number): number => {
  const k = Math.min(1, Math.max(0, (t - from) / (to - from)));
  return k * k * (3 - 2 * k);
};

/** Width of a piece on its way, a share of the closed one; for tests and tools. */
export const roofWidth = (piece: keyof typeof PATHS, t: number): number =>
  1 - (PATHS[piece].squeeze ?? 0) * ease(PATHS[piece].leaves, t);

/** The same way for tests and tools: where a point (y, z) of a piece is, m. */
export function roofPoint(
  piece: keyof typeof PATHS,
  t: number,
  y: number,
  z: number,
): [y: number, z: number] {
  const { pivot, turn, shift, lift, link, leaves, returns } = PATHS[piece];
  const s = ease(leaves, t) - (returns ? ease(returns, t) : 0);
  const [sin, cos] = [Math.sin(turn * s), Math.cos(turn * s)];
  if (link) {
    const [up, back] = link;
    return [y + cos * up + sin * back - up, z + cos * back - sin * up - back];
  }
  const away = ease(SHELF.leaves, t) - ease(SHELF.returns, t);
  const edge = piece === 'lid' ? SHELF.out + (SHELF.in - SHELF.out) * away : z;
  const [a, b] = [y - pivot[0], Math.max(z, edge) - pivot[1]];
  return [
    pivot[0] + shift[0] * s + lift * Math.sin(Math.PI * s) + cos * a + sin * b,
    pivot[1] + shift[1] * s + cos * b - sin * a,
  ];
}
