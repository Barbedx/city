// The five shots on the screen: the score with the task, the strength of the kick, and on a phone
// the button that kicks.
import './kicks.css';
import { GREEN } from '../game/five-shots';
import { mountHud, unmountHud } from './hud-regions';
import { createTouchButton, paintHoldButton } from './touch-buttons';
import { bindHold } from './touch-hold';

export interface KicksHud {
  /** Points of every ball so far; null hides everything. */
  show(state: { points: readonly number[]; of: number; text: string; good?: boolean } | null): void;
  /** Strength of the kick, 0..1; null while nobody winds up. */
  power(share: number | null): void;
  /** What to press now. */
  hint(text: string): void;
  releaseHold(): void;
  dispose(): void;
}

/** What to do now, for the line under the bar. */
export function aimHint(touch: boolean, winding: boolean): string {
  if (winding) return touch ? 'Відпусти на зеленому!' : 'Відпусти, коли смужка зелена!';
  return touch ? 'Веди пальцем, тримай «Удар»' : 'Цілься мишкою, тримай пробіл';
}

export function createKicksHud(options: {
  onHold(down: boolean): void;
  onLeave(): void;
}): KicksHud {
  const div = (cls: string): HTMLDivElement => {
    const node = document.createElement('div');
    node.className = cls;
    return node;
  };
  const score = div('bell-kicks');
  score.id = 'bell-kicks';
  const balls = div('bell-kicks__balls');
  const line = div('bell-kicks__line');
  line.setAttribute('role', 'status');
  const leave = document.createElement('button');
  leave.type = 'button';
  leave.className = 'bell-kicks__leave';
  leave.textContent = '✕';
  leave.title = 'Завершити (Esc)';
  leave.setAttribute('aria-label', 'Завершити удари');
  leave.onclick = () => {
    leave.blur();
    options.onLeave();
  };
  score.append(balls, line, leave);

  const meter = div('bell-kicks-power');
  const bar = div('bell-kicks-power__bar');
  const green = div('bell-kicks-power__green');
  green.style.left = `${GREEN[0] * 100}%`;
  green.style.width = `${(GREEN[1] - GREEN[0]) * 100}%`;
  const mark = div('bell-kicks-power__mark');
  bar.append(green, mark);
  const tip = div('bell-kicks-power__hint');
  meter.append(bar, tip);

  const kick = createTouchButton('kick');
  kick.classList.add('bell-kicks-button');
  const hold = bindHold(kick, options.onHold, down => paintHoldButton(kick, down));

  mountHud(score, 'top-center', { order: -1 });
  mountHud(meter, 'bottom', { order: 5 });
  mountHud(kick, 'bottom-right', { order: 2 });
  const visible = (on: boolean): void => {
    for (const node of [score, meter, kick]) node.hidden = !on;
    document.body.classList.toggle('bell--kicks', on);
  };
  visible(false);

  return {
    show(state) {
      visible(state !== null);
      if (!state) return hold.end();
      const { points, of, text, good } = state;
      balls.replaceChildren(
        ...Array.from({ length: of }, (_, i) => {
          const ball = document.createElement('span');
          const got = points[i];
          ball.textContent = got === undefined ? '⚽' : got ? `+${got}` : '✗';
          ball.dataset.state = got === undefined ? (i === points.length ? 'now' : 'next') : got ? 'goal' : 'miss'; // prettier-ignore
          return ball;
        }),
      );
      line.textContent = text;
      line.toggleAttribute('data-good', good === true);
    },
    power(share) {
      mark.hidden = share === null;
      if (share === null) return;
      mark.style.left = `${share * 100}%`;
      mark.toggleAttribute('data-green', share >= GREEN[0] && share <= GREEN[1]);
    },
    hint(text) {
      if (tip.textContent !== text) tip.textContent = text;
    },
    releaseHold: () => hold.end(),
    dispose() {
      visible(false);
      hold.dispose();
      for (const node of [score, meter, kick]) unmountHud(node);
    },
  };
}
