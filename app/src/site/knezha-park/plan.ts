// The crossing of the Okhtyrka west of Nezalezhnosti. OSM 656064663, looking south.
// The banks in the city tile stand up to 1.6 m ABOVE the bare drive terrain.
import type { DriveSurface } from '../../drive/drive';
import type { Point } from '../../render/bridge-railing-geometry';

export const HALF_WIDTH_M = 1.5;
export const BAYS = 10;
export const BAY_M = 2;
export const END_M = (BAYS * BAY_M) / 2;
const UX = -0.31468,
  UZ = Math.sqrt(1 - UX * UX);
const CENTRE_X = 422.8,
  CENTRE_Z = 393.25;
const CROWN_Y = 25.38;
const FALL_M = 0.44;

/** Station from the centre, lateral towards the cinema, height above the deck. */
export function at(s: number, v: number, h = 0): Point {
  return [
    CENTRE_X + UX * s - UZ * v,
    CROWN_Y - FALL_M * (s / END_M) ** 2 + h,
    CENTRE_Z + UZ * s + UX * v,
  ];
}

export function offset([x, y, z]: Point, v: number): Point {
  return [x - UZ * v, y, z + UX * v];
}

// Keep the profile and both shoulders on the same cross sections. The two approaches
// bend onto 656064662 and 656064660 where the old paths emerge from under the bank.
const SPAN = Array.from({ length: BAYS + 1 }, (_, i) => at(i * BAY_M - END_M, 0));
const NORTH: Point[] = [
  [434, 24.02, 362],
  [430, 24.63, 373],
  [428, 24.89, 378],
];
export const FIRST = NORTH.length;
export const CROSSING: Point[] = [
  ...NORTH,
  ...SPAN,
  [417.4, 24.92, 408],
  [412.9, 24.18, 418.8],
  [409.2, 23.89, 427.6],
  [407.6, 24.07, 431.3],
];

/** The same drive rows as the town's wooden footbridges. Don't mutate the cached map. */
export function withFootbridge(surface: DriveSurface): DriveSurface {
  const row = (s: number, v: number, ds: number, dv: number) => {
    const corners = [
      [s - ds, v - dv],
      [s + ds, v - dv],
      [s + ds, v + dv],
      [s - ds, v + dv],
    ] as const;
    return [
      ...corners.flatMap(([u, w]) => {
        const [x, , z] = at(u, w);
        return [x, z];
      }),
      CROWN_Y - 1,
      CROWN_Y + 1.2,
    ];
  };
  const profile = [HALF_WIDTH_M, ...CROSSING.flatMap(([x, y, z]) => [x, z, y])];
  // 31_footbridges.py: outer collision strips and transverse car stops at each landing.
  const sides = [-1, 1];
  return {
    ...surface,
    bridges: [...(surface.bridges ?? []), profile],
    buildings: [
      ...surface.buildings,
      ...sides.map(side => row(0, side * (HALF_WIDTH_M + 0.25), END_M, 0.275)),
    ],
    carStops: [
      ...(surface.carStops ?? []),
      ...sides.map(side => row(side * (END_M + 0.9), 0, 0.3, 3.5)),
    ],
  };
}
