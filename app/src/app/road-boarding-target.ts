import { boardsAsPassenger, closestVehicle } from '../drive/boarding-choice';
import { carFootprintDistance, type FleetCar } from '../drive/car-fleet';
import { ENTER_DISTANCE_M, nearestEnterCandidate, type EnterCandidate } from '../drive/city-enter';
import type { PassengerCandidate } from '../friends/passenger';
import type { Buses, BusTarget } from './buses';
import { nearestPatrol, type PatrolTarget } from './patrol-entry';
import type { Session } from './session';

export type RoadBoardingTarget =
  | { type: 'car'; car: EnterCandidate; dist: number; passenger: boolean }
  | { type: 'bus'; bus: BusTarget; dist: number; passenger: boolean }
  | { type: 'patrol'; patrol: PatrolTarget; dist: number; passenger: boolean }
  | { type: 'friend'; friend: PassengerCandidate; dist: number };
export function roadBoardingTarget(
  s: Session,
  buses: Buses,
  ownParked: FleetCar | null,
): RoadBoardingTarget | null {
  const { collision, fleet, walker } = s;
  if (!collision || !fleet || !walker || !s.onFoot() || walker.aloft() || walker.riding())
    return null;
  const player = walker.get();
  const { x, z } = player;
  const bus = buses.nearest(x, z, ENTER_DISTANCE_M);
  const patrol = nearestPatrol(s, x, z, ENTER_DISTANCE_M);
  const friend = s.friends?.passenger?.near() ?? null;
  const car = nearestEnterCandidate({ collision, fleet, traffic: s.traffic, x, z });
  const trafficBus =
    car?.source === 'traffic' && !!car.model && s.carLibrary?.spec(car.model)?.role === 'bus';
  if ((bus || trafficBus) && ownParked && fleet.list().includes(ownParked)) {
    const dist = carFootprintDistance(x, z, ownParked, ownParked.kind, ownParked.model);
    if (dist <= ENTER_DISTANCE_M) {
      const car: EnterCandidate = { ...ownParked, source: 'runtime', dist };
      return { type: 'car', car, dist, passenger: boardsAsPassenger(car, player) };
    }
  }
  return closestVehicle<RoadBoardingTarget>(
    car && { type: 'car', car, dist: car.dist, passenger: boardsAsPassenger(car, player) },
    bus && { type: 'bus', bus, dist: bus.dist, passenger: boardsAsPassenger(bus.pose, player) },
    patrol && {
      type: 'patrol',
      patrol,
      dist: patrol.dist,
      passenger: boardsAsPassenger(patrol.car, player),
    },
    friend && { type: 'friend', friend, dist: friend.dist },
  );
}
