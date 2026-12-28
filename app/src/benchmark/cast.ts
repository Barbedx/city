import { armySound } from '../audio/army-sound';
import { tone } from '../audio/synth';
import { settle } from '../army/armour';
import { type Carrier } from '../army/carrier';
import { launch } from '../army/flight';
import type { Session } from '../app/session';
import { createPoliceCar, PATROL_MODELS } from '../police/police-car-mesh';
import { createCarrier } from '../render/army/carrier';
import { createTank, createAircraft } from '../render/army/vehicles';
import { createPostModel } from '../render/inspection/post';
import { onRoad, track, type Ground } from './course';
import {
  armourMetres,
  flight,
  heroLane,
  heroMetres,
  patrolLane,
  patrolMetres,
  passAtS,
} from './pursuit';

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
  const start = onRoad(ground, -16, -1.45, 0);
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
  const hero = heroCar(s, ground);
  const sound = armySound(s.audio);
  let nextWail = 0;
  function mix(t: number, dt: number) {
    const camera = s.free.camera;
    const ear = { at: camera.globalPosition, right: camera.getWorldMatrix().m, inside: false };
    const near = (i: number) => {
      const p = army[i]!.pose;
      return Math.hypot(p.x - ear.at.x, p.z - ear.at.z) < 70 && p.speed > 0 ? p : null;
    };
    sound.update(dt, near(2) ?? near(3), air[0]!.pose, near(0) ?? near(1), ear);
    if (t >= nextWail) {
      nextWail = t + 1;
      const p = police[0]!.mesh.position;
      const gain = 0.12 / (1 + Math.hypot(p.x - ear.at.x, p.z - ear.at.z, p.y - ear.at.y) / 14);
      s.audio.play({ sound: 'patrol-siren', gain }, voice => {
        tone(voice, { type: 'triangle', fromHz: 570, toHz: 1230, seconds: 0.61, gain: 0.8 });
        tone(voice, {
          type: 'triangle',
          fromHz: 1230,
          toHz: 570,
          at: 0.5,
          seconds: 0.57,
          gain: 0.66,
        });
      });
    }
  }
  return {
    animate(t: number, dt: number) {
      const m = heroMetres(t);
      hero.move(m, heroLane(t), dt);
      police.forEach((car, i) => {
        const p = onRoad(ground, patrolMetres(t, i), patrolLane(t, i), 0.03);
        fleet.setPose(car.mesh, p.x, p.y, p.z, p.yaw, undefined, dt);
        car.flash(t + i * 0.12);
      });
      van.move(
        onRoad(ground, m - 17, 1.45, 0.02),
        0,
        0,
        heroMetres(t === 0 ? 0 : dt),
        0,
        0.02 * Math.sin(t),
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
        Object.assign(p, track(metres, -1.64));
        p.speed = i < 2 ? 11 : 7;
        p.bearing = p.yaw + 0.18 * Math.sin(t * 0.87 + i);
        p.leftM = p.rightM = metres;
        settle(p, ground);
        a.model.update(dt, p, true);
      }
      air.forEach(({ model, pose }, i) => {
        const f = flight(t, i);
        Object.assign(pose, track(f.m, f.lane));
        pose.y = ground(pose.x, pose.z) + f.height;
        pose.pitch = -0.11;
        pose.roll = f.bank;
        const to = onRoad(ground, m + 10, heroLane(t), 0);
        model.update(dt, pose, to.x, to.y, to.z, true);
      });
      if (t > 0) mix(t, dt);
    },
    silence: sound.stop,
    dispose() {
      sound.stop();
      hero.dispose();
      van.dispose();
      for (const car of police) car.dispose();
      for (const { model } of [...air, ...army]) model.dispose();
    },
  };
}
