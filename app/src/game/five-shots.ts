// «У дев’ятку»: five balls, one goal, no keeper. Where each ball lies, where to put it, what counts
// and what is said. Pure; the ball flies in goal-shot.ts, the running game is app/stadium-kicks.ts.
import { launch, BALL_M, mouthOf, type Ending, type Spot } from './goal-shot';

/** A part of the mouth, m: across to the right, up from the grass. */
export interface Target {
  left: number;
  right: number;
  low: number;
  high: number;
}
export interface Attempt {
  /** The ball on the grass, m before the goal line and to the right of its middle. */
  ahead: number;
  across: number;
  /** What to do, for the player. */
  task: string;
  targets(width: number): readonly Target[];
}

/** Corners of the mouth a child can hit, m. */
const CORNER_M = 1.6;
const LOW_M = 1.1;
const NINE = { wide: 1.4, high: 0.95 };
const BAND_M = 0.85;

const corner = (width: number, side: -1 | 1): Target => {
  const { half } = mouthOf(width);
  return side < 0
    ? { left: -half, right: CORNER_M - half, low: 0, high: LOW_M }
    : { left: half - CORNER_M, right: half, low: 0, high: LOW_M };
};

export const ATTEMPTS: readonly Attempt[] = [
  { ahead: 11, across: 0, task: 'Низом у правий кут', targets: width => [corner(width, 1)] },
  { ahead: 13, across: -6, task: 'У дальній кут', targets: width => [corner(width, 1)] },
  { ahead: 13, across: 6, task: 'У дальній кут', targets: width => [corner(width, -1)] },
  {
    ahead: 17,
    across: 0,
    task: 'Під поперечину',
    targets(width) {
      const { half, top } = mouthOf(width);
      return [{ left: -half, right: half, low: top - BAND_M, high: top }];
    },
  },
  {
    ahead: 21,
    across: 0,
    task: 'У будь-яку «дев’ятку»',
    targets(width) {
      const { half, top } = mouthOf(width);
      const [low, high] = [top - NINE.high, top];
      return [
        { left: -half, right: NINE.wide - half, low, high },
        { left: half - NINE.wide, right: half, low, high },
      ];
    },
  },
];

export const GOAL_POINTS = 1;
export const TARGET_POINTS = 2;
export const MOST_POINTS = ATTEMPTS.length * (GOAL_POINTS + TARGET_POINTS);

export const inTarget = (targets: readonly Target[], at: Spot | null): boolean =>
  !!at &&
  targets.some(
    ({ left, right, low, high }) =>
      at.across >= left && at.across <= right && at.up >= low && at.up <= high,
  );

/** The strength runs up and down while the button is held, s each way. */
const SWING_S = 1.1;
export const powerAfter = (heldS: number): number => {
  const turn = (Math.max(0, heldS) / SWING_S) % 2;
  return turn <= 1 ? turn : 2 - turn;
};
/** Kicked with this strength the ball goes where the player looks; the bar is green round it. */
export const RIGHT_POWER = 0.6;
export const GREEN = [0.52, 0.68] as const;
const SLOWEST_MPS = 10;
const FASTEST_MPS = 30;
export const speedOf = (power: number): number => SLOWEST_MPS + (FASTEST_MPS - SLOWEST_MPS) * power;

/** The way starts so, m/s, when the player looks at `aim` and kicks with `power`. */
export const speedAt = (from: Spot, aim: Spot, power: number): Spot =>
  launch(from, aim, speedOf(power), speedOf(RIGHT_POWER));

/** The drawn part of the way, in points this far apart, s. */
const WAY = { points: 9, everyS: 0.035 } as const;
const HALF_G = 4.905;
/** Only the beginning of the way: the rest is up to the player. */
export function wayOf(from: Spot, aim: Spot, power: number): Spot[] {
  const v = speedAt(from, aim, power);
  return Array.from({ length: WAY.points }, (_, i) => {
    const t = (i + 1) * WAY.everyS;
    return {
      along: from.along + v.along * t,
      across: from.across + v.across * t,
      up: from.up + v.up * t - HALF_G * t * t,
    };
  });
}

export interface Result {
  points: number;
  text: string;
}

const centimetres = (metres: number): string => {
  const cm = Math.max(1, Math.round(metres * 100));
  return cm < 100 ? `${cm} см` : `${(cm / 100).toFixed(1).replace('.', ',')} м`;
};

export function resultOf(
  ending: Ending,
  shot: { crossing: Spot | null; missedBy: number; knocks: number },
  targets: readonly Target[],
): Result {
  const { crossing, missedBy, knocks } = shot;
  if (ending === 'goal') {
    if (inTarget(targets, crossing))
      return { points: GOAL_POINTS + TARGET_POINTS, text: 'Гол у ціль! +3' };
    return { points: GOAL_POINTS, text: knocks ? 'Від штанги — і гол! +1' : 'Гол! +1' };
  }
  if (ending === 'wood') return { points: 0, text: 'Штанга! Ще б трішки' };
  if (ending === 'short') return { points: 0, text: 'Слабко: м’яч не докотився' };
  if (ending === 'over') return { points: 0, text: `Вище на ${centimetres(missedBy)}` };
  const side = (crossing?.across ?? 0) < 0 ? 'Лівіше' : 'Правіше';
  return { points: 0, text: `${side} на ${centimetres(missedBy)}` };
}

export function verdict(points: number): string {
  if (points === MOST_POINTS) return 'П’ятнадцять із п’ятнадцяти! Краще не буває.';
  if (points >= 11) return 'Оце влучність! Воротам потрібен відпочинок.';
  if (points >= 6) return 'Добре б’єш. Тепер цілься в мішень.';
  if (points > 0) return 'Гол є! Відпускай, коли смужка зелена.';
  return 'Ворота вціліли. Спробуй ще: цілься й відпускай на зеленому.';
}

/** Middle of the ball on the grass of an attempt. */
export const ballOf = ({ ahead, across }: Attempt, grass = 0): Spot => ({
  along: -ahead,
  across,
  up: grass + BALL_M,
});
