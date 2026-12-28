// The folding roof of the convertible in the running game: B or «Дах» opens and closes it, also on
// the move. How the pieces travel is in traffic/car-roof.ts.
import { playRoof } from '../audio/street';
import { hasFoldingRoof } from '../traffic/car-roof';
import { carRenderer, type CarBody } from '../traffic/car-renderer';
import { isTextField } from '../ui/escape';
import type { Session } from './session';
import { createSpawnCar } from './spawn-cars';

/** The roof starts to move up to this speed, km/h. Change it here and nowhere else. */
export const ROOF_LIMIT_KMH = 60;
/** From closed to open, s. */
const FOLD_S = 7;
const KMH_PER_MPS = 3.6;
const MODEL = 'cabriolet';
/** Where one always waits, from the driving spawn of the map, m east and south. */
const FROM_SPAWN = { x: 14, z: -17 };

export interface Roof {
  toggle(): void;
  /** Once a frame: a roof on its way arrives, also after the driver has left. */
  update(dt: number): void;
}

export function createRoof(s: Session): Roof {
  /** Roofs on their way and where they go: 0 closed, 1 open. */
  const moving = new Map<CarBody, 0 | 1>();
  let seat: CarBody['mesh'] | null = null;
  let told = false;
  const parkOne = createSpawnCar(s, {
    kind: 'hatchback',
    model: MODEL,
    fromSpawn: FROM_SPAWN,
    ready: () => !!s.carLibrary?.spec(MODEL),
  });

  const body = (): CarBody | undefined => {
    const car = s.driveActive ? s.drivenCar : null;
    return car && hasFoldingRoof(car.model) ? carRenderer(s.scene).bodyOf?.(car.mesh) : undefined;
  };

  const toggle = (): void => {
    const car = body();
    if (!car || s.impacts.kind()) return;
    const open = car.roof ?? 0;
    const way = moving.get(car);
    if (way === undefined && Math.abs(s.drive!.pose().speed) * KMH_PER_MPS > ROOF_LIMIT_KMH) {
      s.economy?.say(`Дах рухається на швидкості до ${ROOF_LIMIT_KMH} км/год`);
      return;
    }
    const next = way === undefined ? (open > 0 ? 0 : 1) : way ? 0 : 1;
    moving.set(car, next);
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
    update(dt) {
      parkOne();
      for (const [car, way] of moving) {
        const step = Math.sign(way - (car.roof ?? 0)) * (dt / FOLD_S);
        car.roof = Math.min(1, Math.max(0, (car.roof ?? 0) + step));
        if (car.roof === way || car.mesh.isDisposed()) moving.delete(car);
      }
      const driven = s.driveActive ? (s.drivenCar?.mesh ?? null) : null;
      if (driven === seat) return;
      seat = driven;
      const folds = body() !== undefined;
      s.touchControls.setRoof(folds);
      if (!folds || told) return;
      told = true;
      const how = s.touchControls.visible ? 'Кнопка «Дах»' : 'B';
      s.economy?.say(`${how} — скласти або закрити дах`);
    },
  };
}
