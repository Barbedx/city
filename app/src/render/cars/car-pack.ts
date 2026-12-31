// Turns the levels of a car model into the bytes the GPU reads and measures what the shaders must
// know about it: wheels, windows, lamps. Pure, runs in the worker.
import { shareCarVertices } from './car-vertices';
import { PART_CLASS, PART_CLASS_STEP, splitCarGlass, WHEEL_KIND } from '../../traffic/car-parts';
import { ROOF_PIECES } from '../../traffic/car-roof';
import { CAR_CABINS, type CarCabin } from '../../traffic/car-cabin';
import type { CarGeometryData } from '../../traffic/car-wheels';
import type { CabinGeometry } from './cabin-shell';
import {
  CAR_VERTEX_BYTES,
  classOfByte,
  MODEL_TEXEL,
  PLACE_STEPS,
  DRIVER_SEAT,
  EYE_RANGE_M,
  PLAIN_TINT,
  ROOF_SHIFT,
  ROW_FLOATS,
  WHEEL_CODE,
  WHEEL_SHIFT,
} from './car-format';

/** Triangles of one level inside the buffers of its model, in indices. */
export interface CarLevel {
  first: number;
  count: number;
  /** The windows lie behind this many indices. */
  solid: number;
  /** The model has geometry behind its glass. */
  interior?: boolean;
  /** Leading indices of the fitted interior, skipped when the glass is opaque. */
  cabin?: number;
  /** Indices of lamps and trim behind those; the level after this one is the same without. */
  trim?: number;
}

export interface PackedCar {
  id: string;
  levels: CarLevel[];
  vertices: Uint8Array<ArrayBuffer>;
  /** Clockwise from outside, counted from the first vertex of the model. */
  indices: Uint32Array<ArrayBuffer>;
  /** Row of the model (MODEL_TEXEL), without the place of its picture. */
  row: Float32Array<ArrayBuffer>;
}

export interface CarSize {
  length: number;
  width: number;
  height: number;
}

interface Box {
  min: [number, number, number];
  max: [number, number, number];
  count: number;
}
const emptyBox = (): Box => ({
  min: [Infinity, Infinity, Infinity],
  max: [-Infinity, -Infinity, -Infinity],
  count: 0,
});

/** Tint of glass in the models: its brightness is baked shade (GLASS_TINT of car-paint-shader.ts). */
const GLASS_TINT = 0.055;
/** Baked shade leaves open sheet a little darker than white. */
const OPEN_GAIN = 1.25;
/** Fewer window corners than this are a painted picture of windows, not windows. */
const LEAST_GLASS = 12;
/** Glass below this share of the height covers lamps, not people. */
const LOWEST_WINDOW = 0.42;
const HALF_TYRE_M = 0.09;
/** Rows of seats by the length of the cabin, m. */
const SEAT_ROW_M = 1.15;

function grow(box: Box, positions: ArrayLike<number>, at: number, mirror = false): void {
  for (let k = 0; k < 3; k++) {
    const value = k === 0 && mirror ? Math.abs(positions[at]!) : positions[at + k]!;
    if (value < box.min[k]!) box.min[k] = value;
    if (value > box.max[k]!) box.max[k] = value;
  }
  box.count++;
}

/** Octahedral normal, −1…1. */
function writeNormal(shorts: Int16Array, at: number, x: number, y: number, z: number) {
  const sum = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1;
  const a = x / sum,
    b = z / sum;
  const px = y >= 0 ? a : (1 - Math.abs(b)) * (a < 0 ? -1 : 1);
  const pz = y >= 0 ? b : (1 - Math.abs(a)) * (b < 0 ? -1 : 1);
  shorts[at] = Math.round(px * 32767);
  shorts[at + 1] = Math.round(pz * 32767);
}

function wheelCode(wheels: ArrayLike<number> | null, vertex: number): number {
  const kind = wheels ? wheels[vertex * 4 + 3]! : WHEEL_KIND.none;
  if (kind === WHEEL_KIND.none) return WHEEL_CODE.none;
  const right = wheels![vertex * 4]! > 0;
  if (kind === WHEEL_KIND.front) return right ? WHEEL_CODE.frontRight : WHEEL_CODE.frontLeft;
  return right ? WHEEL_CODE.rearRight : WHEEL_CODE.rearLeft;
}

interface Measures {
  glass: Box;
  frontLamp: Box;
  rearLamp: Box;
  plates: [front: Box, rear: Box];
}

