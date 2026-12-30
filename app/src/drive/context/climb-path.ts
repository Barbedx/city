// The way of the body over an edge: to it, up until the hands hold it, over it and down. A pure
// line in time; whether it is free is asked before the first step and again on every one.
import type { Edge } from './climb-edges';
import type { Body } from './sit';
import type { ClimbPlan, ClimbWay } from './climb-over';

export interface Spot {
  x: number;
  y: number;
  z: number;
}

/** Feet to palms, hanging by the hands. */
const HANG_M = 1.95;
const OVER_M = 0.03;
const CREST_STEPS = 12;
const WALK_MPS = 3.2;
const TURN_PER_S = 9;
const TURN_S = 0.35;
const RISE_MPS = 3.4;
const GRAVITY = 14;
const SWEEP_M = 0.1;
const SAMPLE_S = 0.05;

const clamp = (v: number, most = 1): number => Math.min(most, Math.max(0, v));
const smooth = (v: number): number => {
  const t = clamp(v);
  return t * t * (3 - 2 * t);
};

export interface PathOptions {
  way: ClimbWay;
  edge: Edge;
  scale: number;
  /** Beside the edge, on the ground or a lower roof. */
  foot: Spot;
  /** Behind the edge; for a fence over its middle. */
  deck: Spot;
  /** Where the feet come down behind a fence. */
  land: Spot;
  /** Height of an uneven top under (x, z). */
  ground?(x: number, z: number): number | null;
  safe(p: Spot): boolean;
  /** Is what is climbed still there? */
  holds(): boolean;
}

/** Heights of the top on the way from the edge to the place behind it. */
function crossing({ ground, foot, deck }: PathOptions): number[] {
  if (!ground) return [];
  return Array.from({ length: CREST_STEPS }, (_, i) => {
    const s = (i + 1) / CREST_STEPS;
    const x = foot.x + (deck.x - foot.x) * s;
    return ground(x, foot.z + (deck.z - foot.z) * s) ?? -Infinity;
  });
}

