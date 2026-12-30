// Drinking at a street pump in the running game: the walker steps to its side, presses the lever,
// and the water runs. It costs nothing and changes neither health nor hunger.
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { playPumpLever, playPumpWater, WATER_CHUNK_S } from '../audio/pump';
import type { PlayerInput } from '../game/state';
import { leverShare, PUMP_TIMES, sipShare, type PumpMoment } from '../render/avatars/pump-drink';
import { createPumpWater, type PumpWater } from '../render/pump-water';
import { PIVOT_M, PRESSED_RAD, type PumpPlace } from './pump-things';
import type { Session } from './session';

/** Reach to the middle of a pump, m. */
const REACH_M = 1.5;
/** A pump on a slope, on a roof or under a bridge is not for this walker, m. */
const LEVEL_M = 0.6;
/** Where the drinker stands: this far to the side of the column, m. */
const ASIDE_M = 0.5;
const BODY_M = 0.28;
const APPROACH_S = 0.55;
/** Before the next mouthful, s. */
const PAUSE_S = 1.2;
/** Mouth of the spout and the place of the hand on the lever, m ahead of the column and up. */
export const SPOUT = { ahead: 0.28, up: 0.73 } as const;
const GRIP_M = 0.42;
const DRAIN_M = 0.055;

export interface Pumps {
  /** Once a frame. */
  frame(dt: number): void;
  /** True when a pump owns the action button. */
  prompt(hint: HTMLElement): boolean;
  /** The walker can drink, and the pump is closer than `dist` metres. */
  within(dist: number): boolean;
  /** The action key: starts to drink; false when no pump is concerned. */
  toggle(): boolean;
  /** The first step ends it; may change the input of this tick. */
  steer(sample: PlayerInput): void;
  busy(): boolean;
}

type Place = Pick<PumpPlace, 'x' | 'z' | 'yaw'>;

/** A point `right` of the column and `ahead` of it, where the spout looks. */
export const besidePump = ({ x, z, yaw }: Place, right: number, ahead: number) => ({
  x: x + Math.cos(yaw) * right - Math.sin(yaw) * ahead,
  z: z - Math.sin(yaw) * right - Math.cos(yaw) * ahead,
});

/** The free side of the pump next to the walker: 1 = right of the column, -1 = left, 0 = none. */
export function sideOf(
  pump: Place,
  x: number,
  z: number,
  isClear: (x: number, z: number) => boolean,
) {
  const right = (x - pump.x) * Math.cos(pump.yaw) - (z - pump.z) * Math.sin(pump.yaw);
  const near = right < 0 ? -1 : 1;
  for (const side of [near, -near] as const) {
    const at = besidePump(pump, side * ASIDE_M, 0);
    if (isClear(at.x, at.z)) return side;
  }
  return 0;
}

/** What the body needs to know: it looks at the column from its `side`. */
export function momentAt(side: number, timeS: number): PumpMoment {
  const angle = PRESSED_RAD * leverShare(timeS);
  // The hand lies on the bar, a little over its axis.
  const up = PIVOT_M + 0.065 * Math.cos(angle) - GRIP_M * Math.sin(angle);
  const back = GRIP_M * Math.cos(angle) + 0.065 * Math.sin(angle);
  return {
    timeS,
    spoutLeft: side < 0,
    spout: [-side * SPOUT.ahead, SPOUT.up, ASIDE_M],
    lever: [side * back, up, ASIDE_M],
  };
}

