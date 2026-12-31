// Which day of the calendar it is: the device date, or `?date=MM-DD`.
import { DECEMBER } from './days-december';
import { JANUARY_A } from './days-january-a';
import { JANUARY_B } from './days-january-b';
import type { Day } from './types';

export const DAYS: readonly Day[] = [...DECEMBER, ...JANUARY_A, ...JANUARY_B];

const two = (n: number): string => String(n).padStart(2, '0');

/** `MM-DD` of a real calendar day (29 February included), else null. */
export function parseMonthDay(text: string | null): string | null {
  const match = /^(\d\d)-(\d\d)$/.exec(text ?? '');
  if (!match) return null;
  const month = Number(match[1]);
  const day = Number(match[2]);
  if (month < 1 || month > 12 || day < 1) return null;
  // A leap year, so that 29 February passes.
  return day <= new Date(2028, month, 0).getDate() ? text : null;
}

export interface Today {
  day: Day;
  /** `YYYY-MM-DD`, the key of the saved progress. */
  key: string;
}

/** Null on a day the calendar says nothing about. */
export function today(
  now: Date,
  forced: string | null,
  assignments: Readonly<Record<string, string | null>> = {},
  started: Readonly<Record<string, string>> = {},
): Today | null {
  const monthDay = forced ?? `${two(now.getMonth() + 1)}-${two(now.getDate())}`;
  const key = `${now.getFullYear()}-${monthDay}`;
  const template =
    forced ?? started[key] ?? (Object.hasOwn(assignments, key) ? assignments[key] : monthDay);
  const day = DAYS.find(entry => entry.day === template);
  return day ? { day, key } : null;
}

/** Check the resolved template, not the date it was assigned to. */
export function availableDay(entry: Today | null, winter: boolean): Day | null {
  if (entry?.day.winterOnly && !winter) return null;
  return entry?.day ?? null;
}
