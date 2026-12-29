// The bus network as data: written by tools/bus/routes.ts into routes.json, read by the game.

export type RouteKind = 'city' | 'intercity';
export type BusKind = RouteKind | 'gazelle' | 'ruta' | 'bogdan' | 'sprinter';
/** A village, a district centre (Okhtyrka) or a regional centre. */
export type SettlementKind = 'village' | 'district' | 'regional';

export interface BusStop {
  id: string;
  name: string;
  settlement: string;
  settlementKind: SettlementKind;
  /** Where the sign stands, beside the road. */
  x: number;
  z: number;
  /** Heading of the outbound buses that stop here (yaw 0 looks to -z). */
  yaw: number;
  /** The map has no shelter here: the game puts one up. */
  shelter: boolean;
}

export interface RouteStop {
  stop: string;
  /** Distance along the loop to where the bus stands, m. */
  s: number;
  terminal: boolean;
  /** Name of the terminal the bus goes to from here. */
  towards: string;
}

export interface RouteSignal {
  /** Loop distance when the nose reaches the line, unwrapped after the first stop, m. */
  s: number;
  offsetS: number;
  axis: number;
}

export interface RailStop {
  id: string;
  /** Loop distance when the nose reaches the barrier, m. */
  s: number;
}

export interface BusRoute {
  id: string;
  number: string;
  kind: RouteKind;
  name: string;
  /** Price of a ticket, ₴. */
  fare: number;
  /** A closed loop in the lane driven: [x, z, speed limit m/s]. */
  points: [number, number, number][];
  /** In driving order, starting at the line’s bay at the station. */
  stops: RouteStop[];
  signals: RouteSignal[];
  rail?: RailStop[];
  /** A three-point turn after a terminal stop, in loop metres. */
  reverse?: { from: number; to: number };
}

export interface BusNetwork {
  stops: BusStop[];
  routes: BusRoute[];
}
