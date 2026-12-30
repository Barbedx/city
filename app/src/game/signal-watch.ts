// Did a car obey a traffic light? Pure. It speaks only when there is no doubt: the driver keeps
// the benefit of a lamp that has just changed, of amber that came too late to brake, of a car
// that waited over the line, and of a push from behind. The rules: пп. 8.7.3, 8.10, 8.11 ПДР.
import { ZEBRA_HALF_M } from '../drive/speed-bumps';
import type { Gate, RoadRules } from '../traffic/road-rules';
import { signalColor, type SignalColor } from '../traffic/signal-phase';

/** The nose of the car; `yaw = 0` looks to -z. */
export interface Nose {
  x: number;
  z: number;
  yaw: number;
  /** Signed, m/s. */
  speed: number;
}

export type SignalNews =
  | { kind: 'red' | 'amber' | 'zebra' }
  /** The junction is behind; `junction` tells one from another. */
  | { kind: 'passed'; junction: number };

const NEAR_M = 90;
/** Came along the street the light is for, and not beside it. */
const CAME_M = 30;
const ALIGNED = 0.6;
const BESIDE_M = 2;
/** Who cuts the corner of a left turn has turned that far on the line. */
const TURNED = -0.2;
/** Driven past the line, over its zebra, the car has entered the junction, m. */
const ENTERED_M = 6;
/** Within this of the middle a car is on the junction, m. */
const JUNCTION_M = 14;
/** Red counts only when it was red that long before and stays so that long after, s. */
const RED_BEFORE_S = 0.5;
const RED_AFTER_S = 0.3;
/** A calm stop from amber: the time to react, s, and the braking, m/s². */
const REACT_S = 1;
const CALM_MPS2 = 2;
/** Standing with the nose this far over the line is standing on the zebra, m. */
const ON_ZEBRA_M = 2.5;
const STANDING_MPS = 0.3;
/** Farther in one step is no driving, m. */
const JUMP_M = 10;
/** A blow excuses the driver for so long, s. */
const PUSHED_S = 3;

interface Approach {
  along: number;
  /** Has driven towards the line on its own street. */
  came: boolean;
  /** Driven since the line, m. */
  past: number;
  color: SignalColor;
  /** When amber came there was room to brake calmly. */
  couldStop: boolean;
  /** Set once the nose is over the line. */
  crossed: 'red' | 'amber' | 'free' | null;
  /** Stands on the zebra, already told. */
  told: boolean;
}

export interface SignalWatch {
  /** Once a frame while the car is driven; `timeS` is the clock of the lights. */
  update(nose: Nose, timeS: number): SignalNews[];
  /** Something hit the car. */
  pushed(timeS: number): void;
  reset(): void;
}

