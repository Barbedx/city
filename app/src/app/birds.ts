// Pigeons on Успенська площа: whether they live now, what they see of the player and the traffic, and how they sound. The behaviour is in nature/birds.
import { listener, shelter } from '../audio/listener';
import type { Voice } from '../audio/synth';
import type { MovingBody } from '../drive/impact-geometry';
import type { Bird, Ground, Spot } from '../nature/birds/bird';
import type { Threat } from '../nature/birds/danger';
import { createFlock, type Flock } from '../nature/birds/pigeons';
import { USPENSKA } from '../nature/birds/squares';
import { clatter, coo } from '../nature/birds/voices';
import { SHELTERS } from '../nature/mix';
import { createBirdLayer } from '../render/city/birds/bird-layer';
import { GROUND_KIND, type GroundKind } from '../render/city/ground-kinds';
import type { Quality } from '../render/quality-levels';
import { drivenSize } from './driving';
import type { PageCity } from './page-city';
import type { Session } from './session';

/** Birds in the flock, and the end of sight, m. */
export const BIRDS: Readonly<Record<Quality, { flock: number; reach: number }>> = {
  low: { flock: 6, reach: 50 },
  medium: { flock: 10, reach: 70 },
  high: { flock: 14, reach: 90 },
};
/** Whether the flock is due is looked at this often, s. */
const LOOK_S = 0.5;
/** While a place loads after the start or a jump, birds may simply be there, s. */
const ARRIVAL_S = 8;
const JUMP_M = 60;
/** Room a bird needs, m. */
const ROOM_M = 0.22;
/** What moves farther away than this frightens nobody, m. */
const THREATS_M = 130;
const NOT_FOR_BIRDS: ReadonlySet<GroundKind> = new Set([
  GROUND_KIND.none,
  GROUND_KIND.asphalt,
  GROUND_KIND.track,
  GROUND_KIND.bank,
]);

const NEAR_VOICE_M = 16;
const FRIGHT_EVERY_S = 2.5;

export interface Birds {
  /** `moving`: the vehicles that moved in this frame. */
  update(dt: number, moving?: readonly MovingBody[]): void;
  /** Draws none until the next update. */
  hide(): void;
}

