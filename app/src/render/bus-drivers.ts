// Drivers share the crowd mesh and its LOD budget. They never enter the
// pavement simulation, so a moving driver cannot be hit by their own vehicle.
import type { CarDrivers } from '../traffic/car-renderer';
import { type Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import {
  driverPose,
  seatDriver,
  steerDriver,
  SEATED,
  type DriverPose,
  type Seat,
} from './driver-pose';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { BusKind } from '../bus/types';
import type { CrowdData } from './avatars/crowd-data';
import { carryPose, POSE_FLOATS, writeCrowdPose, writeStillPose } from './avatars/crowd-pose';
import { ROW_FLOATS, type CrowdRenderer } from './avatars/crowd-renderer';
import type { CrowdRowPool } from './avatars/crowd-rows';
import { hasClip, type PeopleClips } from './avatars/people-clips';
import { createFigure, FIRST_SHARE, listFigure, turnLevel, type Figure } from './pedestrian-figure';
import { driverKey } from './pedestrian-guests';
import { levelFor, onScreen, type CrowdBudget } from './pedestrian-lod';

const VIEW_M = 44;
/** Drivers of cars farther than this are carried along and move only every so many frames. */
const STILL_FROM_M = 12;
const STILL_FRAMES = 8;
/** From here on a plain figure does behind the glass of a car, m. */
const PLAIN_FROM_M = 18;
/** Only nearer than this the glass of a car lets the full bodies be told from the plainer, m. */
const FULL_WITHIN_M = 9;
/** The driver comes out behind the glass over this last stretch of the way, m. */
const COMES_OVER_M = 4;

interface Driver {
  seating: DriverPose;
  person: Figure;
  seen: boolean;
  /** Body of a far driver, carried along by the car. */
  still?: Float32Array;
  hidden?: boolean;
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
  kind: Seat,
  { renderer, data, clips }: Crowd,
  rows: CrowdRowPool,
  evening: boolean,
  officer: boolean | 'field',
): Driver {
  const key = driverKey(id);
  const person = createFigure(
    {
      id,
      variantId: key >> 1,
      look: key % 2 ? 'b' : 'a',
      guest: true,
      driverSeed: id,
      transitDriver: typeof kind === 'string',
      officer: !!officer,
      inspector: officer === 'field',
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
  renderer.setGround(row, 0, 0, 0, 0);
  return { person, seen: true, seating: driverPose(kind, rig, pose) };
}

/** A body of no size: the list may still name it. */
function hide({ rows }: CrowdRenderer, driver: Driver): void {
  const from = driver.person.row * ROW_FLOATS;
  rows.fill(0, from, from + POSE_FLOATS);
  driver.hidden = true;
}

export function createBusDrivers(rows: CrowdRowPool) {
  const active = new Map<number, Driver>();
  const at = new Vector3();
  let frame = 0;
  return {
    stale: false,
    /** Somebody waits to be listed: sooner than those who only left or changed their level. */
    appeared: false,
    lastRow: -1,
    draw(
      visit: BusDrivers,
      crowd: Crowd,
      eye: Vector3,
      used: { near: number; mid: number },
      budget: CrowdBudget,
      timeS: number,
      dt: number,
      evening: boolean,
      cars?: CarDrivers,
      /** Which way the viewer looks, length 1. */
      ahead?: { x: number; z: number },
    ) {
      const { renderer, data, clips } = crowd;
      this.stale = this.appeared = false;
      this.lastRow = -1;
      frame++;
      if (!hasClip(clips, SEATED)) return;
      for (const driver of active.values()) driver.seen = false;
      const behindGlass = { ...budget, nearM: Math.min(budget.nearM, FULL_WITHIN_M) };
      const show = (
        id: number,
        world: Matrix,
        kind: Seat,
        steer: number,
        distance: number,
        doors: number,
        officer: boolean | 'field',
      ) => {
        const far = typeof kind !== 'string' && distance > STILL_FROM_M;
        const m = world.m;
        let driver = active.get(id);
        if (
          far &&
          ahead &&
          !onScreen((m[12]! - eye.x) * ahead.x + (m[14]! - eye.z) * ahead.z, distance)
        ) {
          // They keep their place in the list and are there at once when the viewer turns.
          if (driver) {
            driver.seen = true;
            if (!driver.hidden) hide(renderer, driver);
            this.lastRow = Math.max(this.lastRow, driver.person.row);
          }
          return;
        }
        if (driver && driver.seating.kind !== kind) {
          rows.retire(driver.person.row);
          active.delete(id);
          driver = undefined;
          this.stale = true;
        }
        if (!driver) {
          if (!rows.free()) return;
          driver = sit(id, kind, crowd, rows, evening, officer);
          active.set(id, driver);
        }
        driver.seen = true;
        driver.hidden = false;
        const { person, seating } = driver;
        const { pose, rig, row } = person;
        const level =
          far && distance > PLAIN_FROM_M
            ? 2
            : levelFor(
                distance,
                person.drawn,
                used,
                typeof kind === 'string' ? budget : behindGlass,
                data.nearReady,
              );
        this.appeared ||= person.drawn === null;
        if (turnLevel(person, level, renderer, dt)) this.stale = true;
        if (typeof kind === 'string' && person.leaving === null) {
          const share = (VIEW_M - distance) / COMES_OVER_M;
          renderer.setShare(row, share < 1 ? Math.max(share, FIRST_SHARE) : 0);
        }

        this.lastRow = Math.max(this.lastRow, row);
        if (!far) {
          steerDriver(seating, world, steer, distance, timeS, id, doors);
          writeCrowdPose(rig, pose, renderer.rows, row * ROW_FLOATS);
          return;
        }
        if (!driver.still || (frame + row) % STILL_FRAMES === 0) {
          // Hands hold the wheel from afar too, or they would jump on it.
          steerDriver(seating, world, steer, 0, timeS, id);
          writeStillPose(rig, pose, (driver.still ??= new Float32Array(POSE_FLOATS)));
        } else seatDriver(seating, world);
        carryPose(driver.still, pose, renderer.rows, row * ROW_FLOATS);
      };
      visit((id, root, kind, steer, doors) => {
        const distance = Vector3.Distance(root.position, eye);
        if (distance <= VIEW_M && root.isEnabled())
          show(id, root.computeWorldMatrix(true), kind, steer, distance, doors, false);
      });
      cars?.(eye, (id, world, kind, steer, officer) => {
        world.getTranslationToRef(at);
        show(id, world, kind, steer, Vector3.Distance(at, eye), 0, officer);
      });
      for (const [id, d] of active)
        if (!d.seen) {
          // Nothing of them is left in the air until the next list.
          hide(renderer, d);
          this.lastRow = Math.max(this.lastRow, d.person.row);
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
