// An age on the fictional character's local ID card. No dates of birth or account data.
import { PLAYER_BODIES, type PlayerBody } from './player-wardrobe';

export const ADULT_YEARS = 18;
export const MAX_YEARS = 75;
const DEFAULT_YEARS = 28;
const YOUNG_YEARS = { boy: 9, girl: 9, youth: 16, girl13: 13 } as const;

export function characterAge({ body, age }: { body: PlayerBody; age?: unknown }): number {
  if (body !== 'man' && body !== 'woman') return YOUNG_YEARS[body];
  return typeof age === 'number' && Number.isInteger(age) && age >= ADULT_YEARS && age <= MAX_YEARS
    ? age
    : DEFAULT_YEARS;
}

export function savedAge(body: PlayerBody, age: unknown) {
  return PLAYER_BODIES[body].adult && age !== undefined ? { age: characterAge({ body, age }) } : {};
}
