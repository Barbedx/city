// The cars of the page renderer as everybody else sees them: lists of traffic and parked cars, and
// the bodies the player drives and leaves. Only data; car-layer.ts draws it.
import { carDrivers } from './car-drivers';
import { CAR_FLOATS } from '../../traffic/car-instances';
import type { CarLibrary } from '../../traffic/car-library';
import type { CarBody, CarList, CarRenderer } from '../../traffic/car-renderer';

export interface CarLists extends CarRenderer {
  readonly lists: ReadonlySet<CarList>;
  readonly bodies: ReadonlySet<CarBody>;
  readonly passengerCar: { x: number; y: number; z: number; speed?: number } | null;
}

export function createCarLists(lean = false): CarLists {
  const lists = new Set<CarList>();
  const bodies = new Set<CarBody>();
  let passengerCar: CarLists['passengerCar'] = null;
  return {
    lists,
    bodies,
    hollowBodies: true,
    bodyOf(mesh) {
      for (const b of bodies) if (b.mesh === mesh) return b;
      return undefined;
    },
    forEachDriver: carDrivers(lists, bodies, lean, () => passengerCar),
    get passengerCar() {
      return passengerCar;
    },
    setPassengerCar: pose => void (passengerCar = pose),
    open(library: CarLibrary, id, _name, capacity) {
      const spec = library.spec(id);
      if (!spec) return null;
      const list: CarList = {
        spec,
        model: { id, library, levels: [], lists: 1 },
        data: new Float32Array(Math.max(1, capacity) * CAR_FLOATS),
        count: 0,
        eye: { x: 0, y: 0, z: 0 },
      };
      lists.add(list);
      return list;
    },
    close: list => void lists.delete(list),
    addBody: body => void bodies.add(body),
    removeBody: body => void bodies.delete(body),
  };
}
