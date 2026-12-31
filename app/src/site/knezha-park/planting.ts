import type { PlantRow } from '../../render/forest/plants';
import { OLD_HEIGHT_M, OLD_SPECIES, SPECIES_NUMBER } from '../../render/forest/species';

// The existing poplars frame the cinema. Leave the view between them open.
const BANK = [
  ['thuja', 411, 24, 429, 4],
  ['thuja', 404, 24.3, 435, 3.5],
  ['blue_spruce', 396, 24.7, 437, 7],
  ['willow', 390, 24.8, 406, 5.7],
  ['alder', 368, 24.8, 406, 12],
  ['birch', 315, 24.7, 408, 13],
  ['thuja', 358, 24.8, 409, 2.8],
  ['thuja', 355, 24.8, 409, 2.3],
  ['thuja', 350, 24.8, 408, 3],
  ['thuja', 331, 24.8, 408, 2.7],
  ['thuja', 326, 24.8, 408, 2.5],
  ['willow_bush', 379, 24.7, 402, 1.3],
  ['willow_bush', 366, 24.7, 402, 1.6],
] as const;
export function parkPlanting(): PlantRow[] {
  return BANK.map(([name, x, y, z, height]) => ({
    x,
    y,
    z,
    height,
    species: SPECIES_NUMBER[name],
    look: 1,
  }));
}

/** The classic tree library has six species, with heights expressed as scales. */
export function classicParkTrees() {
  const classic = {
    thuja: 'spruce',
    blue_spruce: 'spruce',
    willow: 'willow',
    willow_bush: 'willow',
    alder: 'oak',
    birch: 'birch',
  } as const;
  return BANK.map(([name, x, y, z, h], i) => {
    const species = OLD_SPECIES.indexOf(classic[name]);
    return [x, y, z, h / OLD_HEIGHT_M[species]!, species, i * 2.4] as const;
  });
}
