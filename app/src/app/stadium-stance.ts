// Where the kicker and the eye stand in a round of five shots (stadium-kicks.ts).
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { toWorld, type Goal, type Spot } from '../game/goal-shot';
import { PLAYER_BODIES } from '../render/avatars/player-wardrobe';
import type { Session } from './session';

/** The eye: this far behind the ball, to its right and above the grass, m. */
const EYE = { behind: 4.2, right: 0.5, up: 1.9 } as const;
/** The kicker waits here, and the standing foot comes down there, m behind and left of the ball. */
const WAIT = { behind: 1.9, left: 0.75 } as const;
const PLANT = { behind: 0.3, left: 0.06 } as const;

/** Unit vectors on the ground from the ball to the aim and to the right of it. */
function line(g: Goal, from: Spot, aim: Spot) {
  const [a, b] = [toWorld(g, from), toWorld(g, aim)];
  const far = Math.hypot(b.x - a.x, b.z - a.z);
  const f = { x: (b.x - a.x) / far, z: (b.z - a.z) / far };
  return { from: a, f, r: { x: -f.z, z: f.x }, yaw: Math.atan2(-f.x, -f.z) };
}

export function createStance(s: Session) {
  const eye = new Vector3();
  const look = new Vector3();
  return {
    view(g: Goal, from: Spot, aim: Spot): void {
      // The eye stays where it is while the player looks about.
      const { from: ball, f, r } = line(g, from, { along: 0, across: 0, up: 0 });
      const { behind, right, up } = EYE;
      eye.set(
        ball.x - f.x * behind + r.x * right,
        ball.y + up,
        ball.z - f.z * behind + r.z * right,
      );
      const to = toWorld(g, aim);
      look.set(to.x, to.y, to.z);
      s.playerCamera.setScene({ eye, aim: look });
    },
    /** Puts the player behind and left of the ball, `share` of the way from waiting to the kick;
     *  returns the place. */
    stand(g: Goal, from: Spot, aim: Spot, share: number): { x: number; z: number } {
      const { from: ball, f, r, yaw } = line(g, from, aim);
      const scale = PLAYER_BODIES[s.look.body].heightM / PLAYER_BODIES.man.heightM;
      const behind = (WAIT.behind + (PLANT.behind - WAIT.behind) * share) * scale;
      const left = (WAIT.left + (PLANT.left - WAIT.left) * share) * scale;
      const x = ball.x - f.x * behind - r.x * left;
      const z = ball.z - f.z * behind - r.z * left;
      s.walker!.place(x, z, yaw);
      s.snapToWalker();
      return { x, z };
    },
  };
}
