// The buses in the running game. Their places come from the timetable, so only those near the
// player are drawn and solid; the one the player is on is always there.
import { busSupport, stopHeight, type BusSupport } from '../bus/ground';
import { ACTIVE_M as SHOW_M, KEEP_M, createDispatch } from '../bus/dispatch';
import { busLines, busTime, NETWORK } from '../bus/network';
import { SHAPES } from '../bus/seats';
import type { BusState, Line } from '../bus/timetable';
import type { BusStop } from '../bus/types';
import type { NearbyCars } from '../camera/traffic-view';
import { rectangleGap, type MovingBody } from '../drive/impact-geometry';
import { shelterInView } from '../drive/shelter-view';
import { loadDriveData } from '../drive/drive-data';
import { boxFromPose } from '../drive/city-collision';
import { createBusModel, type BusModel } from '../render/bus-mesh';
import { createStopModel, type StopModel } from '../render/bus-stop-mesh';
import { createRoadHeight, type RoadHeight } from '../traffic/traffic-height';
import type { TrafficOptions } from '../traffic/traffic';
import { createBusRide, type BusRide } from './bus-ride';
import type { Session } from './session';

/** Buses and stops this near the player are drawn, m; a little more before they go again. */
/** Buses this near are solid, m. */
const SOLID_M = 80;
/** Only nearby shelters can block the view from the driving camera, m. */
const SIGHT_RANGE_M = 35;
/** Recheck fixed platforms after streaming ground, once per this many frames. */
const STOP_INTERVAL_FRAMES = 8;
const RUNTIME_ID = 700_000;

export interface BusPose extends BusSupport {
  x: number;
  z: number;
  yaw: number;
  state: BusState;
}

export interface BusAt {
  line: Line;
  bus: number;
}

export interface Buses extends BusRide {
  /** The nearest stop sign, for the direction markers. */
  nearestStop(x: number, z: number, within: number): BusStop | null;
  /** All solid buses, including stopped ones, for the two outdoor cameras. */
  forEachNearbyBus: NearbyCars;
  /** All scheduled vehicles that drivers have to keep off. */
  transit: NonNullable<TrafficOptions['transit']>;
}

export interface BusWorld {
  lines: readonly Line[];
  /** Where a bus is now; null until the road is known. */
  pose(at: BusAt, time: number): BusPose | null;
  /** Buses drawn now. */
  near(): readonly BusAt[];
  /** The model of one bus, made when first asked for. */
  model(at: BusAt): BusModel;
}

const keyOf = ({ line, bus }: BusAt): string => `${line.route.id}:${bus}`;