export function createPumps(s: Session): Pumps {
  let water: PumpWater | null = null;
  let active: {
    pump: PumpPlace;
    side: number;
    from: { x: number; z: number };
    yaw: number;
  } | null = null;
  let time = 0;
  let pause = 0;
  let chunk = 0;
  s.onDispose(() => water?.dispose());

  const nearby = () => {
    const { walker, collision } = s;
    if (!walker || !collision || !s.onFoot() || active || pause > 0) return null;
    if (walker.aloft() || walker.riding() || walker.clambering()) return null;
    const { x, y, z, grounded, swimming } = walker.get();
    if (!grounded || swimming) return null;
    for (const pump of s.pumpPlaces) {
      if (Math.hypot(pump.x - x, pump.z - z) > REACH_M || Math.abs(pump.y - y) > LEVEL_M) continue;
      const side = sideOf(pump, x, z, (px, pz) => collision.isClear(px, pz, BODY_M));
      if (side) return { pump, side, from: { x, z } };
    }
    return null;
  };

  function finish(): void {
    if (!active) return;
    active.pump.press(0);
    s.playerCamera.body.pump(null);
    s.playerCamera.setScene(null);
    s.input.setLook(active.yaw, 0);
    active = null;
    pause = PAUSE_S;
  }

  /** From the street, over the spout: the face, both hands and the water. */
  function view({ pump, side }: NonNullable<typeof active>): void {
    const [eye, aim] = [besidePump(pump, side * 0.85, 2.5), besidePump(pump, side * 0.3, 0)];
    s.playerCamera.setScene({
      eye: new Vector3(eye.x, pump.y + 1.5, eye.z),
      aim: new Vector3(aim.x, pump.y + 0.95, aim.z),
    });
  }

  return {
    busy: () => active !== null,
    frame(dt) {
      pause = Math.max(0, pause - dt);
      if (active) {
        const { pump, side, from, yaw } = active;
        const { walker } = s;
        if (!walker || !s.onFoot() || s.stage || s.impacts.kind() || s.law?.detained()) finish();
        else {
          const before = time;
          time += dt;
          if (before < APPROACH_S) {
            const at = besidePump(pump, side * ASIDE_M, 0);
            const share = Math.min(1, time / APPROACH_S);
            walker.place(from.x + (at.x - from.x) * share, from.z + (at.z - from.z) * share, yaw);
          }
          const lever = leverShare(time);
          pump.press(lever);
          s.playerCamera.body.pump(momentAt(side, time));
          const passes = (moment: number): boolean => before < moment && time >= moment;
          if (passes(PUMP_TIMES.press)) playPumpLever(s.audio, true);
          if (passes(PUMP_TIMES.release)) playPumpLever(s.audio, false);
          const runs = time > PUMP_TIMES.water && time < PUMP_TIMES.dry;
          chunk -= dt;
          if (runs && chunk <= 0) {
            chunk = WATER_CHUNK_S;
            playPumpWater(s.audio, sipShare(time) < 0.5);
          }
          if (runs) {
            water ??= createPumpWater(s.scene);
            const { x, z } = besidePump(pump, 0, SPOUT.ahead);
            // The palm stops the stream; without it the water falls into the drain.
            const palm = sipShare(time) < 0.12 && lever > 0.5;
            water.run(x, pump.y + SPOUT.up, z, pump.y + (palm ? SPOUT.up - 0.05 : DRAIN_M));
          }
          if (time >= PUMP_TIMES.end) {
            finish();
            s.economy?.say('Напилися води з колонки');
          }
        }
      }
      water?.update(dt);
    },
    within(dist) {
      const found = nearby();
      return !!found && Math.hypot(found.pump.x - found.from.x, found.pump.z - found.from.z) < dist;
    },
    prompt(hint) {
      if (!nearby()) return false;
      const text = 'G — напитися води';
      if (hint.textContent !== text) hint.textContent = text;
      if (hint.style.display !== '') hint.style.display = '';
      s.touchControls.setCanEnter(true, 'water');
      return true;
    },
    toggle() {
      const found = nearby();
      if (!found || s.keyboardOwned()) return false;
      s.emotes?.stop();
      // To the column from the side it stands on.
      const yaw = found.pump.yaw + (found.side * Math.PI) / 2;
      active = { ...found, yaw };
      time = 0;
      chunk = 0;
      s.input.setLook(yaw, 0);
      view(active);
      return true;
    },
    steer(sample) {
      if (!active) return;
      if (sample.forward || sample.strafe || sample.buttons) finish();
      else sample.yaw = active.yaw;
    },
  };
}
