import { shareStreet } from './street';
import type { Driving } from '../app/driving';
import type { Session } from '../app/session';
import { MOTION_FLAG, type Motion } from '../net/motion';
import type { Spot } from '../net/protocol';
import type { RoomLink } from '../net/room-link';
import { lookForRoom } from '../render/avatars/player-look';
import { carDimensions } from '../traffic/car-model';
import { createFriendsActors } from './actors';
import { encodeCarModel } from './car-key';
import { createFriendsCars, resolveCar, type FriendsCars } from './cars';
import { createFriendsCombat, type FriendsCombat } from './combat';
import { capture } from './motion-capture';
import { createFriendsPassenger, type FriendsPassenger } from './passenger';
import { createFriendsRace, type FriendsRace } from './race';
import type { RoomRoadCar } from './road-cars';
import { sample, STALE_MS, type Sample } from './smoothing';
import { createFriendsSocial } from './social';

const MAX_BUFFER = 16;
const SEEN_MS = 200;
const SOLO_SEEN_MS = 2000;
const ROAD_POSE_MS = 1200;

export interface FriendsWorld {
  cars: FriendsCars;
  passenger: FriendsPassenger;
  race: FriendsRace;
  combat: FriendsCombat;
  following(): boolean;
  roadCars(): readonly RoomRoadCar[];
  custodyCar(spot: Spot | null): void;
  frame(dt: number): void;
}

