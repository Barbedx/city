// Facades the shader draws: bays and floors come from the texture coordinates
// (facade-contract.ts), the openings of every kind of side from the tables here.
import { FACADE_KIND, FACADE_STYLES } from '../facade-contract';

const style = (name: (typeof FACADE_STYLES)[number]): string => `${FACADE_STYLES.indexOf(name)}`;

export const WALL_FACADE = `
const float STYLE_PANEL = ${style('panel')}.0;
const float STYLE_PLASTER = ${style('plaster')}.0;
const float STYLE_COTTAGE = ${style('cottage')}.0;
/** Paint of old houses: what people here put on their walls, frames and shutters. */
vec3 housePaint(float seed) {
  float n = pick(seed, 21.0);
  return n < 0.2 ? vec3(0.66, 0.64, 0.58) : n < 0.36 ? vec3(0.6, 0.5, 0.3)
    : n < 0.48 ? vec3(0.3, 0.44, 0.33) : n < 0.6 ? vec3(0.2, 0.42, 0.4)
    : n < 0.72 ? vec3(0.34, 0.44, 0.52) : n < 0.84 ? vec3(0.54, 0.31, 0.25) : vec3(0.6, 0.42, 0.24);
}
vec3 trimPaint(float seed) {
  float n = pick(seed, 22.0);
  return n < 0.45 ? vec3(0.7, 0.68, 0.62) : n < 0.65 ? vec3(0.09, 0.2, 0.42)
    : n < 0.82 ? vec3(0.32, 0.12, 0.07) : vec3(0.1, 0.24, 0.13);
}
vec3 framePaint(float id) {
  return pick(id, 23.0) < 0.75 ? vec3(0.74, 0.74, 0.72) : vec3(0.36, 0.25, 0.15);
}
/** The wall of a private house: bare brick or painted plaster. */
Coat houseCoat(float seed, vec2 metres) {
  float n = pick(seed, 20.0);
  if (n < 0.27) return Coat(vec3(1.0), COAT_SILICATE.x, metres * COAT_SILICATE.y);
  if (n < 0.4) return Coat(vec3(1.0), COAT_BRICK.x, metres * COAT_BRICK.y);
  if (n < 0.6) return coat(housePaint(seed), COAT_BRICK_PAINTED, metres);
  return coat(housePaint(seed), COAT_PLASTER, metres);
}

/** A wooden or steel door: at metres from its lower left corner. */
void drawDoor(vec2 at, vec2 size, Wall w, inout Surface s, float id) {
  float leaf = within(at, size, w.px);
  if (leaf <= 0.0) return;
  float n = pick(id, 12.0);
  vec3 paint = n < 0.45 ? vec3(0.13, 0.065, 0.032) : n < 0.7 ? vec3(0.07, 0.16, 0.12)
    : n < 0.85 ? vec3(0.09, 0.15, 0.26) : vec3(0.3, 0.29, 0.27);
  vec2 rim = min(at, size - at);
  float frame = 1.0 - within(at - 0.07, size - vec2(0.14, 0.07), w.px);
  // Two sunk fields; their edges catch the light above and lie dark below.
  vec2 field = vec2(size.x - 0.44, size.y * 0.5 - 0.3);
  float upper = step(size.y * 0.5, at.y);
  vec2 in2 = at - vec2(0.22, upper > 0.5 ? size.y * 0.5 + 0.06 : 0.2);
  float sunk = within(in2, field, w.px);
  float inner = within(in2 - 0.03, field - 0.06, w.px);
  float groove = sunk - inner;
  paint *= 1.0 - groove * mix(0.55, -0.35, step(in2.y, 0.04)) - 0.12 * inner;
  float handle = line(at.x - size.x + 0.14, 0.03, w.px.x) * line(at.y - 1.0, 0.16, w.px.y);
  paint = mix(paint, vec3(0.45, 0.43, 0.4), handle);
  paint = mix(paint, vec3(0.62, 0.61, 0.57), frame * step(n, 0.7));
  s.albedo = mix(s.albedo, paint, leaf);
  s.rough = mix(s.rough, 0.5, leaf);
  smoothOver(s, w, leaf);
  s.shade *= 1.0 - leaf * 0.45 * (1.0 - smoothstep(0.0, 0.1, min(rim.x, size.y - at.y)));
}

/** What a side of a facade wants to have painted: the wall around its openings. */
struct Bay { Opening o; vec2 doorAt; vec2 doorSize; vec4 band; float bandShare; float melted; };

/** uv.x: bays without the kind of the side, which the vertex shader has taken out. */
Bay facadeBay(Wall w, vec2 uv, float style, float kind, float seed, inout Surface s) {
  float along = uv.x;
  float up = 1.0 - uv.y;
  vec2 m = clamp(abs(w.perUv), vec2(1.0), vec2(9.0, 5.0));
  vec2 cell = vec2(floor(along), floor(up));
  vec2 at = vec2(along - cell.x, up - cell.y) * m;
  Bay b;
  b.o = Opening(vec2(-1.0), vec2(0.5), 0.0, 0.1, 0.06, vec2(2.0, 0.0), vec3(0.74), ROOM_HOME, 0.0);
  b.doorAt = vec2(-9.0); b.doorSize = vec2(1.0); b.band = vec4(0.0); b.bandShare = 0.0; b.melted = 0.0;

  // Joints of large panels: a dark groove with a light lip, every panel cast a little differently.
  float near = 1.0 - smoothstep(0.05, 0.3, max(w.px.x, w.px.y));
  if (style == STYLE_PANEL) {
    vec2 joint = vec2(at.x < m.x * 0.5 ? at.x : at.x - m.x, at.y < m.y * 0.5 ? at.y : at.y - m.y);
    float groove = max(line(joint.x, 0.035, w.px.x), line(joint.y, 0.035, w.px.y));
    float lip = max(line(joint.x, 0.14, w.px.x), line(joint.y, 0.14, w.px.y)) - groove;
    float tone = hash21(vec2(floor(along + 0.5) + seed * 311.0, floor(up + 0.5)));
    s.albedo *= (0.95 + 0.1 * tone) * (1.0 - 0.5 * groove + 0.06 * lip);
    // Damp creeps down from every joint.
    if (near > 0.0) s.albedo *= 1.0 - 0.1 * near * exp(-fract(1.0 - at.y / m.y) * 7.0) * noise(vec2(w.at.x * 5.0, cell.y));
  }
  if (up < 0.0 || kind == ${FACADE_KIND.blind}.0) return b;

  float id = hash21(cell + vec2(seed * 251.0 + 3.0, kind * 17.0 + seed * 97.0));
  float column = hash21(vec2(cell.x, seed * 83.0 + 5.0));
  vec2 size = vec2(column < 0.6 ? 1.45 : 2.05, 1.45);
  float sill = 0.85;
  if (kind == ${FACADE_KIND.stairs}.0 && mod(cell.x, 4.0) == 2.0) {
    // The landings lie half a floor lower than the flats: their windows end under the next floor
    // line. The door takes the ground floor.
    if (cell.y < 1.0) return b;
    size = vec2(1.1, 0.95);
    sill = m.y - size.y - 0.22;
    b.o.room = ROOM_STAIR;
    // The lamps of one staircase burn together.
    id = hash21(vec2(cell.x, seed * 251.0));
  } else if (kind == ${FACADE_KIND.shop}.0) {
    size = vec2(m.x - 0.3, m.y - 1.05);
    sill = 0.4;
    b.o.room = ROOM_SHOP;
    // Four bays are one shop.
    id = hash21(vec2(floor(cell.x / 4.0) + 7.0, seed * 251.0));
    b.o.paint = vec3(0.045);
    b.o.border = 0.05;
    b.o.panes = vec2(2.0, 0.0);
    // The fascia over the panes; no words, only the paint of the owner.
    float n = pick(seed, 24.0 + floor(cell.x / 4.0));
    vec3 board = n < 0.25 ? vec3(0.05, 0.13, 0.32) : n < 0.5 ? vec3(0.32, 0.06, 0.04)
      : n < 0.75 ? vec3(0.06, 0.2, 0.1) : vec3(0.52, 0.36, 0.08);
    b.band = vec4(board, 0.35);
    b.bandShare = clamp((at.y - m.y + 0.58) / w.px.y + 0.5, 0.0, 1.0)
      * clamp((m.y - 0.04 - at.y) / w.px.y + 0.5, 0.0, 1.0);
  } else if (kind == ${FACADE_KIND.hall}.0) {
    if (cell.y != 1.0) return b;
    size = vec2(m.x - 0.7, 1.5);
    sill = 0.9;
    b.o.room = ROOM_HALL;
    b.o.panes = vec2(4.0, 0.5);
    b.o.paint = vec3(0.4, 0.42, 0.4);
    b.o.border = 0.04;
  } else if (kind == ${FACADE_KIND.civic}.0) {
    size = vec2(1.8, 2.0);
    sill = 0.8;
    b.o.panes = vec2(3.0, 0.7);
  } else if (kind == ${FACADE_KIND.loggias}.0) {
    // A sheet up to the rail, above it glass or air, as every family built it.
    size = vec2(m.x - 0.36, m.y - 0.22);
    vec2 inside = at - vec2(0.18, 0.02);
    float sheet = within(inside, vec2(size.x, 1.02), w.px);
    float n = pick(id, 14.0);
    vec3 panel = n < 0.4 ? vec3(0.42, 0.41, 0.38) : n < 0.6 ? vec3(0.62, 0.6, 0.55)
      : n < 0.75 ? vec3(0.42, 0.3, 0.17) : n < 0.9 ? vec3(0.16, 0.27, 0.33) : vec3(0.3, 0.13, 0.08);
    float slat = 0.9 + 0.1 * step(0.5, fract(at.x * 5.0)) * near;
    b.band = vec4(panel * slat, 0.6);
    b.bandShare = sheet;
    size.y -= 1.02;
    sill = 1.04;
    bool glazed = pick(id, 15.0) < 0.62;
    b.o.panes = glazed ? vec2(3.0, 0.0) : vec2(1.0, 0.0);
    b.o.depth = glazed ? 0.05 : 0.9;
    b.o.border = glazed ? 0.05 : 0.02;
  } else if (kind >= ${FACADE_KIND.cottage}.0) {
    size = vec2(1.1, 1.25);
    sill = 0.88;
    if (kind == ${FACADE_KIND.cottageDoor}.0 && cell.x < 0.5 && cell.y < 0.5) {
      b.doorSize = vec2(0.96, 2.08);
      b.doorAt = at - vec2((m.x - 0.96) * 0.5, 0.0);
      return b;
    }
    b.o.panes = vec2(2.0, 0.68);
  }
  // Doors of flats and stairs are real things in front of the wall.
  size.x = min(size.x, m.x - 0.3);
  b.o.at = at - vec2((m.x - size.x) * 0.5, sill);
  b.o.size = size;
  b.o.id = id;
  if (kind != ${FACADE_KIND.shop}.0 && kind != ${FACADE_KIND.hall}.0) b.o.paint = framePaint(id);
  // Far away a window melts into the wall before it could flicker.
  float far = smoothstep(0.12, 0.25, w.px.x / m.x);
  b.o.share = 1.0 - far;
  b.bandShare = mix(b.bandShare, kind == ${FACADE_KIND.loggias}.0 ? 0.35 : 0.15 * b.band.a, far);
  b.melted = far * size.x * size.y / (m.x * m.y);
  return b;
}

/** Surround, sill, shutters and the dirt under a window of an old house. */
void dressWindow(Opening o, Wall w, inout Surface s, vec3 trim, float shutters) {
  vec2 q = o.at;
  float around = within(q + 0.13, o.size + 0.26, w.px);
  float sill = within(q + vec2(0.17, 0.17), vec2(o.size.x + 0.34, 0.09), w.px);
  float head = within(q - vec2(-0.19, o.size.y + 0.1), vec2(o.size.x + 0.38, 0.08), w.px);
  float shade = within(q + vec2(0.17, 0.25), vec2(o.size.x + 0.34, 0.08), w.px)
    + 0.6 * within(q + vec2(0.13, -o.size.y - 0.03), vec2(o.size.x + 0.26, 0.07), w.px);
  s.albedo = mix(s.albedo, trim, max(around, max(sill, head)));
  smoothOver(s, w, max(around, max(sill, head)));
  s.albedo *= 1.0 + 0.12 * (sill + head);
  s.shade *= 1.0 - 0.4 * clamp(shade, 0.0, 1.0);
  if (shutters > 0.5) {
    vec2 leaf = vec2(min(q.x + 0.56, o.size.x + 0.56 - q.x), q.y);
    float cover = within(leaf, vec2(0.42, o.size.y), w.px);
    float slat = line(abs(fract(leaf.y * 8.0) - 0.5), 0.24, w.px.y * 8.0) * 0.35;
    float field = within(leaf - vec2(0.05, 0.06), vec2(0.32, o.size.y - 0.12), w.px);
    s.albedo = mix(s.albedo, trim * (1.0 - slat * field), cover);
    smoothOver(s, w, cover);
    s.shade *= 1.0 - 0.35 * within(leaf + vec2(0.0, 0.06), vec2(0.42, 0.06), w.px);
  }
}
/** Has this house plain shutters of one board? */
bool isShuttered(float seed) { return pick(seed, 25.0) >= 0.6; }
/** Has this house carved surrounds? Plastered and painted walls only: bare brick is of a later time.
 *  Houses with plain shutters keep them. */
bool isCarved(float seed) { return pick(seed, 20.0) >= 0.4 && !isShuttered(seed); }
/** The boards round an old window under a little gable, and shutters of two framed fields: drawn
 *  after houses in Shyroka and Hoholia streets (photos by Dmytro Petishkin, CC BY 4.0). */
void carvedWindow(Opening o, Wall w, inout Surface s, float seed) {
  vec2 q = o.at;
  float c = q.x - o.size.x * 0.5;
  float wide = o.size.x * 0.5;
  // Nothing of it lies further out: most of the wall is done here.
  if (abs(c) > wide + 0.62 || q.y < -0.36 || q.y > o.size.y + 0.44) return;
  float n = pick(seed, 27.0);
  vec3 paint = n < 0.34 ? vec3(0.03, 0.17, 0.07) : n < 0.56 ? vec3(0.13, 0.145, 0.17)
    : n < 0.78 ? vec3(0.03, 0.19, 0.18) : n < 0.9 ? vec3(0.06, 0.15, 0.33) : vec3(0.27, 0.1, 0.055);
  vec3 white = vec3(0.68, 0.68, 0.64);
  float side = abs(c);

  // Shutters stand open on both sides, a little off the wall.
  vec2 leaf = vec2(side - wide - 0.13, q.y);
  vec2 leafSize = vec2(0.4, o.size.y + 0.02);
  float cover = within(leaf, leafSize, w.px);
  float drop = within(leaf + vec2(-0.03, 0.07), leafSize, w.px) * (1.0 - cover);
  // Both fields are the same: fold the leaf at its middle.
  vec2 field = vec2(leafSize.x - 0.13, leafSize.y * 0.5 - 0.11);
  float upper = step(leafSize.y * 0.5, leaf.y);
  vec2 f = leaf - vec2(0.065, 0.07 + upper * (leafSize.y * 0.5 - 0.03));
  float outer = within(f, field, w.px);
  float inner = within(f - 0.045, field - 0.09, w.px);
  vec3 board = mix(paint, white, outer);
  board = mix(board, pick(seed, 28.0) < 0.5 ? white * 0.72 : paint * 1.35, inner);
  float groove = within(f - 0.03, field - 0.06, w.px) - inner;

  // The crown: a flat board whose upper edge rises to a low gable between two ears.
  float reach = wide + 0.2;
  float rise = clamp(1.0 - side / (reach * 0.74), 0.0, 1.0);
  float edge = o.size.y + 0.23 + 0.15 * rise * (1.4 - 0.4 * rise) + 0.03 * smoothstep(reach - 0.09, reach, side);
  float under = clamp((edge - q.y) / w.px.y + 0.5, 0.0, 1.0);
  float crown = under * clamp((reach - side) / w.px.x + 0.5, 0.0, 1.0)
    * clamp((q.y - o.size.y - 0.02) / w.px.y + 0.5, 0.0, 1.0);
  float bead = line(edge - q.y - 0.065, 0.032, w.px.y) * crown;
  float lip = line(edge - q.y - 0.022, 0.045, w.px.y) * crown;
  float eave = line(edge - q.y - 0.1, 0.045, w.px.y) * crown;

  float around = within(q + 0.12, o.size + 0.24, w.px);
  float inset = around - within(q + 0.035, o.size + 0.07, w.px);
  float foot = within(q + vec2(0.16, 0.24), vec2(o.size.x + 0.32, 0.13), w.px);
  float shelf = within(q + vec2(0.2, 0.13), vec2(o.size.x + 0.4, 0.05), w.px);
  float wood = max(max(around, crown), max(foot, shelf));
  float below = within(q + vec2(0.16, 0.32), vec2(o.size.x + 0.32, 0.08), w.px);

  s.shade *= 1.0 - 0.5 * drop * (1.0 - wood) - 0.35 * below;
  s.albedo = mix(s.albedo, board, cover);
  s.albedo = mix(s.albedo, mix(white, paint, clamp(max(inset, max(crown, foot)), 0.0, 1.0)), wood);
  s.albedo = mix(s.albedo, white, max(bead, shelf));
  s.albedo *= 1.0 + 0.3 * lip * (1.0 - bead) + 0.2 * shelf;
  s.shade *= 1.0 - 0.45 * groove * cover * (1.0 - wood) - 0.5 * eave
    - 0.3 * within(q + vec2(0.16, 0.17), vec2(o.size.x + 0.32, 0.04), w.px);
  float all = max(cover, wood);
  smoothOver(s, w, all);
  s.rough = mix(s.rough, 0.6, all);
}
#ifndef LEAN
/** Folded metal flashing on apartment windows. A sunlit lip, a dark return
 *  and a shadow that falls away from the sun across the plaster. */
void flashing(Opening o, Wall w, inout Surface s) {
  if (o.at.y > w.px.y || o.at.y < -0.5 || w.px.y > 0.19) return;
  vec2 q = o.at + vec2(0.08,0.07);
  vec2 size = vec2(o.size.x+0.16,0.07);
  float near = o.share * (1.0-smoothstep(0.065,0.19,w.px.y));
  float front = near * within(q,size,w.px);
  float edge = near * within(q-vec2(0.0,0.048),vec2(size.x,0.022),w.px);
  float contact = within(q+vec2(0.0,0.12),vec2(size.x,0.12),w.px);
  vec2 shadeWay = vec2(dot(uSun.xyz,w.T),uSun.y) * 0.12 / max(dot(uSun.xyz,w.N),0.25);
  float shadow = within(q+vec2(shadeWay.x*0.5,shadeWay.y),vec2(size.x,shadeWay.y),w.px);
  float sun = smoothstep(0.0,0.2,dot(uSun.xyz,w.N)) * (1.0-uSun.w);
  s.shade *= 1.0 - near*(contact*0.24+shadow*sun*0.34);
  s.albedo = mix(s.albedo,vec3(0.42,0.43,0.42),front);
  s.rough = mix(s.rough,0.42,front);
  smoothOver(s,w,front);
  s.normal=normalize(s.normal+vec3(0.0,0.84*edge-0.18*front,0.0));
}
#endif
/** Rain runs off the ends of a sill and leaves its marks. */
void sillStreaks(Opening o, Wall w, inout Surface s, float amount) {
  float below = -o.at.y - 0.1;
  if (w.px.x > 0.1 || below < 0.0 || below > 1.3 || o.at.x < -0.15 || o.at.x > o.size.x + 0.15) return;
  float end = min(abs(o.at.x), abs(o.size.x - o.at.x));
  float mark = (0.35 + 0.65 * exp(-end * 9.0)) * noise(vec2(w.at.x * 14.0, 3.0 + o.id * 40.0));
  s.albedo *= 1.0 - (amount + 0.25*uHalo.w) * mark * exp(-below * 2.2) * (1.0 - smoothstep(0.02, 0.1, w.px.x));
}
`;
