// How high one stands on each car model (tools/cars/tops.ts). Pure.
import { routeBusKind, SHAPES } from '../bus/seats';
import { carDimensions, type CarKind } from '../traffic/car-model';
import CAR_TOPS from './car-tops.json';
import type { TopShape } from './tops';

interface Row {
  x0: number;
  z0: number;
  nx: number;
  tops: number[];
}
const ROWS = CAR_TOPS.models as Record<string, Row | undefined>;
/** Bodies without a file of their own have the shape of these. */
const LIKE: Record<CarKind, string> = { sedan: 'jetta', hatchback: 'samara', van: 'gazelle' };
/** The roof of a car lies this far inside its sides at most, m. */
export const CAR_RIM_M = 0.45;

const shapes = new Map<string, TopShape>();

const fromRow = ({ x0, z0, nx, tops }: Row): TopShape => ({
  x0,
  z0,
  cell: CAR_TOPS.cell,
  nx,
  nz: tops.length / nx,
  tops: Float32Array.from(tops, top => top / 100),
});

/** A level box for buses and lorries that no file describes. */
export function boxShape(length: number, width: number, height: number): TopShape {
  const key = `${length}:${width}:${height}`;
  let shape = shapes.get(key);
  if (!shape) {
    const cell = width / 2;
    const nz = Math.max(1, Math.round(length / cell));
    shape = { x0: -width / 2, z0: (-nz * cell) / 2, cell, nx: 2, nz, tops: new Float32Array(2 * nz).fill(height) }; // prettier-ignore
    shapes.set(key, shape);
  }
  return shape;
}

export interface CarTop {
  shape: TopShape;
  sx: number;
  sy: number;
  sz: number;
}

/** `open`: its folding roof lies in the boot. */
export function carTop(kind: CarKind, model: string | undefined, open = false): CarTop {
  const bus = routeBusKind(model);
  if (bus && !SHAPES[bus].van) {
    const { length, width, height } = SHAPES[bus];
    return { shape: boxShape(length, width, height), sx: 1, sy: 1, sz: 1 };
  }
  // A van on a route, the game's own car or one from the library.
  const own = model && ROWS[model + (open ? '/open' : '')] ? model + (open ? '/open' : '') : model;
  const id = own && ROWS[own] ? own : LIKE[kind];
  let shape = shapes.get(id);
  if (!shape) shapes.set(id, (shape = fromRow(ROWS[id]!)));
  if (id === own) return { shape, sx: 1, sy: 1, sz: 1 };
  const [to, from] = [carDimensions(kind, model), carDimensions(kind, id)];
  return {
    shape,
    sx: to.width / from.width,
    sy: to.height / from.height,
    sz: to.length / from.length,
  };
}