export function startBirds(s: Session, city: PageCity): void {
  if (s.params.mode === 'build' || s.params.benchmark) return;
  // `?zpOff=birds`: the town without them, to measure what they cost.
  if (new URLSearchParams(location.search).get('zpOff')?.split(',').includes('birds')) return;
  const level = BIRDS[city.quality];
  const layer = createBirdLayer(city.renderer.context, level.flock, level.reach);
  city.renderer.add(layer);

  const { random } = Math;
  const shown: Bird[] = [];
  let flock: Flock | null = null;
  let threats: Threat[] = [];
  let untilLook = 0;
  let sinceArrival = 0;
  let untilTalk = 4;
  /** One clatter for all that start together. */
  let untilFright = 0;
  const eye = { x: Infinity, y: 0, z: Infinity };
  const hunter = { x: 0, z: 0, known: false };

  const square: Ground = {
    heightAt: (x, z) => s.surfaceIndex.heightAt(x, z),
    free: (x, z) => !NOT_FOR_BIRDS.has(city.kindAt(x, z)) && !!s.collision?.isClear(x, z, ROOM_M),
  };

  /** Nobody sees a bird appear there or vanish. */
  function unseen({ x, z }: Spot): boolean {
    const far = Math.hypot(x - eye.x, z - eye.z);
    if (far > level.reach) return true;
    const matrix = s.scene.activeCamera?.getWorldMatrix().m;
    if (!matrix) return true;
    // Row 2 is the axis of view; which way along it the camera looks depends on the handedness.
    const ahead = s.scene.useRightHandedSystem ? -1 : 1;
    const along = ((x - eye.x) * matrix[8]! + (z - eye.z) * matrix[10]!) * ahead;
    return far > 10 && along < -4;
  }

  function look(night: boolean): void {
    const fresh = sinceArrival < ARRIVAL_S;
    const toSquare = Math.hypot(USPENSKA.x - eye.x, USPENSKA.z - eye.z);
    if (flock && (toSquare > level.reach + 45 || (night && fresh) || flock.gone())) flock = null;
    else if (!flock && !night && toSquare < level.reach + 40) {
      const arriving = !fresh && !USPENSKA.spots.every(unseen);
      flock = createFlock(USPENSKA, square, level.flock, arriving, random, eye);
    }
  }

  function person(at: { x: number; y: number; z: number }, dt: number): void {
    const moved = hunter.known && dt > 0;
    const vx = moved ? (at.x - hunter.x) / dt : 0;
    const vz = moved ? (at.z - hunter.z) / dt : 0;
    const real = Math.hypot(vx, vz) < 30;
    const { x, y, z } = at;
    threats.push({ x, y, z, vx: real ? vx : 0, vz: real ? vz : 0, car: null, hunter: true });
    Object.assign(hunter, { x, z, known: true });
  }

  function see(dt: number, moving: readonly MovingBody[]): void {
    threats = [];
    const car = (
      { x, y, z, yaw }: { x: number; y: number; z: number; yaw: number },
      vx: number,
      vz: number,
      size: { length: number; width: number; height?: number },
      own = false,
    ): void => {
      if (Math.hypot(x - eye.x, z - eye.z) > THREATS_M) return;
      const { length, width, height = 1.8 } = size;
      const body = { yaw, halfLength: length / 2, halfWidth: width / 2, height };
      threats.push({ x, y, z, vx, vz, car: body, hunter: own });
    };
    if (s.driveActive && s.drive) {
      const pose = s.drive.pose();
      const { yaw, speed } = pose;
      car(pose, -Math.sin(yaw) * speed, -Math.cos(yaw) * speed, drivenSize(s), true);
      hunter.known = false;
    } else if (s.walk && s.current) person(s.current, dt);
    if (dt > 0)
      for (const { from, to, length, width, height, localDriver } of moving)
        if (!localDriver)
          car(to, (to.x - from.x) / dt, (to.z - from.z) / dt, { length, width, height });
    for (const { to, vx, vz, length, width } of s.friends?.roadCars() ?? [])
      car(to, vx, vz, { length, width });
    for (const { x, y, z } of s.pedestrians?.people() ?? [])
      if (Math.hypot(x - eye.x, z - eye.z) < THREATS_M)
        threats.push({ x, y, z, vx: 0, vz: 0, car: null, hunter: false });
  }

  function sound(name: string, at: Spot, reach: number, gain: number, make: (v: Voice) => void) {
    const ear = listener(s);
    if (!ear) return;
    const far = Math.hypot(
      at.x - ear.x,
      at.z - ear.z,
      ear.y - (square.heightAt(at.x, at.z) ?? ear.y),
    );
    const { gain: through, lowpassHz } = SHELTERS[shelter(s)];
    const level = gain * through * Math.max(0, 1 - far / reach) ** 1.5;
    if (level < 0.002) return;
    s.audio.play({ sound: name, gain: level }, v => {
      const muffle = v.ctx.createBiquadFilter();
      muffle.type = 'lowpass';
      // Far voices lose their edge.
      muffle.frequency.value = Math.min(lowpassHz, 9000 / (1 + far / 30));
      muffle.connect(v.out);
      make({ ...v, out: muffle });
    });
  }

  function speak(dt: number): void {
    untilTalk -= dt;
    untilFright -= dt;
    if (untilTalk > 0) return;
    untilTalk = 3 + random() * 7;
    const near = shown.filter(
      b => !b.flying && Math.hypot(b.x - eye.x, b.z - eye.z) < NEAR_VOICE_M,
    );
    const bird = near[Math.floor(random() * near.length)];
    if (bird) sound('pigeon', bird, NEAR_VOICE_M, 0.05, v => coo(v, random));
  }

  const probe = () => ({
    birds: shown,
    threats: threats.length,
    flock: !!flock,
  });
  const page = window as Window & { __birds?: typeof probe };
  page.__birds = probe;
  s.onDispose(() => {
    if (page.__birds === probe) delete page.__birds;
    s.birds = null;
  });

  s.birds = {
    update(dt, moving = []) {
      const at = s.scene.activeCamera?.globalPosition;
      if (!at || !s.collision) return;
      sinceArrival =
        Math.hypot(at.x - eye.x, at.z - eye.z) > JUMP_M ? 0 : Math.min(sinceArrival + dt, 1e6);
      Object.assign(eye, { x: at.x, y: at.y, z: at.z });
      const night = s.params.time === 'night';
      untilLook -= dt;
      if (untilLook <= 0 || sinceArrival === 0) {
        untilLook = LOOK_S;
        look(night);
      }
      shown.length = 0;
      if (flock) see(dt, moving);
      if (flock) {
        if (flock.update(dt, threats, night)) {
          const from = flock.birds.find(b => b.flying);
          if (from && untilFright <= 0) {
            untilFright = FRIGHT_EVERY_S;
            sound('wings', from, 45, 0.09, v => clatter(v, random));
          }
        }
        shown.push(...flock.birds);
      }
      layer.show(shown);
      speak(dt);
    },
    hide: () => layer.show([]),
  };
}