/** null when the way is not free. */
export function climbPath(a: Body, o: PathOptions): ClimbPlan | null {
  const { way, edge: e, scale, foot, deck, land, safe } = o;
  const start = { x: a.x, y: a.y, z: a.z };
  const base = foot.y;
  const crest = Math.max(e.top, ...crossing(o));
  const above = crest + OVER_M;
  /** Down from a raised rim to where the feet stand behind it. */
  const settle = o.ground ? above - Math.max(e.top, deck.y) - OVER_M : 0;
  const hang = Math.min(e.top + OVER_M, Math.max(base, e.top - HANG_M * scale));
  /** Never into a slope or a windscreen. */
  const clear = (p: Spot): Spot => {
    const y = o.ground?.(p.x, p.z) ?? null;
    return y !== null && y + OVER_M > p.y ? { ...p, y: y + OVER_M } : p;
  };
  const mantle = (t: number): Spot => {
    const s = smooth((t - 0.5) / 0.5);
    const y = hang + (above - hang) * smooth(t / 0.62) - settle * smooth((s - 0.7) / 0.3);
    const p = { x: foot.x + (deck.x - foot.x) * s, y, z: foot.z + (deck.z - foot.z) * s };
    return t < 0.5 ? p : clear(p);
  };
  const mantleS = 0.5 + 0.32 * (above - hang);
  const line =
    (p: Spot, q: Spot, sideways = (t: number) => t, up = sideways) =>
    (t: number): Spot => ({
      x: p.x + (q.x - p.x) * sideways(t),
      y: p.y + (q.y - p.y) * up(t),
      z: p.z + (q.z - p.z) * sideways(t),
    });
  const fallS = (m: number): number => Math.max(0.12, Math.sqrt((2 * Math.max(0, m)) / GRAVITY));
  const square = (t: number): number => t * t;
  const slowing = (t: number): number => 1 - (1 - t) * (1 - t);

  const parts: { walk?: boolean; seconds: number; at(t: number): Spot }[] = [];
  const first = way === 'down' ? { ...deck, y: o.ground ? deck.y : a.y } : foot;
  const walkM = Math.hypot(first.x - a.x, first.z - a.z);
  const walkS = Math.max(walkM / WALK_MPS, way === 'down' ? TURN_S : walkM > 0.02 ? 0.1 : 0);
  if (walkS > 0) {
    const walk = line(start, first);
    parts.push({
      walk: true,
      seconds: walkS,
      at: way === 'down' && o.ground ? t => clear(walk(t)) : walk,
    });
  }
  const low = { ...foot, y: hang };
  if (way === 'down') {
    parts.push({ seconds: mantleS, at: t => mantle(1 - t) });
    if (hang > base)
      parts.push({ seconds: fallS(hang - base), at: line(low, foot, t => t, square) });
  } else {
    if (hang > base)
      parts.push({
        seconds: Math.max(0.2, (hang - base) / RISE_MPS),
        at: line(first, low, slowing),
      });
    parts.push({ seconds: mantleS, at: mantle });
    if (way === 'over')
      parts.push({
        seconds: fallS(above - land.y),
        at: line({ ...deck, y: above }, land, slowing, square),
      });
  }

  const ends = parts.map(p => p.seconds);
  const total = ends.reduce((sum, s) => sum + s, 0);
  const find = (time: number): { index: number; t: number } => {
    let index = 0;
    while (index < parts.length - 1 && time >= ends[index]!) time -= ends[index++]!;
    return { index, t: clamp(time / ends[index]!) };
  };
  const at = (time: number): Spot => {
    const { index, t } = find(time);
    return parts[index]!.at(t);
  };
  const samples = Math.ceil(total / SAMPLE_S);
  for (let i = 0; i <= samples; i++) if (!safe(at((total * i) / samples))) return null;

  const facing = Math.atan2(e.nx, e.nz);
  const inside = (p: Spot): number => (e.x - p.x) * e.nx + (e.z - p.z) * e.nz;
  let time = 0;
  let done = false;
  const finish = (): false => {
    done = true;
    a.climb = null;
    a.tuck = 0;
    return false;
  };
  return {
    kind: 'climb',
    way,
    facing,
    walking: () => !done && parts[find(time).index]!.walk === true,
    cancel: () => void finish(),
    step(dt) {
      if (done) return false;
      const next = Math.min(total, time + dt);
      const from = at(time);
      const to = at(next);
      const way3 = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
      const n = Math.max(1, Math.ceil(way3 / SWEEP_M));
      for (let i = 1; i <= n; i++) if (!safe(at(time + ((next - time) * i) / n))) return finish();
      // A panel that a car has just taken holds nobody, nor does a car that drives off.
      if (!o.holds()) return finish();
      time = next;
      Object.assign(a, to);
      const turn = Math.atan2(Math.sin(facing - a.yaw), Math.cos(facing - a.yaw));
      a.yaw += turn * Math.min(1, dt * TURN_PER_S);
      if (time >= total) return finish();
      const { index, t } = find(time);
      const { walk } = parts[index]!;
      const arms = clamp((e.top - to.y - 0.45 * scale) / (0.35 * scale));
      // The hands go up during the rise, or at once when the edge is within reach.
      const climbed = index - (parts[0]!.walk ? 1 : 0);
      const falling = !walk && index === parts.length - 1 && way !== 'up';
      const early = way !== 'down' && climbed === 0 ? smooth(t / (hang > base ? 0.6 : 0.2)) : 1;
      a.climb =
        falling || walk
          ? null
          : { x: e.x, y: e.top, z: e.z, grip: arms * early, rise: to.y - base };
      const over = clamp(1 - Math.abs(e.top - to.y) / (0.8 * scale));
      a.tuck = walk ? 0 : 0.9 * over * (way === 'over' ? 1 : clamp(-inside(to) / 0.3 + 1));
      return true;
    },
  };
}
