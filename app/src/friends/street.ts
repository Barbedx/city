// The lowest active place in a neighbourhood shares its ambient population. Friends continue
// stepping locally between checkpoints. A missing neighbour cannot hold the population frozen.
import type { RoomLink } from '../net/room-link';
import { STREET_PERIOD_MS, STREET_RADIUS_M, type Street } from '../net/street';
import type { StreetCars } from '../traffic/street-cars';
import type { StreetWalkers } from '../render/street-walkers';

const LEASE_MS = STREET_PERIOD_MS * 1.5;
const MAX_AGE_MS = 750;
type Neighbour = { x: number; z: number };
interface Town {
  traffic?: { street: StreetCars } | null;
  pedestrians?: { street: StreetWalkers } | null;
}
export function shareStreet(
  town: Town,
  link: Pick<
    RoomLink,
    'roomNow' | 'players' | 'you' | 'street' | 'onStreet' | 'status' | 'connectionGeneration'
  >,
  pose: (id: number) => Neighbour | null,
) {
  let next = 0;
  let source = -1;
  let last = -Infinity;
  let generation = -1;
  let pending: { at: number; from: number; state: Street } | undefined;
  let following = false;
  link.onStreet = (from, at, state) => {
    if (from >= link.you || at <= last || link.status) return;
    if (pending && pending.from < from) return;
    pending = { from, at, state };
  };
  const reset = () => {
    next = 0;
    last = -Infinity;
    source = -1;
    following = false;
    pending = undefined;
    generation = link.connectionGeneration;
  };
  return {
    following: () => following,
    frame(here: Neighbour | null) {
      if (!here || link.status || link.players.size < 2 || !town.traffic || !town.pedestrians) {
        reset();
        return;
      }
      if (generation !== link.connectionGeneration) reset();
      const now = link.roomNow();
      const near = (id: number) => {
        const player = link.players.get(id);
        const at = pose(id);
        return (
          !!player &&
          !player.away &&
          !player.lost &&
          !!at &&
          Math.hypot(at.x - here.x, at.z - here.z) <= STREET_RADIUS_M
        );
      };
      if (now - last > LEASE_MS || !near(source)) source = -1;
      if (pending) {
        const { at, state, from } = pending;
        pending = undefined;
        if ((source === -1 || from <= source) && near(from) && Math.abs(now - at) <= MAX_AGE_MS) {
          const ageS = Math.max(0, now - at) / 1000;
          town.traffic.street.restore(state, ageS);
          town.pedestrians.street.restore(state.people, ageS);
          source = from;
          last = at;
        }
      }
      following = source !== -1;
      if (following || now < next) return;
      for (const id of link.players.keys()) {
        if (id <= link.you || !near(id)) continue;
        link.street({
          ...town.traffic.street.capture(),
          people: town.pedestrians.street.capture(),
        });
        next = now + STREET_PERIOD_MS;
        break;
      }
    },
  };
}
