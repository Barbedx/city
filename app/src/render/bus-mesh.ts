// The city bus and the intercity one, seen from outside and from inside: walls with real window
// openings, seats, handrails, doors that open and wheels that turn. Forward is -z, y = 0 the road.
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { busAxles, halfTrack } from '../bus/ground';
import { routeBusModel, SHAPES, type BusShape } from '../bus/seats';
import type { BusKind } from '../bus/types';
import { groundShades } from './light/page-light-state';
import { distantBus } from './bus-distance';
import { steeringSpokes } from './bus-dashboard';
import { busInterior } from './bus-interior';
import { busSigns } from './bus-signs';
import { doorOf } from '../traffic/car-doors';
import { wheelMesh } from './bus-wheel';
import { sharedPart, detailedMesh } from './bus-parts';
import { busShell } from './bus-shell';
import { busDoors } from './bus-doors';
import { vanShell } from './minibus';
import { vanDoors } from './minibus-doors';
import { WHEEL_M, wheelRadius } from './bus-panels';

export interface BusModel {
  readonly root: Mesh;
  readonly shape: BusShape;
  /** `doors` 0 shut … 1 open; `metres` rolled so far. */
  set(
    doors: number,
    metres: number,
    twist?: number,
    steer?: number,
    speed?: number,
    throttle?: number,
  ): void;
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
  const { length, width } = shape;
  const root = new Mesh(`bus/${kind}-${number}`, scene);
  root.isPickable = false;
  const add = (mesh: Mesh): Mesh => {
    mesh.parent = root;
    return mesh;
  };
  const driver = doorOf(routeBusModel(kind))!;
  const radius = wheelRadius(shape);
  let van: ReturnType<typeof vanShell> | undefined;
  const shell = () => (van ??= vanShell(kind));
  const body = add(
    shape.van
      ? sharedPart(scene, 'bus/body', kind, () => detailedMesh(scene, 'bus/body', shell().body))
      : busShell(scene, kind, shape, driver),
  );
  if (shape.van)
    add(
      sharedPart(scene, 'bus/glass', kind, () =>
        detailedMesh(scene, 'bus/glass', shell().glass, true),
      ),
    );
  groundShades(scene)?.follow(root, shape);
  const interior = add(busInterior(scene, kind));
  const turnWheel = steeringSpokes(root, shape);

  const entrances = (shape.van ? vanDoors : busDoors)(root, kind, driver);
  const wheels: Mesh[] = [];
  for (const z of busAxles(length)) {
    for (const wx of [-halfTrack(width), halfTrack(width)]) {
      const wheel = add(
        wheels[0]?.clone('bus/wheel', root, true) ??
          sharedPart(scene, 'bus/wheel', 'steel', () => wheelMesh(scene, 'bus/wheel')),
      );
      wheel.scaling.setAll(radius / WHEEL_M);
      wheel.scaling.x *= Math.sign(wx);
      wheel.position.set(wx, radius, z);
      wheels.push(wheel);
    }
  }

  distantBus(root, kind, driver, [body, interior, ...wheels]);
  const { change: setDestination, update } = busSigns(root, kind, number, towards);
  return {
    root,
    shape,
    setDestination,
    set(doors, metres, twist = 0, steer = 0, speed, throttle) {
      update(night(), speed, throttle);
      entrances.slide(doors);
      turnWheel(steer);
      for (let index = 0; index < wheels.length; index++) {
        const wheel = wheels[index]!;
        wheel.rotation.x = -metres / radius;
        wheel.rotation.y = index < 2 ? steer : 0;
        wheel.position.y = radius + (wheel.position.x * wheel.position.z > 0 ? twist : -twist);
      }
    },
    setShown: on => root.setEnabled(on),
    setDriverDoor: entrances.swing,
    dispose: () => root.dispose(),
  };
}
