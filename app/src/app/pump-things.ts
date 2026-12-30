// The street pumps of the plan in the parts that move: a column, a lever and, in winter, ice.
// The plan of the streets and the yards know one thing, `water_pump`.
import type { ThingModel } from '../render/city/things/library-types';
import type { PlacedThing, ThingStore } from '../render/city/things/thing-store';
import { seasonNow } from '../season/state';
import type { Session } from './session';

/** The axis of the lever over the ground, m, and how far it turns when it is pressed, rad. */
export const PIVOT_M = 0.96;
export const PRESSED_RAD = 0.36;

export interface PumpPlace {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** The spout looks to (-sin yaw, -cos yaw), the lever the other way. */
  readonly yaw: number;
  /** Turns the lever: 0 = up, 1 = pressed. */
  press(share: number): void;
}

/** Turn of the lever: first about its axis, then with the pump. */
export function leverTurn(yaw: number, share: number): [number, number, number, number] {
  const [sy, cy] = [Math.sin(yaw / 2), Math.cos(yaw / 2)];
  const [sx, cx] = [Math.sin((PRESSED_RAD * share) / 2), Math.cos((PRESSED_RAD * share) / 2)];
  return [cy * sx, sy * cx, -sy * sx, cy * cx];
}

export function createPumpThings(s: Session, store: ThingStore, models: readonly ThingModel[]) {
  const numberOf = (name: string): number => models.findIndex(model => model.name === name);
  const [plan, body, lever, ice] = ['water_pump', 'pump-body', 'pump-lever', 'pump-ice'].map(
    numberOf,
  ) as [number, number, number, number];
  const sheets: number[] = [];
  let icy = seasonNow.winter;

  return {
    isPump: (model: number): boolean => model === plan,
    /** Puts the parts down; returns the thing with the wall. */
    add(thing: PlacedThing): PlacedThing {
      const { x, y, z, yaw } = thing;
      const column = { ...thing, model: body };
      store.add(column);
      const arm = store.add({ ...thing, model: lever, y: y + PIVOT_M });
      const sheet = store.add({ ...thing, model: ice });
      store.setHidden(sheet, !icy);
      sheets.push(sheet);
      const press = (share: number): void => {
        if (arm >= 0) store.setPose(arm, x, y + PIVOT_M, z, leverTurn(yaw, share));
      };
      s.pumpPlaces.push({ x, y, z, yaw, press });
      return column;
    },
    /** The ice comes and goes with the season. */
    frost(): void {
      if (icy === seasonNow.winter) return;
      icy = seasonNow.winter;
      for (const sheet of sheets) store.setHidden(sheet, !icy);
    },
  };
}
