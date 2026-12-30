// Walks every fence of a built map and counts the bad ones:
//   bun tools/fence-audit.ts [map folder] [--list] [--json file]
// Reads the tiles and finds the breakable panels the way the game does, so it checks both what is
// drawn and what stops a walker. The rules themselves are pure (`auditFences`).
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { sectionPieces } from '../src/destruction/prop-pieces';
import { boxDistance, type GroundBox } from '../src/drive/city-collision';
import { blocksPeople } from '../src/drive/fences';
import {
  drawGroundKinds,
  GROUND_KIND,
  kindAt,
  type GroundKinds,
} from '../src/render/city/ground-kinds';
import { bucketOf } from '../src/render/city/page-classify';
import { BUCKET } from '../src/render/city/page-format';
import { groundUnder } from '../src/render/city/page-pack';
import { findPageProps } from '../src/render/city/page-prop-find';
import { readTile, type SourcePart } from '../src/render/city/page-source';
import { decodeMeshoptGlb } from '../src/render/tile-decode';
import { repairTileBuffer } from '../src/render/tile-repair-buffer';

export type P = readonly [x: number, z: number];

/** An upright sheet between two points. */
export interface Panel {
  a: P;
  b: P;
  /** Heights of the top edge over `a` and `b`, m. */
  topA: number;
  topB: number;
  /** Material and strip of the fence atlas. */
  look: string;
}

export interface FenceSite {
  /** Is the road drawn here? Some are narrower than their class. */
  paved?: (p: P) => boolean;
  panels: readonly Panel[];
  /** Carriageways: the axis and half the width, m. */
  roads: readonly { a: P; b: P; half: number }[];
  houses: readonly (readonly P[])[];
  /** Boxes that stop a walker; without them the collisions are not checked. */
  boxes?: readonly GroundBox[];
}

export const FAULTS = ['gap', 'askew', 'step', 'doubled', 'road', 'house', 'walkThrough'] as const;
export type Fault = (typeof FAULTS)[number];
export type FenceReport = Record<Fault, P[]>;

/** Narrower sheets are posts, m. */
const POST_M = 0.4;
/** Gate leaves and wickets have a height of their own; nothing narrower is compared, m. */
const LEAF_M = 1.6;
/** Ends this near are one corner, m. */
const JOINT_M = 0.2;
/** A wider opening is no hole in a run but the end of it, m. */
const HOLE_M = 3.5;
/** Tops of neighbours in a run may differ by this much, m. */
const STEP_M = 0.12;
/** Turn at which a run becomes a corner, cosine. */
const STRAIGHT = Math.cos((12 * Math.PI) / 180);
/** Two sheets on one line share more than this, m. */
const SHARED_M = 0.4;
/** Pillars of a gate are wider than the posts of a fence, m. */
const PILLAR_M = 0.22;
/** A fence may touch a wall and the edge of a road, m. */
const TOUCH_M = 0.3;
/** A way in of 0.7 m, the width of a walker, leaves 0.1 m that touches no wall. */
const WAY_STEP_M = 2 * (0.35 - TOUCH_M);
const CELL_M = 12;

const lengthOf = ({ a, b }: Panel): number => Math.hypot(b[0] - a[0], b[1] - a[1]);
const gapOf = (p: P, q: P): number => Math.hypot(p[0] - q[0], p[1] - q[1]);
const between = (p: P, q: P, t: number): P => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];

function toSegment(p: P, a: P, b: P): number {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz || 1);
  return gapOf(p, between(a, b, Math.min(1, Math.max(0, t))));
}

function insideRing(p: P, ring: readonly P[]): boolean {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, az] = ring[i]!;
    const [bx, bz] = ring[j]!;
    if (az > p[1] !== bz > p[1] && p[0] < ((bx - ax) * (p[1] - az)) / (bz - az) + ax) hit = !hit;
  }
  return hit;
}

