// Joins the cars to the pages of the town (render/cars): traffic, parked cars, the player's garage.
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { routeBusKind } from '../bus/seats';
import { createDrivingMirrors } from '../render/cars/driving-mirrors';
import { registerWindscreen } from '../render/post/windscreen';
import { carRenderer } from '../traffic/car-renderer';
import { createPageCars, type PageCars } from '../render/cars/page-cars';
import type { PageCity } from './page-city';
import type { Session } from './session';

const carsOf = new WeakMap<Session, PageCars>();

export function addPageCars(s: Session, { renderer }: PageCity): void {
  // `?cars=meshes` keeps the cars of Babylon, for comparisons.
  if (new URLSearchParams(location.search).get('cars') === 'meshes') return;
  const cars = createPageCars({
    scene: s.scene,
    context: renderer.context,
    quality: s.quality.get(),
    refreshSun: renderer.refreshSun,
    rearBuses(visit) {
      s.buses?.forEachDriver((_id, root, kind) => visit(root, kind, true));
      if (s.fleet)
        for (const car of s.fleet.list()) {
          const kind = routeBusKind(car.model);
          if (kind && car.mesh !== s.drivenCar?.mesh) visit(car.mesh, kind, false);
        }
    },
    onProblem: message => console.warn(message),
  });
  carsOf.set(s, cars);
  renderer.add(cars.layer);
  if (!renderer.context.lean) {
    const current = () =>
      s.driveActive && !s.replays?.playing && s.drive?.chase.view === 'cockpit'
        ? s.drivenCar
        : null;
    const bodyFor = (mesh: Mesh) => carRenderer(s.scene).bodyOf?.(mesh);
    s.onDispose(registerWindscreen(s.scene, renderer.context.frame.values, current, bodyFor));
    renderer.add(
      createDrivingMirrors(renderer.context, current, bodyFor, s.quality.get() === 'high'),
    );
  }
}

/** The cars drawn with the pages; undefined on the classic path. */
export const pageCars = (s: Session): PageCars | undefined => carsOf.get(s);
