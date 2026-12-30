// The layout both sides of the car drawer agree on: a vertex of a model, and the rows of the one
// float texture that tells the shaders what a model looks like and what each car is doing.
import { PART_CLASS_STEP } from '../../traffic/car-parts';

/** Bytes of a vertex: place i16 x3 + code i16, normal i16 x2, picture u16 x2, tint u8 x3 + open u8. */
export const CAR_VERTEX_BYTES = 20;
/** Steps of a place per metre: half a millimetre, up to 16 m from the middle of the car. */
export const PLACE_STEPS = 2048;
/** The tail lens runs out to 1 / 0.91 radii at its return.
 * Keep even the outer edge strictly inside (0,1) and clear of the plain UV sentinel. */
export const LENS_UV_RADIUS = 0.45;
/** Piece of a folding roof (car-roof.ts), above the other bits of the code. */
export const ROOF_SHIFT = 9;
/** The code of a vertex: part, wheel, untextured tint, adjustable driver seat and roof piece. */
export const DRIVER_SEAT = 1 << 8;
export const PLAIN_TINT = 1 << 7;
export const WHEEL_SHIFT = 4;
export const WHEEL_CODE = {
  none: 0,
  frontRight: 1,
  frontLeft: 2,
  rearRight: 3,
  rearLeft: 4,
} as const;
export const classOfByte = (byte: number): number => Math.floor(byte / PART_CLASS_STEP);

export const CAR_ATTRIBUTE = { place: 0, normal: 1, uv: 2, tint: 3 } as const;

/** Texels of a row; a row is a model (the first MODEL_ROWS of them) or a car. */
export const ROW_TEXELS = 8;
export const ROW_FLOATS = ROW_TEXELS * 4;
export const MAX_CAR_MODELS = 64;
/** A second static row holds the windscreen shape. Neither row changes per frame. */
export const PICTURE_ROW = 2 * MAX_CAR_MODELS;
/** One extra row with the plate and cabin rectangles and their layers. */
export const MODEL_ROWS = PICTURE_ROW + 1;
export const PICTURE_TEXEL = { plates: 0, panels: 1, layers: 2 } as const;

/**
 * Texels of a car. `xAxis` … `zAxis`: axes of the car in the world, and its place from the eye
 * in w; `look`: CarBatch look; `dent`: CarBatch dent; `lean`: pitch, roll, heave, and what the
 * drawer wants to say (share of a cross-fade, strength of the box shadow); `who`: seed, somebody
 * drives (+ 2 for see-through panes, + 4 per step of an open roof), row of the model plus tyre bits / 16, angle of the door, rad: + the door alone, − the car without it, 0 shut;
 * `door`: hinge, rear edge, sill and rake of the door (car-doors.ts). When shut, xy are signed km/h and
 * normalised revs or EV load, w is the driver seat adjustment.
 */
export const CAR_TEXEL = {
  xAxis: 0,
  yAxis: 1,
  zAxis: 2,
  look: 3,
  dent: 4,
  lean: 5,
  who: 6,
  door: 7,
} as const;

/** Eyes in a car are lower than this above the road, m. */
export const EYE_RANGE_M = 4;

/** While two levels mix, the note of a row of windows is how clear they are plus twice the steps
 * of their share that the other level has. */
export const PANE_STEPS = 256;

/**
 * Texels of a model, in its own metres. Wheels: x, radius, z of the right one,
 * `frontWheel.w` half the width of the car over its tyres; cabin: the box of
 * its windows, as wide to the left as to the right; `cabinMin.x` z of the front seats, `cabinMin.w`
 * rows of seats plus the height of the eyes / EYE_RANGE_M, `cabinMax.w` layer of its picture (−1: none);
 * lamps: middle of the right lamp and half its width; `sizes`: half heights of the lamps, height
 * and half length of the car; `picture`: place and size of its picture in the layer.
 */
export const MODEL_TEXEL = {
  frontWheel: 0,
  rearWheel: 1,
  cabinMin: 2,
  cabinMax: 3,
  frontLamp: 4,
  rearLamp: 5,
  sizes: 6,
  picture: 7,
} as const;

/** Rows of number plates in their picture, «ГЕРОЙ 01» … «ГЕРОЙ 09». */
export const PLATE_COUNT = 9;

/** Upper bound of the steering axis along the tilted plane, including the minibus. */
export const COLUMN_RANGE_M = 3;