export async function world(s: Session, link: RoomLink, driving: Driving): Promise<FriendsWorld> {
  const queues = new Map<number, Sample[]>();
  const getPose = (id: number): Motion | null => {
    const q = queues.get(id);
    const now = performance.now();
    return q?.length && now - q.at(-1)!.at < ROAD_POSE_MS ? sample(q, now) : null;
  };
  const street = shareStreet(s, link, getPose);
  const getDriverPose = (id: number): Motion | null => {
    const p = link.players.get(id);
    const m = getPose(id);
    return p?.car && !p.lost && m?.mode === 'car' ? m : null;
  };
  let roadCars: RoomRoadCar[] = [];
  link.motion = (id, m) => {
    if (!link.players.has(id) || id === link.you) return;
    const q = queues.get(id) ?? [];
    q.push({ at: performance.now(), m });
    if (q.length > MAX_BUFFER) q.shift();
    queues.set(id, q);
  };
  let last: Motion | undefined;
  let seq = 0,
    next = 0,
    nextSeen = 0,
    look = '',
    lookId = -1,
    away = false,
    roster = link.players;
  const notify = (text: string): void => s.economy?.say(text);
  const visibility = () => {
    const hidden = document.hidden || !!s.replays?.playing;
    if (hidden !== away) {
      link.event({ k: 'away', on: hidden });
      away = hidden;
    }
  };
  const social = createFriendsSocial(s, link);
  const socialEvent = link.onEvent;
  const cars = createFriendsCars(s, link, notify);
  const report = () => {
    const m = capture(s, seq, performance.now(), last, passenger.riding());
    if (!m) return;
    const onFoot =
      s.walkerOnRoad() &&
      !s.walker?.riding() &&
      !s.stage &&
      !s.impacts.kind() &&
      !s.law?.detained() &&
      !s.current?.swimming;
    const mode = m.mode === 'foot' && !onFoot ? 'other' : m.mode;
    link.seen(m.x, m.z, mode, m.y, m.mode === 'car' ? s.drive?.motion().travel : undefined);
  };
  const passenger = createFriendsPassenger(s, link, getDriverPose, notify, driving, report);
  const combat = createFriendsCombat(s, link, getPose, report);
  const actors = await createFriendsActors(s, link, getDriverPose, combat, social);
  const race = createFriendsRace(s, link, notify);
  link.onCars = () => cars.reconcile();
  link.onRace = () => race.sync();
  link.onEvent = (by, at, e, key) => {
    socialEvent?.(by, at, e, key);
    cars.onEvent(by, e, key);
    passenger.onEvent(by, e);
    combat.onEvent(by, at, e);
    if (e.k === 'takeCar') {
      queues.delete(e.driver);
      queues.delete(by);
      roadCars = [];
      actors.remove(e.driver);
      actors.remove(by);
    }
    race.onEvent(by, at, e);
  };
  link.denied = (id, why) => {
    if (id === lookId) [look, lookId] = ['', -1];
    cars.onDenied(id, why);
    passenger.onDenied(id, why);
    race.onDenied(id, why);
  };
  cars.reconcile();
  if (s.driveActive && s.drivenCar) {
    const owned = [...link.cars.values()].find(car => car.by === link.you);
    if (
      owned?.car.model === encodeCarModel(s.drivenCar.model) &&
      owned.car.kind === s.drivenCar.kind
    )
      cars.rememberKey(s.drivenCar.mesh, owned.key);
    else cars.onDrive(s.drivenCar, s.drivenCar.source);
  }
  document.addEventListener('visibilitychange', visibility);
  s.onDispose(() => {
    document.removeEventListener('visibilitychange', visibility);
    link.motion = () => {};
    link.denied = link.onCars = link.onRace = undefined;
    social.dispose();
    link.onEvent = undefined;
    link.onStreet = undefined;
    race.dispose();
    passenger.dispose();
    cars.dispose();
    actors.dispose();
  });
  function publish(now: number) {
    if (link.status || !s.current || (now < next && now < nextSeen)) return;
    const m = capture(s, seq, now + link.offset, last, passenger.riding());
    if (!m) return;
    if (now >= nextSeen) {
      nextSeen = now + (link.players.size > 1 ? SEEN_MS : SOLO_SEEN_MS);
      report();
    }
    if (now < next) return;
    next = now + link.motionInterval();
    seq++;
    const appearance = `${link.connectionGeneration}:${JSON.stringify(s.look)}`;
    if (look !== appearance) {
      look = appearance;
      lookId = link.event({ k: 'look', look: lookForRoom(s.look, link.wardrobeArt) });
    }
    if (link.players.size > 1) link.move(m);
    last = m;
  }
  const frame = (dt: number) => {
    const now = performance.now();
    if (roster !== link.players) {
      roster = link.players;
      [look, lookId, away, nextSeen] = ['', -1, false, 0];
      queues.clear();
      combat.reset();
      social.reset();
      passenger.reset();
      race.reset();
      race.sync();
      cars.reset();
      cars.reconcile();
      actors.clear();
    }
    social.prune(link.players, now);
    visibility();
    if (!away) publish(now);
    street.frame(away || s.site || s.heliActive ? null : (last ?? null));
    roadCars = [];
    passenger.frame();
    race.frame();
    for (const [id, q] of queues) {
      const p = link.players.get(id);
      if (!p || ((!p.away || p.lost || link.status) && now - q.at(-1)!.at > STALE_MS)) {
        actors.remove(id);
        queues.delete(id);
        if (!p) {
          social.clear(id);
          combat.clear(id);
        }
        continue;
      }
      const m = sample(q, now);
      if (m.mode === 'car' && !p.car) {
        actors.remove(id);
        continue;
      }
      if (
        !away &&
        !link.status &&
        !p.lost &&
        m.mode === 'car' &&
        p.car &&
        now - q.at(-1)!.at < ROAD_POSE_MS
      ) {
        const spec = resolveCar(s, p.car);
        if (spec) {
          const size = carDimensions(spec.kind, spec.model);
          roadCars.push({ to: m, ...size, vx: m.vx, vz: m.vz });
        }
      }
      if (away || m.flags & MOTION_FLAG.INSIDE) {
        actors.remove(id);
        continue;
      }
      actors.show(p, m, dt, now);
    }
  };
  return {
    cars,
    passenger,
    race,
    frame,
    combat,
    following: street.following,
    roadCars: () => roadCars,
    custodyCar(spot) {
      report();
      link.event({ k: 'custodyCar', spot });
    },
  };
}
