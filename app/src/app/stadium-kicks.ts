// «У дев’ятку» in the running game: a ball lies on the pitch of «Нафтовик»; five kicks from five
// places at one goal, no keeper. The rules are in game/five-shots.ts, the flight in game/goal-shot.ts.
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import {
  ATTEMPTS,
  ballOf,
  powerAfter,
  resultOf,
  RIGHT_POWER,
  speedOf,
  type Target,
} from '../game/five-shots';
import {
  BALL_M,
  createShot,
  findGoal,
  launch,
  mouthOf,
  toWorld,
  type Goal,
  type Shot,
  type Spot,
} from '../game/goal-shot';
import { lockPointer } from '../input/pointer-lock';
import { PLAYER_BODIES } from '../render/avatars/player-wardrobe';
import { createStadiumBall, type StadiumBall } from '../render/stadium-ball';
import { pushEscapeLayer } from '../ui/escape';
import { createKicksHud } from '../ui/kicks-hud';
import { createKicksPanel } from '../ui/kicks-panel';
import type { Session } from './session';
import { playBoot, playEnding, playWood } from './stadium-sounds';

/** The north goal of the stadium (OSM way 849937344), where its collider stands in drive.json. */
export const GOAL_AT = { x: 189.4, z: 1486.2 };
const BEST_KEY = 'bell.stadium-kicks';
/** The ball is on the pitch while the player is this near, m, and may be kicked from here, m. */
const SEEN_M = 160;
const REACH_M = 2.6;
const LEVEL_M = 1.5;
/** The eye: this far behind the ball, to its right and above the grass, m. */
const EYE = { behind: 4.2, right: 0.5, up: 1.9 } as const;
/** The kicker waits here, and the standing foot comes down there, m behind and left of the ball. */
const WAIT = { behind: 1.9, left: 0.75 } as const;
const PLANT = { behind: 0.3, left: 0.06 } as const;
const RUN_S = 0.36;
/** The clip of the kick is a high one: its foot passes the ball soon after it starts, on its way
 *  up. Both moments are counted from the start of the run, s. */
const KICK = { clip: 'kick', speed: 1.2, startS: 0.32 } as const;
const HIT_S = 0.41;
/** The way a look moves the aim, m per rad; the arrows, m/s. */
const AIM_M_PER_RAD = 8;
const AIM_MPS = 3;
/** How far beside and above the goal one can look, m. */
const BESIDE_M = 1.5;
const ABOVE_M = 1.4;
/** The result is read before the next ball, s. */
const REST_S = 1.9;
/** The drawn part of the way, in points this far apart, s. */
const WAY = { points: 9, everyS: 0.035 } as const;
/** Somebody moved the player away: the map, a wave of the hand of the game, m. */
const MOVED_M = 1.5;
const ARROWS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1],
  KeyA: [-1, 0], KeyD: [1, 0], KeyW: [0, 1], KeyS: [0, -1],
}; // prettier-ignore

const clamp = (n: number, low: number, high: number): number => Math.min(high, Math.max(low, n));

export interface StadiumKicks {
  /** Once a frame of the game being played. */
  update(): void;
  /** True when the ball owns the action button. */
  prompt(hint: HTMLElement): boolean;
  /** The action key: opens the invitation; false when no ball is near. */
  toggle(): boolean;
  /** For the city map; null where there is no goal. */
  pin(): { x: number; z: number } | null;
  /** The round as it is, for the tests; null outside. */
  state(): { ball: number; points: readonly number[]; aim: Spot; ending: string | null } | null;
  /** The scenario is switched off: the round ends without a result. */
  cancel(): void;
}

