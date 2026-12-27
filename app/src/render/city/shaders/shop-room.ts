import { DISPLAY_ROW, ROOM_TRAIT_BASE, SHOP_COLUMN } from '../shop-sheet';

export const SHOP_ROOM = `
#if !defined(LEAN) && !defined(CUT)
const float FIRST_ROOM_LAYER = ${ROOM_TRAIT_BASE}.0;

// The two apertures share one room in metres. Centres are 1 m either side of the sign.
// Above the pavement the door starts at 0.15 m, the window at 0.97 m, plus a 55 mm frame.
vec3 shopRoom(Pane p, Wall w, out vec3 place, out vec3 box) {
  float column = floor(vUv.x) - ${SHOP_COLUMN}.0;
  float x = 2.2 + 2.0 * mod(column, 2.0);
  float y = vUv.y < ${DISPLAY_ROW}.0 ? 0.205 : 1.025;
  box = vec3(6.4, 3.2, 5.0);
  vec3 from = vec3(p.at + vec2(x - p.size.x * 0.5, y), 0.0);
  vec3 ray = vec3(w.ray.xy, max(w.ray.z, 0.05));
  vec3 wall = (mix(vec3(0.0), box, step(0.0, ray)) - from) / (ray + vec3(equal(ray, vec3(0.0))) * 1e-4);
  float reach = min(min(wall.x, wall.y), wall.z);
  place = from + ray * reach;
  if (reach == wall.y) {
    // Suspended ceiling, inset light strips, glazed floor tiles.
    if (ray.y > 0.0) {
      vec2 panel = abs(fract(place.xz / vec2(2.1, 2.5)) - 0.5);
      return vec3(0.65 + 1.7 * step(panel.x, 0.28) * step(panel.y, 0.05));
    }
    vec2 gap = abs(fract(place.xz / 0.6) - 0.5);
    float joint = smoothstep(0.45,0.5,max(gap.x,gap.y)) * (1.0-smoothstep(0.02,0.05,w.px.x));
    return vec3(0.35,0.31,0.26) * (1.0 - 0.5*joint) * mix(0.6,1.0,smoothstep(0.0,0.8,place.z));
  }
  bool side = reach == wall.x;
  vec2 cell = vec2(side ? place.z / box.z : place.x / box.x, 1.0 - place.y / box.y);
  if (side && ray.x < 0.0) cell.x = 1.0 - cell.x;
  float index = floor(column * 0.5);
  vec2 offset = vec2(mod(index, 4.0), floor(index * 0.25));
  // Derivatives of room position break at a corner or jamb. An explicit mip and a margin
  // inside the cell keep the neighbouring display out of the glass.
  float pixels = max(w.px.x, 2.0 * w.px.y) * (1.0 + reach / max(0.1, w.distance));
  float density = float(textureSize(uPictures, 0).x) / (4.0 * 6.4);
  float level = clamp(log2(max(1.0, pixels * density)), 0.0, 3.0);
  vec2 st = (offset + clamp(cell, 0.035, 0.965)) * 0.25;
  float layer = floor(vLook.w) - FIRST_ROOM_LAYER;
  vec3 goods = textureLod(uPictures, vec3(st, layer), level).rgb;
  float corner = smoothstep(0.0, 0.05, min(cell.x, 1.0 - cell.x));
  return goods * (side ? 1.1 : 1.8) * (0.65 + 0.35 * corner);
}
#endif
`;
