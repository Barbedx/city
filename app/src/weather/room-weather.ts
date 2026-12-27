import { roomWord } from '../net/room-time';
import { WEATHERS, type Weather, type WeatherChoice } from './state';

export const WET: Readonly<Record<Weather, number>> = { clear: 0, rain: 1, fog: 0.15 };
export const WETTING_PER_S = 0.15;
export const DRYING_PER_S = 0.03;

// Each 7-minute pair has one boundary jittered by ±90s. No replay from room creation, even
// for old rooms. Alternating non-clear and clear means neighbouring spells cannot coincide.
export function roomWeather(seed: number, seconds: number, choice: WeatherChoice, winter: boolean) {
  if (choice !== 'random') return { kind: choice, wet: winter ? 0 : WET[choice] };
  const pair = Math.floor(seconds / 420);
  const boundary = 420 * pair + 120 + (roomWord(seed, 1, pair) % 181);
  const second = seconds >= boundary;
  const index = pair * 2 + Number(second);
  const start = second ? boundary : 420 * pair;
  const kindAt = (i: number): Weather =>
    i % 2 ? 'clear' : WEATHERS[1 + (roomWord(seed, 2, i) % 2)]!;
  const kind = kindAt(index);
  // Even the shortest spell lasts longer than a full drying cycle.
  const before = WET[kindAt(Math.max(0, index - 1))];
  const target = WET[kind];
  const rate = target > before ? WETTING_PER_S : DRYING_PER_S;
  const amount = rate * (seconds - start);
  return { kind, wet: winter ? 0 : before + Math.max(-amount, Math.min(target - before, amount)) };
}
