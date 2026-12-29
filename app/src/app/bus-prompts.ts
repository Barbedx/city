import { busKind } from '../bus/fleet';
// Passenger instructions and departures use the same local or room clock as dispatch.
import { busTime, NETWORK } from '../bus/network';
import { mayAlight, waitText } from '../bus/ride';
import { placesOf } from '../bus/seats';
import { DOOR_DELAY_S, DOOR_S, type BusState } from '../bus/timetable';
import { vehicleHint } from '../ui/vehicle-hint';
import type { BusAt, BusWorld } from './buses';
import type { Session } from './session';

const STOP_REACH_M = 9;
const UPDATE_S = 0.25;
type Seat = BusAt & { place: number };
const names = new Map(NETWORK.stops.map(stop => [stop.id, stop.name]));
const stopName = (id: string) => names.get(id) ?? id;

function instructions(state: BusState) {
  if (state.stop === null) return 'Посадка на зупинці';
  if (mayAlight(state)) return 'Підійдіть до відчинених дверей';
  if (state.left > DOOR_DELAY_S + DOOR_S) return 'Зачекайте, поки відчиняться двері';
  return state.doors > 0 ? 'Двері зачиняються' : 'Посадку завершено';
}

export function createBusPrompts(s: Session, world: BusWorld) {
  let lastStop: string | undefined,
    lastUpdate = 0,
    lastText = '';
  const onBoardText = (ride: Seat, state: BusState): string => {
    const entry = ride.line.route.stops[state.next]!;
    const head = `№${ride.line.route.number} → ${entry.towards}`;
    const seated = placesOf(busKind(ride))[ride.place]!.seated;
    const keys =
      !seated && busKind(ride) === 'city'
        ? 'W / S — пройти салоном · A / D — бік · Пробіл — сісти · V — вид'
        : `Пробіл — ${seated ? 'встати' : 'сісти'} · A / D — інше місце · V — вид`;
    if (mayAlight(state))
      return `${head} · «${stopName(entry.stop)}» · G — вийти · ${keys} · відправлення ${waitText(state.left)}`;
    if (state.stop !== null) return `${head} · «${stopName(entry.stop)}» · ${keys}`;
    return `${head} · далі «${stopName(entry.stop)}» ${waitText(state.left)} · ${keys}`;
  };

  /** The buses due at the stop the player stands by. */
  const timetableText = (x: number, z: number): string | null => {
    const stop = NETWORK.stops.find(one => Math.hypot(one.x - x, one.z - z) < STOP_REACH_M);
    if (!stop) return null;
    const time = busTime();
    if (stop.id === lastStop && Math.abs(time - lastUpdate) < UPDATE_S) return lastText;
    lastStop = stop.id;
    lastUpdate = time;
    const due = world.lines.flatMap(line =>
      line.route.stops.flatMap((entry, i) =>
        entry.stop === stop.id && stopName(entry.stop) !== entry.towards
          ? [{ line, entry, ...line.nextAt(i, time) }]
          : [],
      ),
    );
    const list = due
      .filter(entry => Number.isFinite(entry.seconds))
      .sort((a, b) => a.seconds - b.seconds)
      .slice(0, 3)
      .map(
        ({ line, entry, seconds }) =>
          `№${line.route.number} → ${entry.towards} ${waitText(seconds)}, ${line.route.fare} ₴`,
      );
    lastText = list.length
      ? `Зупинка «${stop.name}» · ${list.join(' · ')}`
      : `Зупинка «${stop.name}»`;
    return lastText;
  };

  return (hint: HTMLElement, riding: Seat | null, target: BusAt | undefined, canBoard: boolean) => {
    if (riding) {
      const state = world.pose(riding)?.state;
      vehicleHint(
        hint,
        s.touchControls,
        state ? onBoardText(riding, state) : null,
        !!state && mayAlight(state),
      );
    } else if (target) {
      const { route } = target.line;
      const state = world.pose(target)?.state;
      if (!state) return vehicleHint(hint, s.touchControls, null);
      if (!canBoard)
        return vehicleHint(
          hint,
          s.touchControls,
          `№${route.number} · ${instructions(state)}`,
          false,
        );
      const towards = route.stops[state.next]!.towards;
      vehicleHint(
        hint,
        s.touchControls,
        `G — сісти в №${route.number} → ${towards} · квиток ${route.fare} ₴`,
      );
    } else if (s.onFoot() && s.walker && !s.walker.aloft()) {
      const { x, z } = s.walker.get();
      const text = timetableText(x, z);
      if (text) vehicleHint(hint, s.touchControls, text, false);
    }
  };
}
