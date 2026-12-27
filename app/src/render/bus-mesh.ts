// The city bus and the intercity one, seen from outside and from inside: walls with real window
// openings, seats, handrails, doors that open and wheels that turn. Forward is -z, y = 0 the road.
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { busAxles, halfTrack } from '../bus/ground';
import { DOOR_WIDTH_M, placesOf, routeBusModel, SHAPES, type BusShape } from '../bus/seats';
import type { BusKind } from '../bus/types';
import { groundShades } from './light/page-light-state';
import { boardMesh } from './bus-board';
import { doorOf, type CarDoor } from '../traffic/car-doors';
import { boxMesh, wheelMesh, type Box, type Colour } from './bus-parts';
import { busPanels, WHEEL_M } from './bus-panels';

const WINDOW: Colour = [0.106, 0.18, 0.205];
const WALL_M = 0.07;
const SILL_M = 0.85;
const HEAD_M = 2.05;

interface Livery {
  body: Colour;
  band: Colour;
  roof: Colour;
  seat: Colour;
  grille: boolean;
}
/** Yellow and blue of the town's buses; white with a red band between towns. */
const LIVERY: Record<BusKind, Livery> = {
  city: {
    body: [0.895, 0.706, 0.086],
    band: [0.067, 0.34, 0.656],
    roof: [0.92, 0.93, 0.94],
    seat: [0.06, 0.16, 0.269],
    grille: false,
  },
  intercity: {
    body: [0.93, 0.94, 0.95],
    band: [0.72, 0.08, 0.1],
    roof: [0.82, 0.84, 0.86],
    seat: [0.45, 0.1, 0.14],
    grille: true,
  },
};
const DARK: Colour = [0.09, 0.1, 0.12];
const FLOOR: Colour = [0.28, 0.27, 0.26];
const RAIL: Colour = [0.95, 0.78, 0.1];

export interface BusModel {
  readonly root: Mesh;
  /** `doors` 0 shut … 1 open; `metres` rolled so far. */
  set(doors: number, metres: number, twist?: number, steer?: number): void;
  setShown(on: boolean): void;
  setDriverDoor(angle: number): void;
  dispose(): void;
}

/** The stretches of the right wall between the doors, as [from, to] in z. */
function between(shape: BusShape): [number, number][] {
  const list: [number, number][] = [];
  let from = -shape.length / 2;
  for (const door of shape.doors) {
    list.push([from, door - DOOR_WIDTH_M / 2]);
    from = door + DOOR_WIDTH_M / 2;
  }
  list.push([from, shape.length / 2]);
  return list.filter(([a, b]) => b - a > 0.05);
}

/** One side wall from `from` to `to`: below the windows, above them and the pillars between. */
function wall(x: number, from: number, to: number, f: number, h: number, paint: Livery): Box[] {
  const length = to - from;
  const z = (from + to) / 2;
  const boxes: Box[] = [
    [DARK, WALL_M + 0.026, 0.058, length, x, f + SILL_M, z],
    [DARK, WALL_M + 0.02, 0.053, length, x, f + HEAD_M, z],
    [DARK, WALL_M, 0.022, length, x, f + HEAD_M - 0.24, z],
    [paint.body, WALL_M, h - f - HEAD_M, length, x, (h + f + HEAD_M) / 2, z],
  ];
  const pillars = Math.max(1, Math.round(length / 1.5));
  for (let i = 0; i <= pillars; i++) {
    const at = from + 0.05 + ((length - 0.1) * i) / pillars;
    boxes.push([DARK, WALL_M + 0.01, HEAD_M - SILL_M, 0.076, x, f + (SILL_M + HEAD_M) / 2, at]);
  }
  return boxes;
}

