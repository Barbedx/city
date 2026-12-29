// What the jump does here: over the fence, onto a roof or a car, down from it. The hint on a
// computer, the caption of the jump button on a phone. Where nothing can be climbed the jump says why.
import type { ClimbRefusal, ClimbWay } from '../drive/context/climb-over';
import type { Session } from './session';

/** The way is looked for this often, s. */
const LOOK_EVERY_S = 0.15;
const TEXT: Record<ClimbWay, string> = {
  over: 'Пробіл — перелізти',
  up: 'Пробіл — залізти',
  down: 'Пробіл — злізти',
};
/** The same words come again only after this long, s. */
const SAY_AGAIN_S = 4;

const metres = (m: number): string => m.toFixed(1).replace('.', ',');
function whyNot({ bar, height }: ClimbRefusal): string {
  if (bar === 'high') return `Зависоко: ${metres(height)} м, руками не дістати`;
  if (bar === 'steep') return 'Надто круто: там не встояти';
  if (bar === 'small') return 'Нагорі немає де стати';
  return 'Щось заважає: спробуйте трохи збоку';
}

export interface ClimbHint {
  frame(dt: number): void;
  /** Text for the shared hint; null = nothing to climb, or the button says it. */
  text(): string | null;
}

export function createClimbHint(s: Session): ClimbHint {
  let way: ClimbWay | null = null;
  let lookIn = 0;
  let turning = false;
  let said = '';
  let silentS = 0;
  return {
    frame(dt) {
      const { walker } = s;
      const free = !!walker && s.onFoot() && !s.stage && !s.impacts.kind();
      const busy = free && walker.clambering();
      silentS -= dt;
      const refusal = walker?.takeRefusal();
      if (free && refusal) {
        const line = whyNot(refusal);
        if (line !== said || silentS <= 0) s.economy?.say(line);
        said = line;
        silentS = SAY_AGAIN_S;
      }
      // Out of the own eyes the look turns with the body, and stays there afterwards.
      if ((busy || turning) && s.current && s.playerCamera.shown === 'first')
        s.input.setLook(s.current.yaw, s.input.getLook().pitch);
      turning = busy;
      if ((lookIn -= dt) > 0 && free && !busy) return;
      lookIn = LOOK_EVERY_S;
      way = free && !busy ? walker.climbAhead() : null;
      s.touchControls.setJump(way);
    },
    text: () => (way && !s.touchControls.visible ? TEXT[way] : null),
  };
}
