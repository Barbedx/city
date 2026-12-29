// The exam of the driving school: the way through the town, the mistakes and the mark. Pure: the
// running game (app/driving-exam.ts) says where the car is. Points of the rules in brackets are
// those of the «Правила дорожнього руху» of Ukraine.
import type { RoadRules } from '../traffic/road-rules';
import type { Place } from './exam-questions';
import { createSignalWatch, type Nose } from './signal-watch';

export const EXAMINER = 'Світлана Форівна';

export interface Leg {
  x: number;
  z: number;
  /** Short, beside the arrow of the way. */
  label: string;
  /** What the examiner says when the leg begins. */
  say: string;
  /** Stop here for a question. */
  ask?: Place;
  /** The leg leads through a traffic light. */
  light?: true;
}

/** Where the exam begins: провулок Віктора Штагера, before the light of Київська вулиця. */
export const START = { x: -689.2, z: 322.8, yaw: -0.27 };

// The town has two crossroads with traffic lights: the second one is passed from two sides.
export const LEGS: readonly Leg[] = [
  {
    x: -602,
    z: 286,
    label: '↱ Світлофор: праворуч',
    say: 'Рушай. На світлофорі праворуч, на Київську. І дихай: дихати правила дозволяють.',
    light: true,
  },
  {
    x: 425,
    z: 260,
    label: '■ Стій праворуч перед колом',
    say: 'Тепер прямо Київською до кола. Перед ним зупинись праворуч, є розмова.',
    ask: 'ring',
  },
  {
    x: 640,
    z: 299,
    label: '↻ Коло: третій виїзд',
    say: 'По колу до вулиці Перемоги, це третій виїзд. Перший і другий хай не ображаються.',
  },
  {
    x: 706,
    z: 281,
    label: '■ Стій праворуч',
    say: 'Зупинись праворуч, не доїжджаючи до світлофора.',
    ask: 'left',
  },
  {
    x: 764,
    z: 199,
    label: '↰ Світлофор: ліворуч',
    say: 'На світлофорі ліворуч, на вулицю Батюка. Зустрічні теж люди.',
    light: true,
  },
  {
    x: 511,
    z: 150,
    label: '↰ Ліворуч на Сумську, там стій',
    say: 'Далі ліворуч і ще раз ліворуч, на Сумську. Там зупинись праворуч.',
    ask: 'last',
  },
  {
    x: 640,
    z: 299,
    label: '↻ Коло: до вулиці Перемоги',
    say: 'Знову коло і знову на Перемоги. Воно тебе вже впізнає.',
  },
  {
    x: 880,
    z: 230,
    label: '↑ Світлофор: прямо, тоді стій',
    say: 'Останній світлофор, прямо. За ним зупинись праворуч, і я все скажу.',
    light: true,
    ask: 'finish',
  },
];

export const LIGHTS = LEGS.filter(leg => leg.light).length;

export type Mistake =
  'red' | 'amber' | 'zebra' | 'bypass' | 'speed' | 'crash' | 'ring' | 'missed' | 'answer';

interface Fault {
  /** Marks lost each time. */
  cost: number;
  title: string;
  why: string;
  /** Said at once. */
  line: string;
}