function measure({ positions, colours }: CarGeometryData, { height }: CarSize): Measures {
  const out: Measures = {
    glass: emptyBox(),
    frontLamp: emptyBox(),
    rearLamp: emptyBox(),
    plates: [emptyBox(), emptyBox()],
  };
  for (let v = 0; v < positions.length / 3; v++) {
    const part = classOfByte(colours[v * 4 + 3]!);
    const rear = positions[v * 3 + 2]! > 0;
    const high = positions[v * 3 + 1]! > height * LOWEST_WINDOW;
    if (part === PART_CLASS.glass && high) grow(out.glass, positions, v * 3, true);
    else if (part === PART_CLASS.plate) grow(out.plates[rear ? 1 : 0], positions, v * 3);
    // Repeaters on the sides carry the same class: only the ends of the car count.
    else if (part === PART_CLASS.frontLamp && !rear) grow(out.frontLamp, positions, v * 3, true);
    else if (part === PART_CLASS.rearLamp && rear) grow(out.rearLamp, positions, v * 3, true);
  }
  return out;
}

/** The lamp of a model without lamp corners sits where most cars have it. */
function lampBox(box: Box, size: CarSize, end: number): Box {
  if (box.count > 2) return box;
  const [x, y, z] = [size.width * 0.37, size.height * 0.36, (size.length / 2) * end];
  return { min: [x - 0.12, y - 0.07, z - 0.02], max: [x + 0.12, y + 0.07, z + 0.02], count: 4 };
}

function modelRow(
  { glass, frontLamp, rearLamp }: Measures,
  size: CarSize,
  wheels: Float32Array | null,
  radiusAt: (kind: number) => number,
  seat: CarCabin | undefined,
): Float32Array<ArrayBuffer> {
  const row = new Float32Array(ROW_FLOATS);
  const put = (texel: number, ...values: number[]): void => row.set(values, texel * 4);
  for (let v = 0; wheels && v < wheels.length; v += 4) {
    const kind = wheels[v + 3]!;
    if (kind === WHEEL_KIND.none || wheels[v]! < 0) continue;
    const texel = kind === WHEEL_KIND.front ? MODEL_TEXEL.frontWheel : MODEL_TEXEL.rearWheel;
    if (row[texel * 4 + 1] === 0) put(texel, wheels[v]!, radiusAt(kind), wheels[v + 2]!);
  }
  const { width, height, length } = size;
  // The dark place under the car reaches to the outside of its tyres.
  const tyres = Math.max(row[MODEL_TEXEL.frontWheel * 4]!, row[MODEL_TEXEL.rearWheel * 4]!);
  row[MODEL_TEXEL.frontWheel * 4 + 3] = Math.max(width / 2, tyres + HALF_TYRE_M);
  const real = glass.count >= LEAST_GLASS;
  const [low, high] = real ? [glass.min[1]!, glass.max[1]!] : [height * 0.5, height * 0.9];
  const [front, back] = real
    ? [glass.min[2]!, glass.max[2]!]
    : [length * -0.5 + 0.12, length * 0.5 - 0.12];
  const side = real ? glass.max[0]! : width / 2 - 0.06;
  const rows = Math.max(2, Math.round((back - front) / SEAT_ROW_M));
  const { z, eye, rear } = seat ?? { z: front + 1.02, eye: low + 0.22, rear: 0 };
  put(MODEL_TEXEL.cabinMin, z, low, front, (rear === null ? 1 : rows) + eye / EYE_RANGE_M);
  put(MODEL_TEXEL.cabinMax, side, high, back, -1);
  const lamps = [lampBox(frontLamp, size, -1), lampBox(rearLamp, size, 1)] as const;
  lamps.forEach(({ min, max }, i) => {
    const middle = [0, 1, 2].map(k => (min[k]! + max[k]!) / 2);
    // The lens is on the outside of the car, not in the middle of the lamp.
    middle[2] = i === 0 ? min[2] : max[2];
    const texel = i === 0 ? MODEL_TEXEL.frontLamp : MODEL_TEXEL.rearLamp;
    put(texel, ...middle, Math.max((max[0] - min[0]) / 2, 0.03));
  });
  const halfHeight = ({ min, max }: Box): number => Math.max((max[1] - min[1]) / 2, 0.03);
  put(MODEL_TEXEL.sizes, halfHeight(lamps[0]), halfHeight(lamps[1]), height, length / 2);
  return row;
}

export interface PackOptions {
  wipers?: CarGeometryData;
  /** The interiors of the finest levels, in their order; the others have none. */
  cabins?: readonly (CabinGeometry | undefined)[];
  /** Lamps and trim the coarsest level wears at its near end only. */
  trim?: CarGeometryData;
  id: string;
  size: CarSize;
  /** Radius of the wheels, m, by WHEEL_KIND. */
  wheelRadius: (kind: number) => number;
}

