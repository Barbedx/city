// Permanent roadside plantings. Positions are clear of the carriageway, other trees and quest props.
import type { PlantRow } from '../render/forest/plants';
import { SPECIES_NUMBER } from '../render/forest/species';

const ROWS = [
  ['larch', 819.8, 254.5, 13],
  ['larch', 923.5, 612.8, 16],
  ['larch', 679.7, -1445.4, 14],
  ['pine', 493.8, 44.6, 15],
  ['pine', 796.5, 509.9, 13],
  // Beside the summer café in Armiiska street.
  ['blue_spruce', 290.6, 900.6, 15],
  ['blue_spruce', 297.4, 897.2, 11],
] as const;

export function townConifers(groundAt: (x: number, z: number) => number): PlantRow[] {
  return ROWS.map(([name, x, z, height]) => ({
    x,
    z,
    height,
    y: groundAt(x, z),
    species: SPECIES_NUMBER[name],
    look: 1,
  }));
}
