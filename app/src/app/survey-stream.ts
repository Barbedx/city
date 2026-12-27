import type { Scene } from '@babylonjs/core/scene';
import {
  buildGroundTile,
  surfaceHeightAt,
  type PreparedSurface,
  type SurfaceGeometry,
} from '../drive/surface-arrays';
import type { SurfaceIndex } from '../drive/surface-index';
import { decode, keyAt, tileM, type Index } from '../survey-tile';
import { addSurveyArt, fetchSurveyTile, readSurveyArt, type SurveyArtIndex } from '../survey-art';
import { createSurveyPalette } from '../survey-materials';
import { createCorridorSigns } from './corridor-signs';
import type { Session } from './session';
import { corridorRoutes } from './corridor-navigation';
import { surveyPackages, signedSurveyDistance, type SurveyPackage } from './survey-catalog';
import { mountHud, unmountHud } from '../ui/hud-regions';

const PRELOAD_M = 850;
export const SURVEY_STREAM_RADIUS_TILES = 1;
export const SURVEY_FLIGHT_RADIUS_TILES = 2;
const RETRY_MS = 1500;
const ARRIVAL_M = 100;
const RAMP_M = 160;
const NOSE_M = 3;
/** Support across the quantisation margin left by the asphalt cut, m. */
const EDGE_PROBE_M = 0.07;
const GROUND_NAMES: Record<number, string | undefined> = {
  0: 'terrain',
  4: 'road_gravel',
  5: 'region_road_major',
  6: 'region_road_major',
};

/** World-space rectangle where a loaded survey tile replaces the far land. */
export function surveyLandCutout(
  { seam }: SurveyPackage,
  x: number,
  z: number,
): readonly [number, number, number, number] {
  const box: [number, number, number, number] = [x, z, x + tileM, z + tileM];
  const axis = seam.axis === 'x' ? 0 : 1;
  if (seam.outward === 1) box[axis] = Math.max(box[axis]!, seam.edge);
  else box[axis + 2] = Math.min(box[axis + 2]!, seam.edge);
  return box;
}

type Vertex = [number, number, number];

/** Clip against the existing map and blend into the shared vertical datum beyond the seam. */
export function fitSurveyTile(
  pack: SurveyPackage,
  layer: number,
  points: number[],
  x0: number,
  z0: number,
): number[] {
  const { seam, datumShift } = pack;
  const axis = seam.axis === 'x' ? 0 : 2;
  const edge = seam.edge - (axis === 0 ? x0 : z0);
  const distance = (p: Vertex) => (p[axis] - edge) * seam.outward;
  const seamShift = layer === 4 || layer === 5 || layer === 6 ? seam.roadShift : seam.terrainShift;
  const adjusted = (p: Vertex): Vertex => {
    const t = Math.min(1, Math.max(0, distance(p) / RAMP_M));
    const weight = t * t * (3 - 2 * t);
    return [p[0], p[1] + seamShift + (datumShift - seamShift) * weight, p[2]];
  };
  const result: number[] = [];
  for (let i = 0; i < points.length; i += 9) {
    const triangle = [0, 3, 6].map(k => points.slice(i + k, i + k + 3) as Vertex);
    const clipped: Vertex[] = [];
    triangle.forEach((a, k) => {
      const b = triangle[(k + 1) % 3]!;
      const aInside = distance(a) >= 0;
      const bInside = distance(b) >= 0;
      if (aInside) clipped.push(a);
      if (aInside !== bInside) {
        const t = (edge - a[axis]) / (b[axis] - a[axis]);
        const vertex: Vertex = [0, 1, 2].map(i => a[i]! + (b[i]! - a[i]!) * t) as Vertex;
        vertex[axis] = edge;
        clipped.push(vertex);
      }
    });
    const fitted = clipped.map(adjusted);
    for (let k = 1; k + 1 < fitted.length; k++)
      result.push(...fitted[0]!, ...fitted[k]!, ...fitted[k + 1]!);
  }
  return result;
}

export interface SurveyStream {
  readonly id: string;
  readonly preparing: boolean;
  covers(x: number, z: number): boolean;
  update(x: number, z: number, radius?: number): void;
  heightAt(x: number, z: number): number | null;
  landCutouts(): Float32Array;
  prepare(x: number, z: number): Promise<number | null>;
  canMove(x: number, z: number, yaw: number): boolean;
  dispose(): void;
}

