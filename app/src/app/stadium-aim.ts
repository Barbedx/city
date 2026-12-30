// The hands of a round of five shots (stadium-kicks.ts): the mouse, the finger and the arrows turn
// the aim, a held button winds the kick up.
import { powerAfter } from '../game/five-shots';
import { mouthOf, type Spot } from '../game/goal-shot';
import type { Session } from './session';

/** The way a look moves the aim, m per rad; the arrows, m/s. */
const AIM_M_PER_RAD = 8;
const AIM_MPS = 3;
/** How far beside and above the goal one can look, m. */
const BESIDE_M = 1.5;
const ABOVE_M = 1.4;
const ARROWS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1],
  KeyA: [-1, 0], KeyD: [1, 0], KeyW: [0, 1], KeyS: [0, -1],
}; // prettier-ignore

const clamp = (n: number, low: number, high: number): number => Math.min(high, Math.max(low, n));

export interface KickAimOptions {
  /** A round goes on. */
  playing(): boolean;
  /** The ball waits for a kick. */
  ready(): boolean;
  /** The button came up. */
  onKick(power: number): void;
}

export function createKickAim(s: Session, { playing, ready, onKick }: KickAimOptions) {
  /** When the button went down, ms; null while nobody winds up. */
  let heldSince: number | null = null;
  const arrows = new Set<string>();
  const power = (): number | null =>
    heldSince === null ? null : powerAfter((performance.now() - heldSince) / 1000);
  const drop = (): void => {
    heldSince = null;
  };
  const hold = (down: boolean): void => {
    if (!ready() || s.keyboardOwned()) return drop();
    if (down) heldSince ??= performance.now();
    else if (heldSince !== null) {
      const kicked = power()!;
      drop();
      onKick(kicked);
    }
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    if (!playing() || s.keyboardOwned() || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.code in ARROWS) arrows.add(event.code);
    if (event.code === 'Space' && !event.repeat) hold(true);
  };
  const onKeyUp = (event: KeyboardEvent): void => {
    arrows.delete(event.code);
    if (event.code === 'Space') hold(false);
  };
  const onDown = (event: PointerEvent): void => {
    const locked = document.pointerLockElement === s.canvas;
    if (event.pointerType === 'mouse' && event.button === 0 && locked) hold(true);
  };
  const onUp = (event: PointerEvent): void => {
    if (event.pointerType === 'mouse' && event.button === 0) hold(false);
  };
  const letGo = (): void => {
    drop();
    arrows.clear();
  };
  addEventListener('keydown', onKeyDown);
  addEventListener('keyup', onKeyUp);
  addEventListener('blur', letGo);
  s.canvas.addEventListener('pointerdown', onDown);
  addEventListener('pointerup', onUp);

  return {
    hold,
    /** Forgets a button that is down: no kick comes of it. */
    drop,
    /** Strength of a kick let go now; null while nobody winds up. */
    power,
    /** Moves the aim by what the hands did since the last frame. */
    steer(aim: Spot, width: number, dt: number): void {
      const { yaw, pitch } = s.input.getLook();
      s.input.setLook(0, 0);
      s.input.takeTouchLookDelta();
      let across = -yaw * AIM_M_PER_RAD;
      let up = pitch * AIM_M_PER_RAD;
      for (const code of arrows) {
        across += ARROWS[code]![0] * AIM_MPS * dt;
        up += ARROWS[code]![1] * AIM_MPS * dt;
      }
      const { half, top } = mouthOf(width);
      aim.across = clamp(aim.across + across, -half - BESIDE_M, half + BESIDE_M);
      aim.up = clamp(aim.up + up, 0.1, top + ABOVE_M);
    },
    dispose(): void {
      removeEventListener('keydown', onKeyDown);
      removeEventListener('keyup', onKeyUp);
      removeEventListener('blur', letGo);
      s.canvas.removeEventListener('pointerdown', onDown);
      removeEventListener('pointerup', onUp);
    },
  };
}
