// Look out through the actual glass and over the same wheel seen by a passenger.
import type { TargetCamera } from '@babylonjs/core/Cameras/targetCamera';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { driverSeat, routeBusKind } from '../bus/seats';
import { followShare } from '../game/motion';
import { CAR_CABINS } from '../traffic/car-cabin';
import type { CarBody } from '../traffic/car-renderer';
import { seatFrame } from './seat-frame';

export interface Cockpit {
  select(on: boolean, orbit?: boolean): void;
  look(dx: number, dy: number): void;
  apply(camera: TargetCamera, dt: number, speed?: number, throttle?: number): void;
}

const BUS_EYE_ABOVE_HIP_M = 0.6;
const REST_PITCH_RAD = 0.17;
const UP_RAD = 0.53;
const DOWN_RAD = 0.55;
const SHOULDER_RAD = 1.48;
const LOOK_RAD_PER_PX = 0.0045;
const GLANCE_S = 1.15;
const CENTRE_PER_S = 7;

export function createCockpit(mesh: Mesh, model?: string, body?: CarBody): Cockpit | undefined {
  const kind = routeBusKind(model);
  const seat = body && CAR_CABINS[body.model];
  if (!kind && !seat) return;
  const eye = kind ? driverSeat(kind) : { x: -seat!.x, y: seat!.eye, z: seat!.z };
  if (kind) eye.y += BUS_EYE_ABOVE_HIP_M;
  const readings = { speed: 0, throttle: 0 };
  const world = new Matrix();
  const aim = new Vector3();
  let yaw = 0,
    pitch = REST_PITCH_RAD,
    glance = 0;

  return {
    select(on, orbit = false) {
      if (body) {
        body.cockpit = on ? readings : undefined;
        body.orbit = orbit;
      }
      yaw = 0;
      pitch = REST_PITCH_RAD;
      glance = 0;
    },
    look(dx, dy) {
      yaw = Math.min(SHOULDER_RAD, Math.max(-SHOULDER_RAD, yaw - dx * LOOK_RAD_PER_PX));
      // The shoulder is closer than the dashboard. Keep the side window in view.
      const down = DOWN_RAD - 0.25 * (yaw / SHOULDER_RAD) ** 2;
      pitch = Math.min(down, Math.max(-UP_RAD, pitch + dy * LOOK_RAD_PER_PX));
      glance = GLANCE_S;
    },
    apply(camera, dt, speed = 0, throttle = 0) {
      readings.speed = speed;
      readings.throttle = throttle;
      if (glance > 0) glance -= dt;
      else {
        const ease = followShare(CENTRE_PER_S, dt);
        yaw -= yaw * ease;
        pitch += (REST_PITCH_RAD - pitch) * ease;
      }
      const m = mesh.computeWorldMatrix();
      const frame = body ? seatFrame(m, body.lean, world) : m;
      const { x, y, z } = eye;
      const ahead = Math.cos(pitch);
      Vector3.TransformCoordinatesFromFloatsToRef(x, y, z, frame, camera.position);
      Vector3.TransformCoordinatesFromFloatsToRef(
        x - Math.sin(yaw) * ahead,
        y - Math.sin(pitch),
        z - Math.cos(yaw) * ahead,
        frame,
        aim,
      );
      camera.setTarget(aim);
    },
  };
}