function createSurveyStream(
  scene: Scene,
  surface: SurfaceIndex,
  id: string,
  pack: SurveyPackage,
): SurveyStream {
  const base = '/' + id;
  const tileId = (key: string) => `survey:${id}:${key}`;
  const outside = (x: number, z: number) => signedSurveyDistance(pack, x, z);
  const boundsOf = (key: string) => {
    const [i, j] = key.split('_').map(Number) as [number, number];
    return surveyLandCutout(pack, i * tileM, j * tileM);
  };
  const outsideTile = (key: string) => {
    const [x0, z0, x1, z1] = boundsOf(key);
    return x0 < x1 && z0 < z1;
  };
  const palette = createSurveyPalette(scene);
  const abort = new AbortController();
  const tiles = new Set<string>();
  let artIndex: SurveyArtIndex = {};
  const pending = new Map<string, AbortController>();
  const retry = new Map<string, number>();
  let cutouts = new Float32Array(0);
  const loaded = new Map<
    string,
    {
      mesh: ReturnType<typeof decode>['mesh'];
      ground: PreparedSurface | null;
      cutout: readonly number[];
    }
  >();
  const hud = document.createElement('div');
  hud.className = 'bell-chip';
  mountHud(hud, 'top-left');
  const signs = createCorridorSigns(scene, id, pack.name);
  const label = `${pack.road} · ${pack.name}`;
  hud.textContent = label;
  let focus = pack.start;
  let focusRadius = SURVEY_STREAM_RADIUS_TILES;
  let travelFocus: { x: number; z: number } | null = null;
  let previousCell = '';
  let wanted = new Set<string>();
  let destination: Index['route'][number] | undefined;
  let indexFailed = false;
  const show = (message: string) => {
    if (hud.textContent !== message) hud.textContent = message;
  };

  const status = () => {
    if (destination && Math.hypot(focus.x - destination[0], focus.z - destination[1]) < ARRIVAL_M)
      return pack.name;
    return label;
  };

  const updateCutouts = () => {
    cutouts = Float32Array.from([...loaded.values()].flatMap(({ cutout }) => cutout));
  };

  function update(x: number, z: number, radius = SURVEY_STREAM_RADIUS_TILES) {
    if (travelFocus) {
      ({ x, z } = travelFocus);
      radius = Math.max(radius, focusRadius);
    }
    focus = { ...focus, x, z };
    hud.hidden = outside(x, z) < -PRELOAD_M;
    focusRadius = radius;
    if (!tiles.size || abort.signal.aborted) return;
    const cell = `${keyAt(x, z)}:${radius}`;
    if (cell !== previousCell) {
      previousCell = cell;
      wanted = new Set();
      if (outside(x, z) >= -PRELOAD_M)
        for (let dx = -radius; dx <= radius; dx++)
          for (let dz = -radius; dz <= radius; dz++) {
            const key = keyAt(x + dx * tileM, z + dz * tileM);
            if (tiles.has(key) || (artIndex.land?.[key] && outsideTile(key))) wanted.add(key);
          }
      for (const [key, request] of pending) {
        if (wanted.has(key)) continue;
        request.abort();
        pending.delete(key);
      }
      const count = loaded.size;
      for (const [key, { mesh }] of loaded) {
        if (wanted.has(key)) continue;
        surface.removeTile(tileId(key));
        mesh.dispose();
        signs.remove(key);
        loaded.delete(key);
      }
      if (loaded.size !== count) updateCutouts();
      for (const key of retry.keys()) if (!wanted.has(key)) retry.delete(key);
    }
    const now = performance.now();
    for (const key of wanted) {
      if (loaded.has(key) || pending.has(key) || (retry.get(key) ?? 0) > now) continue;
      const request = new AbortController();
      pending.set(key, request);
      void fetchSurveyTile(base, tiles.has(key), artIndex, key, request.signal)
        .then(([bytes, art]) => {
          if (request.signal.aborted || abort.signal.aborted) return;
          const [i, j] = key.split('_').map(Number) as [number, number];
          const x0 = i * tileM,
            z0 = j * tileM;
          const layers: SurfaceGeometry[] = [];
          const { mesh } = decode(bytes, tileId(key), palette, (layer, points) => {
            const clipped = fitSurveyTile(pack, layer, points, x0, z0);
            const name = GROUND_NAMES[layer];
            if (name && clipped.length) {
              const positions = clipped.map((value, k) =>
                k % 3 === 0 ? value + x0 : k % 3 === 2 ? value + z0 : value,
              );
              layers.push({
                positions,
                indices: Uint32Array.from({ length: positions.length / 3 }, (_, k) => k),
                material: name,
              });
            }
            return clipped;
          });
          addSurveyArt(mesh, palette, art, (kind, points) => {
            const layer = kind === 9 || kind === 31 ? 5 : kind === 10 || kind === 11 ? 4 : 0;
            return fitSurveyTile(pack, layer, points, x0, z0);
          });
          mesh.position.set(x0, 0, z0);
          const ground = buildGroundTile(layers);
          surface.installPreparedTile?.(tileId(key), ground);
          loaded.set(key, {
            mesh,
            ground,
            cutout: ground || art.length ? boundsOf(key) : [],
          });
          updateCutouts();
          if (ground) signs.load(key, heightAt);
          retry.delete(key);
          show(status());
        })
        .catch(() => {
          if (request.signal.aborted || abort.signal.aborted) return;
          retry.set(key, performance.now() + RETRY_MS);
          show(`${label} · Повторне завантаження тайла`);
        })
        .finally(() => {
          if (pending.get(key) === request) pending.delete(key);
        });
    }
  }

  void fetch(`${base}/index.json`, { cache: 'no-cache', signal: abort.signal })
    .then(response => {
      if (!response.ok) throw new Error(base);
      return response.json() as Promise<Index>;
    })
    .then(async index => {
      artIndex = await readSurveyArt(base, abort.signal).catch(() => ({}));
      if (abort.signal.aborted) return;
      for (const key of index.tiles) if (outsideTile(key)) tiles.add(key);
      destination = index.route.at(-1);
      update(focus.x, focus.z, focusRadius);
    })
    .catch(() => {
      if (abort.signal.aborted) return;
      indexFailed = true;
      show(`${label} · Пакет карти недоступний`);
    });

  function heightAt(x: number, z: number): number | null {
    const ground = loaded.get(keyAt(x, z))?.ground;
    if (!ground || outside(x, z) < 0) return null;
    const direct = surfaceHeightAt(ground, x, z);
    if (direct !== null) return direct;
    let edge: number | null = null;
    for (const [dx, dz] of [
      [-EDGE_PROBE_M, 0],
      [EDGE_PROBE_M, 0],
      [0, -EDGE_PROBE_M],
      [0, EDGE_PROBE_M],
    ] as const) {
      const across = loaded.get(keyAt(x + dx, z + dz))?.ground;
      const height = across && surfaceHeightAt(across, x + dx, z + dz);
      if (height != null && (edge === null || height > edge)) edge = height;
    }
    return edge;
  }

  return {
    id,
    get preparing() {
      return travelFocus !== null;
    },
    covers: (x, z) => tiles.has(keyAt(x, z)),
    update,
    heightAt,
    landCutouts: () => cutouts,
    async prepare(x, z) {
      const requested = { x, z };
      travelFocus = requested;
      const deadline = performance.now() + 8000;
      try {
        while (
          travelFocus === requested &&
          !indexFailed &&
          !abort.signal.aborted &&
          performance.now() < deadline
        ) {
          update(x, z);
          const height = heightAt(x, z);
          if (height !== null) return height;
          await new Promise(done => setTimeout(done, 60));
        }
        return null;
      } finally {
        if (travelFocus === requested) travelFocus = null;
      }
    },
    canMove(x, z, yaw) {
      const frontX = x - Math.sin(yaw) * NOSE_M;
      const frontZ = z - Math.cos(yaw) * NOSE_M;
      for (const [px, pz] of [
        [x, z],
        [frontX, frontZ],
      ] as const) {
        if (outside(px, pz) < 0) continue;
        if (heightAt(px, pz) === null) {
          if (!indexFailed) show(`${label} · Дорога ще завантажується або ви поза ділянкою`);
          return false;
        }
      }
      if (!indexFailed) show(status());
      return true;
    },
    dispose() {
      abort.abort();
      for (const request of pending.values()) request.abort();
      for (const [key, { mesh }] of loaded) {
        surface.removeTile(tileId(key));
        mesh.dispose();
      }
      cutouts = new Float32Array(0);
      signs.dispose();
      palette.materials.dispose(false, true, true);
      unmountHud(hud);
    },
  };
}

