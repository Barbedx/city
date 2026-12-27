// The fleet keeps the original scheduled bus through a takeover. Retain its
// axle spacing, suspension and tyre rotation when it moves or is parked again.
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { busSupport, type BusSupport } from '../bus/ground';
import type { RoadHeight } from '../traffic/traffic-height';
import type { BusModel } from './bus-mesh';

interface Support {
  grounded?: boolean;
  roadPitch?: number;
  roadRoll?: number;
  forward?: number;
  throttle?: number;
}

interface Boarded {
  model: BusModel;
  metres: number;
  x: number;
  z: number;
  yaw: number;
  road: () => RoadHeight | null;
  fit: BusSupport | null;
}

// Only bridge small differences with the driving simulation. Leave an
// intentional drop into water, a broken bridge or a jump alone.
const FOLLOW_M = 0.24;
const MAX_ROLL_STEP_M = 3;
const boarded = new WeakMap<Mesh, Boarded>();

export function keepBusVisual(
  model: BusModel,
  metres: number,
  at: { x: number; z: number },
  road: () => RoadHeight | null,
) {
  boarded.set(model.root, {
    model,
    metres,
    x: at.x,
    z: at.z,
    yaw: model.root.rotation.y,
    road,
    fit: null,
  });
}

export function placeBoardedBus(
  mesh: Mesh,
  x: number,
  y: number,
  z: number,
  yaw: number,
  steer?: number,
  motion?: Support,
): boolean {
  const bus = boarded.get(mesh);
  if (!bus) return false;
  const moved = Math.hypot(x - bus.x, z - bus.z);
  if (moved < MAX_ROLL_STEP_M)
    bus.metres += moved * Math.sign((bus.x - x) * Math.sin(yaw) + (bus.z - z) * Math.cos(yaw));
  if (moved || yaw !== bus.yaw) bus.fit = null;
  bus.x = x;
  bus.z = z;
  bus.yaw = yaw;
  if (!bus.fit && motion?.grounded !== false) {
    const road = bus.road();
    if (road) bus.fit = busSupport(bus, bus.model.shape, road);
  }
  const fit =
    bus.fit && motion?.grounded !== false && Math.abs(y - bus.fit.y) < FOLLOW_M ? bus.fit : null;
  mesh.position.set(x, fit?.y ?? y, z);
  mesh.rotation.set(
    fit?.pitch ?? -(motion?.roadPitch ?? 0),
    yaw,
    fit?.roll ?? motion?.roadRoll ?? 0,
  );
  // The driver and eye are placed before Babylon advances its render ID.
  mesh.computeWorldMatrix(true);
  bus.model.set(0, bus.metres, fit?.twist ?? 0, steer, motion?.forward, motion?.throttle);
  return true;
}

export function swingBoardedBus(mesh: Mesh, angle: number): void {
  boarded.get(mesh)?.model.setDriverDoor(angle);
}
