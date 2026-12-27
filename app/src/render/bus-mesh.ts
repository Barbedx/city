// The city bus and the intercity one, seen from outside and from inside: walls with real window
// openings, seats, handrails, doors that open and wheels that turn. Forward is -z, y = 0 the road.
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { busAxles, halfTrack } from '../bus/ground';
import { DOOR_WIDTH_M, routeBusModel, SHAPES, type BusShape } from '../bus/seats';
import type { BusKind } from '../bus/types';
import { groundShades } from './light/page-light-state';
import { steeringSpokes } from './bus-dashboard';
import { busInterior } from './bus-interior';
import { busSigns } from './bus-signs';
import { doorOf } from '../traffic/car-doors';
import { wheelMesh } from './bus-wheel';
import { boxMesh, sharedPart, type Box } from './bus-parts';
import { busShell, DARK, LIVERY } from './bus-shell';
import { WALL_M, SILL_M, HEAD_M, cabWindow, glazing, type Leaf } from './bus-windows';
import { WHEEL_M } from './bus-panels';

export interface BusModel {
  readonly root: Mesh;
  readonly shape: BusShape;
  /** `doors` 0 shut … 1 open; `metres` rolled so far. */
  set(doors: number, metres: number, twist?: number, steer?: number, speed?: number): void;
  setDestination(towards: string): void;
  setShown(on: boolean): void;
  setDriverDoor(angle: number): void;
  dispose(): void;
}

export function createBusModel(
  scene: Scene,
  kind: BusKind,
  number: string,
  towards: string,
  night = () => false,
): BusModel {
  const shape = SHAPES[kind];
  const { length, width, floor: f } = shape;
  const paint = LIVERY[kind];
  const root = new Mesh(`bus/${kind}-${number}`, scene);
  root.isPickable = false;
  const add = (mesh: Mesh): Mesh => {
    mesh.parent = root;
    return mesh;
  };
  const driver = doorOf(routeBusModel(kind))!;
  const body = add(busShell(scene, kind, shape, driver));
  groundShades(scene)?.follow(body, shape);
  add(busInterior(scene, kind));
  const turnWheel = steeringSpokes(root, shape);

  const driverPivot = add(new Mesh('bus/driver-door', scene));
  driverPivot.position.set(-width / 2 + 0.04, 0, driver.hinge);
  const doorLength = driver.end - driver.hinge;
  const middle = doorLength / 2;
  const apron = Math.min(f - 0.19, 0.31);
  const postY = f + (HEAD_M + SILL_M) / 2;
  const paintBelow = paint.grille ? paint.body : paint.band;
  const doorPanel = sharedPart(scene, 'bus/driver-panel', kind, () =>
    boxMesh(scene, 'bus/driver-panel', [
      ...(paint.grille
        ? [[paint.band, WALL_M + 0.02, 0.061, doorLength, 0, f + 0.656, middle] as Box]
        : []),
      [paintBelow, WALL_M, SILL_M + apron, doorLength, 0, f + (SILL_M - apron) / 2, middle],
      [DARK, WALL_M + 0.015, 0.058, doorLength, 0, f + SILL_M, middle],
      [DARK, WALL_M + 0.009, 0.051, doorLength, 0, f + HEAD_M, middle],
      [DARK, WALL_M, 0.022, doorLength, 0, f + HEAD_M - 0.24, middle],
      [DARK, 0.026, 0.091, 0.207, -0.038, f + 0.527, doorLength - 0.205],
      [[0.56, 0.59, 0.61], 0.023, 0.031, 0.164, -0.052, f + 0.548, doorLength - 0.21],
      [DARK, 0.02, SILL_M + apron, 0.01, -0.03, f + (SILL_M - apron) / 2, 0.005],
      [DARK, 0.02, SILL_M + apron, 0.01, -0.03, f + (SILL_M - apron) / 2, doorLength - 0.005],
      [DARK, WALL_M, HEAD_M - SILL_M, 0.07, 0, postY, 0.04],
      [DARK, WALL_M, HEAD_M - SILL_M, 0.07, 0, postY, doorLength - 0.04],
    ]),
  );
  doorPanel.parent = driverPivot;
  const doorGlass = sharedPart(scene, 'bus/driver-glass', kind, () =>
    cabWindow(scene, doorLength, f),
  );
  doorGlass.parent = driverPivot;

  const leaves: Leaf[] = [];
  const x = width / 2 - 0.04;
  for (const door of shape.doors) {
    for (const way of [-1, 1] as const) {
      const leaf = DOOR_WIDTH_M / 2;
      const mesh = add(
        sharedPart(scene, 'bus/door', kind, () =>
          boxMesh(scene, 'bus/door', [
            [paintBelow, 0.05, 0.64, leaf, 0, f + 0.13, 0],
            [DARK, 0.065, 0.07, leaf, 0, f + 0.47, 0],
            [DARK, 0.055, 0.055, leaf, 0, f - 0.21, 0],
            [DARK, 0.06, HEAD_M, 0.07, 0, f + HEAD_M / 2, -leaf / 2 + 0.035],
            [DARK, 0.06, HEAD_M, 0.07, 0, f + HEAD_M / 2, leaf / 2 - 0.035],
            [DARK, 0.06, 0.1, leaf, 0, f + HEAD_M - 0.05, 0],
            [DARK, 0.06, 0.08, leaf, 0, f + 1, 0],
            [[0.874, 0.602, 0.046], 0.026, 0.636, 0.023, -0.047, f + 0.98, leaf / 2 - 0.093],
            [[0.874, 0.602, 0.046], 0.026, 0.636, 0.023, -0.047, f + 0.98, -leaf / 2 + 0.093],
          ]),
        ),
      );
      const z = door + (way * leaf) / 2;
      mesh.position.set(x, 0, z);
      leaves.push({ mesh, z, way });
    }
  }

  const slide = glazing(root, shape, driver, leaves);
  const wheels: Mesh[] = [];
  for (const z of busAxles(length)) {
    for (const wx of [-halfTrack(width), halfTrack(width)]) {
      const wheel = add(
        wheels[0]?.clone('bus/wheel', root, true) ??
          sharedPart(scene, 'bus/wheel', 'steel', () => wheelMesh(scene, 'bus/wheel')),
      );
      wheel.scaling.x = Math.sign(wx);
      wheel.position.set(wx, WHEEL_M, z);
      wheels.push(wheel);
    }
  }

  const { change: setDestination, update } = busSigns(root, shape, number, towards);
  return {
    root,
    shape,
    setDestination,
    set(doors, metres, twist = 0, steer = 0, speed) {
      update(night(), speed);
      turnWheel(steer);
      slide(doors);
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
