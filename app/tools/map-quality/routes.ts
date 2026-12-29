import { obstacle } from '../../../tools/world-builder/map/quality/clearance';
import { SURFACE_CLEARANCE_M, wheelContactPoints, wheelSupport } from '../../src/drive/car-ground';
import { type BridgeProfile } from '../../src/traffic/bridge-height';
import { signedSurveyDistance, type SurveyPackage } from '../../src/app/survey-catalog';
import {
  LIMIT_M,
  type TileAudit,
  type Audit,
} from '../../../tools/world-builder/map/quality/audit';
import type { Point } from '../../../tools/world-builder/map/quality/surface';

export type Chunk = { id: string; glb: string; bounds: [number, number, number, number] };
type Probe = { x: number; z: number; road: boolean; seam?: string };
type Hit = { y: number; kind: string };
type Sample = {
  probe: Probe;
  asphalt: number | null;
  visible: number;
  hit: Hit | null;
  key: string;
};
const STRIDE_M = 2;
// Stay on opposite sides of the boundary, without folding road grade into the step.
const SEAM_EPSILON_M = 0.00001;
const HEIGHT_ROUNDING_M = 1e-6;
const CAR_LENGTH_M = 4.3;
const CAR_WIDTH_M = 1.8;
export class Routes {
  probes = new Map<string, Probe[]>();
  joins = new Map<string, { height: number | null; pack: string; x: number; z: number }>();
  private borders = new Map<string, Sample[]>();
  private pending = new Set<Sample>();
  private obstacles = new Map<string, [string, number, number, number, number][]>();
  obstacle(kind: string, x: number, z: number, low: number, high: number) {
    const key = this.cells.get(this.cell(x, z));
    if (!key) return;
    let list = this.obstacles.get(key);
    if (!list) this.obstacles.set(key, (list = []));
    list.push([kind, x, z, low, high]);
  }
  private cells = new Map<string, string>();
  constructor(
    private audit: Audit,
    chunks: Chunk[],
    private bridges: BridgeProfile,
    private size: number,
  ) {
    if (!(size > 0 && Number.isFinite(size))) throw Error('Invalid city tile size');
    for (const {
      id,
      bounds: [x, z, endX, endZ],
    } of chunks) {
      for (let i = x; i < endX; i += size)
        for (let j = z; j < endZ; j += size) this.cells.set(this.cell(i, j), id);
    }
  }
  private cell(x: number, z: number) {
    return `${Math.floor(x / this.size)}_${Math.floor(z / this.size)}`;
  }
  private put(
    name: string,
    x: number,
    z: number,
    road: boolean,
    pack?: SurveyPackage,
    seam?: string,
  ) {
    const outer = pack && signedSurveyDistance(pack, x, z) >= 0;
    if (!pack && this.cells.get(this.cell(x, z)) === undefined) return; // Roads continue beyond the region cut.
    const id = outer
      ? `${name}/${Math.floor(x / 1000)}_${Math.floor(z / 1000)}`
      : `okhtyrka/${this.cells.get(this.cell(x, z))}`;
    let list = this.probes.get(id);
    if (!list) this.probes.set(id, (list = []));
    const probe = { x, z, road, seam };
    if (!outer) {
      // The city assigns whole faces to tiles. A bridge near a border can be
      // drawn by either neighbour; the game picks the highest hit in both.
      const near = new Set<string>();
      for (const dx of [-32, 0, 32])
        for (const dz of [-32, 0, 32]) {
          const key = this.cells.get(this.cell(x + dx, z + dz));
          if (key) near.add(key);
        }
      if (near.size > 1) {
        const sample = {
          probe,
          hit: null,
          asphalt: null,
          visible: -Infinity,
          key: id.slice(id.indexOf('/') + 1),
        };
        this.pending.add(sample);
        for (const key of near) {
          let run = this.borders.get(key);
          if (!run) this.borders.set(key, (run = []));
          run.push(sample);
        }
        return;
      }
    }
    list.push(probe);
  }
  add(name: string, path: Point[], pack?: SurveyPackage, road = true) {
    if (path.length < 2 || path.some(p => !Number.isFinite(p[0]) || !Number.isFinite(p[1])))
      throw Error(`Invalid route ${name}`);
    let joins = 0;
    for (let i = 1; i < path.length; i++) {
      const [x, z] = path[i - 1]!,
        [xx, zz] = path[i]!;
      const dx = xx - x,
        dz = zz - z,
        len = Math.hypot(dx, dz);
      if (!len) continue;
      const count = Math.ceil(len / (pack ? STRIDE_M : 5));
      for (let j = 0; j <= count; j++) {
        const px = x + (dx * j) / count,
          pz = z + (dz * j) / count;
        this.put(name, px, pz, road, pack);
        if (!pack) continue;
        for (const direction of [-1, 1]) {
          const yaw = Math.atan2(-direction * dx, -direction * dz);
          for (const wheel of wheelContactPoints(
            px + 1.5 * Math.cos(yaw),
            pz - 1.5 * Math.sin(yaw),
            yaw,
            CAR_LENGTH_M,
            CAR_WIDTH_M,
          ))
            this.put(name, wheel.x, wheel.z, false, pack);
        }
      }
      if (pack) {
        // Compare the two tiles at the same road crossing, not adjacent samples
        // metres apart (those would measure the ordinary grade as a step).
        for (const axis of [0, 1]) {
          const first = axis === 0 ? x : z,
            last = axis === 0 ? xx : zz;
          if (last === first) continue;
          for (const grid of [this.size, 1000]) {
            for (
              let line = (Math.floor(Math.min(first, last) / grid) + 1) * grid;
              line <= Math.max(first, last);
              line += grid
            ) {
              const f = (line - first) / (last - first),
                cx = x + f * dx,
                cz = z + f * dz;
              const outer = signedSurveyDistance(pack, cx, cz) >= 0;
              if (outer !== (grid === 1000)) continue;
              const id = `${name}:tile:${i}:${axis}:${line}:${x}:${z}`;
              for (const d of [-SEAM_EPSILON_M, SEAM_EPSILON_M])
                this.put(
                  name,
                  cx + (axis === 0 ? d : 0),
                  cz + (axis === 1 ? d : 0),
                  true,
                  pack,
                  id,
                );
            }
          }
        }
        const a = signedSurveyDistance(pack, x, z),
          b = signedSurveyDistance(pack, xx, zz);
        if (a < 0 !== b < 0) {
          joins++;
          const t = a / (a - b);
          const sx = x + t * dx,
            sz = z + t * dz;
          for (const offset of [-3, -1.5, -0.75, 0, 0.75, 1.5, 3]) {
            const id = `${name}:${sx},${sz}:${offset}`;
            for (const side of [-1, 1]) {
              const d = side * pack.seam.outward * 0.005;
              this.put(
                name,
                sx + (pack.seam.axis === 'x' ? d : offset),
                sz + (pack.seam.axis === 'z' ? d : offset),
                true,
                pack,
                id,
              );
            }
          }
        }
      }
    }
    return joins;
  }
  private measure(tile: TileAudit, sample: Sample, physics: (x: number, z: number) => Hit | null) {
    const { x, z } = sample.probe;
    const hit = physics(x, z),
      road = tile.deck.height(x, z);
    if (hit && (!sample.hit || hit.y > sample.hit.y)) sample.hit = hit;
    if (road !== null) sample.asphalt = Math.max(road, sample.asphalt ?? -Infinity);
    // Wooden footbridges share their material with balconies. Only the
    // planks at the profile height belong to the visible walking surface.
    const deck = tile.pack === 'okhtyrka' ? this.bridges.heightAt(x, z) : null;
    const plank = deck === null ? null : tile.boards.height(x, z, deck + 0.05);
    sample.visible = Math.max(
      sample.visible,
      plank ?? -Infinity,
      road ?? -Infinity,
      tile.other.height(x, z) ?? -Infinity,
      tile.path.height(x, z) ?? -Infinity,
      tile.ballast.height(x, z) ?? -Infinity,
      tile.terrain.height(x, z) ?? -Infinity,
    );
  }
  run(tile: TileAudit, physics: (x: number, z: number) => Hit | null) {
    const id = `${tile.pack}/${tile.key}`;
    if (tile.pack === 'okhtyrka')
      for (const point of this.obstacles.get(tile.key) ?? []) obstacle(tile, ...point);
    for (const probe of this.probes.get(id) ?? []) {
      const sample: Sample = { probe, hit: null, asphalt: null, visible: -Infinity, key: tile.key };
      this.measure(tile, sample, physics);
      this.compare(tile.pack, sample);
    }
    if (tile.pack === 'okhtyrka')
      for (const sample of this.borders.get(tile.key) ?? []) this.measure(tile, sample, physics);
    this.probes.delete(id);
  }
  private compare(pack: string, { probe, hit, asphalt, visible: pavement, key }: Sample) {
    const { x, z, road, seam } = probe;
    const h = hit?.y ?? null;
    this.audit.count(`${pack}:probes`);
    if (h === null) this.audit.flag(pack, key, 'ROUTE_GAP', x, z, null, asphalt);
    if (road && asphalt === null) this.audit.flag(pack, key, 'NO_ASPHALT', x, z, h, null);
    const deck = pack === 'okhtyrka' ? this.bridges.heightAt(x, z) : null;
    const support = wheelSupport(deck, h, hit?.kind);
    if (
      asphalt !== null &&
      support !== null &&
      Math.abs(support - pavement - SURFACE_CLEARANCE_M) > LIMIT_M
    )
      this.audit.flag(pack, key, 'ROAD_PHYSICS', x, z, support, pavement);
    if (seam) {
      const prev = this.joins.get(seam);
      if (!prev) this.joins.set(seam, { height: h, pack: pack, x, z });
      else {
        this.audit.count(`${pack}:joins`);
        if (
          h === null ||
          prev.height === null ||
          Math.abs(h - prev.height) > LIMIT_M + HEIGHT_ROUNDING_M
        )
          this.audit.flag(pack, key, 'STEP', x, z, h, prev.height);
        this.joins.delete(seam);
      }
    }
  }
  finish() {
    for (const sample of this.pending) this.compare('okhtyrka', sample);
    for (const [id, points] of this.probes) {
      const p = points[0];
      if (!p) continue;
      this.audit.flag(id.split('/')[0]!, id, 'NO_TILE', p.x, p.z, null, null);
    }
    for (const [id, p] of this.joins)
      this.audit.flag(p.pack, id, 'OPEN_JOIN', p.x, p.z, p.height, null);
  }
}
