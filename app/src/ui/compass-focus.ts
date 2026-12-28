// The minimap and day card already carry long-range directions. Only the closest
// useful stop belongs over the street. On open roads keep two town directions.
import type { MarkKind } from './compass';
import { nearest } from './compass-math';

const WALK_M = 65;
export const STOP_SEARCH_M = 105;
const TASK_M = 145;
const SETTLEMENTS = 2;

interface Point {
  x: number;
  z: number;
}

export function focusDirections<T extends Point & { kind: MarkKind }>(
  places: T[],
  at: Point,
  walking: boolean,
  hungry: boolean,
): T[] {
  const important = hungry && places.find(p => p.kind === 'food');
  if (important) return [important];
  // Listed only while the driven car sways; the garages stand far apart.
  const repair = places.find(p => p.kind === 'garage');
  if (repair) return [repair];
  const quest = nearest(
    places.filter(p => p.kind === 'quest'),
    at,
    TASK_M,
  );
  if (quest) return [quest];
  const stop = nearest(
    places.filter(p => p.kind !== 'settlement' && p.kind !== 'quest'),
    at,
    walking ? WALK_M : STOP_SEARCH_M,
  );
  if (stop) return [stop];
  return places.filter(p => p.kind === 'settlement').slice(0, SETTLEMENTS);
}
