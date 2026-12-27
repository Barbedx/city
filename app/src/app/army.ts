// The wanted system supplies the last sighting. The two units can renew it
// independently but cannot follow a hidden player by their live coordinates.
import {
  aim,
  bearing,
  beyondContact,
  deploy,
  drive,
  range,
  settle,
  type Tank,
} from '../army/armour';
import {
  createEngagement,
  DEPLOY_STARS,
  inRange,
  type Attack,
  type Unit,
} from '../army/engagement';
import { fly, launch, wrap, type Flight } from '../army/flight';
import { armySound } from '../audio/army-sound';
import type { Point, RoadRow } from '../police/route';
import { battleEffects } from '../render/army/effects';
import { createAircraft, createTank } from '../render/army/vehicles';
import { playsRough } from '../render/avatars/player-wardrobe';
import { armyWorld } from './army-world';
import type { Gunplay } from './gunplay';
import type { Session } from './session';
import { playerOnWater } from './wet';

const TRY_STREET_S = 3;
const ALIGNED_RAD = 0.16;
const MIX_S = 0.09;
const TRACK_DETAIL_M = 56;
const NO_MOTION = { x: 0, z: 0 };

export function createArmy(s: Session, gun: Gunplay, panic: (x: number, z: number) => void) {
  const world = armyWorld(s);
  const audio = armySound(s.audio);
  const engagement = createEngagement();
  let helicopter: Flight | null = null;
  let tank: Tank | null = null;
  let last: Point | null = null;
  let model: ReturnType<typeof createTank> | null = null;
  let aircraft: ReturnType<typeof createAircraft> | null = null;
  let effects: ReturnType<typeof battleEffects> | null = null;
  let tryInS = 0,
    mixInS = 0;
  let knownYaw = 0;
  const eligible = () =>
    !s.patrolAttempt && !s.stage && !s.replays?.playing && playsRough(s.look.body);
  const visible = (unit: Unit, at: Point): boolean => {
    if (unit === 'tank') return !!tank && inRange(unit, tank, at) && world.clear(tank, at);
    return (
      !!helicopter?.searching && inRange(unit, helicopter, at) && world.airClear(helicopter, at)
    );
  };
  function sees(at: Point, stars: number) {
    return (
      stars >= DEPLOY_STARS && eligible() && (visible('tank', at) || visible('helicopter', at))
    );
  }
  function canSee(unit: Unit, p: Point) {
    if (!visible(unit, p)) return false;
    return unit !== 'tank' || Math.abs(wrap(tank!.bearing - bearing(tank!, p))) < ALIGNED_RAD;
  }
  function clear() {
    if (!helicopter) return;
    engagement.reset();
    world.release();
    audio.stop();
    model?.dispose();
    aircraft?.dispose();
    effects?.dispose();
    model = aircraft = effects = null;
    last = helicopter = tank = null;
    tryInS = mixInS = 0;
  }
  s.onDispose(clear);
  function listen(at: Point) {
    return {
      at,
      right: s.scene.activeCamera?.getWorldMatrix().m,
      inside: s.driveActive && s.drive?.chase.view === 'cockpit',
    };
  }
  function ground(dt: number, goal: Point, focus: Point, detail: boolean) {
    const roads = (s.surface?.roads ?? []) as unknown as RoadRow[];
    if (tank && beyondContact(tank, goal)) {
      world.release();
      model?.hide();
      tank = null;
      tryInS = TRY_STREET_S;
    }
    if (!tank && (tryInS -= dt) <= 0) {
      tank = deploy(roads, { ...goal, yaw: knownYaw }, world.open);
      tryInS = TRY_STREET_S;
      if (tank && !model) model = createTank(s.scene);
    }
    if (!tank) return;
    const wasX = tank.x,
      wasZ = tank.z,
      wasYaw = tank.yaw;
    drive(tank, dt, goal, world.clear(tank, goal), roads, world.open);
    if (wasX !== tank.x || wasZ !== tank.z || wasYaw !== tank.yaw || !tank.y) {
      world.occupy(tank);
      settle(tank, world.height);
    }
    aim(tank, dt, focus, world.height(focus.x, focus.z) + 0.4);
    model!.update(dt, tank, detail && range(tank, goal) < TRACK_DETAIL_M);
  }
  function update(
    dt: number,
    stars: number,
    player: Point | null,
    known: Point | null,
    seen: boolean,
  ) {
    if (stars < DEPLOY_STARS || !player || !eligible() || s.impacts.kind()) return clear();
    const goal = known ?? last ?? { x: player.x, z: player.z };
    if (seen || !helicopter) knownYaw = (s.driveActive ? s.drive?.pose().yaw : s.current?.yaw) ?? 0;
    last = goal;
    const detail = s.quality.get() !== 'low';
    const current = engagement.current();
    const focus = current?.target ?? goal;
    if (!helicopter) {
      helicopter = launch(goal, knownYaw, world.height(goal.x, goal.z));
      aircraft = createAircraft(s.scene);
      // Spread the first buffers and upload over the first frames.
      tryInS = 0.21;
    } else if (!effects) effects = battleEffects(s.scene, world.height);
    const f = helicopter;
    const roof = world.roof(f.x + f.vx, f.z + f.vz);
    fly(f, dt, goal, seen, world.height(f.x, f.z), roof ?? -Infinity);
    const target = current?.unit === 'helicopter' ? focus : goal;
    aircraft!.update(dt, f, target.x, world.height(target.x, target.z), target.z, detail);
    ground(dt, goal, current?.unit === 'tank' ? focus : goal, detail);
    const ear = listen(player);
    if ((mixInS -= dt) <= 0) {
      audio.update(MIX_S, tank, f, ear);
      mixInS = MIX_S;
    }
    const pose = s.driveActive ? s.drive?.pose() : null;
    const velocity = pose
      ? { x: -Math.sin(pose.yaw) * pose.speed, z: -Math.cos(pose.yaw) * pose.speed }
      : NO_MOTION;
    const protectedNow = gun.compliant() || s.buses?.aboard() || playerOnWater(s);
    engagement.step({
      dt,
      stars,
      player: protectedNow ? null : player,
      velocity,
      canSee,
      muzzle: unit => (unit === 'tank' ? model!.muzzle() : aircraft!.muzzle()),
      fired(shot) {
        if (shot.unit === 'tank') model!.recoil();
        effects?.fire(shot);
        audio.fire(shot.unit, shot.origin!, ear);
        panic(shot.target.x, shot.target.z);
      },
      landed(shot, damage) {
        effects?.hit(shot);
        audio.land(shot.target, ear);
        if (damage > 0) gun.struck(damage, shot.origin!, player);
        else if (range(player, shot.target) < 12) s.playerCamera.jolt(0.126, 0.011);
      },
    });
    const shot = engagement.current();
    if (shot && !current) audio.warn(shot.unit);
    effects?.update(dt, shot);
    const dark = (s.dayCycle?.state().time ?? s.params.time) === 'night';
    effects?.search(
      dark && f.searching && visible('helicopter', goal) ? aircraft!.lamp() : null,
      goal,
    );
  }
  function state() {
    if (!helicopter) return null;
    const { x, y, z, searching } = helicopter;
    const shot = engagement.current();
    return {
      tank: tank ? { x: tank.x, z: tank.z, yaw: tank.yaw, speed: tank.speed } : null,
      helicopter: { x, y, z, searching },
      shot: shot
        ? {
            unit: shot.unit,
            phase: shot.phase,
            leftS: shot.leftS,
            target: { x: shot.target.x, z: shot.target.z },
          }
        : null,
    };
  }
  return {
    update,
    sees,
    clear,
    state,
    armour: () => tank,
    threat: (): Attack | null | undefined => (helicopter ? engagement.current() : undefined),
  };
}