export function createBuses(s: Session): Buses {
  const dispatch = createDispatch(busLines(), Boolean(s.friends));
  const { lines } = dispatch;
  const services = lines.flatMap(line =>
    Array.from({ length: line.buses }, (_, bus) => {
      const at = { line, bus };
      return { at, key: keyOf(at), shape: SHAPES[line.route.kind] };
    }),
  );
  let observedAt: number | null = null;
  let height: RoadHeight | null = null;
  let asked = false;
  const models = new Map<string, { model: BusModel; towards: string }>();
  const stops = new Map<string, StopModel>();
  let near: BusAt[] = [];
  const solid = new Map<number, MovingBody>();
  let hidden = false;
  let disposed = false;

  const loadRoad = (): void => {
    if (disposed || asked || !s.collision) return;
    asked = true;
    loadDriveData(`${s.cityRoot}/drive.json`)
      .then(data => {
        if (disposed) return;
        height = createRoadHeight(data as Parameters<typeof createRoadHeight>[0], s.surfaceIndex);
      })
      .catch((error: unknown) => {
        if (disposed) return;
        asked = false;
        console.warn(`buses: ${String(error)}`);
      });
  };

  const pose = ({ line, bus }: BusAt, time: number): BusPose | null => {
    if (!height) return null;
    const state = line.state(bus, time);
    const at = line.path.pose(state.s);
    return { ...at, ...busSupport(at, SHAPES[line.route.kind], height), state };
  };

  /** The destination shows the way the bus goes now, so the model is remade at a terminal. */
  const model = (at: BusAt, state = at.line.state(at.bus, busTime())): BusModel => {
    const key = keyOf(at);
    const { route } = at.line;
    const towards = route.stops[state.next]!.towards;
    let made = models.get(key);
    if (made && made.towards !== towards) {
      made.model.dispose();
      made = undefined;
    }
    if (!made) {
      const next = createBusModel(s.scene, route.kind, route.number, towards);
      if (hidden) next.setShown(false);
      made = { model: next, towards };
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
    if (solid.delete(id)) s.collision?.removeRuntime(id);
  };

  let stopFrame = 0;
  const showStops = (at: { x: number; z: number }): void => {
    const refresh = ++stopFrame % STOP_INTERVAL_FRAMES;
    let index = 0;
    for (const stop of NETWORK.stops) {
      const probe = index++ % STOP_INTERVAL_FRAMES === refresh;
      const far = Math.hypot(stop.x - at.x, stop.z - at.z);
      let made = stops.get(stop.id);
      const recheck = !made || probe;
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
      if (made) {
        if (recheck) made.root.position.y = stopHeight(stop, height!);
        if (stop.shelter && !hidden) {
          const eye = s.playerCamera.camera.position;
          const blocked = s.driveActive && far < SIGHT_RANGE_M && shelterInView(stop, at, eye);
          if (made.root.isEnabled() === blocked) made.root.setEnabled(!blocked);
        }
      }
    }
  };

  const world: BusWorld = { lines, pose, near: () => near, model };
  const ride = createBusRide(s, world);

  const frame = (): void => {
    const observed = observedAt;
    observedAt = null;
    loadRoad();
    const at = focus();
    if (!height || !at) return;
    showStops(at);
    const time = observed ?? busTime();
    const mine = ride.where();
    const own = mine && pose(mine, time);
    const shown = new Set<string>();
    const next: BusAt[] = [];
    const ownKey = mine && keyOf(mine);
    for (let index = 0; index < services.length; index++) {
      const { at: here, key, shape } = services[index]!;
      const { line, bus } = here;
      const ridden = ownKey === key;
      // Collision and rendering use one road pose on this frame. Without road
      // traffic (e.g. while loading), the timetable alone still works.
      const tracked = observed === null ? null : dispatch.fleet[index]!;
      const state = tracked?.state ?? line.state(bus, time);
      const { x, z } = tracked ?? line.path.at(state.s);
      const far = Math.hypot(x - at.x, z - at.z);
      if (!ridden && far > (models.has(key) ? KEEP_M : SHOW_M)) {
        unsolid(RUNTIME_ID + index);
        continue;
      }
      const yaw = tracked?.active ? tracked.yaw : line.path.pose(state.s).yaw;
      const place =
        ridden && own ? own : { x, z, yaw, ...busSupport({ x, z, yaw }, shape, height), state };
      // Where two routes share a street, another bus is never drawn inside the player's.
      if (
        !ridden &&
        mine &&
        own &&
        rectangleGap(
          place.x - own.x,
          place.z - own.z,
          own.yaw,
          SHAPES[mine.line.route.kind],
          place.yaw,
          shape,
        ) < 0
      ) {
        unsolid(RUNTIME_ID + index);
        continue;
      }
      shown.add(key);
      next.push(here);
      const drawn = model(here, state);
      // The ridden bus is placed with the camera (bus-ride.ts).
      if (ridden) {
        unsolid(RUNTIME_ID + index);
        continue;
      }
      drawn.root.position.set(place.x, place.y, place.z);
      drawn.root.rotation.set(place.pitch, place.yaw, place.roll);
      drawn.set(place.state.doors, line.path.travel(place.state.s), place.twist);
      if (s.collision && far < SOLID_M) {
        const box = boxFromPose(place.x, place.z, place.yaw, shape.length / 2, shape.width / 2);
        const id = RUNTIME_ID + index;
        s.collision.addRuntime(id, box);
        const moving = solid.get(id);
        if (moving) {
          moving.from = moving.to;
          moving.to = place;
        } else {
          const { length, width, height } = shape;
          solid.set(id, { from: place, to: place, length, width, height });
        }
      } else unsolid(RUNTIME_ID + index);
    }
    near = next;
    for (const [key, { model: old }] of models) {
      if (shown.has(key)) continue;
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
    for (const id of solid.keys()) unsolid(id);
    for (const { model: drawn } of models.values()) drawn.dispose();
    models.clear();
    for (const stop of stops.values()) stop.dispose();
    stops.clear();
    near = [];
  });

  return {
    ...ride,
    frame() {
      frame();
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
    forEachNearbyBus(x, z, radius, visit) {
      if (hidden) return;
      for (const bus of solid.values()) {
        if (Math.abs(bus.to.x - x) <= radius && Math.abs(bus.to.z - z) <= radius) visit(bus);
      }
    },
    transit(eye, cars, player, walker) {
      observedAt = busTime();
      return dispatch.update(
        observedAt,
        eye,
        cars,
        player,
        ride.aboard() ? null : walker,
        s.crossings?.isClosed,
      );
    },
  };
}
