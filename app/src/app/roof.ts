// The folding roof of the convertible in the running game: B or «Дах» opens and closes it, also on
// the move. How the pieces travel is in traffic/car-roof.ts.
import { playRoof } from '../audio/street';
import { hasFoldingRoof } from '../traffic/car-roof';
import { carRenderer, type CarBody } from '../traffic/car-renderer';
import { isTextField } from '../ui/escape';
import type { RoofAction } from '../ui/touch-controls';
import type { Session } from './session';
import { createSpawnCar } from './spawn-cars';

/** The roof starts to move up to this speed, km/h. Change it here and nowhere else. Faster than
 * this a roof on its way still arrives, and may only turn back to where it started from. */
export const ROOF_LIMIT_KMH = 60;
/** From closed to open, s. */
const FOLD_S = 7;
const KMH_PER_MPS = 3.6;
const MODEL = 'cabriolet';
/** Where one always waits, from the driving spawn of the map, m east and south. */
const FROM_SPAWN = { x: 14, z: -17 };

/** The body of the driven car if its roof folds. */
function convertible(s: Session): CarBody | undefined {
  const car = s.driveActive ? s.drivenCar : null;
  return car && hasFoldingRoof(car.model) ? carRenderer(s.scene).bodyOf?.(car.mesh) : undefined;
}

/** For a new start of the page; a roof on its way counts as where it is nearest to. */
export const roofIsOpen = (s: Session): boolean => (convertible(s)?.roof ?? 0) >= 0.5;

export interface Roof {
  toggle(): void;
  /** The driven car had its roof open before the page started again. */
  restore(): void;
  /** Once a frame: a roof on its way arrives, also after the driver has left. */
  update(dt: number): void;
}

export function createRoof(s: Session): Roof {
  /** Roofs on their way, where they go and where they started: 0 closed, 1 open. */
  const moving = new Map<CarBody, { to: 0 | 1; from: 0 | 1 }>();
  let seat: CarBody['mesh'] | null = null;
  let seated: CarBody | undefined;
  let told = false;
  const parkOne = createSpawnCar(s, {
    kind: 'hatchback',
    model: MODEL,
    fromSpawn: FROM_SPAWN,
    ready: () => !!s.carLibrary?.spec(MODEL),
  });

  const actionOf = (car: CarBody): RoofAction => {
    const way = moving.get(car);
    if (way) return way.to ? 'roofOpening' : 'roofClosing';
    return car.roof ? 'roofOpen' : 'roofClosed';
  };

  const toggle = (): void => {
    const car = convertible(s);
    if (!car || s.impacts.kind()) return;
    const open = car.roof ?? 0;
    const way = moving.get(car);
    const from = way?.from ?? (open > 0 ? 1 : 0);
    const next = (way?.to ?? from) ? 0 : 1;
    const turnsBack = way !== undefined && next === from;
    if (!turnsBack && Math.abs(s.drive!.pose().speed) * KMH_PER_MPS > ROOF_LIMIT_KMH) {
      s.economy?.say(`Дах рухається на швидкості до ${ROOF_LIMIT_KMH} км/год`);
      return;
    }
    moving.set(car, { to: next, from });
    playRoof(s.audio, Math.max(0.3, Math.abs(next - open) * FOLD_S));
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.code !== 'KeyB' || event.repeat || event.ctrlKey || event.metaKey || event.altKey)
      return;
    if (isTextField(event.target) || s.keyboardOwned()) return;
    toggle();
  };
  addEventListener('keydown', onKeyDown);
  s.onDispose(() => removeEventListener('keydown', onKeyDown));

  return {
    toggle,
    restore() {
      const car = convertible(s);
      if (car) car.roof = 1;
    },
    update(dt) {
      parkOne();
      for (const [car, { to }] of moving) {
        const step = Math.sign(to - (car.roof ?? 0)) * (dt / FOLD_S);
        car.roof = Math.min(1, Math.max(0, (car.roof ?? 0) + step));
        if (car.roof === to || car.mesh.isDisposed()) moving.delete(car);
      }
      const driven = s.driveActive ? (s.drivenCar?.mesh ?? null) : null;
      const sat = driven !== seat;
      if (sat) {
        seat = driven;
        seated = convertible(s);
      }
      s.touchControls.setRoof(seated ? actionOf(seated) : null);
      if (!sat || !seated || told) return;
      told = true;
      const how = s.touchControls.visible ? 'Кнопка «Дах»' : 'B';
      s.economy?.say(`${how} — скласти або закрити дах`);
    },
  };
}
