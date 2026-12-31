// Exchange pavement walkers only. Never turn a guest, an officer or the subject of a local
// interaction into a different person, even when two districts used the same numeric id.
import { cancelMovement } from './pedestrian-context';
import { STREET_PEOPLE, type StreetLayer, type WalkerRow } from '../net/street';
import { PEOPLE_VARIANTS } from './avatars/people-variants';
import { townNpc, joinErrand } from './pedestrian-errand';
import { samplePath, type SidewalkNetwork, type SidewalkPath } from './pedestrian-network';
import type { SimPed } from './pedestrian-sim';
import type { createCrossingWalks } from './pedestrian-crossing';

export type StreetWalkers = StreetLayer<WalkerRow[]>;
const company = ['none', 'walk', 'chat'] as const;
const cm = (value: number) => Math.round(value * 100);
const ambient = (ped: SimPed) => !ped.officer && !ped.guest && !ped.knock && !ped.deed;
export function streetWalkers(
  peds: Map<number, SimPed>,
  network: SidewalkNetwork,
  crossings: ReturnType<typeof createCrossingWalks> | undefined,
  make: (id: number, key: number, path: SidewalkPath) => SimPed,
  groundAt: (x: number, z: number) => number,
): StreetWalkers {
  const indexes = new WeakMap<SidewalkPath, number>();
  const indexOf = (path: SidewalkPath) => {
    let idx = indexes.get(path);
    if (idx === undefined) indexes.set(path, (idx = network.paths.indexOf(path)));
    return idx;
  };
  return {
    capture() {
      const rows: WalkerRow[] = [];
      for (const p of peds.values()) {
        if (!ambient(p)) continue;
        const { mood } = p;
        const [zebra, phase, waited] = crossings?.save(p) ?? [0, 0, 0];
        rows.push([
          p.id,
          p.key,
          indexOf(p.path),
          cm(p.s),
          p.dir,
          cm(p.speed),
          Number(p.running),
          Math.round((p.yaw % (2 * Math.PI)) * 1000),
          cm(Math.max(0, mood.waitS)),
          company.indexOf(mood.company),
          mood.partner,
          Number(mood.follows),
          cm(mood.laneM),
          mood.plan && Number.isFinite(mood.plan.remaining) && !mood.plan.returning
            ? cm(mood.plan.remaining)
            : 0,
          cm(p.x),
          cm(p.z),
          zebra,
          phase,
          waited,
        ]);
        if (rows.length >= STREET_PEOPLE) break;
      }
      return rows;
    },
    restore(rows, ageS) {
      if (
        rows.some(
          ([, key, path, s]) =>
            !PEOPLE_VARIANTS[key >> 1] ||
            !network.paths[path] ||
            s > cm(network.paths[path]!.total),
        )
      )
        return;
      const keep = new Set(rows.map(row => row[0]));
      for (const [id, p] of peds)
        if (ambient(p) && !keep.has(id)) {
          cancelMovement(p);
          peds.delete(id);
        }
      for (const [
        id,
        key,
        index,
        along,
        dir,
        speed,
        running,
        yaw,
        wait,
        group,
        partner,
        follows,
        lane,
        remaining,
        x,
        z,
        zebra,
        phase,
        waited,
      ] of rows) {
        const path = network.paths[index]!;
        const local = peds.get(id);
        if (local && !ambient(local)) continue;
        if (local?.movement) {
          if (
            local.key === key &&
            ((wait && local.movement.kind === 'sit') || local.movement.kind === 'jump')
          )
            continue;
          cancelMovement(local);
        }
        const p = local?.key === key ? local : make(id, key, path);
        p.path = path;
        p.dir = dir === 1 ? 1 : -1;
        p.speed = speed / 100;
        p.running = !!running;
        p.yaw = p.targetYaw = yaw / 1000;
        const m = p.mood;
        m.waitS = Math.max(0, wait / 100 - ageS);
        m.faceYaw = wait ? p.yaw : null;
        m.company = company[group]!;
        m.partner = partner;
        m.follows = !!follows;
        m.laneM = m.sideM = lane / 100;
        p.npc = townNpc(id, PEOPLE_VARIANTS[p.variantId]!.category, p.running);
        m.plan = p.npc.plan;
        m.plan.returning = remaining === 0;
        m.plan.remaining = remaining ? remaining / 100 : Infinity;
        p.offX = p.offZ = p.hurryS = 0;
        p.crossing = null;
        crossings?.restore(p, zebra, phase, waited);
        const advance = p.crossing || wait ? 0 : p.speed * ageS;
        p.s = Math.min(path.total, Math.max(0, along / 100 + advance * p.dir));
        const [, , tx, tz] = samplePath(path, p.s);
        p.laneX = tx;
        p.laneZ = tz;
        p.x = x / 100 + tx * advance * p.dir;
        p.z = z / 100 + tz * advance * p.dir;
        p.y = groundAt(p.x, p.z);
      }
      for (const [id] of rows) {
        const a = peds.get(id)!;
        const b = peds.get(a.mood.partner);
        if (
          ambient(a) &&
          b &&
          ambient(b) &&
          b.mood.partner === id &&
          a.id < b.id &&
          a.mood.company !== 'none' &&
          a.mood.plan &&
          b.mood.plan
        )
          joinErrand(
            a.mood.plan,
            b.mood.plan,
            PEOPLE_VARIANTS[a.variantId]!.category,
            PEOPLE_VARIANTS[b.variantId]!.category,
            a.mood.company === 'chat',
          );
      }
    },
  };
}
