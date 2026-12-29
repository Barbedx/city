import { BUS_KINDS, routeBusModel, SHAPES } from '../bus/seats';
import { CAR_SPECS, KIND_SPECS, type CarSpec } from '../drive/car-specs';
import { GROUND_FLEET } from '../render/army/fleet';
import { BUILT_IN_CARS } from '../render/cars/page-cars';
import type { CarModelSpec } from '../traffic/car-catalog';
import type { CarDimensions } from '../traffic/car-model';

export interface StudioEntry {
  id: string;
  name?: string;
  dimensionsM: CarDimensions;
  levels: readonly (number | undefined)[];
  paint?: readonly number[];
  driving?: CarSpec;
  file?: string;
}

// List the actual renderer inputs. A downloadable file is optional and never
// determines which vehicles are visible in the studio.
export function studioEntries(
  specs: readonly CarModelSpec[],
  triangles: (id: string) => number[],
): StudioEntry[] {
  const entries: StudioEntry[] = specs.map(spec => ({
    id: spec.id,
    name: spec.name,
    dimensionsM: spec,
    levels: triangles(spec.id),
    paint: spec.paint,
    driving: CAR_SPECS[spec.id],
    file: '/assets/cars/' + spec.file,
  }));
  for (const { id, size, hero } of BUILT_IN_CARS) {
    const levels = triangles(id);
    if (levels.length)
      entries.push({
        id,
        dimensionsM: size,
        levels,
        paint: [0.62, 0.64, 0.66],
        driving: CAR_SPECS[hero] ?? KIND_SPECS.sedan,
      });
  }
  for (const kind of BUS_KINDS) {
    const id = routeBusModel(kind);
    entries.push({
      id,
      dimensionsM: SHAPES[kind],
      levels: [undefined],
      driving: CAR_SPECS[id],
      file: kind === 'city' || kind === 'intercity' ? `/cars/models/${id}.glb` : undefined,
    });
  }
  for (const { id, size } of Object.values(GROUND_FLEET))
    entries.push({ id, dimensionsM: size, levels: [undefined] });
  return entries;
}
