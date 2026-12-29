// Seat and dashboard hard points in the same frame as the wheel centres, in metres.
// The apparent width in the catalog includes mirrors, and the tallest point may be
// a roof rack or beacon. Neither is a safe way to place a head behind the glass.
export interface CarCabin {
  /** Lateral distance of each front seat from the tunnel. */
  x: number;
  /** Front eye point and longitudinal position. */
  eye: number;
  z: number;
  /** Top, back edge and reach of the dashboard. */
  top: number;
  edge: number;
  half: number;
  /** Longitudinal position of a second row, or null on two seat cars. */
  rear: number | null;
  style: 'classic' | 'utility' | 'saloon' | 'electric' | 'leather';
}
function cab(
  x: number,
  eye: number,
  z: number,
  top: number,
  edge: number,
  half: number,
  rear: number | null,
  style: CarCabin['style'] = 'saloon',
): CarCabin {
  return { x, eye, z, top, edge, half, rear, style };
}

// prettier-ignore
export const CAR_CABINS:Readonly<Record<string,CarCabin>>={
 vaz2107: cab(.353,1.187,-.084,.965,-.684,.686,.752,'classic'),
 vaz2101: cab(.313,1.072,-.113,.864,-.708,.598,.723,'classic'),
 vaz2104: cab(.366,1.274,-.104,1.038,-.712,.717,.811,'classic'),
 samara: cab(.306,1.038,.052,.832,-.530,.580,.855,'classic'),
 tavria: cab(.315,1.088,.068,.883,-.518,.582,.803,'classic'),
 nexia: cab(.371,1.108,-.052,.904,-.695,.732,.805),
 octavia: cab(.362,1.136,-.096,.918,-.745,.695,.817),
 bogdan: cab(.540,1.912,-2.681,1.400,-3.285,1.004,-1.384,'utility'),
 gazelle: cab(.365,1.568,-.799,1.21,-1.407,.677,.142,'utility'),
 jetta: cab(.354,1.195,-.078,.960,-.689,.656,.835),
 inster: cab(.345,1.289,-.112,1.042,-.729,.658,.796,'electric'),
 enyaq: cab(.402,1.325,-.139,1.070,-.761,.775,.881,'electric'),
 jimny: cab(.333,1.393,.136,1.059,-.464,.630,.952,'utility'),
 microlino: cab(.286,1.195,-.092,.895,-.708,.538,null,'electric'),
 smart: cab(.343,1.214,.135,.946,-.469,.654,null),
 'octavia-combi': cab(.392,1.170,-.042,.931,-.661,.734,.893),
 'passat-b3': cab(.366,1.149,-.051,.912,-.666,.690,.821,'classic'),
 cabriolet: cab(.355,1.180,.100,.945,-.510,.660,.880,'leather'),
 'police-duster': cab(.355,1.383,.038,1.076,-.561,.659,.921,'utility'),
 'police-corolla': cab(.346,1.166,-.044,.918,-.658,.631,.814),
 'hero/sedan': cab(.362,1.075,.035,.869,-.567,.672,.793),
 'hero/cybertruck': cab(.445,1.500,-.376,1.245,-1.004,.848,.335,'electric'),
};
export const SEATED_EYE_M = 0.653;
export const DRIVER_HIP_M = 0.591;
export const DRIVER_FORWARD_M = 0.019;
export const REAR_DROP_M = 0.058;

/** Vehicle coordinates. The upper half of the rim tilts towards the windscreen. */
export const COLUMN_TILT_RAD = 0.36;
export const RIM_M = 0.175;
export const WHEEL_BELOW_EYE_M = 0.286;
export const WHEEL_FORWARD_M = 0.389;
export const WHEEL_TURN_LIMIT = 0.56;
export const STEER_RATIO = 1.48;

/** Keep the carpet and seat bases above the sill and inboard of the wheel arches. */
export function carpetHeight(c: CarCabin): number {
  return Math.max(0.272, c.eye - SEATED_EYE_M - 0.217);
}

/** Both the seated figure and the entry scene dress the driver from the same model. */
export const policeDriver = (model?: string): boolean => model?.startsWith('police-') ?? false;

/** Disjoint from pedestrian, patrol and scheduled bus identities. */
export const trafficDriverId = (index: number): number => 1_000_000 + index;

export const bodyDriverId = (meshId: number): number => 2_000_000 + meshId;

/** Clients of the player: the number says which body it is (pedestrian-guests.ts). */
export const RIDER_ID = 3_000_000;

const besideSeats = new Map<CarCabin, CarCabin>();
/** The front seat on the other side, `x` negative; the same object for the same car. */
export function besideSeat(seat: CarCabin): CarCabin {
  let beside = besideSeats.get(seat);
  if (!beside) besideSeats.set(seat, (beside = { ...seat, x: -seat.x }));
  return beside;
}

export const carDriverSeat = (c: CarCabin) => ({
  x: -c.x,
  y: c.eye - DRIVER_HIP_M,
  z: c.z - DRIVER_FORWARD_M,
});

/** Seat rails travel up and towards the pedals together for a shorter driver. */
export const RAIL_RISE = 0.65;
export const RAIL_REACH = 0.7;
export const seatTravel = (hipM: number): number => Math.max(0, 0.82 - hipM);
export function fitDriverSeat(seat: { y: number; z: number }, travel: number) {
  seat.y += travel * RAIL_RISE;
  seat.z -= travel * RAIL_REACH;
}
