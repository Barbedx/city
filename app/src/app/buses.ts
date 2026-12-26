// Timetabled buses become physical vehicles near the player. The ridden bus stays active.
import { busLines, busTime, NETWORK } from '../bus/network';
import { routeBusModel, SHAPES } from '../bus/seats';
import type { BusState, Line } from '../bus/timetable';
import type { BusStop } from '../bus/types';
import { loadDriveData } from '../drive/drive-data';
import { driveBusRoute } from '../bus/drive-route';
import { createDriveMode, type DriveMode, type DriveSurface } from '../drive/drive';
import { handlingOf } from '../drive/handling';
import { frontWheelAngle } from '../drive/hero/hero-car';
import { realCarOf } from '../drive/realistic';
import { bodiesHit, movesForImpact, type MovingBody } from '../drive/impact-geometry';
import { carFootprintDistance } from '../drive/car-fleet';
import { boxFromPose } from '../drive/city-collision';
import { createBusModel, keepBusVisual, type BusModel } from '../render/bus-mesh';
import { createStopModel, type StopModel } from '../render/bus-stop-mesh';
import { createRoadHeight, type RoadHeight } from '../traffic/traffic-height';
import { carDimensions } from '../traffic/car-model';
import type { RoadBody } from '../traffic/traffic-bodies';
import { createBusRide, type BusRide } from './bus-ride';
import type { Session } from './session';

/** Buses and stops this near the player are drawn, m; a little more before they go again. */
const SHOW_M = 450;
const KEEP_M = 520;
/** Buses this near are solid, m. */
const SOLID_M = 80;
const RUNTIME_ID = 700_000;

export interface BusPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** Nose up, rad. */
  pitch: number;
  state: BusState;
  steer: number;
}

export interface BusAt {
  line: Line;
  bus: number;
}

export interface BusTarget extends BusAt {
  dist: number;
  pose: BusPose;
}
interface ActiveBus {
  id: number;
  motor: DriveMode;
  route: ReturnType<typeof driveBusRoute>;
  sweep: MovingBody | null;
}
export interface Buses extends BusRide {
  /** The nearest stop sign, for the direction markers. */
  nearestStop(x: number, z: number, within: number): BusStop | null;
  roadBodies(): readonly RoadBody[];
  forEachMovingCar(visit: (body: MovingBody) => void): void;
  nearest(x: number, z: number, reach: number): BusTarget | null;
  take(target: BusTarget): { model: BusModel; pose: BusPose; key: string; driver: number } | null;
}

export interface BusWorld {
  /** Where a bus is now; null until the road is known. */
  pose(at: BusAt, time: number): BusPose | null;
  /** Buses drawn now. */
  near(): readonly BusAt[];
  /** The model of one bus, made when first asked for. */
  model(at: BusAt): BusModel;
}

const keyOf = ({ line, bus }: BusAt): string => `${line.route.id}:${bus}`;

