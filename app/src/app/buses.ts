import { busKind } from '../bus/fleet';
// Only the nearby fleet and stops are drawn. Camera, driver takeovers and the
// rider use the same positions and stop times as traffic.
import { ACTIVE_M as SHOW_M, KEEP_M } from '../bus/dispatch';
import { stopHeight } from '../bus/ground';
import { busTime, NETWORK } from '../bus/network';
import { routeBusModel } from '../bus/seats';
import type { Line } from '../bus/timetable';
import type { BusStop, BusKind } from '../bus/types';
import { shelterInView } from '../drive/shelter-view';
import { loadDriveData } from '../drive/drive-data';
import type { DriveSurface } from '../drive/drive';
import { carFootprintDistance } from '../drive/car-fleet';
import type { BusDrivers } from '../render/bus-drivers';
import { keepBusVisual } from '../render/boarded-bus';
import { createBusModel, type BusModel } from '../render/bus-mesh';
import { createStopModel, type StopModel } from '../render/bus-stop-mesh';
import { createRoadHeight, type RoadHeight } from '../traffic/traffic-height';
import { createBusRide, type BusRide } from './bus-ride';
import { createBusTraffic, keyOf, type BusAt, type BusPose } from './bus-traffic';
import type { Session } from './session';

export type { BusAt, BusPose };

/** Only nearby shelters can block the view from the driving camera, m. */
const SIGHT_RANGE_M = 35;
/** Recheck fixed platforms after streaming ground, once per this many frames. */
const STOP_INTERVAL_FRAMES = 8;
export interface BusTarget extends BusAt {
  dist: number;
  pose: BusPose;
}

type Traffic = ReturnType<typeof createBusTraffic>;
export interface Buses
  extends
    BusRide,
    Pick<Traffic, 'roadBodies' | 'forEachMovingCar' | 'forEachNearbyBus' | 'transit'> {
  forEachDriver: BusDrivers;
  forEachEngine(visit: (bus: BusPose, kind: BusKind, speed: number, aboard: boolean) => void): void;
  /** The nearest stop sign, for the direction markers. */
  nearestStop(x: number, z: number, within: number): BusStop | null;
  nearest(x: number, z: number, reach: number): BusTarget | null;
  take(target: BusTarget): { model: BusModel; pose: BusPose; key: string; driver: number } | null;
  restore(key: string, kind: BusKind, x: number, z: number): BusModel;
}

export interface BusWorld {
  lines: readonly Line[];
  pose(at: BusAt): BusPose | null;
  model(at: BusAt): BusModel;
}

export function createBuses(s: Session): Buses {
  const traffic = createBusTraffic(s, () => ride.where());
  const { pose, near, lines } = traffic;
  let height: RoadHeight | null = null;
  let asked = false;
  const models = new Map<string, { model: BusModel; towards: string }>();
  const stops = new Map<string, StopModel>();
  let hidden = false;
  let disposed = false;

  const loadRoad = (): void => {
    if (disposed || asked || !s.collision) return;
    asked = true;
    loadDriveData(`${s.cityRoot}/drive.json`)
      .then(data => {
        if (disposed) return;
        height = createRoadHeight(data as Parameters<typeof createRoadHeight>[0], s.surfaceIndex);
        traffic.setup(data as DriveSurface, height);
      })
      .catch((error: unknown) => {
        if (disposed) return;
        asked = false;
        console.warn(`buses: ${String(error)}`);
      });
  };

  const lowLight = () => s.params.time !== 'day';
  /** Keep the vehicle, repaint the boards at a terminal. */
  const model = (at: BusAt): BusModel => {
    const key = keyOf(at);
    const { route } = at.line;
    const towards =
      route.stops[(pose(at)?.state ?? at.line.state(at.bus, busTime())).next]!.towards;
    let made = models.get(key);
    if (made && made.towards !== towards) {
      made.model.setDestination(towards);
      made.towards = towards;
    }
    if (!made) {
      const next = createBusModel(s.scene, busKind(at), route.number, towards, lowLight);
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

  const ride: BusRide = createBusRide(s, { lines, pose, model });
  const frame = (): void => {
    loadRoad();
    const at = focus();
    if (!height || !at || s.replays?.playing || s.editor) return;
    showStops(at);
    const mine = ride.where();
    const key = mine && keyOf(mine);
    for (const here of near) {
      if (here.key === key) continue;
      const place = pose(here)!;
      const drawn = model(here);
      drawn.root.position.set(place.x, place.y, place.z);
      drawn.root.rotation.set(place.pitch, place.yaw, place.roll);
      drawn.set(
        place.state.doors,
        here.line.path.travel(place.state.s),
        place.twist,
        place.steer,
        here.line.path.reversing(place.state.s) ? -place.state.speed : place.state.speed,
      );
    }
    for (const [key, { model: old }] of models) {
      if (traffic.visible(key)) continue;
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
    traffic.dispose();
    for (const { model: drawn } of models.values()) drawn.dispose();
    models.clear();
    for (const stop of stops.values()) stop.dispose();
    stops.clear();
  });

  return {
    ...ride,
    forEachEngine(visit) {
      if (hidden || s.editor || s.replays?.playing) return;
      const rider = ride.where();
      for (const here of near) {
        const bus = pose(here);
        if (!bus) continue;
        const { speed, s } = bus.state;
        const aboard = rider?.line === here.line && rider.bus === here.bus;
        visit(bus, busKind(here), here.line.path.reversing(s) ? -speed : speed, aboard);
      }
    },
    forEachDriver(visit) {
      if (hidden || s.editor || s.replays?.playing) return;
      for (const here of near) {
        const drawn = models.get(here.key)?.model;
        const bus = pose(here);
        if (drawn && bus) visit(here.id, drawn.root, busKind(here), bus.steer, bus.state.doors);
      }
    },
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

    transit: traffic.transit,
    roadBodies: traffic.roadBodies,
    forEachMovingCar: traffic.forEachMovingCar,
    forEachNearbyBus(x, z, radius, visit) {
      if (!hidden) traffic.forEachNearbyBus(x, z, radius, visit);
    },
    nearest(x, z, reach) {
      let best: BusTarget | null = null;
      for (const at of near) {
        const now = pose(at);
        if (!now) continue;
        const dist = carFootprintDistance(x, z, now, 'van', routeBusModel(busKind(at)));
        if (dist <= reach && (!best || dist < best.dist)) best = { ...at, pose: now, dist };
      }
      return best;
    },

    take(target) {
      const key = keyOf(target);
      const here = pose(target);
      if (!here) return null;
      const drawn = model(target);
      const service = traffic.take(key);
      if (!service) return null;
      models.delete(key);
      keepBusVisual(drawn, target.line.path.travel(here.state.s), here, () => height);
      return { model: drawn, pose: here, key: `bus:${key}`, driver: service.id };
    },
    restore(key, kind, x, z) {
      const routeKey = key.slice('bus:'.length);
      const service = traffic.take(routeKey);
      const route = service?.line.route;
      const drawn =
        models.get(routeKey)?.model ??
        createBusModel(
          s.scene,
          kind,
          route?.number ?? '',
          route?.stops[service?.coach.state.next ?? 0]?.towards ?? '',
          lowLight,
        );
      models.delete(routeKey);
      keepBusVisual(drawn, 0, { x, z }, () => height);
      return drawn;
    },
  };
}
