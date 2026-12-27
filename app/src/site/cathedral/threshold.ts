// The street walker stays in charge at the threshold. A retreat or a turn away cancels the
// sequence, even if the interior finished loading while the hands were busy.
import type { PlayerInput, PlayerState } from '../../game/state';
import { COVER_S, CROSS_S } from '../../render/avatars/devotion';
import { doorFromStreet, type Door } from './plan';

export interface Visitor {
  scarf(): boolean;
  pray(seconds: number | null): void;
  watch(on: boolean): void;
}

export function createThreshold(visitor: Visitor) {
  let door: Door | null = null;
  let time = 0;
  let scarf = false;
  const cancel = () => {
    if (!door) return;
    door = null;
    visitor.pray(null);
    visitor.watch(false);
  };
  return {
    cancel,
    busy: () => !!door,
    enter(inside: boolean) {
      cancel();
      // Also covers an immediate admission (debug or restored visit).
      visitor.pray(inside ? Infinity : null);
    },
    ready(state: PlayerState, input: PlayerInput | null, dt: number): boolean {
      const next = doorFromStreet(state.x, state.z, state.yaw);
      if (
        !next ||
        (input?.forward ?? 0) < -0.2 ||
        Math.abs(input?.strafe ?? 0) > 0.4 ||
        !state.grounded
      ) {
        cancel();
        return false;
      }
      if (next !== door || scarf !== visitor.scarf()) cancel();
      if (!door) {
        if ((input?.forward ?? 0) <= 0.3) return false;
        door = next;
        time = 0;
        scarf = visitor.scarf();
        visitor.watch(true);
      }
      time += dt;
      visitor.pray(time);
      return time >= CROSS_S + (scarf ? COVER_S : 0);
    },
  };
}
