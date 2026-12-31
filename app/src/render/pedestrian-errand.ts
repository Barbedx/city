// A two-leg trip on the sidewalk we actually have. No invented addresses or remote agents.
import type { PeopleCategory } from './avatars/people-variants';
import { isMinor } from './pedestrian-hours';
import { habitOf, personRoll } from './pedestrian-traits';

export interface TownNpc {
  id: number;
  plan: Errand;
  vehicle: number | null;
}
export function townNpc(
  id: number,
  category: PeopleCategory,
  running: boolean,
  vehicle: number | null = null,
): TownNpc {
  return { id, plan: errand(id, category, running), vehicle };
}

export interface Errand {
  destination?: { x: number; z: number; node: number };
  character: 'outgoing' | 'private' | 'curious';
  goal: 'exercise' | 'shopping' | 'meeting' | 'stroll' | 'escort';
  party: 'family' | 'friends' | null;
  group: number;
  /** First leg, look around at the destination, return. Metres, not elapsed time. */
  remaining: number;
  stopS: number;
  returning: boolean;
}

export function errand(id: number, category: PeopleCategory, running: boolean): Errand {
  const trait = personRoll(id, 102);
  const habit = habitOf(id, category, running, false);
  const goal = running
    ? 'exercise'
    : habit === 'groceries' || habit === 'bag'
      ? 'shopping'
      : habit === 'bouquet' || habit === 'call'
        ? 'meeting'
        : 'stroll';
  return {
    character: trait < 0.33 ? 'outgoing' : trait < 0.65 ? 'private' : 'curious',
    goal,
    group: id,
    party: null,
    returning: false,
    remaining: (running ? 48 : 12) + personRoll(id, 103) * 28,
    stopS: goal === 'meeting' ? 14 : goal === 'shopping' ? 7 : running ? 1.5 : 3.5,
  };
}

export function joinErrand(
  a: Errand,
  b: Errand,
  first: PeopleCategory,
  second: PeopleCategory,
  chat: boolean,
): void {
  const escort = isMinor(first) !== isMinor(second);
  a.party = b.party = escort || personRoll(a.group, 104) < 0.38 ? 'family' : 'friends';
  b.group = a.group;
  a.goal = b.goal = escort ? 'escort' : chat ? 'meeting' : 'stroll';
  b.remaining = a.remaining;
  a.stopS = b.stopS = chat ? 10 : escort ? 5 : 3;
}

/** Call only for unhurried, free walking. Never stop in a crossing or in the middle of a deed. */
export function advanceErrand(plan: Errand, metres: number): number {
  plan.remaining -= metres;
  if (plan.remaining > 0) return 0;
  plan.remaining = Infinity;
  plan.returning = true;
  return plan.stopS;
}