function shell(shape: BusShape, paint: Livery, driver: CarDoor): { solid: Box[]; glass: Box[] } {
  const { length, width, height: h, floor: f } = shape;
  const side = width / 2 - WALL_M / 2;
  const end = length / 2 - WALL_M / 2;
  const solid: Box[] = [
    [FLOOR, width - 0.39, 0.12, length - 0.1, 0, f - 0.06, 0],
    [DARK, width - 0.48, 0.175, length - 0.4, 0, f - 0.164, 0],
    [paint.roof, width, 0.1, length, 0, h, 0],
    [paint.roof, width * 0.6, 0.16, length * 0.5, 0, h + 0.12, 0.6],
    ...wall(-side, -length / 2, driver.hinge, f, h, paint),
    ...wall(-side, driver.end, length / 2, f, h, paint),
    [
      paint.body,
      WALL_M,
      h - f - HEAD_M,
      driver.end - driver.hinge,
      -side,
      (h + f + HEAD_M) / 2,
      (driver.hinge + driver.end) / 2,
    ],
  ];
  const glass: Box[] = (
    [
      [-length / 2, driver.hinge],
      [driver.end, length / 2],
    ] as const
  ).map(([a, b]) => [WINDOW, 0.02, HEAD_M - SILL_M, b - a, -side, f + 1.45, (a + b) / 2]);
  for (const [from, to] of between(shape)) {
    solid.push(...wall(side, from, to, f, h, paint));
    const z = (from + to) / 2;
    glass.push([WINDOW, 0.02, HEAD_M - SILL_M, to - from, side, f + 1.45, z]);
  }
  for (const door of shape.doors)
    solid.push([
      paint.body,
      WALL_M,
      h - f - HEAD_M,
      DOOR_WIDTH_M,
      side,
      (h + f + HEAD_M) / 2,
      door,
    ]);
  for (const z of [-end, end]) {
    const front = z < 0;
    const sill = front ? 0.75 : SILL_M + 0.25;
    solid.push(
      [
        front || !paint.grille ? paint.band : paint.body,
        width,
        sill + 0.04,
        WALL_M,
        0,
        f + sill / 2 - 0.02,
        z,
      ],
      [DARK, width, 0.07, 0.092, 0, f + sill, z],
      [DARK, width, 0.052, 0.092, 0, f + HEAD_M, z],
      [DARK, 0.057, HEAD_M - sill, 0.09, 0, f + (HEAD_M + sill) / 2, z],
      [paint.body, width, h - f - HEAD_M, WALL_M, 0, (h + f + HEAD_M) / 2, z],
      [DARK, 0.12, HEAD_M - 0.6, WALL_M + 0.01, -side, f + 1.35, z],
      [DARK, 0.12, HEAD_M - 0.6, WALL_M + 0.01, side, f + 1.35, z],
      [DARK, width, 0.18, 0.14, 0, f - 0.12, z * 1.005],
    );
    glass.push([WINDOW, width - 0.2, HEAD_M - sill, 0.02, 0, f + (HEAD_M + sill) / 2, z]);
    for (const x of [-0.85, 0.85]) {
      const light: Colour = front ? [1, 0.97, 0.82] : [0.85, 0.07, 0.05];
      const d = front ? -1 : 1;
      const amber: Colour = [1, 0.52, 0.06];
      solid.push(
        [DARK, 0.458, 0.218, 0.088, x, f + 0.122, z + d * 0.053],
        [[0.54, 0.6, 0.66], 0.331, 0.165, 0.04, x, f + 0.12, z + d * 0.097],
        [light, 0.289, 0.115, 0.033, x, f + 0.12, z + d * 0.119],
        [amber, 0.056, 0.139, 0.043, x + Math.sign(x) * 0.188, f + 0.124, z + d * 0.105],
        [front ? amber : light, 0.148, 0.053, 0.032, x, f + HEAD_M + 0.062, z + d * 0.049],
      );
    }
  }
  // Marker lamps along the sill and dark liners inside the arches.
  for (const s of [-1, 1]) {
    for (const z of busAxles(length))
      solid.push([DARK, 0.14, 0.67, 1.08, s * (width / 2 - 0.288), 0.69, z]);
    for (const z of [-end + 0.19, -0.4, end - 0.19])
      solid.push([[0.96, 0.44, 0.03], 0.031, 0.057, 0.118, (s * width) / 2, f + 0.56, z]);
    solid.push([DARK, 0.052, 0.08, length, s * (width / 2 - 0.016), h - 0.015, 0]);
  }
  for (const way of [-1, 1]) {
    const x = way * (width / 2 + 0.22);
    solid.push(
      [DARK, 0.3, 0.05, 0.05, way * (width / 2 + 0.08), f + 1.95, -end - 0.05],
      [DARK, 0.1, 0.42, 0.18, x, f + 1.72, -end - 0.08],
    );
  }
  // Louvered engine hatch on the city bus, radiator intake on the coach.
  const dir = paint.grille ? -1 : 1;
  const y = paint.grille ? f + 0.15 : f + 0.48;
  solid.push([DARK, 1.08, 0.305, 0.043, 0, y, dir * (end + 0.054)]);
  for (let i = -2; i <= 2; i++)
    solid.push([[0.32, 0.36, 0.4], 1.036, 0.022, 0.035, 0, y + i * 0.053, dir * (end + 0.082)]);
  for (const s of [-1, 1]) {
    solid.push(
      [DARK, width - 0.18, 0.052, 0.1, 0, f + 0.65, s * end],
      [[0.8, 0.85, 0.89], 0.49, 0.112, 0.027, 0, f - 0.108, s * (end + 0.125)],
      [DARK, 0.108, 0.188, 1.49, s * width * 0.293, h + 0.126, 0.524],
    );
  }
  return { solid, glass };
}

