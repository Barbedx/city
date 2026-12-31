// The suspension in the running game: potholes wear the driven car, a worn one is felt and heard,
// and a car that stops in the bay of a garage is repaired for money.
import { playKnock } from '../audio/street';
import { GARAGE_NAME, garageAt, garagePad, GARAGES, type Garage } from '../drive/garages';
import { missing, REPAIR_PER_S, REPAIR_PRICE, slackOf, wornBy } from '../drive/suspension';
import { createSuspensionStore } from '../drive/suspension-store';
import { createGarageMesh } from '../render/garage-mesh';
import { createSuspensionHud } from '../ui/suspension-hud';
import type { Session } from './session';

const SAVE_EVERY_S = 5;
/** Slower than this a car stands; the work begins after so long, m/s and s. */
const STANDING_MPS = 0.5;
const BEGIN_AFTER_S = 0.8;
/** A knock is the loudest from this speed on, m/s. */
const LOUD_MPS = 8;
const DRAW_M = 150;
const REDRAW_S = 0.5;

export interface Suspension {
  /** A wheel fell into a pothole; `blow` 0…1. */
  wear(blow: number): void;
  /** The road hit the car from below, at this speed. */
  knock(speed: number): void;
  /** Once a frame. */
  update(dt: number): void;
  /** The driven car already drives worse than a new one. */
  worn(): boolean;
}

export function createSuspension(s: Session, storage: Storage | null): Suspension {
  const store = createSuspensionStore(storage);
  const hud = createSuspensionHud();
  const shown = new Map<Garage, ReturnType<typeof createGarageMesh>>();
  let key: string | null = null;
  let health = 1;
  let unsaved = 0;
  let next = 0;
  let bay: Garage | null = null;
  /** Seconds of standing in the bay, hundredths begun and hryvnias paid there. */
  let stood = 0;
  let work = 0;
  let paid = 0;

  const setHealth = (value: number): void => {
    health = value;
    if (key !== null) store.set(key, health);
    s.drive?.setSlack(slackOf(health));
  };

  const say = (text: string): void => s.economy?.say(`${GARAGE_NAME}: ${text}`);

  const repair = (dt: number): void => {
    const { x, z } = s.drive!.pose();
    const at = garageAt(x, z);
    if (at !== bay) {
      bay = at;
      stood = work = paid = 0;
      const due = missing(health) * REPAIR_PRICE;
      if (bay && due > 0) say(`зупиніться, ремонт підвіски ${due} ₴`);
    }
    if (!bay || health >= 1) return;
    stood = s.drive!.motion().travel < STANDING_MPS ? stood + dt : 0;
    if (stood < BEGIN_AFTER_S) return;
    for (work += REPAIR_PER_S * dt; work >= 1 && health < 1; work--) {
      if (!s.economy?.ticket(REPAIR_PRICE)) {
        work = 0;
        if (paid >= 0) say('не вистачає грошей');
        // Said once; money that comes in later is still taken.
        paid = -1;
        break;
      }
      if (paid >= 0) paid += REPAIR_PRICE;
      setHealth(missing(health) > 1 ? health + 0.01 : 1);
    }
    if (health < 1) return;
    say(paid > 0 ? `підвіска як нова, −${paid} ₴` : 'підвіска як нова');
    store.save();
  };

  const draw = (): void => {
    const eye = s.scene.activeCamera?.globalPosition;
    const now = performance.now() / 1000;
    if (!eye || now < next) return;
    next = now + REDRAW_S;
    for (const garage of GARAGES) {
      const near = Math.hypot(garage.x - eye.x, garage.z - eye.z) < DRAW_M;
      const ground = s.surfaceIndex.heightAt(garage.x, garage.z);
      if (near && ground !== null && !shown.has(garage)) {
        const groundAt = (x: number, z: number) => s.surfaceIndex.heightAt(x, z) ?? ground;
        const pad = s.city ? garagePad(garage, s.surfaceIndex.heightAt) : null;
        if (s.city && !pad) continue;
        shown.set(garage, createGarageMesh(s.scene, garage, groundAt, pad));
      } else if (!near) {
        shown.get(garage)?.dispose();
        shown.delete(garage);
      }
    }
  };

  addEventListener('pagehide', store.save);
  s.onDispose(() => {
    store.save();
    removeEventListener('pagehide', store.save);
    shown.forEach(mesh => mesh.dispose());
    hud.dispose();
  });

  return {
    wear(blow) {
      if (key !== null) setHealth(wornBy(health, blow));
    },
    knock(speed) {
      const strength = slackOf(health) * Math.min(1, speed / LOUD_MPS);
      if (strength > 0) playKnock(s.audio, strength);
    },
    worn: () => key !== null && slackOf(health) > 0,
    update(dt) {
      draw();
      const driven = s.driveActive ? (s.drivenCar?.key ?? null) : null;
      if (driven !== key) {
        store.save();
        key = driven;
        bay = null;
        setHealth(key === null ? 1 : store.get(key));
      }
      hud.show(key !== null && s.walk && !s.editor ? health : null);
      if (key === null) return;
      if (s.drive && !s.impacts.kind()) repair(dt);
      unsaved += dt;
      if (unsaved < SAVE_EVERY_S) return;
      unsaved = 0;
      store.save();
    },
  };
}
