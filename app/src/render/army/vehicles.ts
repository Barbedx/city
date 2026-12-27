import type { Scene } from '@babylonjs/core/scene';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { BARREL_M, HINGE_M, LENGTH_M, WIDTH_M, type Tank } from '../../army/armour';
import type { Flight } from '../../army/flight';
import { BusDetails } from '../bus-details';
import { detailedMesh } from '../bus-parts';
import { groundShades } from '../light/page-light-state';
import { tankHull } from './hull';
import { createTracks } from './tracks';
import { barrel, turret } from './turret';
import { fuselage } from './undercarriage';
import { blades } from './rotors';
import { paint as p } from './paint';

const KICK_S = 0.41;
const RECOIL_M = 0.462;
const BLADE_RAD_S = 17.92;
const TAIL_RAD_S = 51.7;

export function createTank(scene: Scene) {
  const hull = detailedMesh(scene, 'army/tank', tankHull());
  groundShades(scene)?.follow(hull, { length: LENGTH_M, width: WIDTH_M, height: 2.5 });
  const tracks = createTracks(hull);
  const top = detailedMesh(scene, 'army/turret', turret());
  top.parent = hull;
  top.position.y = HINGE_M;
  const cannon = detailedMesh(scene, 'army/barrel', barrel());
  cannon.parent = top;
  const muzzle = new Vector3(0, 0, -BARREL_M);
  let kickS = 0;
  return {
    recoil() {
      kickS = KICK_S;
    },
    muzzle: () => Vector3.TransformCoordinates(muzzle, cannon.computeWorldMatrix(true)),
    hide: () => hull.setEnabled(false),
    update(dt: number, t: Tank, animate: boolean) {
      hull.setEnabled(true);
      hull.position.set(t.x, t.y, t.z);
      kickS = Math.max(0, kickS - dt);
      const kick = kickS / KICK_S;
      hull.rotation.set(t.pitch + 0.021 * kick * Math.sin(kick * 8), t.yaw, t.roll);
      const turn = t.bearing - t.yaw;
      top.rotation.y = turn;
      cannon.rotation.x = t.elevation - t.pitch * Math.cos(turn) + t.roll * Math.sin(turn);
      cannon.position.z = RECOIL_M * kick * kick;
      tracks(dt, t, animate);
    },
    dispose: () => hull.dispose(),
  };
}

export function createAircraft(scene: Scene) {
  const body = detailedMesh(scene, 'army/helicopter', fuselage());
  const main = detailedMesh(scene, 'army/rotor', blades(false, false));
  main.parent = body;
  main.position.y = 4.454;
  const tail = detailedMesh(scene, 'army/tail', blades(true, false));
  tail.parent = body;
  tail.position.set(-0.449, 5.518, 12.944);
  const sweep = detailedMesh(scene, 'army/sweep', blades(false, true), true);
  sweep.parent = main;
  sweep.visibility = 0.31;
  const b = new BusDetails();
  b.turn(
    [0, 0, 0],
    [0, 0, -1],
    12,
    [
      [0.142, 0, 0, p.steel],
      [0.141, 0.211, 0, p.forest],
      [0.086, 0.252, 0, p.rubber],
      [0.066, 0.935, 0, p.steel],
      [0.094, 1.031, 0, p.black],
    ],
    true,
  );
  const gun = detailedMesh(scene, 'army/pod', b.data());
  gun.parent = body;
  gun.position.set(0, 0.231, -4.917);
  const muzzle = new Vector3(0, 0, -1.031);
  const lamp = new Vector3(0, 0.245, -5.27);
  const inverse = body.getWorldMatrix().clone();
  const target = Vector3.Zero();
  return {
    muzzle: () => Vector3.TransformCoordinates(muzzle, gun.computeWorldMatrix(true)),
    lamp: () => Vector3.TransformCoordinates(lamp, body.computeWorldMatrix()),
    update(dt: number, f: Flight, x: number, y: number, z: number, animate: boolean) {
      body.position.set(f.x, f.y, f.z);
      body.rotation.set(f.pitch, f.yaw, f.roll);
      main.rotation.y = (main.rotation.y + dt * BLADE_RAD_S) % (Math.PI * 2);
      tail.rotation.x = (tail.rotation.x + dt * TAIL_RAD_S) % (Math.PI * 2);
      sweep.setEnabled(animate);
      body.computeWorldMatrix(true).invertToRef(inverse);
      Vector3.TransformCoordinatesFromFloatsToRef(x, y, z, inverse, target);
      target.subtractInPlace(gun.position);
      gun.rotation.set(
        Math.atan2(target.y, Math.hypot(target.x, target.z)),
        Math.atan2(-target.x, -target.z),
        0,
      );
    },
    dispose: () => body.dispose(),
  };
}