/** Seats, handrails, the driver with the wheel. */
function inside(kind: BusKind, shape: BusShape, paint: Livery): Box[] {
  const { length, floor: f, height: h } = shape;
  const boxes: Box[] = [];
  for (const { x, z, seated } of placesOf(kind)) {
    if (!seated) continue;
    boxes.push(
      [paint.seat, 0.42, 0.1, 0.42, x, f + 0.45, z],
      [paint.seat, 0.42, 0.42, 0.08, x, f + 0.7, z + 0.24],
      [DARK, 0.08, 0.4, 0.08, x, f + 0.2, z],
    );
  }
  for (const z of [-2, 0, 2]) boxes.push([RAIL, 0.045, h - f, 0.045, 0.02, (h + f) / 2, z]);
  for (const x of [-0.42, 0.42])
    boxes.push([RAIL, 0.04, 0.04, length - 2.4, x, f + HEAD_M - 0.05, 0.4]);
  const front = -length / 2;
  boxes.push(
    [DARK, 2.3, 0.4, 0.3, 0, f + 0.6, front + 0.3],
    [DARK, 0.4, 0.05, 0.4, -0.7, f + 0.9, front + 0.62],
    [paint.seat, 0.5, 0.12, 0.45, -0.7, f + 0.5, front + 1.15],
    [paint.seat, 0.5, 0.65, 0.1, -0.7, f + 0.85, front + 1.4],
    // The driver: coat, head and cap.
    [[0.2, 0.25, 0.3], 0.46, 0.55, 0.28, -0.7, f + 0.85, front + 1.18],
    [[0.8, 0.6, 0.47], 0.22, 0.25, 0.22, -0.7, f + 1.27, front + 1.16],
    [DARK, 0.25, 0.08, 0.27, -0.7, f + 1.43, front + 1.14],
  );
  return boxes;
}

