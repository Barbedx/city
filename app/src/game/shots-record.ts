// The personal record of the five shots, kept in the storage of the browser.
import { MOST_POINTS } from './five-shots';

const BEST_KEY = 'bell.stadium-kicks';

export function createShotsRecord(storage: Pick<Storage, 'getItem' | 'setItem'> | null) {
  /** Null before the first full round. */
  const best = (): number | null => {
    const saved = storage?.getItem(BEST_KEY);
    const points = saved ? Math.floor(Number(saved)) : NaN;
    return points >= 0 && points <= MOST_POINTS ? points : null;
  };
  return {
    best,
    /** Takes the points of a full round in; true when they beat the record. */
    keep(points: number): boolean {
      const before = best();
      if (before !== null && points <= before) return false;
      try {
        storage?.setItem(BEST_KEY, String(points));
      } catch {
        // Storage is full or forbidden: the result is still on the screen.
      }
      return true;
    },
  };
}
