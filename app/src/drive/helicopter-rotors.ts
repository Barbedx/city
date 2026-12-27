// Spins the rotors up and down; at speed the blades give way to a soft blurred disc.
import { followShare } from '../game/motion';
import type { HelicopterModel } from './helicopter-model';

const MAX_IDLE_RAD_S = 0.35;
const MAX_ACTIVE_RAD_S = 22;
const SPOOL_PER_S = 1.6;
/** Blades start to fade at this share of full speed and the disc takes over. */
const BLUR_FROM = 0.45;
const BLUR_TO = 0.85;
const BLADES_LEFT = 0.3;
const TAIL_RATIO = 1.7;

export interface HelicopterRotors {
  reset(): void;
  update(dt: number, running: boolean): void;
}

export function createHelicopterRotors(model: HelicopterModel): HelicopterRotors {
  let angle = 0;
  let speed = 0;
  let previousBlur = -1;
  return {
    reset() {
      speed = angle = 0;
      previousBlur = -1;
      this.update(0, false);
    },
    update(dt, running) {
      const target = running ? MAX_ACTIVE_RAD_S : MAX_IDLE_RAD_S;
      const change = (target - speed) * followShare(SPOOL_PER_S, dt);
      // Integrate the same exponential used for speed over this frame.
      angle += target * dt - change / SPOOL_PER_S;
      speed += change;
      model.mainRotor.rotation.y = angle;
      model.tailRotor.rotation.x = angle * TAIL_RATIO;
      const blur = Math.min(
        1,
        Math.max(0, (speed / MAX_ACTIVE_RAD_S - BLUR_FROM) / (BLUR_TO - BLUR_FROM)),
      );
      if (blur === previousBlur) return;
      previousBlur = blur;
      for (const blades of model.blades) blades.visibility = 1 - blur * (1 - BLADES_LEFT);
      for (const disc of model.discs) {
        disc.setEnabled(blur > 0.02);
        disc.visibility = blur;
      }
    },
  };
}