export function createBuses(s: Session): Buses {
  const lines = busLines();
  let height: RoadHeight | null = null;
  let surface: DriveSurface | null = null;
  let asked = false;
  const models = new Map<string, { model: BusModel; towards: string; metres: number }>();
  const stops = new Map<string, StopModel>();
  let near: BusAt[] = [];
  const solid = new Set<number>();
  const active = new Map<string, ActiveBus>();
  const taken = new Set<string>();
  let roadBodies: RoadBody[] = [];
  let hidden = false;
  let disposed = false;

  const loadRoad = (): void => {
    if (disposed || asked || !s.collision) return;
    asked = true;
    loadDriveData(`${s.cityRoot}/drive.json`)
      .then(data => {
        if (disposed) return;
        surface = data as DriveSurface;
        height = createRoadHeight(data as Parameters<typeof createRoadHeight>[0], s.surfaceIndex);
      })
      .catch((error: unknown) => {
        if (disposed) return;
        asked = false;
        console.warn(`buses: ${String(error)}`);
      });
  };

  const pose = (at: BusAt, time: number): BusPose | null => {
    const { line, bus } = at;
    if (!height) return null;
    const moving = active.get(keyOf(at));
    if (moving) {
      const point = moving.motor.pose();
      const shape = SHAPES[line.route.kind];
      const half = shape.length / 2 - 1.5;
      const dx = Math.sin(point.yaw) * half,
        dz = Math.cos(point.yaw) * half;
      const rise = height(point.x - dx, point.z - dz) - height(point.x + dx, point.z + dz);
      return {
        ...point,
        pitch: Math.atan2(rise, half * 2),
        state: moving.route.state(),
        steer: frontWheelAngle(moving.motor.motion()),
      };
    }
    if (taken.has(keyOf(at))) return null;
    const state = line.state(bus, time);
    const { x, z, yaw } = line.path.pose(state.s);
    const half = SHAPES[line.route.kind].length / 2 - 1.5;
    const front = line.path.at(state.s + half);
    const back = line.path.at(state.s - half);
    const rise = height(front.x, front.z) - height(back.x, back.z);
    return {
      x,
      y: (height(front.x, front.z) + height(back.x, back.z)) / 2,
      z,
      yaw,
      pitch: Math.atan2(rise, half * 2),
      state,
      steer: 0,
    };
  };

  /** The destination shows the way the bus goes now, so the model is remade at a terminal. */
  const model = (at: BusAt): BusModel => {
    const key = keyOf(at);
    const { route } = at.line;
    const towards =
      route.stops[(pose(at, busTime())?.state ?? at.line.state(at.bus, busTime())).next]!.towards;
    let made = models.get(key);
    if (made && made.towards !== towards) {
      made.model.dispose();
      made = undefined;
    }
    if (!made) {
      const next = createBusModel(s.scene, route.kind, route.number, towards);
      if (hidden) next.setShown(false);
      made = { model: next, towards, metres: 0 };
      models.set(key, made);
    }
    return made.model;
  };

  const focus = (): { x: number; z: number } | null => {
    if (s.heliActive && s.helicopter) return s.helicopter.pose();
    if (s.driveActive && s.drive) return s.drive.pose();
    return s.walk ? s.current : (s.scene.activeCamera?.globalPosition ?? null);
  };

  const unsolid = (id: number): void => {
    if (solid.delete(id)) s.collision?.removeSolid(id);
  };

  const showStops = (at: { x: number; z: number }): void => {
    for (const stop of NETWORK.stops) {
      const far = Math.hypot(stop.x - at.x, stop.z - at.z);
      let made = stops.get(stop.id);
      if (!made && far < SHOW_M) {
        const numbers = NETWORK.routes
          .filter(route => route.stops.some(entry => entry.stop === stop.id))
          .map(route => `№${route.number}`)
          .join(' ');
        made = createStopModel(s.scene, stop.name, numbers, stop.shelter);
        made.root.position.set(stop.x, 0, stop.z);
        made.root.rotation.y = stop.yaw;
        if (hidden) made.root.setEnabled(false);
        stops.set(stop.id, made);
      } else if (made && far > KEEP_M) {
        made.dispose();
        stops.delete(stop.id);
        continue;
      }
      // The drawn ground arrives later than the sign.
      if (made) made.root.position.y = height!(stop.x, stop.z) - 0.1;
    }
  };

  const world: BusWorld = { pose, near: () => near, model };
  const ride = createBusRide(s, world);

  const remove = (key: string, live: ActiveBus): void => {
    unsolid(live.id);
    live.motor.dispose();
    active.delete(key);
  };

  const frame = (dt: number): void => {
    loadRoad();
    const at = focus();
    const collision = s.collision;
    if (!height || !surface || !at || !collision || s.replays?.playing || s.editor) return;
    showStops(at);
    const time = busTime();
    const mine = ride.where();
    const next: BusAt[] = [];
    roadBodies = [];
    const blockers: (MovingBody & { busId?: number })[] = [];
    const addBlocker = (other: MovingBody): void => {
      blockers.push(other);
    };
    s.traffic?.forEachNearbyCar(at.x, at.z, KEEP_M, ({ to, length, width, height }) => {
      const still = { ...to };
      blockers.push({ from: still, to: still, length, width, height });
    });
    s.law?.forEachMovingCar(addBlocker);
    if (s.driveActive && s.drive && s.drivenCar) {
      const car = s.drive.pose();
      blockers.push({ from: car, to: car, ...carDimensions(s.drivenCar.kind, s.drivenCar.model) });
    }
    for (const line of lines)
      for (let bus = 0; bus < line.buses; bus++) {
        const here = { line, bus };
        const existing = active.get(keyOf(here));
        if (!existing) continue;
        const body = existing.motor.pose();
        blockers.push({ from: body, to: body, ...SHAPES[line.route.kind], busId: existing.id });
      }
    let index = 0;
    for (const line of lines) {
      const shape = SHAPES[line.route.kind];
      const modelId = routeBusModel(line.route.kind);
      for (let bus = 0; bus < line.buses; bus++, index++) {
        const here = { line, bus };
        const key = keyOf(here);
        if (taken.has(key)) continue;
        const ridden = mine !== null && keyOf(mine) === key;
        let live = active.get(key);
        const before = live?.motor.pose() ?? line.path.at(line.state(bus, time).s);
        const far = Math.hypot(before.x - at.x, before.z - at.z);
        if (!ridden && far > (live ? KEEP_M : SHOW_M)) {
          if (live) remove(key, live);
          continue;
        }
        if (!live) {
          const initial = line.state(bus, time);
          const start = line.path.pose(initial.s);
          // Try again next frame if a car already occupies the spawn.
          const spawn = { ...start, y: height(start.x, start.z) };
          if (
            !collision.isClear(start.x, start.z, shape.width / 2) ||
            blockers.some(other => bodiesHit({ ...shape, from: spawn, to: spawn }, other))
          )
            continue;
          const motor = createDriveMode(s.scene, surface, collision, undefined, s.surfaceIndex, {
            hud: false,
          });
          motor.setHandling(handlingOf(modelId));
          motor.setLongBody(shape.length, shape.width);
          motor.place(start.x, start.z, start.yaw);
          motor.setActive(true);
          live = {
            id: RUNTIME_ID + index,
            motor,
            route: driveBusRoute(line, initial, motor),
            sweep: null,
          };
          active.set(key, live);
          blockers.push({ from: spawn, to: spawn, ...shape, busId: live.id });
        }
        unsolid(live.id);
        const from = live.motor.pose();
        const forward = { x: -Math.sin(from.yaw), z: -Math.cos(from.yaw) };
        const ahead = {
          ...from,
          x: from.x + forward.x * Math.max(2.3, from.speed * 0.7),
          z: from.z + forward.z * Math.max(2.3, from.speed * 0.7),
        };
        const blocked = blockers.some(
          other =>
            other.busId !== live.id &&
            (other.to.x - from.x) * forward.x + (other.to.z - from.z) * forward.z > 0 &&
            bodiesHit({ from, to: ahead, ...shape }, { ...other, from: other.to }),
        );
        if (dt > 0) {
          live.motor.setObstacles(s.crossings?.obstacles ?? null);
          live.motor.setReal(s.physics === 'real' ? realCarOf(modelId, 'van') : null);
          live.route.step(dt, blocked);
        }
        const to = live.motor.pose();
        live.sweep = movesForImpact(from, to, shape, dt) ? { from, to, ...shape } : null;
        next.push(here);
        const place = pose(here, time)!;
        const drawn = model(here);
        if (!ridden) {
          drawn.root.position.set(place.x, place.y, place.z);
          drawn.root.rotation.set(place.pitch, place.yaw, 0);
          drawn.set(place.state.doors, place.state.s, place.steer);
        }
        if (far < SOLID_M || ridden) {
          roadBodies.push({
            ...to,
            length: shape.length,
            width: shape.width,
            vx: -Math.sin(to.yaw) * to.speed,
            vz: -Math.cos(to.yaw) * to.speed,
          });
          collision.setSolid(
            live.id,
            boxFromPose(to.x, to.z, to.yaw, shape.length / 2, shape.width / 2),
          );
          solid.add(live.id);
        }
      }
    }
    near = next;
    for (const [key, { model: old }] of models) {
      if (active.has(key)) continue;
      old.dispose();
      models.delete(key);
    }
  };

  // Replays and the editor have no buses: they stand still there.
  const observer = s.scene.onBeforeRenderObservable.add(() => {
    const hide = Boolean(s.replays?.playing || s.editor);
    if (hide === hidden) return;
    hidden = hide;
    for (const { model: drawn } of models.values()) drawn.setShown(!hide);
    for (const stop of stops.values()) stop.root.setEnabled(!hide);
  });

  s.onDispose(() => {
    disposed = true;
    s.scene.onBeforeRenderObservable.remove(observer);
    for (const [key, live] of active) remove(key, live);
    for (const { model: drawn } of models.values()) drawn.dispose();
    models.clear();
    for (const stop of stops.values()) stop.dispose();
    stops.clear();
    near = [];
    roadBodies = [];
  });

  return {
    ...ride,
    frame(dt = 0) {
      frame(dt);
      ride.frame();
    },
    nearestStop(x, z, within) {
      let best: BusStop | null = null;
      let far = within;
      for (const stop of NETWORK.stops) {
        const d = Math.hypot(stop.x - x, stop.z - z);
        if (d < far) [best, far] = [stop, d];
      }
      return best;
    },
    roadBodies: () => roadBodies,
    forEachMovingCar(visit) {
      for (const bus of active.values()) if (bus.sweep) visit(bus.sweep);
    },
    nearest(x, z, reach) {
      let best: BusTarget | null = null;
      for (const at of near) {
        const now = pose(at, busTime());
        if (!now) continue;
        const dist = carFootprintDistance(x, z, now, 'van', routeBusModel(at.line.route.kind));
        if (dist <= reach && (!best || dist < best.dist)) best = { ...at, pose: now, dist };
      }
      return best;
    },
    take(target) {
      const key = keyOf(target);
      const live = active.get(key);
      const here = pose(target, busTime());
      if (!live || !here) return null;
      const drawn = model(target);
      taken.add(key);
      remove(key, live);
      models.delete(key);
      keepBusVisual(drawn, here.state.s, here);
      return { model: drawn, pose: here, key: `bus:${key}`, driver: live.id };
    },
  };
}
