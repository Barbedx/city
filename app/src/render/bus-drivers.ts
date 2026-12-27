// Occupants share the crowd mesh and its LOD budget. They never enter the
// pavement simulation, so a moving driver cannot be hit by their own bus.
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { DRIVER_X_M, driverSeat, SHAPES } from '../bus/seats';
import type { BusKind } from '../bus/types';
import type { CrowdData } from './avatars/crowd-data';
import { writeCrowdPose } from './avatars/crowd-pose';
import { ROW_FLOATS, type CrowdRenderer } from './avatars/crowd-renderer';
import type { CrowdRowPool } from './avatars/crowd-rows';
import { hasClip, type PeopleClips } from './avatars/people-clips';
import type { HandTarget } from './avatars/reach';
import {
  steeringAngle,
  GRIP_RANGE_M,
  COLUMN_ANGLE_RAD,
  RIM_RADIUS_M,
  RIM_FROM_NOSE_M,
  RIM_ABOVE_FLOOR_M,
} from './bus-dashboard';
import { createFigure, listFigure, placeInClip, type Figure } from './pedestrian-figure';
import { driverKey } from './pedestrian-guests';
import { levelFor, type CrowdBudget } from './pedestrian-lod';

const SEATED = 'carjack_npc_high'; // First frame: two hands on the wheel.
const VIEW_M = 44;

interface Driver {
  person: Figure;
  local: Vector3;
  seen: boolean;
  left: HandTarget;
  right: HandTarget;
}
export type DriverVisit = (
  id: number,
  root: Mesh,
  kind: BusKind,
  steer: number,
  doors: number,
) => void;
export type BusDrivers = (visit: DriverVisit) => void;

interface Crowd {
  renderer: CrowdRenderer;
  data: CrowdData;
  clips: PeopleClips;
}

function sit(
  id: number,
  kind: BusKind,
  { renderer, data, clips }: Crowd,
  rows: CrowdRowPool,
  evening: boolean,
): Driver {
  const key = driverKey(id);
  const person = createFigure(
    {
      id,
      variantId: key >> 1,
      look: key % 2 ? 'b' : 'a',
      guest: true,
      busDriver: id,
      officer: false,
      walking: false,
      running: false,
      distanceWalked: 0,
      x: 0,
      y: 0,
      z: 0,
      yaw: 0,
    },
    data,
    clips,
    renderer,
    rows.take,
    evening,
    false,
  );
  const { pose, rig, row } = person;
  pose.act = SEATED;
  pose.actWeight = 1;
  const hip = placeInClip(person, SEATED, 0)!;
  const seat = driverSeat(kind);
  const local = new Vector3(seat.x + hip.x, seat.y - hip.y - rig.hipM * pose.scale, seat.z + hip.z);
  renderer.setGround(row, 0, 0, 0, 0);
  const hand = { grip: true, x: 0, y: 0, z: 0, weight: 1 };
  return {
    person,
    local,
    seen: true,
    left: { ...hand, left: true },
    right: { ...hand, left: false },
  };
}

// Reach is solved before the crowd pose turns into the bus's frame. In
// body space the person faces +z and the left hand is at positive x.
function grip(driver: Driver, kind: BusKind, steer: number, near: boolean) {
  const {
    person: { pose },
    local,
    left,
    right,
  } = driver;
  pose.target = near ? left : undefined;
  pose.secondTarget = near ? right : undefined;
  if (!near) return;
  const { floor, length } = SHAPES[kind];
  const a = steeringAngle(steer);
  const x = RIM_RADIUS_M * Math.cos(a);
  const rise = RIM_RADIUS_M * Math.sin(a);
  left.x = local.x - DRIVER_X_M + x;
  right.x = local.x - DRIVER_X_M - x;
  const y = floor + RIM_ABOVE_FLOOR_M - local.y;
  left.y = y - rise * Math.sin(COLUMN_ANGLE_RAD);
  right.y = y + rise * Math.sin(COLUMN_ANGLE_RAD);
  const z = local.z + length / 2 - RIM_FROM_NOSE_M;
  left.z = z - rise * Math.cos(COLUMN_ANGLE_RAD);
  right.z = z + rise * Math.cos(COLUMN_ANGLE_RAD);
}

export function createBusDrivers(rows: CrowdRowPool) {
  const active = new Map<number, Driver>();
  const q = new Quaternion(),
    at = new Vector3();
  return {
    stale: false,
    lastRow: -1,
    draw(
      visit: BusDrivers,
      crowd: Crowd,
      eye: Vector3,
      used: { near: number; mid: number },
      budget: CrowdBudget,
      timeS: number,
      evening: boolean,
    ) {
      const { renderer, data, clips } = crowd;
      this.stale = false;
      this.lastRow = -1;
      if (!hasClip(clips, SEATED)) return;
      for (const driver of active.values()) driver.seen = false;
      visit((id, root, kind, steer, doors) => {
        const distance = Vector3.Distance(root.position, eye);
        if (distance > VIEW_M || !root.isEnabled()) return;
        let driver = active.get(id);
        if (!driver) {
          if (!rows.free()) return;
          driver = sit(id, kind, crowd, rows, evening);
          active.set(id, driver);
        }
        driver.seen = true;
        const { person, local } = driver;
        const { pose, rig, row } = person;
        person.wanted = levelFor(distance, person.drawn, used, budget, data.nearReady);
        this.stale ||= person.wanted !== person.drawn;
        this.lastRow = Math.max(this.lastRow, row);
        // The bus looks towards -z and the seated clip towards +z. Keep the
        // head, hands and feet together on the same tilting frame as the seat.
        Vector3.TransformCoordinatesToRef(local, root.computeWorldMatrix(), at);
        pose.x = at.x;
        pose.y = at.y;
        pose.z = at.z;
        const { x, y, z } = root.rotation;
        Quaternion.RotationYawPitchRollToRef(y + Math.PI, -x, -z, q);
        q.toArray(pose.root);
        pose.lookYaw = -doors * 0.57 + steer * 0.61 + Math.sin(timeS * 0.93 + id) * 0.048;
        pose.lookPitch = 0.051 + Math.sin(timeS * 1.72 + id) * 0.027;
        grip(driver, kind, steer, distance < GRIP_RANGE_M);
        writeCrowdPose(rig, pose, renderer.rows, row * ROW_FLOATS);
      });
      for (const [id, d] of active)
        if (!d.seen) {
          rows.retire(d.person.row);
          active.delete(id);
          this.stale = true;
        }
    },
    list({ data, renderer }: Crowd) {
      for (const { person } of active.values()) listFigure(person, data, renderer);
    },
  };
}
