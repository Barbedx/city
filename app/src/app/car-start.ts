// Pick a real, available car on a fresh page. The stored model is only an
// identifier: dimensions, handling and meshes always come from this build.
import { routeBusKind } from '../bus/seats';
import { CYBERTRUCK_MODEL } from '../drive/water-rules';
import { parkedKey } from '../friends/car-key';
import { HERO_CAR_MODEL } from '../traffic/car-catalog';
import type { CarLibrary } from '../traffic/car-library';
import { START_CAR_KEY, type DrivenCar, type Session } from './session';

/** Paint index of the red sedan the drive page starts in. */
const FALLBACK_PAINT = 3;
/** Keys round the two coordinates of a parking space to whole metres. */
const SLOT_TOLERANCE_M = 1;

type StartCar = Omit<DrivenCar, 'mesh'>;

export function carAtStart(s: Session, library: CarLibrary | null): StartCar {
  const saved = s.resume?.car;
  if (saved) {
    const { model, key, paint, source } = saved;
    const spec = library?.spec(model);
    const kind = model === CYBERTRUCK_MODEL || routeBusKind(model) ? 'van' : spec?.kind;
    if (kind) return { kind, model, key, paint, source };
  }
  const assigned = s.friends?.starterCar(s);
  if (assigned) return { ...assigned, source: 'free', key: START_CAR_KEY };
  // Keep the factory finish of the solo car. The fallback sedan is red.
  const model = !s.friends && library?.spec(HERO_CAR_MODEL) ? HERO_CAR_MODEL : undefined;
  return {
    kind: 'sedan',
    paint: model ? 0 : FALLBACK_PAINT,
    model,
    source: 'free',
    key: START_CAR_KEY,
  };
}

/** A parked car taken before the reload no longer occupies its original bay. */
export function restoreParkingSpace(s: Session, key: string): void {
  const { collision } = s;
  if (!collision || !key.startsWith('parked:')) return;
  const [x, z] = key.slice('parked:'.length).split(',').map(Number);
  if (x === undefined || z === undefined || !Number.isFinite(x) || !Number.isFinite(z)) return;
  const info = collision.nearestParkedCar(x, z, SLOT_TOLERANCE_M);
  if (!info || parkedKey(info.x, info.z) !== key) return;
  collision.takeParked(info.index);
  if (s.parkedCars) s.parkedCars.markTaken(info.index);
  else s.parkedMask?.hide(info.index, info);
}
