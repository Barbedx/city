import { BUS_KINDS } from '../../bus/seats';
// Scheduled buses and parked coaches normally draw outside the page renderer.
// Reuse their road bodies in the small rear camera, with closed dark glazing in
// place of the moving doors, passengers and seats.
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { routeBusModel, SHAPES, DOOR_WIDTH_M } from '../../bus/seats';
import type { BusKind } from '../../bus/types';
import { doorOf } from '../../traffic/car-doors';
import { CAR_FLOATS, LOOK_OFFSET, packLamps, packPaint } from '../../traffic/car-instances';
import { partClassByte, type PartClass } from '../../traffic/car-parts';
import { roadBody } from '../bus-distance';
import { vanDoor } from '../minibus-doors';
import { vanShell } from '../minibus';
import { wheelRadius } from '../bus-panels';
import { busBoxes, type Box, type Colour } from '../bus-parts';
import { DARK, LIVERY } from '../bus-shell';
import { HEAD_M, SILL_M, NOSE_SILL_M, REAR_SILL_M, WALL_M, rake } from '../bus-windows';
import { packCar } from './car-pack';
import type { CarStock } from './car-stock';
import type { Visit } from './car-view';

const WINDOW: Colour = [0.178, 0.245, 0.292];
const HEADLIGHT: Colour = [0.9, 0.92, 0.951];
const BRAKE: Colour = [0.81, 0.029, 0.021];

export function rearBusModel(kind: BusKind) {
  const shape = SHAPES[kind],
    id = routeBusModel(kind);
  const { width, length, floor: f, doors } = shape;
  const driver = doorOf(id)!;
  const van = shape.van ? vanShell(kind, true) : null;
  const data = van?.body ?? roadBody(kind, driver, false);
  const parts: [number, PartClass][] = [[0, 'gloss']];
  function add(boxes: Box[], part: PartClass) {
    parts.push([data.colors!.length, part]);
    data.merge(rake(busBoxes(boxes), shape), true);
  }
  if (van) {
    for (const sliding of [false, true]) {
      const { panels, glass, x, z } = vanDoor(kind, driver, sliding);
      for (const box of [...panels, ...glass]) {
        box[4] += x;
        box[6] += z;
      }
      data.merge(busBoxes(panels), true);
      van.glass.merge(busBoxes(glass), true);
    }
    parts.push([data.colors!.length, 'glass']);
    data.merge(van.glass, true);
  } else {
    const side = (width - WALL_M) / 2;
    const span = driver.end - driver.hinge;
    const fill: Box[] = [
      [LIVERY[kind].body, WALL_M, SILL_M, span, -side, f + SILL_M / 2, driver.hinge + span / 2],
    ];
    for (const z of doors) fill.push([DARK, WALL_M, HEAD_M, DOOR_WIDTH_M, side, f + HEAD_M / 2, z]);
    add(fill, 'trim');
    const glass: Box[] = [];
    for (const sign of [-1, 1]) {
      const rear = sign > 0,
        end = (sign * length) / 2;
      const sill = rear ? REAR_SILL_M : NOSE_SILL_M;
      glass.push(
        [
          WINDOW,
          WALL_M - 0.007,
          HEAD_M - SILL_M,
          length - 2 * WALL_M,
          sign * side,
          f + (SILL_M + HEAD_M) / 2,
          0,
        ],
        [
          WINDOW,
          width - 0.13,
          HEAD_M - sill,
          0.037,
          0,
          f + (sill + HEAD_M) / 2,
          end - (sign * WALL_M) / 2,
        ],
      );
      const lamps: Box[] = [];
      for (const s of [-1, 1])
        lamps.push([
          rear ? BRAKE : HEADLIGHT,
          0.295,
          0.136,
          0.026,
          s * 0.909,
          f + (rear ? 0.167 : 0.218),
          end + sign * 0.081,
        ]);
      add(lamps, rear ? 'rearLamp' : 'frontLamp');
    }
    add(glass, 'glass');
  }
  const colours = Uint8Array.from(data.colors!, value => Math.round(value * 255));
  for (const [i, [start, part]] of parts.entries()) {
    const end = parts[i + 1]?.[0] ?? colours.length;
    const code = partClassByte(part);
    for (let n = start + 3; n < end; n += 4) colours[n] = code;
  }
  return packCar(
    [
      {
        positions: Float32Array.from(data.positions!),
        normals: Float32Array.from(data.normals!),
        indices: Uint32Array.from(data.indices!),
        colours,
        wheels: null,
        uvs: null,
      },
    ],
    { id, size: shape, wheelRadius: () => wheelRadius(shape) },
  );
}

type Bus = (mesh: Mesh, kind: BusKind, running: boolean) => void;
export type RearBuses = (visit: Bus) => void;

export function createRearBuses(stock: CarStock, buses: RearBuses) {
  const data = new Float32Array(CAR_FLOATS);
  const sizes = new Map(BUS_KINDS.map(kind => [kind, { kind: 'van' as const, ...SHAPES[kind] }]));
  data[LOOK_OFFSET] = packPaint([1, 1, 1]);
  let visit: Visit;
  const draw: Bus = (mesh, kind, running) => {
    const model = stock.find(routeBusModel(kind));
    if (!model || !mesh.isEnabled()) return;
    data.set(mesh.computeWorldMatrix().m);
    data[LOOK_OFFSET + 3] = packLamps(running, 0, 0);
    visit(model, sizes.get(kind)!, data, 0, null);
  };
  return (next: Visit) => {
    visit = next;
    buses(draw);
  };
}
