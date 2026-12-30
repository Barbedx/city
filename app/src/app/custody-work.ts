// The yard of the station while the player works there: the vest, the arrow, the officer who
// explains and asks, sparks and flying things, the clocks of idling and of running away. The two
// works are yard-litter.ts and yard-stones.ts.
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { noiseBurst, tone } from '../audio/synth';
import {
  AWAY_S,
  IDLE_MOST_S,
  inYard,
  WARN_AFTER_S,
  WORK_STAND,
  type Spot,
} from '../police/community-work';
import type { Question } from '../police/litter';
import type { PlayerLook } from '../render/avatars/player-look';
import { PLAYER_BODIES } from '../render/avatars/player-wardrobe';
import { BLANK_ART } from '../render/avatars/wardrobe-art';
import { createHolidayThings, type Placed } from '../render/holiday-mesh';
import { toLocal, toWorld, yawOf } from '../site/police/plan';
import type { Asked, Progress } from '../ui/custody-hud';
import { arrowTo } from '../ui/way-arrow';
import type { Session } from './session';

const OFFICER_SEED = 424243;
const OFFICER_AT = { u: 8.3, v: -2.6 };
/** The way out of the yard for people. */
const GATE = { u: 10, v: -8.4 };
/** A line of the officer stays this long, s. */
const LINE_S = 4;
/** So many questions in one work, and the officer answers one himself after this long, s. */
const QUESTIONS_MOST = 2;
const QUESTION_S = 20;
/** The arrow hangs this high over something low, m, and swings this much. */
export const ARROW_M = 0.8;
const SWING_M = 0.12;
/** A thing flies this long, s, in an arc this high, m. */
export const FLY_S = 0.4;
const ARC_M = 0.7;
/** Sparks go out in this time, s. */
const SPARK_S = 0.5;
/** The front of a thing looks to the street. */
const YARD_YAW = yawOf(0, 1);

/** The player's own clothes under a yellow work vest. */
export const workLook = (look: PlayerLook): PlayerLook => ({
  ...look,
  outer: 'jacket',
  back: 'none',
  bag: 'none',
  dyes: { ...look.dyes, outer: '#e8f23a' },
  trims: { ...look.trims, outer: '#e3e9ec' },
  art: { ...look.art, outer: { ...BLANK_ART, pattern: 'stripes', trim: '#e3e9ec' } },
});

/** What the yard gives to the work in it. */
export interface Yard {
  readonly s: Session;
  where(): Spot;
  ground(at: Spot, up?: number): Vector3;
  /** The right hand. */
  hand(): Vector3;
  /** Whether the player can work now: in the yard, on their feet, with no question to answer. */
  free(): boolean;
  /** Nothing was done for so long, s. */
  idleS(): number;
  /** Something was done. */
  worked(): void;
  note(hz: number, at?: number): void;
  /** A blow on stone; `broken`: it falls apart. */
  thud(broken: boolean): void;
  spark(at: Vector3, delayS?: number): void;
  /** To null: into the hand, wherever it is. */
  fly(shape: string, from: Vector3, to: Vector3 | null, delayS?: number): void;
  /** A line of the officer; empty takes the last one away. */
  say(text: string): void;
  ask(questions: readonly Question[]): void;
}

export interface YardJob {
  /** The verb of the last warning. */
  readonly idler: string;
  start(yard: Yard): void;
  step(dt: number): void;
  draw(
    show: (shape: string, at: Vector3, yaw?: number, tilt?: number) => void,
    over: boolean,
  ): void;
  /** Where to go, and how high the arrow hangs there. */
  goal(): { at: Spot; up: number } | null;
  done(): boolean;
  asked(): Asked | null;
  answer(index: number): void;
  caption(): string;
  praise(): string;
  progress(): Progress;
  /** The places that shine at the end. */
  places(): readonly Spot[];
  dispose?(): void;
}

export interface YardWork {
  /** Puts the player where the work begins. */
  stand(): void;
  /** One step; true when the work is done, or when the player has not worked for too long. */
  step(dt: number): boolean;
  /** Seconds left to come back through the gate; null in the yard. */
  away(): number | null;
  /** Nothing was done for too long. */
  idle(): boolean;
  caption(): string;
  /** What the player has to answer now: the work, or a question of the officer. */
  asked(): Asked | null;
  answer(index: number): void;
  /** The key of a work with one button. */
  strike(): void;
  progress(): Progress;
  cheer(): void;
  dispose(): void;
}

