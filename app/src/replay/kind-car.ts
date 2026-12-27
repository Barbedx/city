// Cars: the driven one, traffic, the ones the player has left, police cars.
import type { Session } from '../app/session';
import { drivenPose, rearTyre } from '../app/driving';
import { effectLight } from '../app/crashes';
import { createDriftEffects, type DriftEffects } from '../drive/drift-effects';
import { frontWheelAngle } from '../drive/hero/hero-car';
import { CYBERTRUCK_MODEL } from '../drive/water-rules';
import { createPoliceCar } from '../police/police-car-mesh';
import type { CarKind } from '../traffic/car-model';
import { angle, metres, NEAR_M, POSE, ratio, type ActorKind, type Puppet } from './kinds';

const POLICE = 'police';
const LEGACY_POLICE_CAR = 'vaz2107';
const AMBULANCE = 'ambulance';

const infoOf = (kind: CarKind, paint: number, model?: string): string =>
  `${kind}|${paint}|${model ?? ''}`;

export const carKind: ActorKind = {
  kind: 'car',
  channels: [
    ...POSE,
    angle('wheels'),
    ratio('slide'),
    metres('travel'),
    angle('slip'),
    ratio('damage'),
    angle('pitch'),
    angle('roll'),
  ],
  capture(s, around, add) {
    const near = (x: number, z: number): boolean => Math.hypot(x - around.x, z - around.z) < NEAR_M;
    const still = (
      key: string,
      info: string,
      x: number,
      y: number,
      z: number,
      yaw: number,
      damage = 0,
      pitch = 0,
      roll = 0,
      wheels = 0,
    ) => add(key, info, [x, y, z, yaw, wheels, 0, 0, 0, damage, pitch, roll]);
    const { drive, drivenCar, fleet } = s;
    if (s.driveActive && drive && drivenCar) {
      const { x, y, z, yaw } = drivenPose(drive);
      const motion = drive.motion();
      const rolling = motion.grounded !== false && !s.sinking?.active() && !s.impacts.kind();
      add('me/car', infoOf(drivenCar.kind, drivenCar.paint, drivenCar.model), [
        x,
        y,
        z,
        yaw,
        frontWheelAngle(motion),
        rolling ? motion.slide : 0,
        rolling ? motion.travel * ((motion.forward ?? 0) < 0 ? -1 : 1) : 0,
        motion.slipAngle,
        fleet?.getDamage(drivenCar.mesh)?.amount ?? 0,
        -drivenCar.mesh.rotation.x,
        drivenCar.mesh.rotation.z,
      ]);
    }
    for (const car of s.traffic?.snapshot() ?? []) {
      if (!car.active || !near(car.x, car.z)) continue;
      still(
        `t${car.index}`,
        infoOf(car.kind, car.paint, car.model),
        car.x,
        car.y,
        car.z,
        car.yaw,
        car.damage,
        car.pitch,
        car.roll,
        car.wheelSteer,
      );
    }
    for (const car of fleet?.list() ?? []) {
      if (near(car.x, car.z))
        still(`f${car.id}`, infoOf(car.kind, car.paint, car.model), car.x, car.y, car.z, car.yaw);
    }
    (s.law?.policeCars() ?? []).forEach((car, i) => {
      if (near(car.x, car.z))
        still(`p${i}`, `${POLICE}|${car.spec.id}`, car.x, car.mesh.position.y, car.z, car.yaw);
    });
    const van = s.rescue?.van()?.mesh;
    if (van && near(van.position.x, van.position.z)) {
      const { x, y, z } = van.position;
      still('van', AMBULANCE, x, y, z, van.rotation.y);
    }
  },
  hideLive(s: Session) {
    const meshes = [
      ...(s.driveActive && s.drivenCar ? [s.drivenCar.mesh] : []),
      ...(s.fleet?.list().map(car => car.mesh) ?? []),
      ...(s.law?.policeCars().map(car => car.mesh) ?? []),
    ]
      .concat(s.rescue?.van()?.mesh ?? [])
      .filter(mesh => mesh.isEnabled(false));
    for (const mesh of meshes) mesh.setEnabled(false);
    s.traffic?.hide();
    const restoreTyres = s.drift?.hide();
    return () => {
      restoreTyres?.();
      for (const mesh of meshes) if (!mesh.isDisposed()) mesh.setEnabled(true);
    };
  },
  async createStage(s) {
    let drift: DriftEffects | null = null;
    let flash = 0;
    const pose = { x: 0, y: 0, z: 0, yaw: 0 };
    const motion = { travel: 0, forward: 0, slide: 0, slipAngle: 0, steer: 0 };
    let owner: Puppet | null = null;
    return {
      puppet(info, key): Puppet | null {
        const fleet = s.fleet;
        if (!fleet) return null;
        if (info === POLICE || info.startsWith(`${POLICE}|`) || info === AMBULANCE) {
          const style = info === AMBULANCE ? 'ambulance' : 'police';
          const car = createPoliceCar(
            s.scene,
            fleet,
            s.carLibrary?.specs ?? [],
            style,
            info === POLICE ? LEGACY_POLICE_CAR : info.split('|')[1],
          );
          if (!car) return null;
          return {
            apply(v, dt) {
              fleet.setPose(car.mesh, v.x!, v.y!, v.z!, v.yaw!, undefined, dt);
              car.flash(flash);
            },
            dispose: () => car.dispose(),
          };
        }
        const [kind, paint, model] = info.split('|') as [CarKind, string, string];
        // A model that a later release has dropped gives way to the game's own car.
        const known =
          !model ||
          model === CYBERTRUCK_MODEL ||
          s.carLibrary?.specs.some(spec => spec.id === model);
        const mesh = fleet.createMesh(kind, Number(paint), known && model ? model : undefined);
        let damaged = 0;
        const puppet: Puppet = {
          apply(v, dt) {
            fleet.setPose(mesh, v.x!, v.y!, v.z!, v.yaw!, v.wheels, dt);
            mesh.rotation.x = -(v.pitch ?? 0);
            mesh.rotation.z = v.roll ?? 0;
            const damage = v.damage ?? 0;
            if (damage !== damaged) {
              damaged = damage;
              fleet.setDamage(mesh, damage, 0, -1);
            }
            if (key !== 'me/car' || !v.travel) return;
            if (owner !== puppet) {
              owner = puppet;
              drift ??= createDriftEffects(s.scene, {
                audio: s.audio,
                roadAt: (x, z) => s.surfaceIndex.heightAt(x, z),
                puffs: 16,
                light: effectLight(s),
              });
              drift.fit(rearTyre(s, kind, model));
            }
            pose.x = v.x!;
            pose.y = v.y!;
            pose.z = v.z!;
            pose.yaw = v.yaw!;
            motion.forward = v.travel;
            motion.travel = Math.abs(v.travel);
            motion.slide = v.slide ?? 0;
            motion.slipAngle = v.slip ?? 0;
          },
          dispose() {
            if (owner === puppet) owner = null;
            mesh.dispose();
          },
        };
        return puppet;
      },
      frame(dt) {
        flash += dt;
        // A stopped or absent car emits nothing. Its old smoke must still dissipate.
        if (drift && dt > 0) drift.update(dt, pose, motion);
        motion.travel = 0;
      },
      reset() {
        flash = 0;
        owner = null;
        motion.travel = 0;
        drift?.clear();
      },
      dispose() {
        drift?.dispose();
      },
    };
  },
};
