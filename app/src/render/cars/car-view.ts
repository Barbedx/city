// Shared culling and instance coordinates for the main, sun and rear views.
import { CAR_DIMENSIONS } from '../../traffic/car-model';
import type { CarBody } from '../../traffic/car-renderer';
import type { CullView } from '../city/page-cull';
import type { RowExtra } from './car-rows';
import type { StockLevel, StockModel } from './car-stock';

export type Size = CarBody['size'];
export type Visit = (
  model: StockModel,
  size: Size,
  data: ArrayLike<number>,
  at: number,
  lean: ArrayLike<number> | null,
  detailLevel?: number,
) => void;

export function visible({ planes }: CullView, x: number, y: number, z: number, r: number): boolean {
  for (let o = 0; o < 16; o += 4) {
    const a = planes[o]!;
    const b = planes[o + 1]!;
    const c = planes[o + 2]!;
    if (a * x + b * y + c * z + planes[o + 3]! < -r * Math.sqrt(a * a + b * b + c * c))
      return false;
  }
  return true;
}

/** Rows of silhouettes are stretched from their standard size to the model's. */
export function aim(extra: RowExtra, model: StockModel, level: StockLevel, size: Size): void {
  const own = level.row === model.row;
  const standard = CAR_DIMENSIONS[size.kind];
  extra.model = level.row;
  extra.sx = own ? 1 : size.width / standard.width;
  extra.sy = own ? 1 : size.height / standard.height;
  extra.sz = own ? 1 : size.length / standard.length;
}