export const FAULTS: Readonly<Record<Mistake, Fault>> = {
  red: {
    cost: 6,
    title: 'Проїзд на червоне',
    why: 'Червоний забороняє рух. Зупиняємось перед переходом або перехрестям і чекаємо зеленого (8.7.3, 8.10).',
    line: 'Поворот чудовий. Лишилось погодити його зі світлофором.',
  },
  amber: {
    cost: 2,
    title: 'Проїзд на жовте',
    why: 'Жовтий теж забороняє рух. Їхати далі можна, лише якщо без екстреного гальмування вже не зупинитися (8.7.3, 8.11).',
    line: 'Жовтий — це не «швидше», це «зупиняйся». Тут був час зупинитись.',
  },
  zebra: {
    cost: 1,
    title: 'Зупинка на переході',
    why: 'На червоне стають перед переходом, щоб не заважати пішоходам (8.10).',
    line: 'Зебра під капотом. Пішоходи тепер обходять нас, як ремонт.',
  },
  bypass: {
    cost: 3,
    title: 'Світлофор об’їхали',
    why: 'У завданні був проїзд через світлофор. Коротша дорога не завжди та, що на іспиті.',
    line: 'Цікавий маршрут. Світлофор досі чекає.',
  },
  speed: {
    cost: 2,
    title: 'Перевищення швидкості',
    why: 'У населеному пункті дозволено не більше 50 км/год (12.4). На 60 гальмівний шлях майже в півтора раза довший.',
    line: 'Літати вчать в іншій школі. Тут 50.',
  },
  crash: {
    cost: 2,
    title: 'Зіткнення',
    why: 'Швидкість має бути безпечною (12.1), а дистанція такою, щоб устигнути зупинитися (13.1).',
    line: 'Це був не паркувальний датчик. Це був звук.',
  },
  ring: {
    cost: 3,
    title: 'Коло проти руху',
    why: 'По колу їдуть проти годинникової стрілки: в’їжджаємо праворуч (знак 4.10).',
    line: 'Усі їдуть назустріч? Підкажу: справа не в них.',
  },
  missed: {
    cost: 1,
    title: 'Зупинку пропущено',
    why: 'На іспиті важливо почути завдання і спокійно його виконати.',
    line: 'Я просила зупинитись. Гаразд, запитання лишу при собі.',
  },
  answer: {
    cost: 1,
    title: 'Неправильна відповідь',
    why: 'Правильну ми розібрали одразу: на дорозі вона знадобиться.',
    line: '',
  },
};

const HIGHEST = 12;
/** From here on the exam is passed. */
export const PASS_MARK = 7;

export const examMark = (mistakes: readonly Mistake[]): number =>
  Math.max(1, HIGHEST - mistakes.reduce((sum, kind) => sum + FAULTS[kind].cost, 0));

export function verdict(mark: number): string {
  if (mark === HIGHEST) return 'Дванадцять. Світлофори проситимуть у тебе автограф.';
  if (mark >= 10) return 'Дуже добре. Я навіть двічі забула триматися за ручку.';
  if (mark >= PASS_MARK) return 'Складено. Їздиш обережно, помилки знаєш в обличчя.';
  if (mark >= 4) return 'Ще не складено. Машина готова, місто майже. Спробуй ще раз.';
  return 'Ще не складено. Зате тепер ми знаємо, де в місті світлофори.';
}

/** Around a point of the way the leg is done, m; a stop is looser. */
const REACH_M = 22;
const STOP_REACH_M = 40;
const STANDING_MPS = 0.6;
const LIMIT_KMH = 50;
/** Speed is forgiven up to here for so long, s: the needle trembles. */
const FAST_KMH = 60;
const FAST_S = 1;
/** The roundabout of Успенська площа and how far the wrong way round is a mistake, rad. */
const RING = { x: 552.7, z: 338.9, inner: 17, outer: 38 };
const WRONG_WAY_RAD = 0.6;
const JUMP_M = 10;
/** Blows of one accident, s, and those a driver hardly feels, m/s. */
const ONE_CRASH_S = 6;
const HARD_MPS = 2;
/** Slower than this the car was hit and hit nobody, m/s. */
const ROLLING_MPS = 1;
const TICK_KMH = 3.6;

export type ExamNews =
  | { kind: 'mistake'; mistake: Mistake }
  | { kind: 'ask'; place: Place }
  /** A new leg has begun. */
  | { kind: 'leg'; leg: Leg }
  | { kind: 'slow' }
  | { kind: 'done' };

export interface Exam {
  readonly mistakes: readonly Mistake[];
  leg(): Leg;
  /** Traffic lights behind. */
  lights(): number;
  update(dt: number, nose: Nose, timeS: number): ExamNews[];
  /** The car hit something, m/s. */
  crash(mps: number, timeS: number): ExamNews[];
  /** The question of the stop has been answered. */
  answered(right: boolean): ExamNews[];
}

