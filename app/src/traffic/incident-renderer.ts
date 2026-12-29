import { Color3 } from '@babylonjs/core/Maths/math.color';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import type { Scene } from '@babylonjs/core/scene';
import { lightbarZ } from '../police/lightbar';
import { createCarBatch, type CarBatch } from './car-batch';
import type { CarLibrary } from './car-library';
import { recoveryTruck } from './recovery-truck';
import type { TrafficCar } from './traffic-car';

const RANGE_M = 180;
const FLASH_HZ = 3;
function emergencyLights(scene: Scene, tow: boolean) {
  return [-1, 1].map(side => {
    const lamp = CreateBox(
      'recovery/beacon',
      { width: tow ? 0.58 : 0.45, height: tow ? 0.18 : 0.085, depth: 0.26 },
      scene,
    );
    lamp.isPickable = false;
    const mat = new StandardMaterial('recovery/light', scene);
    lamp.material = mat;
    const color = tow
      ? new Color3(1, 0.4, 0.018)
      : side > 0
        ? new Color3(0.06, 0.33, 1)
        : new Color3(1, 0.04, 0.06);
    mat.diffuseColor = color;
    return { lamp, mat, side, color };
  });
}

function unit(scene: Scene, library: CarLibrary, tow: boolean, overhang: number) {
  const truck = tow ? recoveryTruck(scene, overhang) : null;
  const model = library.specs.find(s => s.role === 'police');
  let patrol: CarBatch | null = null;
  if (!tow && model) patrol = createCarBatch(scene, library, model.id, 'recovery/patrol', 1);
  const lights = emergencyLights(scene, tow);
  return {
    tow,
    truck,
    patrol,
    lights,
    dispose() {
      truck?.body.dispose(false, true);
      patrol?.dispose();
      for (const { lamp, mat } of lights) {
        lamp.dispose();
        mat.dispose();
      }
    },
  };
}

export function incidentRenderer(scene: Scene, library: CarLibrary) {
  const units = new Map<TrafficCar, ReturnType<typeof unit>>();
  const clear = (car: TrafficCar) => {
    units.get(car)?.dispose();
    units.delete(car);
  };
  return {
    update(cars: readonly TrafficCar[], eye: { x: number; y: number; z: number }, clock: number) {
      for (const car of cars) {
        const rig = car.incident?.vehicle;
        let draw = units.get(car);
        if (draw && (draw.tow !== rig?.tow || !car.active || car.cameraDistance > RANGE_M)) {
          clear(car);
          draw = undefined;
        }
        if (!rig || !car.active || car.cameraDistance > RANGE_M) continue;
        if (!draw) {
          draw = unit(scene, library, rig.tow, car.frontOverhang ?? car.length * 0.2);
          units.set(car, draw);
        }
        const { truck, patrol, lights } = draw;
        const { x, y, z, yaw, wheelSpin } = rig;
        if (truck) {
          truck.body.position.set(x, y, z);
          truck.body.rotation.y = yaw;
          truck.fork.position.y = rig.lift * 0.52 - 0.14;
        }
        if (patrol) {
          patrol.begin(eye);
          patrol.add({
            x,
            y,
            z,
            yaw,
            pitch: 0,
            roll: 0,
            sx: 1,
            sy: 1,
            sz: 1,
            wheelSpin,
            paint: 0,
            seed: 80,
          });
          patrol.end();
        }
        for (const { lamp, mat, color, side } of lights) {
          const a = side * (truck ? 0.36 : 0.3),
            b = patrol ? lightbarZ(patrol.spec.id) : -1.9;
          lamp.position.set(
            x + a * Math.cos(yaw) + b * Math.sin(yaw),
            y + (patrol ? patrol.spec.height + 0.09 : 2.77),
            z - a * Math.sin(yaw) + b * Math.cos(yaw),
          );
          lamp.rotation.y = yaw;
          color.scaleToRef(
            side * Math.sin(clock * FLASH_HZ * 2 * Math.PI) > 0 ? 1.6 : 0.08,
            mat.emissiveColor,
          );
        }
      }
    },
    clear() {
      for (const car of units.keys()) clear(car);
    },
  };
}
