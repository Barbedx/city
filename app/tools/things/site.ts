// The ground a plan of things is made on: every thing that is put down keeps its place, and says
// no when it does not fit.
import { GROUND_KIND } from '../../src/render/city/ground-kinds';
import type { LibraryJson } from '../../src/render/city/things/library-types';
import { streetSeed } from './appearance';
import { footprintOf, meet, type Footprint } from '../../src/render/city/things/thing-places';
import type { TownScan } from './town-scan';

export type Kinds = ReadonlySet<number>;
const { terrain, lawn, meadow, field, paving, sand, path, bank } = GROUND_KIND;
export const SOFT: Kinds = new Set([terrain, lawn, meadow, sand]);
export const SOFT_OR_PAVED: Kinds = new Set([...SOFT, paving, path]);
export const OPEN_LAND: Kinds = new Set([...SOFT, field]);
export const SHORE: Kinds = new Set([...SOFT, bank]);

/** Rare things keep this far from the next one of their kind, m; squares and markets do not ask. */
const ALONE_M: Readonly<Record<string, number>> = {
  kiosk_a: 260,
  kiosk_b: 170,
  notice_board: 150,
  gas_box: 220,
  transformer_box: 260,
  water_pump: 240,
  cafe_table: 60,
};
const PROBE_M = 0.45;
const GAP_M = 0.3;
const STEEPEST_M = 0.45;
const CELL_M = 32;

export type Row = [x: number, y: number, z: number, yaw: number, seed: number];

/** Turn of a thing whose front looks along x, z. */
export const yawTowards = (x: number, z: number): number => Math.atan2(-x, -z);

export interface Placement {
  name: string;
  x: number;
  z: number;
  yaw: number;
}

export interface Site {
  readonly rows: Record<string, Row[]>;
  readonly town: TownScan;
  /** Puts a thing down when its ground is of these kinds, free and level enough. */
  put(
    name: string,
    x: number,
    z: number,
    yaw: number,
    kinds: Kinds,
    gap?: number,
    slope?: number,
  ): boolean;
  /** Withdraw a provisional placement and its occupied space together. */
  withdraw(matches: (name: string, x: number, z: number) => boolean): void;
  /** Reserve a whole group or nothing. */
  putGroup(items: Placement[], kinds: Kinds, gap: number, slope: number): boolean;
  /** The same for a thing along a street: rare ones keep away from their like. */
  putRare(name: string, x: number, z: number, yaw: number, kinds: Kinds, gap?: number): boolean;
  /** Is a thing of these names within `reach`? */
  isNear(names: RegExp, x: number, z: number, reach: number): boolean;
}

export function createSite(town: TownScan, { things }: LibraryJson): Site {
  const rows: Record<string, Row[]> = {};
  const cells = new Map<string, (Footprint & { row: Row })[]>();
  const cellOf = (v: number): number => Math.floor(v / CELL_M);

  function meets(print: Footprint, gap: number): boolean {
    for (let cx = cellOf(print.x) - 1; cx <= cellOf(print.x) + 1; cx++)
      for (let cz = cellOf(print.z) - 1; cz <= cellOf(print.z) + 1; cz++)
        if (cells.get(`${cx},${cz}`)?.some(other => meet(print, other, gap))) return true;
    return false;
  }

  function fit({ name, x, z, yaw }: Placement, kinds: Kinds, gap: number, slope: number) {
    const about = things[name];
    if (!about) throw new Error(`The library has no «${name}»`);
    const box = about.box.flat() as [number, number, number, number, number, number];
    const print = footprintOf({ box }, { x, z, yaw });
    const halfX = print.halfX + gap;
    const halfZ = print.halfZ + gap;
    const across = Math.max(1, Math.ceil((2 * halfX) / PROBE_M));
    const along = Math.max(1, Math.ceil((2 * halfZ) / PROBE_M));
    let low = Infinity;
    let high = -Infinity;
    for (let i = 0; i <= across; i++)
      for (let k = 0; k <= along; k++) {
        const u = ((2 * i) / across - 1) * halfX;
        const v = ((2 * k) / along - 1) * halfZ;
        const px = print.x + u * print.cos + v * print.sin;
        const pz = print.z - u * print.sin + v * print.cos;
        if (!kinds.has(town.kindAt(px, pz)) || town.isTaken(px, pz)) return false;
        const height = town.heightAt(px, pz);
        if (height === null) return false;
        low = Math.min(low, height);
        high = Math.max(high, height);
      }
    if (high - low > slope || meets(print, gap)) return false;
    return { print, y: (low + high) / 2 };
  }

  function place({ name, x, z, yaw }: Placement, print: Footprint, y: number) {
    const key = `${cellOf(print.x)},${cellOf(print.z)}`;
    const round = (v: number): number => Math.round(v * 100) / 100;
    const turn = Math.round(((yaw % (2 * Math.PI)) + Number.EPSILON) * 1000) / 1000;
    const px = round(x),
      pz = round(z);
    const row: Row = [px, round(y), pz, turn, streetSeed(name, px, pz)];
    (rows[name] ??= []).push(row);
    const list = cells.get(key) ?? [];
    list.push({ ...print, row });
    cells.set(key, list);
  }

  const site: Site = {
    rows,
    town,
    putRare(name, x, z, yaw, kinds, gap) {
      const alone = ALONE_M[name] ?? 0;
      if (rows[name]?.some(([rx, , rz]) => Math.hypot(rx - x, rz - z) < alone)) return false;
      return site.put(name, x, z, yaw, kinds, gap);
    },
    put(name, x, z, yaw, kinds, gap = GAP_M, slope = STEEPEST_M) {
      const item = { name, x, z, yaw };
      const spot = fit(item, kinds, gap, slope);
      if (!spot) return false;
      place(item, spot.print, spot.y);
      return true;
    },
    withdraw(matches) {
      const removed = new Set<Row>();
      for (const [name, list] of Object.entries(rows)) {
        rows[name] = list.filter(row => {
          if (!matches(name, row[0], row[2])) return true;
          removed.add(row);
          return false;
        });
      }
      for (const [key, list] of cells)
        cells.set(
          key,
          list.filter(item => !removed.has(item.row)),
        );
    },
    putGroup(items, kinds, gap, slope) {
      const group: { item: Placement; print: Footprint; y: number }[] = [];
      for (const item of items) {
        const spot = fit(item, kinds, gap, slope);
        if (!spot || group.some(other => meet(other.print, spot.print, gap))) return false;
        group.push({ item, ...spot });
      }
      for (const { item, print, y } of group) place(item, print, y);
      return true;
    },
    isNear: (names, x, z, reach) =>
      Object.entries(rows).some(
        ([name, list]) =>
          names.test(name) && list.some(([rx, , rz]) => Math.hypot(rx - x, rz - z) < reach),
      ),
  };
  return site;
}