const sideOf = (p: P, a: P, b: P): number =>
  (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
const crosses = (p: P, q: P, { a, b }: Panel): boolean =>
  sideOf(a, p, q) * sideOf(b, p, q) < 0 && sideOf(p, a, b) * sideOf(q, a, b) < 0;

/** Things by the cells their bounds touch. */
function index<T>(items: readonly T[], corners: (item: T) => readonly P[], margin: number) {
  const cells = new Map<string, T[]>();
  for (const item of items) {
    const all = corners(item);
    const low = (k: 0 | 1): number =>
      Math.floor((Math.min(...all.map(p => p[k])) - margin) / CELL_M);
    const high = (k: 0 | 1): number =>
      Math.floor((Math.max(...all.map(p => p[k])) + margin) / CELL_M);
    for (let i = low(0); i <= high(0); i++)
      for (let j = low(1); j <= high(1); j++) {
        const key = `${i}:${j}`;
        const cell = cells.get(key);
        if (cell) cell.push(item);
        else cells.set(key, [item]);
      }
  }
  return ([x, z]: P): readonly T[] =>
    cells.get(`${Math.floor(x / CELL_M)}:${Math.floor(z / CELL_M)}`) ?? [];
}

export function auditFences({
  panels: sheets,
  roads,
  houses,
  boxes,
  paved = () => true,
}: FenceSite): FenceReport {
  const panels = sheets.filter(panel => lengthOf(panel) > POST_M);
  const pillars = sheets.filter(p => lengthOf(p) <= POST_M && lengthOf(p) > PILLAR_M);
  const near = index(panels, ({ a, b }) => [a, b], HOLE_M);
  const pillarsAt = index(pillars, ({ a, b }) => [a, b], 1);
  const roadsAt = index(roads, ({ a, b }) => [a, b], 14);
  const housesAt = index(houses, ring => ring, 1);
  const boxesAt = index(boxes ?? [], ({ cx, cz, ux, uz, hu }) => [
    [cx - ux * hu, cz - uz * hu],
    [cx + ux * hu, cz + uz * hu],
  ], 1); // prettier-ignore

  const onRoad = (p: P): boolean =>
    roadsAt(p).some(({ a, b, half }) => toSegment(p, a, b) < half - TOUCH_M) && paved(p);
  const inHouse = (p: P): boolean =>
    housesAt(p).some(
      ring =>
        insideRing(p, ring) &&
        ring.every((q, i) => toSegment(p, q, ring[(i + 1) % ring.length]!) > TOUCH_M),
    );
  const touches = (p: P, ring: readonly P[]): boolean =>
    insideRing(p, ring) ||
    ring.some((q, i) => toSegment(p, q, ring[(i + 1) % ring.length]!) < TOUCH_M);
  const atHouse = (p: P): boolean => housesAt(p).some(ring => touches(p, ring));
  const atPillar = (p: P): boolean =>
    pillarsAt(p).some(({ a, b }) => gapOf(between(a, b, 0.5), p) < JOINT_M);

  const report = Object.fromEntries(FAULTS.map(fault => [fault, []])) as unknown as FenceReport;
  for (const panel of panels) {
    const { a, b } = panel;
    const length = lengthOf(panel);
    const ux = (b[0] - a[0]) / length;
    const uz = (b[1] - a[1]) / length;
    const middle = between(a, b, 0.5);
    const cosine = (o: Panel): number =>
      Math.abs(((o.b[0] - o.a[0]) * ux + (o.b[1] - o.a[1]) * uz) / lengthOf(o));

    const spots = [0.1, 0.3, 0.5, 0.7, 0.9].map(t => between(a, b, t));
    if (spots.some(onRoad)) report.road.push(middle);
    if (spots.some(inHouse)) report.house.push(middle);
    if (
      boxes &&
      spots.some(
        p => !atHouse(p) && !boxesAt(p).some(box => boxDistance(box, p[0], p[1]) < JOINT_M),
      )
    )
      report.walkThrough.push(middle);
    if (
      [...new Set([...near(a), ...near(middle), ...near(b)])].some(o => {
        if (o === panel || cosine(o) < 0.999) return false;
        const along = [o.a, o.b].map(p => (p[0] - a[0]) * ux + (p[1] - a[1]) * uz);
        const aside = [o.a, o.b].map(p => Math.abs((p[1] - a[1]) * ux - (p[0] - a[0]) * uz));
        const shared = Math.min(length, Math.max(...along)) - Math.max(0, Math.min(...along));
        return Math.max(...aside) < JOINT_M / 2 && shared > SHARED_M;
      })
    )
      report.doubled.push(middle);

    for (const [end, top, out] of [
      [a, panel.topA, -1],
      [b, panel.topB, 1],
    ] as const) {
      const others = near(end).filter(o => o !== panel);
      const joined = others.filter(o => toSegment(end, o.a, o.b) < JOINT_M);
      for (const o of joined) {
        if (o.look !== panel.look || cosine(o) < STRAIGHT) continue;
        if (Math.min(length, lengthOf(o)) < LEAF_M) continue;
        const theirs =
          gapOf(o.a, end) < JOINT_M ? o.topA : gapOf(o.b, end) < JOINT_M ? o.topB : top;
        // Each joint once: the panel whose end comes first in x, then z, reports it.
        if (Math.abs(theirs - top) > STEP_M && (middle[0] - (o.a[0] + o.b[0]) / 2 || 1) > 0)
          report.step.push(end);
      }
      if (joined.length) continue;
      // The nearest loose end of a like panel on the far side of this one.
      let best: { p: P; gap: number } | null = null;
      for (const o of others) {
        if (o.look !== panel.look || cosine(o) < STRAIGHT) continue;
        for (const p of [o.a, o.b]) {
          const gap = gapOf(p, end);
          if (gap > HOLE_M || gap >= (best?.gap ?? Infinity)) continue;
          const beyond = ((((o.a[0] + o.b[0]) / 2 - end[0]) * ux + ((o.a[1] + o.b[1]) / 2 - end[1]) * uz) * out); // prettier-ignore
          if (beyond > 0) best = { p, gap };
        }
      }
      if (!best || (atPillar(end) && atPillar(best.p))) continue;
      const hole = between(end, best.p, 0.5);
      if (onRoad(hole) || inHouse(hole)) continue;
      // One house stands all the way from end to end: it closes the run.
      const steps = Math.ceil(best.gap / WAY_STEP_M);
      const way = Array.from({ length: steps + 1 }, (_, i) => between(end, best.p, i / steps));
      if (housesAt(end).some(ring => way.every(p => touches(p, ring)))) continue;
      // Another fence, or a leaf of an open gate, stands in it.
      if (others.some(o => crosses(end, best.p, o))) continue;
      const aside = Math.abs((best.p[1] - end[1]) * ux - (best.p[0] - end[0]) * uz);
      if (end[0] - best.p[0] < 0 || (end[0] === best.p[0] && end[1] < best.p[1]))
        report[aside < JOINT_M ? 'gap' : 'askew'].push(hole);
    }
  }
  return report;
}

/** Road widths of the generator (map/generator/road_trees.py), m. */
const WIDTHS: Record<string, number> = {
  motorway: 22, trunk: 21, primary: 18, secondary: 15, tertiary: 11,
  unclassified: 7, residential: 7, living_street: 6, service: 4, pedestrian: 6,
}; // prettier-ignore
/** The yards of the town reach a little over the edge of its square; villages begin far out, m. */
const TOWN_M = 6500;
/** Lower things are the edges of flower beds, m. */
const LOW_M = 0.5;
/** What starts higher above the ground belongs to a house, m. */
const STANDS_M = 0.8;

function drain<T>(work: Generator<void, T>): T {
  for (;;) {
    const step = work.next();
    if (step.done) return step.value;
  }
}

function panelsOf(part: SourcePart, groundAt: (x: number, z: number) => number): Panel[] {
  const { positions, indices, uv, material } = part;
  const panels: Panel[] = [];
  const triangles = Array.from({ length: indices.length / 3 }, (_, t) => t);
  for (const piece of drain(sectionPieces(part, triangles))) {
    if (piece.triangles.length !== 2) continue;
    const ends = new Map<string, { p: P; low: number; top: number }>();
    let v = 0;
    for (const t of piece.triangles)
      for (let c = t * 3; c < t * 3 + 3; c++) {
        const i = indices[c]!;
        const [x, y, z] = [0, 1, 2].map(k => positions[i * 3 + k]!) as [number, number, number];
        v += uv ? uv[i * 2 + 1]! / 6 : 0;
        const key = `${x.toFixed(1)}:${z.toFixed(1)}`;
        const end = ends.get(key);
        if (!end) ends.set(key, { p: [x, z], low: y, top: y });
        else [end.low, end.top] = [Math.min(end.low, y), Math.max(end.top, y)];
      }
    const [one, two] = [...ends.values()];
    if (ends.size !== 2 || !one || !two || one.low > groundAt(...one.p) + STANDS_M) continue;
    if (one.top - one.low < LOW_M) continue;
    const strip = material === 'fence_tex' ? Math.floor((1 - v) * 9) : '';
    panels.push({ a: one.p, b: two.p, topA: one.top, topB: two.top, look: material + strip });
  }
  return panels;
}

export async function readFences(root: string): Promise<FenceSite & { boxes: GroundBox[] }> {
  const json = (name: string) => JSON.parse(readFileSync(join(root, name), 'utf8'));
  const chunks = json('chunks.json').chunks as { glb: string; bounds: [number, number, number, number] }[]; // prettier-ignore
  const drive = json('drive.json') as Record<'buildings' | 'buildingParts' | 'regionBuildings', number[][]> &
    Record<'roads' | 'regionRoads', [string, P[]][]>; // prettier-ignore
  const panels: Panel[] = [];
  const boxes: GroundBox[] = [];
  const grounds: { bounds: readonly number[]; kinds: GroundKinds }[] = [];
  for (const { glb, bounds } of chunks) {
    const file = readFileSync(join(root, glb));
    const bytes = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
    const tile = readTile(
      repairTileBuffer(await decodeMeshoptGlb(bytes as ArrayBuffer, MeshoptDecoder)),
    );
    const { parts } = tile;
    const groundAt = groundUnder(tile, bounds);
    const flat = parts.filter(({ material }) => bucketOf(material) === BUCKET.ground);
    grounds.push({ bounds, kinds: drawGroundKinds(flat, bounds) });
    for (const part of parts)
      if (/^(fence_(?!plinth)|gate_)/.test(part.material)) panels.push(...panelsOf(part, groundAt));
    for (const { thing } of findPageProps(parts, groundAt).things)
      if (blocksPeople(thing)) boxes.push(thing.box);
  }
  const ring = (row: number[], from: number): P[] =>
    [0, 2, 4, 6].map(i => [row[from + i]!, row[from + i + 1]!]);
  // A house of several wings is told by its wings, not by the box around them. The parts count the
  // houses of the villages on from those of the town.
  const winged = new Set(drive.buildingParts.map(row => row[0]!));
  return {
    panels,
    boxes,
    paved([x, z]) {
      const tile = grounds.find(
        ({ bounds: b }) => x >= b[0]! && z >= b[1]! && x < b[2]! && z < b[3]!,
      );
      const kind = tile ? kindAt(tile.kinds, x, z) : GROUND_KIND.none;
      return kind === GROUND_KIND.asphalt || kind === GROUND_KIND.track;
    },
    houses: [
      ...[...drive.buildings, ...drive.regionBuildings]
        .filter((_, i) => !winged.has(i))
        .map(row => ring(row, 0)),
      ...drive.buildingParts.map(row => ring(row, 1)),
    ],
    roads: [...drive.roads, ...drive.regionRoads].flatMap(([kind, points]) =>
      points.slice(1).map((b, i) => ({ a: points[i]!, b, half: (WIDTHS[kind] ?? 7) / 2 })),
    ),
  };
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const jsonFile = args.includes('--json') ? args[args.indexOf('--json') + 1] : undefined;
  const folder = args.find(arg => !arg.startsWith('--') && arg !== jsonFile);
  const site = await readFences(
    folder ? resolve(folder) : resolve(import.meta.dirname, '../public/okhtyrka'),
  );
  const report = auditFences(site);
  const town = ([x, z]: P): boolean => Math.abs(x) < TOWN_M && Math.abs(z) < TOWN_M;
  const count = (list: P[]): string => `${list.filter(town).length} + ${list.filter(p => !town(p)).length}`; // prettier-ignore
  console.log(`panels, town + villages: ${count(site.panels.filter(p => lengthOf(p) > POST_M).map(p => p.a))}`); // prettier-ignore
  for (const fault of FAULTS) console.log(`${fault}: ${count(report[fault])}`);
  if (args.includes('--list'))
    for (const fault of FAULTS)
      for (const [x, z] of report[fault].filter(town).slice(0, 40))
        console.log(fault, x.toFixed(1), z.toFixed(1));
  if (jsonFile) writeFileSync(jsonFile, JSON.stringify(report));
}