export function createStadiumKicks(s: Session, storage: Storage | null): StadiumKicks {
  let goal: Goal | null | undefined;
  let scene: StadiumBall | null = null;
  let round: {
    stage: NonNullable<Session['stage']>;
    points: number[];
    phase: 'aim' | 'run' | 'fly';
    timeS: number;
    aim: Spot;
    power: number;
    shot: Shot | null;
    knocks: number;
    judged: boolean;
    at: { x: number; z: number };
    leaveEscape: () => void;
  } | null = null;
  /** When the button went down, ms; null while nobody winds up. */
  let heldSince: number | null = null;
  const arrows = new Set<string>();
  const eye = new Vector3();
  const look = new Vector3();

  const findIt = (): Goal | null => {
    if (goal === undefined && s.surface) goal = findGoal(s.surface.buildings, GOAL_AT.x, GOAL_AT.z);
    return goal ?? null;
  };
  const grassAt = (g: Goal, along: number, across: number): number => {
    const { x, z } = toWorld(g, { along, across, up: 0 });
    return s.walker!.groundAt(x, z) - g.y;
  };
  const attempt = () => ATTEMPTS[Math.min(round?.points.length ?? 0, ATTEMPTS.length - 1)]!;
  const lying = (g: Goal): Spot => {
    const { ahead, across } = attempt();
    return ballOf(attempt(), grassAt(g, -ahead, across));
  };
  const best = (): number | null => {
    const saved = storage?.getItem(BEST_KEY);
    const points = saved ? Math.floor(Number(saved)) : NaN;
    return points >= 0 && points <= 15 ? points : null;
  };

  /** Why there can be no round now. */
  const obstacle = (): string | null => {
    if (s.law?.stars()) return 'Спершу розберись із патрулем.';
    if (s.orders?.target()) return 'Спершу заверши замовлення.';
    return null;
  };
  const near = (): boolean => {
    const g = scene && findIt();
    const at = s.walkerOnRoad();
    if (!g || !at || !at.grounded || round || s.stage || s.walker!.riding()) return false;
    const ball = toWorld(g, lying(g));
    return Math.hypot(at.x - ball.x, at.z - ball.z) < REACH_M && Math.abs(at.y - ball.y) < LEVEL_M;
  };

  /** Unit vectors on the ground from the ball to the aim and to the right of it. */
  const line = (g: Goal, from: Spot, aim: Spot) => {
    const [a, b] = [toWorld(g, from), toWorld(g, aim)];
    const far = Math.hypot(b.x - a.x, b.z - a.z);
    const f = { x: (b.x - a.x) / far, z: (b.z - a.z) / far };
    return { from: a, f, r: { x: -f.z, z: f.x }, yaw: Math.atan2(-f.x, -f.z) };
  };
  const view = (g: Goal, from: Spot): void => {
    const { aim } = round!;
    // The eye stays where it is while the player looks about.
    const { from: ball, f, r } = line(g, from, { along: 0, across: 0, up: 0 });
    const { behind, right, up } = EYE;
    eye.set(ball.x - f.x * behind + r.x * right, ball.y + up, ball.z - f.z * behind + r.z * right);
    const to = toWorld(g, aim);
    look.set(to.x, to.y, to.z);
    s.playerCamera.setScene({ eye, aim: look });
  };
  /** Puts the player behind and left of the ball, `share` of the way from waiting to the kick. */
  const stand = (g: Goal, from: Spot, share: number): void => {
    const { from: ball, f, r, yaw } = line(g, from, round!.aim);
    const scale = PLAYER_BODIES[s.look.body].heightM / PLAYER_BODIES.man.heightM;
    const behind = (WAIT.behind + (PLANT.behind - WAIT.behind) * share) * scale;
    const left = (WAIT.left + (PLANT.left - WAIT.left) * share) * scale;
    const x = ball.x - f.x * behind - r.x * left;
    const z = ball.z - f.z * behind - r.z * left;
    s.walker!.place(x, z, yaw);
    s.snapToWalker();
    round!.at = { x, z };
  };

  const task = (): void =>
    hud.show({ points: round!.points, of: ATTEMPTS.length, text: attempt().task });
  const place = (g: Goal): void => {
    const { top } = mouthOf(g.width);
    Object.assign(round!, { phase: 'aim', timeS: 0, shot: null, knocks: 0, judged: false });
    round!.aim = { along: 0, across: 0, up: top / 2 };
    heldSince = null;
    const from = lying(g);
    scene!.targets(attempt().targets(g.width));
    scene!.ball(from, from.up - BALL_M);
    // The mouse and the finger turn the aim, never the look of the walker.
    s.input.setLook(0, 0);
    stand(g, from, 0);
    view(g, from);
    task();
  };

  const release = (): void => {
    if (!round) return;
    const { stage, leaveEscape } = round;
    round = null;
    heldSince = null;
    leaveEscape();
    if (s.stage === stage) s.stage = null;
    s.playerCamera.setScene(null);
    s.playerCamera.body.stop();
    if (s.current) s.input.setLook(s.current.yaw, 0);
    s.input.releaseTouch();
    scene?.targets([]);
    scene?.aim(null);
    hud.power(null);
    hud.show(null);
  };
  const start = (): void => {
    const g = findIt();
    if (!g || !near() || obstacle() || !s.scenarios.stadiumKicks) return;
    s.emotes?.stop();
    s.playerCamera.body.preload();
    const stage = { step, skip: release };
    round = {
      ...{ stage, points: [], phase: 'aim', timeS: 0, power: 0, shot: null, knocks: 0 },
      ...{ judged: false, aim: { along: 0, across: 0, up: 0 }, at: { x: 0, z: 0 } },
      leaveEscape: pushEscapeLayer(release),
    };
    s.stage = stage;
    place(g);
    if (!s.touchControls.visible) lockPointer(s.canvas);
  };
  const finish = (): void => {
    const points = round!.points.reduce((sum, n) => sum + n, 0);
    const before = best();
    const record = before === null || points > before;
    try {
      if (record) storage?.setItem(BEST_KEY, String(points));
    } catch {
      // Storage is full or forbidden: the result is still on the screen.
    }
    release();
    panel.result(points, Math.max(points, before ?? 0), record && points > 0);
  };

  const hold = (down: boolean): void => {
    if (!round || round.phase !== 'aim' || s.keyboardOwned()) return void (heldSince = null);
    if (down) heldSince ??= performance.now();
    else if (heldSince !== null) {
      round.power = powerAfter((performance.now() - heldSince) / 1000);
      heldSince = null;
      round.phase = 'run';
      round.timeS = 0;
      hud.power(round.power);
    }
  };
  const hud = createKicksHud({ onHold: hold, onLeave: release });
  const panel = createKicksPanel({
    touch: () => s.touchControls.visible,
    onStart: start,
    onOpen: () => s.setKeyboardOwner('kicks', true),
    onClose: () => s.setKeyboardOwner('kicks', false),
  });

  const steerAim = (g: Goal, dt: number): void => {
    const { aim } = round!;
    const { yaw, pitch } = s.input.getLook();
    s.input.setLook(0, 0);
    s.input.takeTouchLookDelta();
    let across = -yaw * AIM_M_PER_RAD;
    let up = pitch * AIM_M_PER_RAD;
    for (const code of arrows) {
      across += ARROWS[code]![0] * AIM_MPS * dt;
      up += ARROWS[code]![1] * AIM_MPS * dt;
    }
    const { half, top } = mouthOf(g.width);
    aim.across = clamp(aim.across + across, -half - BESIDE_M, half + BESIDE_M);
    aim.up = clamp(aim.up + up, 0.1, top + ABOVE_M);
  };
  const speed = (from: Spot, power: number): Spot =>
    launch(from, round!.aim, speedOf(power), speedOf(RIGHT_POWER));
  /** Only the beginning of the way: the rest is up to the player. */
  const wayOf = (from: Spot, power: number): Spot[] => {
    const v = speed(from, power);
    return Array.from({ length: WAY.points }, (_, i) => {
      const t = (i + 1) * WAY.everyS;
      return {
        along: from.along + v.along * t,
        across: from.across + v.across * t,
        up: from.up + v.up * t - 4.905 * t * t,
      };
    });
  };

  const fly = (g: Goal, dt: number, targets: readonly Target[]): void => {
    const { shot, points } = round!;
    shot!.update(dt);
    scene!.ball(shot!.at, grassAt(g, shot!.at.along, shot!.at.across));
    if (shot!.knocks > round!.knocks) playWood(s.audio);
    round!.knocks = shot!.knocks;
    if (round!.judged) {
      if ((round!.timeS += dt) < REST_S) return;
      if (points.length === ATTEMPTS.length) finish();
      else place(g);
      return;
    }
    if (!shot!.ending) return;
    const result = resultOf(shot!.ending, shot!, targets);
    points.push(result.points);
    Object.assign(round!, { judged: true, timeS: 0 });
    hud.show({ points, of: ATTEMPTS.length, text: result.text, good: result.points > 0 });
    playEnding(s.audio, result.points);
    if (result.points > 1) s.playerCamera.body.act('cheer');
  };

  function step(dt: number): void {
    const g = findIt();
    if (!round || !g || !scene) return;
    // A window or another place of the city: the round does not go on without the player.
    const now = s.walker?.get();
    const { x, z } = round.at;
    if (!now || !s.onFoot() || Math.hypot(now.x - x, now.z - z) > MOVED_M) return release();
    if (s.impacts.kind() || s.law?.detained() || s.law?.stars()) return release();
    const targets = attempt().targets(g.width);
    if (round.phase === 'fly') return fly(g, dt, targets);
    const from = lying(g);
    if (round.phase === 'aim') {
      if (s.keyboardOwned()) {
        heldSince = null;
        hud.releaseHold();
      } else steerAim(g, dt);
      const power = heldSince === null ? null : powerAfter((performance.now() - heldSince) / 1000);
      hud.power(power);
      const touch = s.touchControls.visible;
      const pressed = touch ? 'Відпусти на зеленому!' : 'Відпусти, коли смужка зелена!';
      const idle = touch ? 'Веди пальцем, тримай «Удар»' : 'Цілься мишкою, тримай пробіл';
      hud.hint(power === null ? idle : pressed);
      scene.aim(round.aim, wayOf(from, power ?? RIGHT_POWER));
      stand(g, from, 0);
      view(g, from);
      return;
    }
    // The run: the body gets to the ball and its foot meets it at one moment, whatever the frames.
    const before = round.timeS;
    round.timeS += dt;
    if (before < KICK.startS && round.timeS >= KICK.startS)
      s.playerCamera.body.act(KICK.clip, { firm: true, speed: KICK.speed });
    const share = Math.min(1, round.timeS / RUN_S);
    stand(g, from, share * share * (3 - 2 * share));
    view(g, from);
    scene.aim(null);
    if (round.timeS < HIT_S) return;
    const late = round.timeS - HIT_S;
    round.shot = createShot(g.width, from, speed(from, round.power), (a, c) => grassAt(g, a, c));
    round.phase = 'fly';
    hud.hint('');
    playBoot(s.audio);
    fly(g, late, targets);
  }

  const onKeyDown = (event: KeyboardEvent): void => {
    if (!round || s.keyboardOwned() || event.ctrlKey || event.metaKey || event.altKey) return;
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
    heldSince = null;
    arrows.clear();
  };
  addEventListener('keydown', onKeyDown);
  addEventListener('keyup', onKeyUp);
  addEventListener('blur', letGo);
  s.canvas.addEventListener('pointerdown', onDown);
  addEventListener('pointerup', onUp);
  const drop = (): void => {
    scene?.dispose();
    scene = null;
  };
  s.onDispose(() => {
    release();
    removeEventListener('keydown', onKeyDown);
    removeEventListener('keyup', onKeyUp);
    removeEventListener('blur', letGo);
    s.canvas.removeEventListener('pointerdown', onDown);
    removeEventListener('pointerup', onUp);
    panel.dispose();
    hud.dispose();
    drop();
  });

  return {
    update() {
      const at = s.current;
      const wanted =
        s.scenarios.stadiumKicks &&
        s.walk &&
        !s.site &&
        !!at &&
        !!s.walker &&
        Math.hypot(at.x - GOAL_AT.x, at.z - GOAL_AT.z) < SEEN_M;
      const g = wanted ? findIt() : null;
      if (!g) {
        if (round) release();
        if (panel.isOpen) panel.close();
        return drop();
      }
      scene ??= createStadiumBall(s.scene, g);
      if (round) return;
      const from = lying(g);
      scene.ball(from, from.up - BALL_M);
    },
    prompt(hint) {
      if (!near()) return false;
      const text = 'G — п’ять ударів по воротах';
      if (hint.textContent !== text) hint.textContent = text;
      if (hint.style.display !== '') hint.style.display = '';
      s.touchControls.setCanEnter(true, 'ball');
      return true;
    },
    toggle() {
      if (!near() || s.keyboardOwned()) return false;
      panel.menu(best(), obstacle());
      return true;
    },
    pin() {
      const g = s.scenarios.stadiumKicks ? findIt() : null;
      return g && toWorld(g, { along: -ATTEMPTS[0]!.ahead, across: 0, up: 0 });
    },
    state: () =>
      round && {
        ball: round.points.length,
        points: [...round.points],
        aim: { ...round.aim },
        ending: round.shot?.ending ?? null,
      },
    cancel() {
      release();
      panel.close();
    },
  };
}
