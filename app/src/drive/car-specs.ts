// Real figures of every drivable car, for the realistic driving physics. A value marked `~` in
// its row comment is an estimate; the others come from the named source. Pure data.

export type DriveLayout = 'fwd' | 'rwd' | 'awd';

export interface CarSpec {
  /** Kerb-to-kerb turning circle (outer front wheel), m. */
  circle: number;
  /** Wheelbase and front track, m. */
  wheelbase: number;
  track: number;
  /** Kerb mass, kg. */
  mass: number;
  /** Estimated effective wheel power (kW), calibrated to the sprint at kerb mass. */
  wheelKW: number;
  /** [speed km/h, seconds from standstill to it]. */
  sprint: readonly [number, number];
  /** Top speed, km/h. */
  top: number;
  /** Braking distance from 100 km/h on dry asphalt, m. */
  braking: number;
  /** Sideways grip, g; a little generous so that keys stay manageable. */
  grip: number;
  drive: DriveLayout;
  electric?: boolean;
}

const row = (
  circle: number,
  wheelbase: number,
  track: number,
  mass: number,
  wheelKW: number,
  sprint: CarSpec['sprint'],
  top: number,
  braking: number,
  grip: number,
  drive: DriveLayout,
  electric = false,
): CarSpec => ({
  circle,
  wheelbase,
  track,
  mass,
  wheelKW,
  sprint,
  top,
  braking,
  grip,
  drive,
  electric,
});

// Wheelbase, track and grip are estimates (~) everywhere.
export const CAR_SPECS: Readonly<Record<string, CarSpec>> = {
  // circle, mass, sprint: vazbook.ru manual, auto-abc.eu; top ~, braking from its 80 km/h figure ~
  vaz2101: row(11.2, 2.42, 1.35, 955, 28, [100, 19], 140, 60, 0.85, 'rwd'), // circle ~, mass ~
  vaz2104: row(11.2, 2.42, 1.35, 1055, 32.2, [100, 18], 145, 58, 0.85, 'rwd'),
  vaz2107: row(11.2, 2.42, 1.37, 1060, 34, [100, 17], 150, 57, 0.85, 'rwd'),
  // en.wikipedia / cars-data.com: mass, sprint, top; circle ~ (10…11.4 m listed), braking ~
  samara: row(10.4, 2.46, 1.4, 900, 32.5, [100, 15], 148, 50, 0.9, 'fwd'),
  // auto.ru: sprint, top; circle ~, mass ~, braking ~
  tavria: row(10, 2.32, 1.31, 730, 24.5, [100, 16.5], 140, 50, 0.85, 'fwd'),
  // all ~
  nexia: row(9.8, 2.52, 1.4, 1025, 43.2, [100, 12.5], 175, 45, 0.9, 'fwd'),
  // circle: earlier check (about 10.4 m); the rest ~
  octavia: row(10.4, 2.58, 1.54, 1300, 63.9, [100, 10.5], 200, 39, 1, 'fwd'),
  'octavia-combi': row(10.4, 2.68, 1.54, 1370, 67.2, [100, 10.5], 200, 39, 1, 'fwd'),
  // circle: workshop-manuals.com; top: thecarspec.com; mass, sprint, braking ~
  'passat-b3': row(10.7, 2.62, 1.48, 1200, 52.3, [100, 12], 173, 45, 0.9, 'fwd'),
  // The game's own convertible: a compact 1.6 with the weight of its roof, all ~.
  cabriolet: row(10.7, 2.52, 1.54, 1480, 78, [100, 9.7], 200, 39, 1, 'fwd'),
  // Gameplay estimates for the petrol Corolla 1.6 and the Duster 1.6 4×2.
  'police-duster': row(10.7, 2.67, 1.55, 1255, 55, [100, 11.9], 172, 42, 0.9, 'fwd'),
  'police-corolla': row(10.8, 2.7, 1.51, 1280, 66, [100, 10], 195, 39, 0.95, 'fwd'),
  // circle, mass, sprint: cars.com, edmunds.com; top, braking ~
  jetta: row(11.1, 2.65, 1.54, 1333, 78.6, [100, 8.6], 200, 38, 1, 'fwd'),
  // circle: carwow.co.uk; mass, sprint, top: driveduel; braking ~
  inster: row(10.6, 2.58, 1.6, 1380, 64.3, [100, 10.6], 150, 39, 0.95, 'fwd', true),
  // braking: auto-motor-und-sport.de; circle 9.3…11.2 m listed; mass, sprint, top: topgear, evo
  enyaq: row(10.8, 2.77, 1.58, 2100, 118.1, [100, 8.5], 160, 37.5, 1, 'rwd', true),
  // circle: earlier check (about 9.8 m); the rest ~
  jimny: row(9.8, 2.25, 1.4, 1110, 48.3, [100, 12], 145, 45, 0.85, 'rwd'),
  // mass: driveduel; circle (about 7 m), top ~, sprint to 50 ~, braking ~
  microlino: row(7, 1.57, 1.3, 600, 20, [50, 5], 90, 45, 0.85, 'rwd', true),
  // circle: evspecifications.com; mass, sprint, top, braking ~
  smart: row(6.95, 1.87, 1.47, 1085, 46.8, [100, 11.6], 130, 40, 0.95, 'rwd', true),
  // all ~
  gazelle: row(11, 2.9, 1.7, 2100, 46.5, [100, 26], 130, 58, 0.75, 'rwd'),
  // mass: en.avtotachki.com (5500 kg); the rest ~
  bogdan: row(16, 3.86, 1.9, 5500, 72.5, [60, 20], 90, 70, 0.6, 'rwd'),
  // Route bus wheel power is tuned to the existing 0–60 km/h sprint estimates.
  'route-bus-sprinter': row(15.3, 4.325, 1.67, 3600, 91, [100, 22], 135, 53, 0.8, 'rwd'),
  'route-bus-ruta': row(13.6, 3.75, 1.8, 3900, 63, [60, 16], 100, 60, 0.7, 'rwd'),
  'route-bus-gazelle': row(11, 2.9, 1.7, 2600, 53.5, [100, 28], 120, 58, 0.75, 'rwd'),
  'route-bus-bogdan': row(16, 3.86, 1.9, 5500, 72.5, [60, 20], 90, 70, 0.6, 'rwd'),
  'route-bus-city': row(19, 5.2, 2.04, 11000, 123.9, [60, 24], 85, 72, 0.72, 'rwd'),
  'route-bus-intercity': row(21, 5.7, 2.06, 12600, 141.8, [60, 24], 105, 70, 0.74, 'rwd'),
  // circle: Tesla owner's manual; mass: kbb.com; sprint, top: kbb.com; braking ~
  cybertruck: row(13.3, 3.64, 1.72, 3000, 322.4, [100, 4.3], 180, 42, 0.9, 'awd', true),
};

/** The sculpted cars without a licensed model, by body kind: all ~. */
export const KIND_SPECS: Readonly<Record<'sedan' | 'hatchback' | 'van', CarSpec>> = {
  sedan: row(10.6, 2.6, 1.5, 1300, 61.2, [100, 11], 190, 40, 0.95, 'fwd'),
  hatchback: row(10.2, 2.5, 1.45, 1100, 48, [100, 12], 180, 40, 0.95, 'fwd'),
  van: row(11.5, 3, 1.7, 2100, 53.3, [100, 22], 140, 55, 0.75, 'rwd'),
};
