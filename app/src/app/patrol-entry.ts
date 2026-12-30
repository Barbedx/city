import { boxDistance, boxFromPose } from '../drive/city-collision';
import type { FleetCar } from '../drive/car-fleet';
import { bodyDriverId } from '../traffic/car-cabin';
import { doorOf } from '../traffic/car-doors';
import { playCarEntry, type createAftermath } from './car-entry';
import type { Session } from './session';

export interface PatrolTarget {
  car: FleetCar;
  dist: number;
}

export function nearestPatrol(
  s: Session,
  x: number,
  z: number,
  reach: number,
): PatrolTarget | null {
  let best: PatrolTarget | null = null;
  const consider = (
    patrol: Session['stationPatrols'][number]['car'],
    pose: Pick<FleetCar, 'x' | 'y' | 'z' | 'yaw'>,
    id: number,
  ): void => {
    const { length, width, kind, id: model } = patrol.spec;
    const box = boxFromPose(pose.x, pose.z, pose.yaw, length / 2, width / 2);
    const dist = boxDistance(box, x, z);
    if (dist <= reach && (!best || dist < best.dist))
      best = { car: { ...pose, id, kind, model, paint: 0, mesh: patrol.mesh }, dist };
  };
  for (const patrol of s.law?.policeCars() ?? [])
    consider(patrol, patrol.motor.pose(), patrol.solid);
  for (const parked of s.stationPatrols) {
    const { x, y, z, yaw, car } = parked;
    consider(car, { x, y, z, yaw }, -2400 - car.mesh.uniqueId);
  }
  return best;
}

export async function attemptPatrol(
  s: Session,
  target: PatrolTarget,
  aftermath: ReturnType<typeof createAftermath>,
): Promise<void> {
  if (!s.scenarios.police || !s.law) {
    s.economy?.say('Поліцейська машина замкнена');
    return;
  }
  const door = doorOf(target.car.model ?? '') ?? doorOf('hero/sedan')!;
  s.patrolAttempt = true;
  try {
    await playCarEntry(
      s,
      {
        car: target.car,
        door,
        driver: bodyDriverId(target.car.mesh.uniqueId),
        speed: 0,
        patrol: officer => {
          if (!officer) return s.law?.arrest() ?? false;
          let previous: { x: number; z: number } | null = null;
          let time = 0;
          return (
            s.law?.arrest({
              place(x, z, yaw) {
                const travel = previous ? Math.hypot(x - previous.x, z - previous.z) : 0;
                time += travel / 1.7;
                previous = { x, z };
                const y = s.surfaceIndex.heightAt(x, z) ?? s.walker!.groundAt(x, z);
                officer.hold({ x, y, z, yaw }, travel > 1e-3 ? 'walk' : 'idle', time);
              },
              remove: () => officer.remove?.(),
            }) ?? false
          );
        },
      },
      aftermath,
    );
  } finally {
    s.patrolAttempt = false;
  }
}