/** `levels`: finest first. */
export function packCar(levels: readonly CarGeometryData[], options: PackOptions): PackedCar {
  // Solid triangles lead the level they belong to. Glass must stay at the end of its draw.
  const { cabins = [], wipers, trim } = options;
  const pieces = levels.flatMap((level, i): CarGeometryData[] => [
    ...(cabins[i] ? [cabins[i]] : []),
    ...(i === 0 && wipers ? [wipers] : []),
    ...(i === levels.length - 1 && trim ? [trim] : []),
    level,
  ]);
  const vertexCount = pieces.reduce((n, { positions }) => n + positions.length / 3, 0);
  const vertices = new Uint8Array(vertexCount * CAR_VERTEX_BYTES);
  const shorts = new Int16Array(vertices.buffer);
  const words = new Uint16Array(vertices.buffer);
  const indices = new Uint32Array(pieces.reduce((n, level) => n + level.indices.length, 0));
  const measures = measure(levels[0]!, options.size);
  const out: CarLevel[] = [];
  let base = 0;
  let first = 0;
  /** Where the leading triangles of the level begin. */
  let start = 0;
  for (const level of pieces) {
    const { positions, normals, uvs, colours, wheels } = level;
    const { plates } = level === levels[0] ? measures : measure(level, options.size);
    const count = positions.length / 3;
    const cabin = cabins.find(made => made === level);
    let interior = false;
    for (let v = 0; v < count; v++) {
      const part = classOfByte(colours[v * 4 + 3]!);
      if (part === PART_CLASS.interior) interior = true;
      const x = positions[v * 3]!,
        y = positions[v * 3 + 1]!,
        z = positions[v * 3 + 2]!;
      const at = ((base + v) * CAR_VERTEX_BYTES) / 2;
      shorts[at] = Math.round(x * PLACE_STEPS);
      shorts[at + 1] = Math.round(y * PLACE_STEPS);
      shorts[at + 2] = Math.round(z * PLACE_STEPS);
      const wheel = wheelCode(wheels, v);
      const plain = uvs && uvs[v * 2]! <= -1 && uvs[v * 2 + 1]! <= -1;
      const seat = cabin && v < cabin.seatVertices ? DRIVER_SEAT : 0;
      // The middle of a class is the fixed shell; the values below it are the moving pieces.
      const piece = (colours[v * 4 + 3]! % PART_CLASS_STEP) % ROOF_PIECES;
      shorts[at + 3] =
        seat | part | (wheel << WHEEL_SHIFT) | (plain ? PLAIN_TINT : 0) | (piece << ROOF_SHIFT);
      writeNormal(shorts, at + 4, normals[v * 3]!, normals[v * 3 + 1]!, normals[v * 3 + 2]!);
      let u = uvs ? uvs[v * 2]! : 0;
      let w = uvs ? uvs[v * 2 + 1]! : 0;
      if (plain) {
        u = -1 - u;
        w = -1 - w;
      }
      if (part === PART_CLASS.plate) {
        // Plates have a picture of their own, laid over them as the reader sees them.
        const { min, max } = plates[z > 0 ? 1 : 0];
        const across = (x - min[0]) / Math.max(max[0] - min[0], 1e-3);
        u = z > 0 ? across : 1 - across;
        w = (max[1] - y) / Math.max(max[1] - min[1], 1e-3);
      }
      words[at + 6] = Math.round(Math.min(1, Math.max(0, u)) * 65535);
      words[at + 7] = Math.round(Math.min(1, Math.max(0, w)) * 65535);
      const bytes = at * 2 + 16;
      const red = colours[v * 4]!,
        green = colours[v * 4 + 1]!,
        blue = colours[v * 4 + 2]!;
      const gain = part === PART_CLASS.glass ? 1 / GLASS_TINT : OPEN_GAIN;
      const shade = wheel === WHEEL_CODE.none ? (Math.max(red, green, blue) / 255) * gain : 1;
      vertices[bytes] = red;
      vertices[bytes + 1] = green;
      vertices[bytes + 2] = blue;
      vertices[bytes + 3] = Math.round(Math.min(1, shade) * 255);
    }
    const { sorted, solid } = splitCarGlass(
      level.indices,
      colours,
      indices.subarray(first, first + level.indices.length),
      base,
    );
    if (level !== wipers && level !== trim && !cabin) {
      const prefix = first - start;
      const own = cabins[out.length];
      const dressed = trim && level === levels.at(-1);
      out.push({
        first: start,
        count: sorted.length + prefix,
        solid: solid + prefix,
        interior,
        ...(own && { cabin: own.indices.length }),
        ...(dressed && { trim: trim.indices.length }),
      });
      if (dressed) out.push({ first, count: sorted.length, solid, interior });
      start = first + sorted.length;
    }
    base += count;
    first += sorted.length;
  }
  const row = modelRow(
    measures,
    options.size,
    levels[0]!.wheels,
    options.wheelRadius,
    CAR_CABINS[options.id],
  );
  return {
    id: options.id,
    levels: out,
    vertices: shareCarVertices(vertices, indices),
    indices,
    row,
  };
}