export function createSignalWatch(
  rules: Pick<RoadRules, 'forNear' | 'gates' | 'zebras'>,
): SignalWatch {
  const seen = new Map<Gate, Approach>();
  const zebraAhead = new Map<Gate, boolean>();
  const arms = new Map<number, Gate[]>();
  for (const gate of rules.gates) {
    if (gate.kind !== 'stop' || !gate.signal) continue;
    const { offsetS } = gate.signal;
    arms.set(offsetS, [...(arms.get(offsetS) ?? []), gate]);
  }
  const middles = [...arms].map(([id, gates]) => ({
    id,
    x: gates.reduce((sum, gate) => sum + gate.x, 0) / gates.length,
    z: gates.reduce((sum, gate) => sum + gate.z, 0) / gates.length,
  }));
  /** The junction the car is on. */
  let on: number | null = null;
  let last: Nose | null = null;
  let pushedAt = -Infinity;

  const hasZebra = (gate: Gate): boolean => {
    let has = zebraAhead.get(gate);
    if (has === undefined) {
      has = rules.zebras.some(zebra => {
        const along = (zebra.x - gate.x) * gate.hx + (zebra.z - gate.z) * gate.hz;
        const beside = Math.abs((zebra.x - gate.x) * gate.hz - (zebra.z - gate.z) * gate.hx);
        return along > 0 && along - ZEBRA_HALF_M < ON_ZEBRA_M && beside < gate.half;
      });
      zebraAhead.set(gate, has);
    }
    return has;
  };

  const reset = (): void => {
    seen.clear();
    on = null;
    last = null;
  };

  return {
    reset,
    pushed: timeS => void (pushedAt = timeS),
    update(nose, timeS) {
      if (last && Math.hypot(nose.x - last.x, nose.z - last.z) > JUMP_M) reset();
      const step = last ? Math.hypot(nose.x - last.x, nose.z - last.z) * Math.sign(nose.speed) : 0;
      last = { ...nose };
      const news: SignalNews[] = [];
      for (const gate of seen.keys())
        if (Math.hypot(gate.x - nose.x, gate.z - nose.z) > NEAR_M * 1.5) seen.delete(gate);
      rules.forNear(nose.x, nose.z, NEAR_M, gate => {
        const { signal } = gate;
        if (gate.kind !== 'stop' || !signal) return;
        const dx = nose.x - gate.x;
        const dz = nose.z - gate.z;
        const along = dx * gate.hx + dz * gate.hz;
        const colorAt = (t: number): SignalColor => signalColor(t, signal.offsetS, signal.axis);
        const color = colorAt(timeS);
        let car = seen.get(gate);
        if (!car) {
          car = {
            along,
            came: false,
            past: 0,
            color,
            couldStop: false,
            crossed: null,
            told: false,
          };
          seen.set(gate, car);
          return;
        }
        const before = car.along;
        car.along = along;
        if (color === 'amber' && car.color !== 'amber') {
          const room = -along - Math.abs(nose.speed) * REACT_S;
          car.couldStop = room > 0 && nose.speed ** 2 / (2 * room) < CALM_MPS2;
        }
        car.color = color;
        const surelyRed =
          color === 'red' &&
          colorAt(timeS - RED_BEFORE_S) === 'red' &&
          colorAt(timeS + RED_AFTER_S) === 'red';
        const aligned = -Math.sin(nose.yaw) * gate.hx - Math.cos(nose.yaw) * gate.hz;
        const beside = Math.abs(dx * gate.hz - dz * gate.hx) > gate.half + BESIDE_M;
        if (along < 0) {
          if (along < -CAME_M || beside) car.came = false;
          else if (aligned >= ALIGNED && nose.speed > 0) car.came = true;
          car.crossed = null;
          car.past = 0;
          car.told = false;
          return;
        }
        if (before < 0) {
          if (nose.speed <= 0 || !car.came || aligned < TURNED || beside) return;
          const free = timeS - pushedAt < PUSHED_S;
          car.crossed =
            !free && surelyRed
              ? 'red'
              : !free && color === 'amber' && car.couldStop
                ? 'amber'
                : 'free';
        }
        if (!car.crossed) return;
        car.past += step;
        if (car.past >= ENTERED_M) {
          // Whoever stopped over the line and went on with green has not run a red light.
          if (car.crossed === 'red' && surelyRed) news.push({ kind: 'red' });
          else if (car.crossed === 'amber') news.push({ kind: 'amber' });
          car.crossed = null;
        } else if (
          car.crossed === 'red' &&
          !car.told &&
          along >= ON_ZEBRA_M &&
          Math.abs(nose.speed) < STANDING_MPS &&
          hasZebra(gate)
        ) {
          car.told = true;
          news.push({ kind: 'zebra' });
        }
      });
      const here =
        middles.find(({ x, z }) => Math.hypot(x - nose.x, z - nose.z) < JUNCTION_M)?.id ?? null;
      if (on !== null && here !== on) news.push({ kind: 'passed', junction: on });
      on = here;
      return news;
    },
  };
}
