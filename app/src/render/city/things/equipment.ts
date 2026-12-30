// The envelopes of the SimReady models, metres. Keep these independent of the meshes: both the
// street planner and the collision of the running town use them. The floor jack can be knocked over.
import type { TileSource } from '../page-source';
import type { LibraryJson } from './library-types';

function machine(
  width: number,
  height: number,
  depth: number,
  triangles: number[],
  feel: 'solid' | 'light' = 'solid',
): LibraryJson['things'][string] {
  return {
    box: [
      [-width / 2, 0, -depth / 2],
      [width / 2, height, depth / 2],
    ],
    feel,
    triangles,
  };
}

/** Paints of the canvas of a tent; the first one is the paint of the model. */
const CANVASES = ['1f7d63', '2b5f94', '9c3b32', 'c9912f'];

/** Our own café in the street: tools/things/cafe/build.ts. Its feet reach into the ground. */
const CAFE = {
  'summer-tent': {
    box: [
      [-2.51, -0.25, -2.51],
      [2.51, 4.5, 2.51],
    ],
    feel: 'firm',
    triangles: [1616, 88],
    paint: `plaster_smooth__${CANVASES[0]}`,
    paints: CANVASES,
  },
  'brick-fence': {
    box: [
      [-1.2, -0.25, -0.23],
      [1.2, 1, 0.23],
    ],
    feel: 'solid',
    triangles: [588, 130],
  },
  'brick-post': {
    box: [
      [-0.23, -0.25, -0.23],
      [0.23, 1, 0.23],
    ],
    feel: 'solid',
    triangles: [192, 30],
  },
  'brick-cafe': {
    box: [
      [-4.02, -0.6, -4.01],
      [4.02, 5.18, 3.13],
    ],
    feel: 'solid',
    solid: [-3.65, -2.95, 3.65, 2.65],
    triangles: [1006, 89],
  },
  'concrete-pole': {
    box: [
      [-0.18, -0.3, -0.32],
      [0.18, 7.98, 0.32],
    ],
    feel: 'firm',
    triangles: [88, 26],
  },
  'kvass-trailer': {
    box: [
      [-1.98, -0.16, -0.8],
      [1.87, 1.81, 0.8],
    ],
    feel: 'solid',
    solid: [-1.46, -0.78, 1.85, 0.78],
    triangles: [2392, 192],
  },
} satisfies LibraryJson['things'];

export const EQUIPMENT = {
  'tire-changer': machine(1.44, 1.78, 1.4, [3198, 84]),
  'floor-jack': machine(0.6, 1.12, 0.32, [1394, 48], 'light'),
  compressor: machine(1.7, 1.18, 0.56, [2297, 72]),
  'tool-cart': machine(0.96, 1.73, 0.92, [3500, 48]),
  generator: machine(0.7, 0.56, 0.54, [2599, 96]),
  cargo: machine(0.9, 0.5, 0.91, [960, 36]),
  pallet: machine(1.21, 0.21, 0.81, [390, 48], 'light'),
  'pallet-jack': machine(0.66, 1.27, 1.64, [1576, 72], 'light'),
  crate: machine(0.61, 0.26, 0.41, [1600, 24], 'light'),
  ibc: machine(1.05, 1.21, 1.26, [2094, 84]),
  fridge: machine(0.48, 0.87, 0.48, [1042, 60]),
  ...CAFE,
};

/** Both levels of every model, from public/assets/things. */
export const EQUIPMENT_FILES = Object.keys(EQUIPMENT).flatMap(name =>
  ['', '_far'].map(level => `${name in CAFE ? 'cafe' : 'simready'}/${name}${level}.glb`),
);

/** Append both levels before packing: the look indices in each GLB start at zero. */
export function addEquipment(source: TileSource, json: LibraryJson, machines: TileSource[]): void {
  if (!machines.length) return;
  Object.assign(json.things, EQUIPMENT);
  for (const machine of machines) {
    for (const part of machine.parts)
      source.parts.push({ ...part, look: part.look + source.looks.length });
    source.looks.push(...machine.looks);
  }
}
