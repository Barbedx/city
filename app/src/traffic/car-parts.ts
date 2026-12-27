// What a vertex of a car is made of. The class travels in the vertex colour alpha and picks the
// shading in car-paint-shader.ts; the model tool (app/tools/cars) writes the same numbers.
export const PART_CLASS = {
  /** Painted sheet or plain trim: the atlas alpha decides (see ATLAS_SURFACE). */
  body: 0,
  glass: 1,
  chrome: 2,
  trim: 3,
  frontLamp: 4,
  rearLamp: 5,
  plate: 6,
  tyre: 7,
  rim: 8,
  disc: 9,
  /** Lacquer that keeps its own colour whatever the paint is. */
  gloss: 10,
  /** Seats, dashboard and door cards of a model that has them; its glass is really see-through. */
  interior: 11,
  /** Worker-fitted articulated trim. */
  wiper: 12,
  /** Steering rim, hub and spokes of the inner wheel. */
  column: 13,
  panel: 14,
  cloth: 15,
} as const;
export type PartClass = keyof typeof PART_CLASS;

/** Vertex colour alpha step between two classes, 8-bit units. */
export const PART_CLASS_STEP = 16;
export const partClassByte = (part: PartClass): number =>
  PART_CLASS[part] * PART_CLASS_STEP + PART_CLASS_STEP / 2;

/** The glass indices come last so they can be drawn after the cabin. */
export function splitCarGlass(
  indices: ArrayLike<number>,
  colours: ArrayLike<number>,
  sorted: Uint32Array = new Uint32Array(indices.length),
  base = 0,
) {
  let at = 0;
  let solid = 0;
  for (const glass of [false, true]) {
    for (let i = 0; i < indices.length; i += 3) {
      const part = Math.floor(colours[indices[i]! * 4 + 3]! / PART_CLASS_STEP);
      if ((part === PART_CLASS.glass) !== glass) continue;
      for (let k = 0; k < 3; k++) sorted[at++] = indices[i + k]! + base;
    }
    if (!glass) solid = at;
  }
  return { sorted, solid };
}

/** Atlas alpha of a `body` texel, 0…1; the values stay clear of 0, where WebP drops the colour. */
export const ATLAS_SURFACE = { glass: 0.25, plain: 0.62, paint: 1 } as const;
export type AtlasSurface = keyof typeof ATLAS_SURFACE;

/** Vertex attribute of the wheels: centre x, y, z and one of these kinds. */
export const WHEEL_ATTRIBUTE = 'carWheel';
/** A missing attribute reads as 1, so a mesh without wheels needs no buffer. */
export const WHEEL_KIND = { none: 1, rear: 2, front: 3 } as const;

// The ZAZ-1102 shell was exported 1.517 m high with the suspension
// extended. Seat it on the stock wheels at the production height (1.410 m).
export const bodyDropM = (id: string): number => (id === 'tavria' ? 0.107 : 0);
