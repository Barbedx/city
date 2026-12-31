// Drawings on the sheet leaves of the yard gates: painted, welded or forged, drawn by arithmetic.
// Which one a yard has comes with the map, in the texture coordinates of the leaf
// (tools/world-builder/map/generator/gate_patterns.py). They count in metres from the middle of the
// leaf: a wicket shows the drawing of its gate, not a squeezed one. Older maps have none.

/** The same numbers as in gate_patterns.py. */
export const GATE = {
  patterns: ['diamond', 'flower', 'rays', 'scroll', 'flower_rays'],
  tileM: 1.2,
  stripM: 2,
  stepU: 4,
} as const;

const f = (n: number): string => n.toFixed(4);

export const WALL_GATES = `
const vec3 GATE_WHITE = vec3(0.6, 0.58, 0.52), GATE_BLUE = vec3(0.03, 0.13, 0.36),
  GATE_YELLOW = vec3(0.62, 0.38, 0.04), GATE_RED = vec3(0.36, 0.035, 0.025);
/** Share of a pixel inside an edge; d: metres outside of it. */
float inked(float d, float px) { return clamp(0.5 - d / px, 0.0, 1.0); }
/** m turned into the first of n equal slices, its middle along x. */
vec2 petal(vec2 m, float n) {
  float slice = 6.2831853 / n;
  float a = atan(m.y, m.x + 1e-6);
  a -= slice * floor(a / slice + 0.5);
  return length(m) * vec2(cos(a), sin(a));
}
void gateFlower(inout Surface s, vec2 m, float px) {
  float r = length(m);
  s.albedo = mix(s.albedo, GATE_BLUE, inked(r - 0.33, px));
  s.albedo = mix(s.albedo, GATE_WHITE, line(r - 0.32, 0.03, px));
  vec2 p = petal(m, 6.0);
  float odd = step(0.0, sin(atan(m.y, m.x + 1e-6) * 3.0 + 1.5707963));
  // A leaf is where two circles meet.
  float leaf = length(vec2(p.x - 0.17, abs(p.y) + 0.095)) - 0.155;
  s.albedo = mix(s.albedo, mix(GATE_YELLOW, GATE_WHITE, odd), inked(leaf, px));
  s.albedo = mix(s.albedo, GATE_RED, inked(length(p - vec2(0.17, 0.0)) - 0.032, px));
  s.albedo = mix(s.albedo, GATE_RED, inked(r - 0.035, px));
}
/** Forged curls: four spirals around a stem. */
float gateScroll(vec2 m, float px) {
  vec2 q = abs(m) - vec2(0.17, 0.2);
  float r = length(q);
  float turn = atan(q.y, -q.x) / 6.2831853 + 0.5;
  float coil = abs(fract(r / 0.075 - turn) - 0.5) * 0.075;
  float iron = inked(0.0375 - coil - 0.011, px) * inked(r - 0.165, px);
  iron = max(iron, line(m.x, 0.024, px) * inked(abs(m.y) - 0.5, px));
  iron = max(iron, line(m.y, 0.024, px) * inked(abs(m.x) - 0.36, px));
  return max(iron, line(length(m) - 0.075, 0.024, px));
}
/** slope: the change of uv between pixels, x and y. */
void drawGate(inout Surface s, Wall w, vec2 uv, vec4 slope) {
  float number = floor(0.5 - uv.x / ${f(GATE.stepU)});
  if (number < 1.0) return;
  float px = max(length(slope.xz) * ${f(GATE.tileM)}, length(slope.yw) * ${f(9 * GATE.stripM)}) + 1e-5;
  if (px > 0.3) return;
  vec2 m = vec2((uv.x + number * ${f(GATE.stepU)}) * ${f(GATE.tileM)}, (0.5 - fract(uv.y * 9.0)) * ${f(GATE.stripM)});
  // White paint is lost on bare grey sheet, the strip after the green one.
  vec3 paint = uv.y * 9.0 < 5.0 ? GATE_WHITE : GATE_BLUE * 0.6;
  if (number < 1.5) {
    float d = (abs(m.x) / 0.34 + abs(m.y) / 0.52 - 1.0) * 0.285;
    s.shade *= 1.0 - 0.45 * line(d - 0.03, 0.02, px);
    s.albedo = mix(s.albedo, paint, line(d, 0.04, px));
    s.albedo = mix(s.albedo, GATE_BLUE, inked(d + 0.12, px));
    s.albedo = mix(s.albedo, GATE_WHITE, line(d + 0.12, 0.025, px));
  } else if (number < 2.5) {
    gateFlower(s, m, px);
  } else if (number < 3.5) {
    float r = length(m);
    vec2 p = petal(m, 16.0);
    // Rays grow wider outwards and are cut off round.
    float ray = inked(abs(p.y) - 0.04 * p.x - 0.004, px) * inked(r - 0.44, px);
    s.albedo = mix(s.albedo, paint, ray);
    s.albedo = mix(s.albedo, GATE_YELLOW, inked(r - 0.13, px));
    s.albedo = mix(s.albedo, GATE_RED, line(r - 0.13, 0.022, px));
  } else if (number < 4.5) {
    float iron = gateScroll(m, px);
    s.shade *= 1.0 - 0.4 * gateScroll(m + vec2(-0.008, 0.016), px) * (1.0 - iron);
    s.albedo = mix(s.albedo, paint, iron);
  } else {
    // Boards nailed slantwise, up and down from the middle.
    float board = (abs(m.y) - abs(m.x)) / 0.11;
    smoothOver(s, w, 0.8);
    float seam = line((abs(fract(board) - 0.5) - 0.5) * 0.078, 0.014, px);
    s.shade *= 1.0 - 0.55 * max(seam, line(m.x, 0.014, px));
    s.albedo *= 0.86 + 0.28 * hash21(vec2(floor(board) + 9.0, number));
    gateFlower(s, m, px);
  }
}
`;