interface Flight {
  shape: string;
  from: Vector3;
  to: Vector3 | null;
  /** Below zero it waits. */
  timeS: number;
}

export function createYardWork(s: Session, job: YardJob): YardWork {
  const things = createHolidayThings(s.scene);
  const walker = s.walker!;
  const { body } = s.playerCamera;
  let flights: Flight[] = [];
  let sparks: { at: Vector3; timeS: number }[] = [];
  let timeS = 0;
  let awayS = 0;
  let idleS = 0;
  let line = '';
  let lineS = 0;
  let question: { of: Question; timeS: number } | null = null;
  let questions = Math.floor(Math.random() * 100);
  const lastQuestion = questions + QUESTIONS_MOST;
  /** The work is over. */
  let over = false;
  let target: { x: number; z: number } | null = null;
  const palm = new Vector3();
  const turn = new Quaternion();

  const stand = (): void => {
    const { x, z } = toWorld(WORK_STAND.u, WORK_STAND.v);
    const yaw = yawOf(1, -0.4);
    walker.place(x, z, yaw);
    s.snapToWalker();
    s.input.setLook(yaw, -0.1);
    s.refreshStreaming();
    s.playerCamera.borrow('third');
  };
  stand();
  s.playerCamera.setLook(workLook(s.look));
  const post = toWorld(OFFICER_AT.u, OFFICER_AT.v);
  let officer = s.pedestrians?.addOfficer(OFFICER_SEED, post.x, post.z) ?? null;
  officer?.place(post.x, post.z, yawOf(1, -1));

  const where = (): Spot => toLocal(walker.get().x, walker.get().z);
  const ground = ({ u, v }: Spot, up = 0): Vector3 => {
    const { x, z } = toWorld(u, v);
    return new Vector3(x, walker.groundAt(x, z) + up, z);
  };
  const hand = (): Vector3 => {
    if (body.handAt(0, palm, turn)) return palm;
    const { x, y, z } = walker.get();
    return palm.set(x, y + PLAYER_BODIES[s.look.body].heightM * 0.45, z);
  };
  const note = (hz: number, at = 0): void =>
    void s.audio.play({ sound: 'litter', gain: 0.3 }, voice =>
      tone(voice, { type: 'triangle', fromHz: hz, toHz: hz * 1.5, seconds: 0.14, gain: 0.5, at }),
    );
  const say = (text: string): void => {
    line = text;
    lineS = text ? LINE_S : 0;
  };
  const closeQuestion = (text: string): void => {
    question = null;
    idleS = 0;
    say(text);
  };

  job.start({
    s,
    where,
    ground,
    hand,
    free: () => !over && !question && awayS === 0 && s.onFoot() && !s.impacts.kind(),
    idleS: () => idleS,
    worked: () => void (idleS = 0),
    note,
    thud: broken =>
      void s.audio.play({ sound: 'stone', gain: broken ? 0.8 : 0.5 }, voice => {
        tone(voice, { fromHz: 150, toHz: 55, seconds: 0.12, gain: 0.8 });
        tone(voice, { type: 'triangle', fromHz: 1900, toHz: 1500, seconds: 0.07, gain: 0.25 });
        const seconds = broken ? 0.55 : 0.09;
        noiseBurst(voice, { filter: 'lowpass', fromHz: 2600, toHz: 300, seconds, gain: 0.7 });
      }),
    spark: (at, delayS = 0) => void sparks.push({ at, timeS: -delayS }),
    fly: (shape, from, to, delayS = 0) => void flights.push({ shape, from, to, timeS: -delayS }),
    say,
    ask(list) {
      if (questions < lastQuestion) question = { of: list[questions++ % list.length]!, timeS: 0 };
    },
  });

  const draw = (): void => {
    const shown: Placed[] = [];
    const show = (shape: string, { x, y, z }: Vector3, yaw = YARD_YAW, tilt = 0): void =>
      void shown.push({ shape, x, y, z, yaw, tilt: [tilt, 0] });
    job.draw(show, over);
    for (const { shape, from, to, timeS: t } of flights) {
      if (t < 0) continue;
      const share = Math.min(1, t / FLY_S);
      const at = Vector3.Lerp(from, to ?? hand(), share);
      at.y += Math.sin(share * Math.PI) * ARC_M;
      show(shape, at, share * 5);
    }
    for (const { at, timeS: t } of sparks) {
      if (t < 0) continue;
      for (let i = 0; i < 6; i++) {
        const angle = (i / 6) * Math.PI * 2;
        const far = (t / SPARK_S) * 0.8;
        const up = 0.3 + Math.sin((t / SPARK_S) * Math.PI) * 0.7;
        show('spark', at.add(new Vector3(Math.cos(angle) * far, up, Math.sin(angle) * far)), angle);
      }
    }
    const next = over || question ? null : awayS > 0 ? { at: GATE, up: ARROW_M } : job.goal();
    target = next && toWorld(next.at.u, next.at.v);
    if (next) show('arrowDown', ground(next.at, next.up + Math.sin(timeS * 4) * SWING_M));
    things.set(shown);
  };
  draw();

  const way = (): string => {
    const camera = s.scene.activeCamera;
    return target && camera ? arrowTo(walker.get(), camera.getForwardRay().direction, target) : '';
  };
  const answer = (index: number): void => {
    if (!question) {
      if (awayS === 0) job.answer(index);
      return;
    }
    const { right, fact, answers } = question.of;
    if (!answers[index]) return;
    const good = index === right;
    note(good ? 784 : 262);
    closeQuestion(good ? `✅ ${fact}` : `👮 «Майже! ${fact}»`);
  };

  return {
    stand,
    step(dt) {
      timeS += dt;
      lineS -= dt;
      const { u, v } = where();
      const fallen = !!s.impacts.kind();
      awayS = inYard(u, v) || fallen ? 0 : awayS + dt;
      if (!over && !fallen && awayS === 0) idleS += dt;
      job.step(dt);
      for (const flight of flights) flight.timeS += dt;
      for (const spark of sparks) spark.timeS += dt;
      flights = flights.filter(flight => flight.timeS < FLY_S);
      sparks = sparks.filter(spark => spark.timeS < SPARK_S);
      officer ??= s.pedestrians?.addOfficer(OFFICER_SEED, post.x, post.z) ?? null;
      const { x, z } = walker.get();
      officer?.stand(x, z, dt);
      officer?.act(lineS > 0 ? 'thumbs_up' : null, LINE_S - lineS);
      if (question && awayS === 0 && (question.timeS += dt) > QUESTION_S)
        closeQuestion(`👮 «Підкажу: ${question.of.fact}»`);
      draw();
      // The last line is read before the end.
      return (job.done() && lineS <= 0) || idleS >= IDLE_MOST_S;
    },
    away: () => (awayS > 0 ? Math.max(0, AWAY_S - awayS) : null),
    idle: () => idleS >= IDLE_MOST_S,
    caption() {
      if (over) return job.praise();
      if (awayS > 0) return `Повернись у двір! ${Math.ceil(Math.max(0, AWAY_S - awayS))}`;
      if (idleS > WARN_AFTER_S)
        return `👮 «${job.idler}? Тоді в камеру!» ${Math.ceil(Math.max(0, IDLE_MOST_S - idleS))}`;
      if (lineS > 0) return line;
      return question ? '👮 «А скажи мені…»' : job.caption();
    },
    asked() {
      if (awayS > 0 || over) return null;
      if (!question) return job.asked();
      const { ask, answers } = question.of;
      return { icon: '👮', title: ask, note: '', options: answers, hint: null };
    },
    answer,
    strike() {
      if (!question && job.asked()?.key) answer(0);
    },
    progress() {
      const progress = job.progress();
      return { ...progress, note: `${progress.note} ${way()}` };
    },
    cheer() {
      over = true;
      for (const at of job.places()) sparks.push({ at: ground(at), timeS: -Math.random() });
      [523, 659, 784, 1047].forEach((hz, n) => note(hz, FLY_S + 0.3 + n * 0.12));
      body.act('cheer');
    },
    dispose() {
      job.dispose?.();
      officer?.remove();
      officer = null;
      things.dispose();
      s.playerCamera.setLook(s.look);
      s.playerCamera.borrow(null);
    },
  };
}
