import { armySound } from '../audio/army-sound';
import { beacons } from './beacons';
import { pursuitSound } from './sound';
import { stuntEffects } from './effects';
import { settle } from '../army/armour';
import { type Carrier } from '../army/carrier';
import { launch } from '../army/flight';
import type { Session } from '../app/session';
import { createPoliceCar, PATROL_MODELS } from '../police/police-car-mesh';
import { createCarrier } from '../render/army/carrier';
import { createTank, createAircraft } from '../render/army/vehicles';
import { createPostModel } from '../render/inspection/post';
import { onRoad, type Ground } from './course';
import {
  armourMetres,
  flight,
  heroPose,
  heroMetres,
  patrolPose,
  route,
  vanMetres,
  followPose,
  passAtS,
} from './stunts';

/** Props only: never register these vehicles as obstacles, pursuers or owned cars. */
export function heroCar(s: Session, ground: Ground) {
  const fleet = s.fleet!;
  const mesh = fleet.createMesh('sedan', 3);
  return {
    move(m: number, lane: number, dt: number) {
      const p = onRoad(ground, m, lane, 0.03);
      fleet.setPose(mesh, p.x, p.y, p.z, p.yaw, undefined, dt);
      mesh.rotation.x = Math.atan2(onRoad(ground, m + 1, lane, 0.03).y - p.y, 1);
    },
    dispose: () => mesh.dispose(),
  };
}

export function convoy(s: Session, ground: Ground) {
  const { scene, fleet, carLibrary } = s;
  if (!fleet || !carLibrary) throw new Error('Не завантажилися автомобілі');
  const police = PATROL_MODELS.map(id => {
    const car = createPoliceCar(scene, fleet, carLibrary.specs, 'police', id);
    if (!car) throw new Error('Не завантажилися патрульні автомобілі');
    return car;
  });
  const origin = route(vanMetres(0), 1.34);
  const start = { ...origin, y: ground(origin.x, origin.z) };
  const van = createPostModel(scene, {
    kind: 'van',
    stop: start,
    guard: start,
    van: { ...start, pitch: 0, roll: 0 },
  });
  const air = [0, 1].map(() => ({ model: createAircraft(scene), pose: launch(start, 0, start.y) }));
  const army = passAtS.map((_, i) => {
    const model = i < 2 ? createCarrier(scene) : createTank(scene);
    const pose: Carrier = {
      ...start,
      pitch: 0,
      roll: 0,
      bearing: 0,
      elevation: 0.1,
      speed: 0,
      leftM: 0,
      rightM: 0,
      path: [],
      planInS: 0,
      length: 6.5,
      width: 3.4,
      vx: 0,
      vz: 0,
      steer: 0,
      lean: 0,
      braking: 0,
      reverseS: 0,
      blockedS: 0,
    };
    return { model, pose };
  });
  const hero = fleet.createMesh('sedan', 3);
  const previousDriver = s.vanDriver;
  s.vanDriver = van.crew;
  const lights = beacons(scene, police);
  const fx = stuntEffects(s, ground);
  const chase = pursuitSound(s.audio);
  const sound = armySound(s.audio);
  const positions = police.map(car => car.mesh.position);
  function mix(t: number, dt: number) {
    const camera = s.free.camera;
    const ear = { at: camera.globalPosition, right: camera.getWorldMatrix().m, inside: false };
    const near = (i: number) => {
      const p = army[i]!.pose;
      return Math.hypot(p.x - ear.at.x, p.z - ear.at.z) < 70 && p.speed > 0 ? p : null;
    };
    sound.update(dt, near(2) ?? near(3), air[0]!.pose, near(0) ?? near(1), ear);
    chase.update(t, dt, ear, positions);
  }
  function silence() {
    sound.stop();
    chase.stop();
  }
  return {
    animate(t: number, dt: number) {
      const m = heroMetres(t);
      const lead = heroPose(t);
      fleet.setPose(hero, lead.x, ground(lead.x, lead.z) + 0.03, lead.z, lead.yaw, lead.steer, dt);
      police.forEach((car, i) => {
        const p = patrolPose(t, i);
        fleet.setPose(car.mesh, p.x, ground(p.x, p.z) + 0.03, p.z, p.yaw, undefined, dt);
      });
      lights.update(t);
      fx.update(t, dt, hero, police[0]!.mesh);
      const v = vanMetres(t),
        pos = followPose(v);
      const steer = followPose(v + 2.8).yaw - pos.yaw;
      van.move(
        { ...pos, y: ground(pos.x, pos.z) + 0.02 },
        0,
        0,
        v - vanMetres(Math.max(0, t - dt)),
        steer,
        steer * 0.14,
      );
      van.display(t, true, null, null);
      for (const [i, a] of army.entries()) {
        const metres = armourMetres(t, i);
        if (metres - m > 110 || m - metres > 75) {
          a.pose.speed = 0;
          a.model.hide();
          continue;
        }
        const p = a.pose;
        Object.assign(p, route(metres, -1.82));
        p.yaw += Math.PI;
        p.speed = i < 2 ? 11 : 7;
        p.bearing = p.yaw + 0.18 * Math.sin(t * 0.87 + i);
        p.leftM = p.rightM = -metres;
        settle(p, ground);
        a.model.update(dt, p, true);
      }
      air.forEach(({ model, pose }, i) => {
        const f = flight(t, i);
        Object.assign(pose, f);
        pose.y = ground(pose.x, pose.z) + f.height;
        pose.pitch = -0.11;
        pose.roll = f.bank;
        const to = hero.position;
        model.update(dt, pose, to.x, to.y, to.z, true);
      });
      if (t > 0) mix(t, dt);
    },
    silence,
    dispose() {
      silence();
      s.vanDriver = previousDriver;
      lights.dispose();
      fx.dispose();
      hero.dispose();
      van.dispose();
      for (const car of police) car.dispose();
      for (const { model } of [...air, ...army]) model.dispose();
    },
  };
}
