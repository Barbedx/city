import { UniversalCamera } from '@babylonjs/core/Cameras/universalCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import {
  highlights,
  matchTime,
  minute,
  SECOND,
  type MatchInfo,
  type Attempt,
} from '../game/football';
import type { StadiumBuild } from '../render/stadium-build';
import { pushEscapeLayer } from '../ui/escape';
import { mountHud, unmountHud } from '../ui/hud-regions';
import type { Session } from './session';
import { replayDetail } from './replay-detail';

export function director(s: Session, build: StadiumBuild, info: MatchInfo) {
  const cuts = highlights(info.shots);
  const goal = cuts.find(c => c.goal)!;
  let playing: Attempt | null = null,
    camera: UniversalCamera | null = null;
  let before = s.scene.activeCamera,
    leave: (() => void) | undefined,
    restore: (() => void) | undefined;
  let cursor = 0,
    last = 0,
    index = 0;
  const bar = document.createElement('div');
  bar.className = 'bell-match';
  bar.hidden = true;
  const strip = document.createElement('div');
  strip.className = 'bell-match-score';
  const home = document.createElement('span'),
    away = document.createElement('span');
  home.textContent = 'Брісбен Рор';
  away.textContent = 'Перт Глорі';
  const score = document.createElement('b'),
    clock = document.createElement('time');
  strip.append(home, score, away, clock);
  const controls = document.createElement('div');
  controls.className = 'bell-match-controls';
  bar.append(strip, controls);
  mountHud(bar, 'top-center');
  const button = (text: string, action: () => void) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = text;
    b.onclick = () => {
      b.blur();
      action();
    };
    controls.append(b);
    return b;
  };
  const stage = { step: () => {}, skip: stop };
  function stop() {
    if (!playing) return;
    playing = null;
    leave?.();
    restore?.();
    s.setKeyboardOwner('replay', false);
    if (s.stage === stage) s.stage = null;
    if (s.scene.activeCamera === camera) s.scene.activeCamera = before;
    camera?.dispose();
    camera = null;
  }
  function watch(cut: Attempt) {
    if (!playing) {
      if (s.stage || s.keyboardOwned() || s.driveActive || s.heliActive || s.replays?.playing)
        return;
      before = s.scene.activeCamera;
      camera = new UniversalCamera('football-replay', before!.globalPosition.clone(), s.scene);
      camera.inputs.clear();
      camera.getViewMatrix(true);
      camera.minZ = 0.08;
      camera.maxZ = before!.maxZ;
      s.scene.activeCamera = camera;
      s.stage = stage;
      s.setKeyboardOwner('replay', true);
      leave = pushEscapeLayer(stop);
      restore = replayDetail(s);
    }
    playing = cut;
    cursor = cut.frame - 72;
    last = performance.now();
    index = cuts.indexOf(cut);
  }
  const menu = button('⚽ Моменти', () => {
    if (playing) stop();
    else watch(cuts[index]!);
  });
  menu.title = 'Брісбен Рор — Перт Глорі • 21.12.2024 • Кейо Стедіум, Мортон-Бей, Австралія';
  const finish = button('Гол', () => watch(goal));
  const step = button('Наступний →', () => watch(cuts[(index + 1) % cuts.length]!));
  const preview = new URLSearchParams(location.search).get('football');
  let auto = preview === 'goal';
  const focus = new Vector3();
  return {
    time(now: number, distance: number, practice: boolean) {
      const live = matchTime(now);
      if (auto) {
        auto = false;
        watch(goal);
      }
      const next = cuts.findLast(c => c.frame < live.frame - 12) ?? cuts[0]!;
      if (!playing) index = cuts.indexOf(next);
      if (playing) {
        const tick = performance.now();
        cursor +=
          Math.min(0.25, (tick - last) / 1000) * (Math.abs(cursor - playing.frame) < 14 ? 4.2 : 10);
        last = tick;
        if (cursor > playing.frame + 36) stop();
      }
      s.watchingFootball =
        !!playing ||
        (!practice &&
          !s.site &&
          !s.editor &&
          !s.stage &&
          !s.driveActive &&
          !s.heliActive &&
          !s.gliding &&
          distance < 82);
      const hidden = !s.watchingFootball || (!playing && s.keyboardOwned());
      if (bar.hidden !== hidden) bar.hidden = hidden;
      if (!hidden) {
        const frame = playing ? cursor : live.frame;
        const result = frame >= goal.frame + 6 ? '0 : 1' : '0 : 0';
        const label = playing
          ? `Повтор ${minute(frame)}`
          : live.breakLabel || `${frame >= SECOND ? 'II' : 'I'} • ${minute(frame)}`;
        if (score.textContent !== result) score.textContent = result;
        if (clock.textContent !== label) clock.textContent = label;
        clock.toggleAttribute('data-replay', !!playing);
      }
      step.style.display = playing ? '' : 'none';
      finish.style.display = playing ? 'none' : '';
      const title = playing ? '■ До матчу' : `⚽ Повтор ${minute(next.frame)}`;
      if (menu.textContent !== title) menu.textContent = title;
      return playing ? { frame: cursor, breakLabel: '', cut: true } : { ...live, cut: false };
    },
    aim(along: number, across: number, y: number) {
      if (!camera || !playing) return;
      const x = along + build.half,
        target = build.point(x, across),
        side = x > 0 ? 1 : -1;
      const delta = cursor - playing.frame;
      const high = delta < -27,
        reverse = delta > 5;
      const eye = high
        ? build.point(x * 0.65, -build.wide - 2)
        : reverse
          ? build.point(side * (build.half + 3), side * 6)
          : build.point(x - side * 8, across + 11);
      camera.position.set(eye.x, build.mesh.position.y + (high ? 15 : reverse ? 3.4 : 2.3), eye.z);
      camera.fov = high ? 0.72 : reverse ? 0.91 : 0.54;
      focus.set(target.x, y + 0.52, target.z);
      camera.setTarget(focus);
    },
    dispose() {
      stop();
      s.watchingFootball = false;
      unmountHud(bar);
    },
  };
}
