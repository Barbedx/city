import { parseCityManifest } from './manifest';
import type { CarCatalogV1, CarEntry, CityCarSources, DrivingSpec } from './types';

export type * from './types';

export const CAR_CATALOG_VERSION = 1;
type CityDrivingSpec = CityCarSources['drivingSpecs'][string];

function copyDriving(spec: CityDrivingSpec | undefined): DrivingSpec | null {
  if (!spec) return null;
  const { circle, wheelbase, track, mass, sprint, top, braking, grip, drive } = spec;
  return { circle, wheelbase, track, mass, sprint: [...sprint], top, braking, grip, drive };
}

/** Convert City manifest v1 and pure metadata lookups to a serializable catalog. */
export function adaptCityCatalog(manifest: unknown, sources: CityCarSources): CarCatalogV1 {
  const { models, license } = parseCityManifest(manifest);
  return {
    version: CAR_CATALOG_VERSION,
    coordinateFrame: { unit: 'm', up: '+y', forward: '-z', origin: 'ground-center' },
    source: {
      manifestVersion: 1,
      manifest: 'models/manifest.json',
      credits: 'models/CARS-CREDITS.txt',
      manifestLicenseNotice: license,
      drivingSpecs: 'src/car-specs.ts',
      driverDoors: 'src/car-doors.ts',
    },
    cars: models.map((model): CarEntry => {
      const { id, name, kind, role, weight, length, width, height } = model;
      const spec = Object.hasOwn(sources.drivingSpecs, id) ? sources.drivingSpecs[id] : undefined;
      const door = sources.driverDoor(id);
      const power = sources.powertrains?.[id];
      if (power && (!power.source.trim() || (spec?.electric && power.kind !== 'electric'))) {
        throw new Error(`Missing source or conflicting powertrain for ${id}`);
      }
      return {
        id,
        name,
        kind,
        role,
        ...(weight === undefined ? {} : { weight }),
        dimensionsM: { length, width, height },
        asset: {
          file: model.file,
          bytes: model.bytes,
          sha256: model.sha256,
          lod: model.levels.map((triangles, level) => ({ level, triangles })),
          ...(model.paint ? { paintSrgb: model.paint } : {}),
          ...(model.wheels ? { wheelsM: model.wheels } : {}),
        },
        driving: copyDriving(spec),
        propulsion: power?.kind ?? (spec?.electric === true ? 'electric' : 'unknown'),
        collider: {
          kind: 'box',
          source: 'manifest-bounds',
          centerM: [0, height / 2, 0],
          sizeM: [width, height, length],
        },
        cabin: door ? { driverDoor: { ...door } } : null,
        provenance: {
          credits: model.credits,
          ...(power ? { propulsion: power.source } : {}),
        },
      };
    }),
  };
}
