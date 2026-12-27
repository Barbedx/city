import { readFile } from 'node:fs/promises';
import { CAR_SPECS } from '../src/car-specs';
import { doorOf } from '../src/car-doors';
import { adaptCityCatalog } from '@city/cars';

export const CITY_CARS_DIR = new URL('../models/', import.meta.url);

export async function loadCityCatalog() {
  const manifest: unknown = JSON.parse(
    await readFile(new URL('manifest.json', CITY_CARS_DIR), 'utf8'),
  );
  return adaptCityCatalog(manifest, {
    drivingSpecs: CAR_SPECS,
    driverDoor(id) {
      const door = doorOf(id);
      return door && Object.hasOwn(door, 'hinge') ? door : null;
    },
  });
}

if (import.meta.main) {
  process.stdout.write(JSON.stringify(await loadCityCatalog(), null, 2) + '\n');
}