export function enableSurvey(s: Session, id: string): SurveyStream {
  if (s.survey?.id === id) return s.survey;
  if (!s.survey) s.onDispose(() => s.survey?.dispose());
  else s.survey.dispose();
  s.scene.getMeshByName('horizon')?.setEnabled(false);
  const stream = createSurveyStream(s.scene, s.surfaceIndex, id, surveyPackages[id]!);
  s.survey = stream;
  return stream;
}

/** Select from published routes when the player approaches a seam in an ordinary session. */
export function surveyNear(x: number, z: number): string | undefined {
  let selected: string | undefined;
  let closest = 3000;
  for (const [id, pack] of Object.entries(surveyPackages)) {
    if (signedSurveyDistance(pack, x, z) < -1000) continue;
    const distance = corridorRoutes[id]?.nearest(x, z).distance;
    if (distance !== undefined && distance < closest) {
      closest = distance;
      selected = id;
    }
  }
  return selected;
}

export function streamSurvey(s: Session, x: number, z: number, radius?: number): void {
  if (s.editor || s.params.mode === 'build' || s.friends) return;
  const current = s.survey;
  if (current?.preparing) return;
  // Keep loaded coverage stable. On a different approach or outside this package, look
  // for another registered route. An area outside all mapped routes has no driving surface.
  const next = current?.covers(x, z) ? current.id : surveyNear(x, z);
  if (next && next !== current?.id) enableSurvey(s, next);
  s.survey?.update(x, z, radius);
}
