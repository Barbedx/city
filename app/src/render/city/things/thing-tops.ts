// Sheds, kiosks, woodpiles and other things that hold a person, for climbing onto them.
import { shapeOf, type TopShape, type VisitTops } from '../../../drive/tops';
import { PLACE_STEPS, VERTEX_BYTES, type ThingLibrary, type ThingModel } from './library-types';
import { CELL_M, type ThingStore } from './thing-store';

const TOP_CELL_M = 0.1;
/** Lower things are stepped over, higher ones are masts; m. */
const LOWEST_M = 0.6;
const HIGHEST_M = 6;
/** Half of the longest thing that is no mast, m. */
const REACH_M = 6;
/** The eave of a shed is at its very side. */
const RIM_M = 0.2;
/** Gaps up to this wide are stepped over, cells. */
const GAP_CELLS = 4;
/** Film over hoops and vine leaves carry nobody. */
const WEAK = /^(arbour|greenhouse|cafe_table|summer-tent|phone_mast|water_tower)$/;

const holds = ({ feel, box }: ThingModel): boolean =>
  (feel === 'solid' || feel === 'firm') && box[4] >= LOWEST_M && box[4] <= HIGHEST_M;

export function thingShape({ vertices, indices }: ThingLibrary, model: ThingModel): TopShape {
  const places = new Int16Array(vertices);
  const [first, count] = [model.first[0]!, model.count[0]!];
  const { box } = model;
  const shape = shapeOf(
    count,
    (i, out) => {
      const at = (indices[first + i]! * VERTEX_BYTES) / 2;
      for (let k = 0; k < 3; k++) out[k] = places[at + k]! / PLACE_STEPS;
    },
    [box[0], box[2], box[3], box[5]],
    TOP_CELL_M,
  );
  return bridged(shape);
}

/** Between a table and its bench nobody falls through: such gaps are as high as the lower side. */
function bridged(shape: TopShape): TopShape {
  const { nx, nz, tops } = shape;
  const filled = tops.slice();
  const beside = (ix: number, iz: number, dx: number, dz: number): number => {
    for (let k = 1; k <= GAP_CELLS; k++) {
      const [x, z] = [ix + dx * k, iz + dz * k];
      if (x < 0 || z < 0 || x >= nx || z >= nz) return NaN;
      const top = tops[z * nx + x]!;
      if (!Number.isNaN(top)) return top;
    }
    return NaN;
  };
  for (let i = 0; i < tops.length; i++) {
    if (!Number.isNaN(tops[i]!)) continue;
    const [x, z] = [i % nx, Math.floor(i / nx)];
    const across = Math.min(beside(x, z, 1, 0), beside(x, z, -1, 0));
    filled[i] = Number.isNaN(across) ? Math.min(beside(x, z, 0, 1), beside(x, z, 0, -1)) : across;
  }
  return { ...shape, tops: filled };
}

export function createThingTops(library: ThingLibrary, store: ThingStore): VisitTops {
  const shapes = new Map<number, TopShape | null>();
  const shapeFor = (index: number): TopShape | null => {
    let shape = shapes.get(index);
    if (shape === undefined) {
      const model = library.models[index]!;
      shapes.set(index, (shape = holds(model) ? thingShape(library, model) : null));
    }
    return shape;
  };
  return (x, z, reach, visit) => {
    const margin = reach + REACH_M;
    const cell = (v: number): number => Math.floor(v / CELL_M);
    for (let cx = cell(x - margin); cx <= cell(x + margin); cx++)
      for (let cz = cell(z - margin); cz <= cell(z + margin); cz++)
        for (const slot of store.cells.get(`${cx},${cz}`)?.slots ?? []) {
          const thing = store.thingAt(slot);
          // One that was knocked over lies somewhere else.
          if (!thing || store.model[slot] !== thing.model || store.place[slot * 3] !== thing.x)
            continue;
          if (Math.abs(thing.x - x) > margin || Math.abs(thing.z - z) > margin) continue;
          const shape = shapeFor(thing.model);
          if (shape)
            visit({
              shape,
              x: thing.x,
              y: thing.y,
              z: thing.z,
              yaw: thing.yaw,
              rimM: RIM_M,
              weak: WEAK.test(library.models[thing.model]!.name),
            });
        }
  };
}
