import { DAYS } from '../calendar/calendar';
import { QUALITIES } from '../render/quality-levels';
import { SEASON_CHOICES } from '../season/state';
import { CAMERA_MODES, TIME_CHOICES, type Preferences } from '../ui/preferences';
import { WEATHER_CHOICES } from '../weather/state';

export const CHOICES = {
  quality: [null, ...QUALITIES],
  time: TIME_CHOICES,
  weather: WEATHER_CHOICES,
  season: SEASON_CHOICES,
  camera: CAMERA_MODES,
  physics: ['real', 'arcade'],
  minimap: [true, false],
} as const;

export type ManagedSettings = Partial<Pick<Preferences, keyof typeof CHOICES>>;
export interface CinemaShow {
  videoId: string;
  title: string;
  note: string;
  channel: string;
}
export interface Screening extends CinemaShow {
  from: string;
  to: string;
}
export interface GameConfig {
  quests: Record<string, string | null>;
  cinema: Screening[];
}

export const EMPTY_CONFIG: GameConfig = { quests: {}, cinema: [] };
export const DEVICE_CODE = /^[a-f0-9]{32}$/;

const record = (input: unknown): input is Record<string, unknown> =>
  typeof input === 'object' && input !== null && !Array.isArray(input);

export function validDay(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

export function readSettings(input: unknown): ManagedSettings | null {
  if (!record(input)) return null;
  for (const [key, value] of Object.entries(input)) {
    if (!Object.hasOwn(CHOICES, key)) return null;
    const allowed: readonly unknown[] = CHOICES[key as keyof typeof CHOICES];
    if (!allowed.includes(value)) return null;
  }
  return input as ManagedSettings;
}

function timestamp(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) &&
    validDay(value.slice(0, 10)) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString() === value
  );
}

function shortText(value: unknown, max: number): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= max;
}

export function readGameConfig(input: unknown): GameConfig | null {
  if (!record(input) || !record(input.quests) || !Array.isArray(input.cinema)) return null;
  const assignments = Object.entries(input.quests);
  if (assignments.length > 366 || input.cinema.length > 32) return null;
  const quests: GameConfig['quests'] = {};
  for (const [date, template] of assignments) {
    if (!validDay(date) || (template !== null && !DAYS.some(day => day.day === template)))
      return null;
    quests[date] = template as string | null;
  }
  const cinema: Screening[] = [];
  for (const show of input.cinema) {
    if (!record(show)) return null;
    const { videoId, from, to, title, note, channel } = show;
    if (
      typeof videoId !== 'string' ||
      !/^[\w-]{11}$/.test(videoId) ||
      !timestamp(from) ||
      !timestamp(to) ||
      from >= to ||
      !shortText(title, 100) ||
      !shortText(note, 160) ||
      !shortText(channel, 100)
    )
      return null;
    cinema.push({ videoId, from, to, title, note, channel });
  }
  cinema.sort((a, b) => a.from.localeCompare(b.from));
  if (cinema.some((show, index) => index > 0 && cinema[index - 1]!.to > show.from)) return null;
  return { quests, cinema };
}

export function screeningAt(config: GameConfig, now: Date): Screening | undefined {
  const instant = now.toISOString();
  return config.cinema.find(show => show.from <= instant && instant < show.to);
}
