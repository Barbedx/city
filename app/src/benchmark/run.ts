import { loadCars } from '../app/city-ground';
import type { Frame } from '../app/frame';
import type { Session } from '../app/session';
import { applyCityTime } from '../render/okh-art/city-time';
import { TRAFFIC_LIMIT } from '../traffic/traffic';
import { weatherNow } from '../weather/state';
import { convoy, heroCar } from './cast';
import { COURSE, cityShot, type SceneId, type Ground } from './course';
import { pursuitShot } from './pursuit';
import { summarise } from './metrics';
import { createScreen, type ChapterResult } from './screen';
import './screen.css';

const PRE_ROLL_MS = 1400;
const MAX_WAIT_MS = 18000;
const CELL_RADIUS_M = 65;
const LOAD_TIMEOUT_MS = 6000;

// Use the very same game render path. Only the camera and stunt vehicles follow a script.
function stage(s: Session, id: SceneId) {
  const inside = id === 'cathedral';
  const ground: Ground = (x, z) =>
    (!inside ? s.surfaceIndex.heightAt(x, z) : null) ?? s.collision!.heightAt(x, z);
  const chase = id === 'chase' ? convoy(s, ground) : null;
  const drive = id === 'speed' || id === 'rain' ? heroCar(s, ground) : null;
  const traffic = s.traffic;
  if (id === 'junction') traffic?.setCarLimit(TRAFFIC_LIMIT.high);
  // The live pool only retires cars off camera. Close the street during stunt work.
  if (chase || drive) {
    traffic?.hide();
    s.traffic = null;
  }
  s.timeChoice = id === 'rain' ? 'night' : id === 'chase' ? 'dusk' : 'day';
  if (!s.dayCycle && s.params.time !== s.timeChoice) {
    s.params.time = s.timeChoice;
    s.lighting.setNight(false);
    applyCityTime(s.scene, s.lighting, s.timeChoice);
    s.zp.setTime(s.timeChoice);
    s.pedestrians?.setTime(s.timeChoice);
  }
  weatherNow.choice = id === 'rain' ? 'rain' : 'clear';
  weatherNow.wet = id === 'rain' ? 1 : 0;
  const cathedral = inside ? s.cathedral : null;
  cathedral?.load();
  let admitted = false;
  let loaded = false;
  function direct(t: number, dt: number) {
    const shot = id === 'chase' ? pursuitShot(t, ground) : cityShot(id, t, ground);
    s.free.set(shot);
    s.free.camera.fov = shot.fov;
    s.free.camera.getViewMatrix(true);
    chase?.animate(t, dt);
    drive?.move((id === 'speed' ? 0 : 230) + (t * 100) / 3.6, 1.4, dt);
  }
  direct(0, 0);
  s.refreshStreaming();
  const streamer = s.streamer;
  if (streamer && 'around' in streamer && typeof streamer.around === 'function') {
    void streamer.around(CELL_RADIUS_M, LOAD_TIMEOUT_MS).then(
      () => {
        loaded = true;
      },
      () => {
        loaded = false;
      },
    );
  } else loaded = true;
  return {
    direct,
    ready() {
      if (cathedral && !admitted) admitted = !!cathedral.admit();
      if (inside && !admitted) return false;
      return (
        loaded &&
        (!s.dayCycle || (s.dayCycle.state().time === s.timeChoice && s.dayCycle.state().share >= 1))
      );
    },
    pause() {
      chase?.silence();
    },
    dispose() {
      if (chase || drive) s.traffic = traffic;
      if (id === 'junction') traffic?.setCarLimit(TRAFFIC_LIMIT[s.quality.get()]);
      if (admitted) cathedral?.leave();
      chase?.dispose();
      drive?.dispose();
    },
  };
}

export async function runBenchmark(s: Session, frame: Frame, mode: 'full' | 'chase') {
  const programme = COURSE.filter(([id]) => mode === 'full' || id === 'chase');
  const ui = createScreen(mode, s.audio);
  const { engine } = s;
  const results: ChapterResult[] = [];
  const samples: number[] = [];
  let set: ReturnType<typeof stage> | undefined;
  let last: number | null = null;
  let stopped = false;
  const hide = () => {
    last = null;
    set?.pause();
    frame.reset();
  };
  const close = () => {
    if (stopped) return;
    stopped = true;
    engine.stopRenderLoop(tick);
    set?.dispose();
    set = undefined;
    s.audio.setWorldMuted(true);
    document.removeEventListener('visibilitychange', hide);
    engine.onContextLostObservable.remove(observer);
  };
  const fail = (message: string) => {
    close();
    ui.error(message);
  };
  const observer = engine.onContextLostObservable.add(() => {
    fail('Втрачено графічний контекст. Спробуй нижчу якість.');
  });
  s.onDispose(close);
  document.addEventListener('visibilitychange', hide);
  const size = () => `${engine.getRenderWidth(true)} × ${engine.getRenderHeight(true)}`;
  let elapsed = 0,
    preRoll = 0,
    start = -1,
    readyFrames = 0,
    loadMs = 0;
  const begin = () => {
    const [id, name, duration] = programme[results.length]!;
    ui.title(name, results.length + 1, programme.length, duration);
    set = stage(s, id);
    elapsed = 0;
    preRoll = 0;
    readyFrames = 0;
    start = -1;
    last = null;
  };
  function tick() {
    if (document.hidden || !set || stopped) return;
    try {
      const now = performance.now();
      const ms = last === null ? 0 : now - last;
      last = now;
      const [, name, duration] = programme[results.length]!;
      if (start < 0) {
        preRoll += ms;
        if (set.ready()) readyFrames++;
        if (preRoll > MAX_WAIT_MS && !readyFrames)
          throw Error('Не вдалося підготувати сцену: ' + name);
        if (preRoll >= PRE_ROLL_MS && readyFrames >= 3) {
          start = samples.length;
          ui.reveal();
        }
      } else if (ms > 0) {
        samples.push(ms);
        elapsed += ms;
        if (elapsed >= duration * 1000) {
          results.push({ name, ...summarise(samples.slice(start)), preRoll });
          set.dispose();
          set = undefined;
          if (results.length < programme.length) begin();
          else {
            close();
            ui.finish({
              results,
              total: summarise(samples),
              loadMs,
              size: size(),
              quality: s.quality.get(),
              backend: engine.name,
              pages: !!s.city,
            });
          }
          return;
        }
        ui.progress(elapsed, duration);
      }
      set.direct(elapsed / 1000, ms / 1000);
      frame.render(ms / 1000);
    } catch (e) {
      fail(e instanceof Error ? e.message : 'Не вдалося відтворити сцену.');
    }
  }
  try {
    await loadCars(s);
    if (stopped) return;
    loadMs = performance.now();
    begin();
    engine.runRenderLoop(tick);
  } catch {
    fail('Не вдалося завантажити транспорт для тесту.');
  }
}
