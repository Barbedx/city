// A single warned lane closure during a pursuit. No geometry, road search,
// sound or HUD work in ordinary traffic. Damage belongs to the car.
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { noiseBurst, tone } from '../audio/synth';
import { busAxles } from '../bus/ground';
import { routeBusKind, SHAPES } from '../bus/seats';
import { CYBERTRUCK_AXLES } from '../drive/hero/cybertruck-geometry';
import { HERO_SPECS } from '../drive/hero/hero-spec';
import { CYBERTRUCK_MODEL } from '../drive/water-rules';
import { spikeSite, stripRelative, type StripSite, type StripPose } from '../police/spike-site';
import {
  flatCount,
  OPEN_S,
  REMOVE_S,
  serviceTyres,
  stripContact,
  type Axles,
  type Tyres,
} from '../police/spike-strip';
import { playsRough } from '../render/avatars/player-wardrobe';
import { createStripModel } from '../render/police-strip';
import { carRenderer } from '../traffic/car-renderer';
import { createSpikeHud } from '../ui/spike-hud';
import { rearTyre } from './driving';
import type { DrivenCar, Session } from './session';
import { wetAt } from './wet';

const SPEED_MPS = 8;
const TRY_S = 0.9;
const RETURN_S = 26;
const LAST_S = 12;
const PASS_M = 7;
const OUT_M = 11;
const DONE_S = 1.6;

function axles(s: Session, { kind, model }: DrivenCar): Axles {
  const rear = rearTyre(s, kind, model);
  const front = model && s.carLibrary?.spec(model)?.wheels?.front;
  if (front) return [front, rear];
  const bus = routeBusKind(model);
  const z = bus
    ? busAxles(SHAPES[bus].length)[0]
    : model === CYBERTRUCK_MODEL
      ? CYBERTRUCK_AXLES[0]
      : HERO_SPECS[kind].archZ[0];
  return [{ ...rear, z }, rear];
}

interface ActiveStrip {
  site: StripSite;
  wheels: Axles;
  previous: StripPose;
  age: number;
  closing: number;
  lead: number;
}

