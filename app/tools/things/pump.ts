// The one street pump that a source names: OpenStreetMap node 5238445621, «Колонка питної води».
// All others follow from the rules in streets.ts. Placed last, so that nothing else moves for it.
import { SOFT, yawTowards, type Site } from './site';

/** Where the node is: on the very edge of the carriageway of the map. */
export const NODE = [1170, 1043] as const;
/** The grass behind the trodden verge there, and the way to the street, where the spout looks. */
const AT = [1174, 1043] as const;

/** The same air as around the things along the other streets, m. */
const GAP_M = 0.12;

export function furnishPump(site: Site): void {
  if (!site.put('water_pump', AT[0], AT[1], yawTowards(-1, 0), SOFT, GAP_M))
    throw new Error('The pump of the map does not fit beside the street');
}