export function createExam(rules: Pick<RoadRules, 'forNear' | 'gates' | 'zebras'>): Exam {
  const watch = createSignalWatch(rules);
  const mistakes: Mistake[] = [];
  let at = 0;
  let lights = 0;
  /** A light has been passed on this leg; a jump of the car is not the driver's detour. */
  let passed = false;
  let begun = false;
  /** It begins with a question, before the car moves. */
  let asking = true;
  let near = false;
  let fastS = 0;
  let fast = false;
  let warned = false;
  let wrongWay = 0;
  let wrongTold = false;
  let crashedAt = -Infinity;
  let last: Nose | null = null;

  const fail = (mistake: Mistake): ExamNews => {
    mistakes.push(mistake);
    return { kind: 'mistake', mistake };
  };
  const next = (): ExamNews[] => {
    const news: ExamNews[] = [];
    if (LEGS[at]!.light) {
      lights++;
      if (!passed) news.push(fail('bypass'));
    }
    passed = near = false;
    if (++at >= LEGS.length) {
      at = LEGS.length - 1;
      return [...news, { kind: 'done' }];
    }
    return [...news, { kind: 'leg', leg: LEGS[at]! }];
  };

  const speeding = (dt: number, kmh: number): ExamNews[] => {
    if (kmh <= LIMIT_KMH) {
      fast = warned = false;
      fastS = 0;
      return [];
    }
    fastS = kmh > FAST_KMH ? fastS + dt : 0;
    if (!fast && fastS >= FAST_S) {
      fast = warned = true;
      return [fail('speed')];
    }
    if (warned || kmh < LIMIT_KMH + 3) return [];
    warned = true;
    return [{ kind: 'slow' }];
  };

  /** Clockwise as seen from above is against the traffic. */
  const ring = (nose: Nose, from: Nose): ExamNews[] => {
    const far = Math.hypot(nose.x - RING.x, nose.z - RING.z);
    if (far < RING.inner || far > RING.outer) {
      wrongWay = 0;
      wrongTold = false;
      return [];
    }
    const angle = (p: Nose) => Math.atan2(p.z - RING.z, p.x - RING.x);
    const turn = angle(nose) - angle(from);
    wrongWay = Math.max(0, wrongWay + Math.atan2(Math.sin(turn), Math.cos(turn)));
    if (wrongTold || wrongWay < WRONG_WAY_RAD) return [];
    wrongTold = true;
    return [fail('ring')];
  };

  return {
    mistakes,
    leg: () => LEGS[at]!,
    lights: () => lights,
    crash(mps, timeS) {
      watch.pushed(timeS);
      const mine = Math.abs(last?.speed ?? 0) > ROLLING_MPS && mps >= HARD_MPS;
      if (!mine || timeS - crashedAt < ONE_CRASH_S) return [];
      crashedAt = timeS;
      return [fail('crash')];
    },
    answered(right) {
      if (!asking) return [];
      asking = false;
      const news = right ? [] : [fail('answer')];
      if (begun) return [...news, ...next()];
      begun = true;
      return [...news, { kind: 'leg', leg: LEGS[at]! }];
    },
    update(dt, nose, timeS) {
      if (asking) return [];
      const from = last;
      last = { ...nose };
      const news: ExamNews[] = [];
      for (const item of watch.update(nose, timeS)) {
        if (item.kind === 'passed') passed = true;
        else news.push(fail(item.kind));
      }
      if (from && Math.hypot(nose.x - from.x, nose.z - from.z) > JUMP_M) passed = true;
      else if (from) news.push(...ring(nose, from));
      news.push(...speeding(dt, Math.abs(nose.speed) * TICK_KMH));

      const leg = LEGS[at]!;
      const far = Math.hypot(nose.x - leg.x, nose.z - leg.z);
      if (!leg.ask) {
        if (far < REACH_M) news.push(...next());
      } else if (far < STOP_REACH_M) {
        near = true;
        if (Math.abs(nose.speed) < STANDING_MPS) {
          if (leg.ask === 'finish') news.push(...next());
          else {
            asking = true;
            news.push({ kind: 'ask', place: leg.ask });
          }
        }
      } else if (near) news.push(fail('missed'), ...next());
      return news;
    },
  };
}