export function createPoliceSpikes(s: Session) {
  const wet = wetAt(s);
  const damage = new Map<Mesh, Tyres>();
  let model: ReturnType<typeof createStripModel> | undefined;
  let hud: ReturnType<typeof createSpikeHud> | undefined;
  let active: ActiveStrip | null = null;
  let driver: Mesh | null = null;
  let disabled = false;
  let cooldown = 0,
    done = 0;
  const level = (x: number, z: number) => {
    const ground = s.surfaceIndex;
    if (
      !s.collision ||
      ground.kindAt?.(x, z) !== 'asphalt' ||
      wet(x, z) ||
      s.collision.fenced(x, z, 0.3) ||
      s.collision.collideCircle(x, z, 0.3, undefined, true, true).hit
    )
      return null;
    return ground.heightAt(x, z);
  };
  const set = (mesh: Mesh, mask: number) => {
    const body = carRenderer(s.scene).bodyOf?.(mesh);
    if (body) body.flatTyres = mask;
    if (driver === mesh) s.drive?.setPunctures(flatCount(mask));
  };
  const fold = () => {
    model?.hide();
    active = null;
  };
  s.onDispose(() => {
    model?.dispose();
    hud?.dispose();
    damage.clear();
  });
  function strike(mesh: Mesh, bits: number) {
    const tyre = damage.get(mesh) ?? { mask: 0, stopped: 0 };
    if ((bits & ~tyre.mask) === 0) return;
    if (!damage.has(mesh)) {
      damage.set(mesh, tyre);
      mesh.onDisposeObservable.addOnce(() => damage.delete(mesh));
    }
    tyre.mask |= bits;
    tyre.stopped = 0;
    set(mesh, tyre.mask);
    s.drive?.jolt(0.29, 0.012);
    s.audio.play({ sound: 'tyre-release', gain: 0.54 }, v => {
      noiseBurst(v, { filter: 'lowpass', fromHz: 5300, toHz: 870, seconds: 0.07, gain: 0.81 });
      noiseBurst(v, { filter: 'highpass', fromHz: 1100, toHz: 4100, seconds: 0.63, gain: 0.22 });
    });
  }
  function deploy(car: DrivenCar, pose: StripPose, speed: number) {
    cooldown = TRY_S;
    if (!s.law?.state().seen || !s.surface?.roads) return;
    const site = spikeSite(s.surface.roads, pose, speed, level);
    if (!site) return;
    hud ??= createSpikeHud();
    model ??= createStripModel(s.scene);
    model.place(site);
    active = {
      site,
      wheels: axles(s, car),
      previous: pose,
      age: 0,
      closing: 0,
      lead: stripRelative(pose, site).ahead,
    };
    cooldown = RETURN_S;
    s.audio.play({ sound: 'spike-alert', gain: 0.32 }, v => {
      for (const at of [0, 0.16])
        tone(v, { at, fromHz: 820, toHz: 620, seconds: 0.16, gain: 0.55 });
    });
  }
  function advance(strip: ActiveStrip, mesh: Mesh, pose: StripPose, grounded: boolean, dt: number) {
    strip.age += dt;
    const { ahead, side } = stripRelative(pose, strip.site);
    const closing =
      strip.closing > 0 ||
      strip.age > LAST_S ||
      ahead < -PASS_M ||
      Math.abs(side) > OUT_M ||
      ahead > strip.lead + OUT_M;
    if (closing) strip.closing += dt;
    if (strip.closing >= REMOVE_S) {
      fold();
      return;
    }
    const extent = closing ? 1 - strip.closing / REMOVE_S : Math.min(1, strip.age / OPEN_S);
    model!.display(strip.age, extent * extent * (3 - 2 * extent));
    if (!closing && extent === 1 && grounded) {
      const contacts = stripContact(strip.site, strip.previous, pose, strip.wheels);
      if (contacts) strike(mesh, contacts);
    }
    strip.previous = pose;
    if (!closing && ahead > 0 && !damage.get(mesh)?.mask) hud!.warn(ahead, strip.lead);
    else if (!damage.get(mesh)?.mask) hud!.hide();
  }
  return (dt: number) => {
    if (dt <= 0) return;
    if (!s.scenarios.police && disabled) return;
    cooldown = Math.max(0, cooldown - dt);
    const car = s.driveActive ? s.drivenCar : null;
    const mesh = car?.mesh ?? null;
    if (mesh !== driver) {
      const old = driver && damage.get(driver);
      if (old) old.stopped = 0;
      fold();
      hud?.hide();
      done = 0;
      driver = mesh;
      if (mesh) s.drive?.setPunctures(flatCount(damage.get(mesh)?.mask ?? 0));
    }
    disabled = !s.scenarios.police;
    if (disabled) {
      if (active) fold();
      for (const [key, tyres] of damage)
        if (tyres.mask) {
          tyres.mask = tyres.stopped = 0;
          set(key, 0);
        }
      done = cooldown = 0;
      hud?.hide();
      return;
    }
    const drive = s.drive;
    if (!car || !mesh || !drive) return;
    const chasing =
      (s.law?.stars() ?? 0) >= 2 &&
      !s.patrolAttempt &&
      !s.sinking?.active() &&
      !s.impacts.kind() &&
      playsRough(s.look.body);
    if (!chasing && active) {
      fold();
      hud?.hide();
    }
    const tyres = damage.get(mesh);
    if (!tyres?.mask && !active && !done && (!chasing || cooldown > 0)) return;
    const pose = drive.pose(),
      motion = drive.motion();
    if (
      chasing &&
      !active &&
      !tyres?.mask &&
      cooldown <= 0 &&
      pose.speed > SPEED_MPS &&
      motion.grounded !== false
    )
      deploy(car, pose, pose.speed);
    if (active) advance(active, mesh, pose, motion.grounded !== false, dt);
    const hit = damage.get(mesh);
    if (hit?.mask) {
      if (serviceTyres(hit, motion.travel, dt)) {
        set(mesh, 0);
        done = DONE_S;
        hud!.done();
      } else hud!.flat(flatCount(hit.mask), hit.stopped);
    } else if (done > 0) {
      done = Math.max(0, done - dt);
      if (!done) hud?.hide();
    }
  };
}
