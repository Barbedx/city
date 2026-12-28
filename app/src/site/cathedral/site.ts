// The cathedral as a place to walk into: the street doors appear when the player comes near.
import { createCandles, type CandleHost } from './candles';
import { createIndoorSite, type IndoorSite, type IndoorSiteOptions } from '../indoor/site';
import {
  CENTRE,
  DOORS,
  doorFromStreet,
  doorOut,
  insideOf,
  streetOf,
  toLocal,
  type Door,
} from './plan';
import { createStreetDoors } from './street-doors';
import { createThreshold, type Visitor } from './threshold';
import { clipCamera } from './view';
import { createCathedralWalker, type CathedralWalker } from './walker';

const HINT_WITHIN_M = 9;
const HINT_STREET = 'Покровський собор: заходьте в двері';
const HINT_DOOR = 'Надвір — ідіть у відчинені двері';

export interface CathedralSite extends IndoorSite<CathedralWalker> {
  action(): void;
  canAct(): boolean;
  threshold: ReturnType<typeof createThreshold>;
  /** Moves the walker inside, by the plan's metres; for the debug API. */
  place(u: number, v: number, yaw: number): void;
}

export type CathedralSiteOptions = IndoorSiteOptions & {
  visitor: Visitor;
  candleHost: CandleHost;
  elapsed?: (() => number) | undefined;
};

export function createCathedralSite(options: CathedralSiteOptions): CathedralSite {
  const candles = createCandles(options.candleHost);
  const threshold = createThreshold(options.visitor);
  const site = createIndoorSite<Door, CathedralWalker>(
    {
      ...options,
      setTownPaused(on) {
        if (!on) candles.finish();
        threshold.enter(on);
        options.setTownPaused(on);
      },
    },
    {
      id: 'cathedral',
      centre: CENTRE,
      entering: 'Заходимо до собору…',
      background: [0.08, 0.06, 0.04],
      within: { prefetchM: 70, unloadM: 420 },
      clip: clipCamera,
      load: () =>
        import('./interior').then(
          module => (scene, y, cheap) =>
            module.buildInterior(scene, y, cheap, options.elapsed, candles),
        ),
      prefetch: () => void import('./interior').catch(() => undefined),
      doorFromStreet,
      enter(door, groundY) {
        const at = insideOf(door);
        const walker = createCathedralWalker(groundY);
        walker.place(at.u, at.v, at.yaw);
        return walker;
      },
      doorOut(state) {
        const { u, v } = toLocal(state.x, state.z);
        return doorOut(u, v);
      },
      streetOf,
      firstDoor: DOORS[0]!,
      outdoor: { withinM: 260, create: createStreetDoors },
      hint(x, z, inside) {
        if (inside) {
          const { u, v } = toLocal(inside.x, inside.z);
          const hint = candles.hint(inside);
          return !candles.canAct(inside) && (u < -21 || Math.abs(v) > 11.8) ? HINT_DOOR : hint;
        }
        const near = DOORS.some(door => {
          const spot = streetOf(door);
          return Math.hypot(x - spot.x, z - spot.z) < HINT_WITHIN_M;
        });
        return near ? HINT_STREET : null;
      },
    },
  );
  const dispose = site.dispose;
  const step = site.step;
  return Object.assign(site, {
    dispose() {
      candles.finish();
      threshold.cancel();
      dispose();
    },
    threshold,
    step(input: Parameters<typeof step>[0], dt: number) {
      if (site.walker && candles.step(site.walker, dt)) return site.walker.get();
      return step(input, dt);
    },
    action() {
      if (site.walker) candles.action(site.walker.get());
    },
    canAct: () => !!site.walker && candles.canAct(site.walker.get()),
    place: (u: number, v: number, yaw: number) => site.walker?.place(u, v, yaw),
  });
}
