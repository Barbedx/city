// The health of the suspension of every car the player has worn, 0…1, kept in this browser.
import type { StorageLike } from '../audio/settings';

export const SUSPENSION_STORAGE_KEY = 'bell.suspension';
/** Cars remembered; the ones not touched for the longest time go first. */
const MAX_CARS = 200;

export interface SuspensionStore {
  /** 1 for a car that was never worn. */
  get(car: string): number;
  set(car: string, health: number): void;
  save(): void;
}

export function createSuspensionStore(storage: StorageLike | null): SuspensionStore {
  // A Map keeps the order of writing, which is the order of forgetting.
  const cars = new Map<string, number>();
  let saved = true;
  try {
    const raw = JSON.parse(storage?.getItem(SUSPENSION_STORAGE_KEY) ?? '{}') as unknown;
    for (const [car, health] of Object.entries(raw ?? {}))
      if (typeof health === 'number' && health >= 0 && health < 1) cars.set(car, health);
  } catch {
    // Corrupt or private storage: every car is whole.
  }
  return {
    get: car => cars.get(car) ?? 1,
    set(car, health) {
      saved = false;
      cars.delete(car);
      if (health < 1) cars.set(car, health);
      if (cars.size > MAX_CARS) cars.delete(cars.keys().next().value!);
    },
    save() {
      if (saved) return;
      saved = true;
      try {
        storage?.setItem(SUSPENSION_STORAGE_KEY, JSON.stringify(Object.fromEntries(cars)));
      } catch {
        // Storage is full or forbidden: this visit still counts.
      }
    },
  };
}
