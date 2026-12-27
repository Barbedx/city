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
  style: 'classic' | 'utility' | 'saloon' | 'electric';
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
 gazelle: cab(.398,1.568,-.862,1.235,-1.453,.753,.142,'utility'),
 jetta: cab(.354,1.195,-.078,.960,-.689,.656,.835),
 inster: cab(.345,1.289,-.112,1.042,-.729,.658,.796,'electric'),
 enyaq: cab(.402,1.325,-.139,1.070,-.761,.775,.881,'electric'),
 jimny: cab(.333,1.393,.136,1.059,-.464,.630,.952,'utility'),
 microlino: cab(.286,1.195,-.092,.895,-.708,.538,null,'electric'),
 smart: cab(.343,1.214,.135,.946,-.469,.654,null),
 'octavia-combi': cab(.392,1.170,-.042,.931,-.661,.734,.893),
 'passat-b3': cab(.366,1.149,-.051,.912,-.666,.690,.821,'classic'),
 'police-duster': cab(.355,1.383,.038,1.076,-.561,.659,.921,'utility'),
 'police-corolla': cab(.346,1.166,-.044,.918,-.658,.631,.814),
 'hero/sedan': cab(.362,1.075,.035,.869,-.567,.672,.793),
 'hero/cybertruck': cab(.445,1.500,-.376,1.245,-1.004,.848,.335,'electric'),
};
export const SEATED_EYE_M = 0.653;
export const REAR_DROP_M = 0.058;
