// What each car model can do, as shares of the plain car of vehicle-dynamics.ts. Pure.
import { CAR_SPECS } from './car-specs';

export interface Handling {
  /** Top speed with and without Shift. */
  top: number;
  accel: number;
  /** Turn rate at full lock. */
  turn: number;
}

export const PLAIN_HANDLING: Handling = { top: 1, accel: 1, turn: 1 };

const row = (top: number, accel: number, turn: number): Handling => ({
  top,
  accel,
  turn,
});

const MODELS: Readonly<Record<string, Handling>> = {
  bogdan: row(0.68, 0.52, 0.66),
  'route-bus-gazelle': row(0.9, 0.72, 0.9),
  'route-bus-ruta': row(0.78, 0.63, 0.75),
  'route-bus-bogdan': row(0.68, 0.52, 0.66),
  'route-bus-sprinter': row(0.96, 0.76, 0.74),
  'route-bus-city': row(0.68, 0.46, 0.58),
  'route-bus-intercity': row(0.82, 0.5, 0.55),
  microlino: row(0.55, 0.55, 1.35),
  smart: row(0.8, 0.8, 1.28),
  inster: row(0.9, 0.92, 1.12),
  jimny: row(0.82, 0.75, 0.95),
  enyaq: row(1.04, 1.15, 0.9),
  'octavia-combi': row(1.02, 1, 0.97),
  'passat-b3': row(0.95, 0.82, 0.98),
  cabriolet: row(1.03, 1, 1.04),
};

export const handlingOf = (model: string | undefined): Handling =>
  (model ? MODELS[model] : undefined) ?? PLAIN_HANDLING;

const ELECTRIC = new Set(
  Object.entries(CAR_SPECS)
    .filter(([, spec]) => spec.electric)
    .map(([id]) => id),
);
export const isElectric = (model: string | undefined): boolean =>
  model !== undefined && ELECTRIC.has(model.replace(/^hero\//, ''));