export function createBusModel(
  scene: Scene,
  kind: BusKind,
  number: string,
  towards: string,
): BusModel {
  const shape = SHAPES[kind];
  const { length, width, floor: f, height: h } = shape;
  const paint = LIVERY[kind];
  const root = new Mesh(`bus/${kind}-${number}`, scene);
  root.isPickable = false;
  const add = (mesh: Mesh): Mesh => {
    mesh.parent = root;
    return mesh;
  };
  const driver = doorOf(routeBusModel(kind))!;
  const { solid, glass } = shell(shape, paint, driver);
  const panels = busPanels(shape, between(shape), SILL_M, paint.grille ? paint.body : paint.band, [
    [-length / 2, driver.hinge],
    [driver.end, length / 2],
  ]);
  const body = add(
    boxMesh(scene, 'bus/body', [...solid, ...inside(kind, shape, paint)], false, panels),
  );
  groundShades(scene)?.follow(body, shape);
  add(boxMesh(scene, 'bus/glass', glass, true));

  const driverPivot = add(new Mesh('bus/driver-door', scene));
  driverPivot.position.set(-width / 2 + 0.04, 0, driver.hinge);
  const doorLength = driver.end - driver.hinge;
  const middle = doorLength / 2;
  const doorPanel = boxMesh(scene, 'bus/driver-panel', [
    [paint.body, WALL_M, SILL_M + 0.15, doorLength, 0, f + SILL_M / 2 - 0.12, middle],
    [paint.band, WALL_M + 0.01, 0.24, doorLength, 0, f + 0.3, middle],
    [DARK, WALL_M, HEAD_M, 0.07, 0, f + HEAD_M / 2, 0.04],
    [DARK, WALL_M, HEAD_M, 0.07, 0, f + HEAD_M / 2, doorLength - 0.04],
  ]);
  doorPanel.parent = driverPivot;
  const doorGlass = boxMesh(
    scene,
    'bus/driver-glass',
    [[[0.55, 0.7, 0.8], 0.02, HEAD_M - SILL_M, doorLength, 0, f + 1.45, middle]],
    true,
  );
  doorGlass.parent = driverPivot;

  const leaves: { mesh: Mesh; z: number; way: 1 | -1 }[] = [];
  const x = width / 2 - 0.04;
  for (const door of shape.doors) {
    for (const way of [-1, 1] as const) {
      const leaf = DOOR_WIDTH_M / 2;
      const mesh = add(
        boxMesh(scene, 'bus/door', [
          [paint.band, 0.05, 0.64, leaf, 0, f + 0.13, 0],
          [DARK, 0.065, 0.07, leaf, 0, f + 0.47, 0],
          [DARK, 0.055, 0.055, leaf, 0, f - 0.21, 0],
          [DARK, 0.06, HEAD_M, 0.07, 0, f + HEAD_M / 2, -leaf / 2 + 0.035],
          [DARK, 0.06, HEAD_M, 0.07, 0, f + HEAD_M / 2, leaf / 2 - 0.035],
          [DARK, 0.06, 0.1, leaf, 0, f + HEAD_M - 0.05, 0],
          [DARK, 0.06, 0.08, leaf, 0, f + 1, 0],
        ]),
      );
      const z = door + (way * leaf) / 2;
      mesh.position.set(x, 0, z);
      leaves.push({ mesh, z, way });
    }
  }

  const wheels: Mesh[] = [];
  for (const z of busAxles(length)) {
    for (const wx of [-halfTrack(width), halfTrack(width)]) {
      const wheel = add(
        wheels[0]?.clone('bus/wheel', root, true) ?? wheelMesh(scene, 'bus/wheel', WHEEL_M),
      );
      wheel.position.set(wx, WHEEL_M, z);
      wheels.push(wheel);
    }
  }

  const sign = { lines: [`${number} ${towards}`], paper: '#101010', ink: '#ffb020' };
  const front = add(boardMesh(scene, 'bus/front', 1.9, 0.3, sign));
  front.position.set(0, h - 0.24, -length / 2 - 0.01);
  const flank = add(boardMesh(scene, 'bus/side', 1.6, 0.3, sign));
  flank.position.set(width / 2 + 0.01, h - 0.24, -1.8);
  flank.rotation.y = -Math.PI / 2;
  const back = add(boardMesh(scene, 'bus/back', 0.6, 0.3, { ...sign, lines: [number] }));
  back.position.set(0.6, h - 0.24, length / 2 + 0.01);
  back.rotation.y = Math.PI;
  for (const board of [front, flank, back]) {
    const material = board.material;
    board.onDisposeObservable.addOnce(() => material?.dispose(false, true));
  }

  return {
    root,
    set(doors, metres, twist = 0, steer = 0) {
      // A leaf steps out of the wall, then slides along it.
      for (const { mesh, z, way } of leaves) {
        mesh.position.x = x + Math.min(1, doors * 3) * 0.1;
        mesh.position.z = z + way * doors * (DOOR_WIDTH_M / 2 - 0.04);
      }
      for (const [index, wheel] of wheels.entries()) {
        wheel.rotation.x = -metres / WHEEL_M;
        wheel.rotation.y = index < 2 ? steer : 0;
        wheel.position.y = WHEEL_M + (wheel.position.x * wheel.position.z > 0 ? twist : -twist);
      }
    },
    setShown: on => root.setEnabled(on),
    setDriverDoor: angle => {
      driverPivot.rotation.y = -angle;
    },
    dispose: () => root.dispose(),
  };
}

// After the player takes a route bus its original model goes through the car fleet.
const boarded = new WeakMap<Mesh, { model: BusModel; metres: number; x: number; z: number }>();

export function keepBusVisual(model: BusModel, metres: number, at: { x: number; z: number }): void {
  boarded.set(model.root, { model, metres, ...at });
}

export function placeBoardedBus(
  mesh: Mesh,
  x: number,
  y: number,
  z: number,
  yaw: number,
  steer?: number,
): void {
  const bus = boarded.get(mesh);
  if (!bus) return;
  const moved = Math.hypot(x - bus.x, z - bus.z);
  if (moved < 3)
    bus.metres += moved * Math.sign((bus.x - x) * Math.sin(yaw) + (bus.z - z) * Math.cos(yaw));
  bus.x = x;
  bus.z = z;
  mesh.position.set(x, y, z);
  mesh.rotation.set(0, yaw, 0);
  bus.model.set(0, bus.metres, 0, steer);
}

export function swingBoardedBus(mesh: Mesh, angle: number): void {
  boarded.get(mesh)?.model.setDriverDoor(angle);
}
