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
import { mountHud, unmountHud } from '../ui/hud-regions';

/** Н-12 at the southern edge of the published Okhtyrka region. All distances in metres. */
export const POLTAVA_EXIT_START = { x: -9301.4, z: 15580, yaw: Math.PI - 0.336 };
export const POLTAVA_EXIT_SEAM_Z = 15640;
const PRELOAD_M = 850;
export const SURVEY_STREAM_RADIUS_TILES = 1;
export const SURVEY_FLIGHT_RADIUS_TILES = 2;
const RETRY_MS = 1500;
const ARRIVAL_M = 100;
const RAMP_M = 160;
const NOSE_M = 3;
/** Support across the quantisation margin left by the asphalt cut, m. */
const EDGE_PROBE_M = 0.07;
const BASE = '/poltava';
// The city DEM's datum shift (build_region.py). At the seam the two DEMs and road profiles
// also disagree locally. Match the baked r3_16 terrain and road there, then blend to the datum.
const DATUM_SHIFT_M = -93.333;
const SEAM_TERRAIN_SHIFT_M = -90.573;
const SEAM_ROAD_SHIFT_M = -92.376;
const GROUND_NAMES: Record<number, string | undefined> = {
  0: 'terrain',
  4: 'road_gravel',
  5: 'region_road_major',
  6: 'region_road_major',
};

/** World-space rectangle where a loaded survey tile replaces the far land. */
export function surveyLandCutout(x: number, z: number): readonly [number, number, number, number] {
  return [x, Math.max(z, POLTAVA_EXIT_SEAM_Z), x + tileM, z + tileM];
}

type Vertex = [number, number, number];

/** Clip against the city boundary and bring the survey heights into the city's vertical frame. */
export function fitPoltavaExit(layer: number, points: number[], originZ: number): number[] {
  const edge = POLTAVA_EXIT_SEAM_Z - originZ;
  const seamShift =
    layer === 4 || layer === 5 || layer === 6 ? SEAM_ROAD_SHIFT_M : SEAM_TERRAIN_SHIFT_M;
  const adjusted = (p: Vertex): Vertex => {
    const t = Math.min(1, (p[2] - edge) / RAMP_M);
    const weight = t * t * (3 - 2 * t);
    return [p[0], p[1] + seamShift + (DATUM_SHIFT_M - seamShift) * weight, p[2]];
  };
  const result: number[] = [];
  for (let i = 0; i < points.length; i += 9) {
    const triangle = [0, 3, 6].map(k => points.slice(i + k, i + k + 3) as Vertex);
    const clipped: Vertex[] = [];
    triangle.forEach((a, k) => {
      const b = triangle[(k + 1) % 3]!;
      const aInside = a[2] >= edge;
      const bInside = b[2] >= edge;
      if (aInside) clipped.push(a);
      if (aInside !== bInside) {
        const t = (edge - a[2]) / (b[2] - a[2]);
        clipped.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, edge]);
      }
    });
    const fitted = clipped.map(adjusted);
    for (let k = 1; k + 1 < fitted.length; k++)
      result.push(...fitted[0]!, ...fitted[k]!, ...fitted[k + 1]!);
  }
  return result;
}

export interface PoltavaExit {
  update(x: number, z: number, radius?: number): void;
  heightAt(x: number, z: number): number | null;
  landCutouts(): Float32Array;
  prepare(x: number, z: number): Promise<number | null>;
  canMove(x: number, z: number, yaw: number): boolean;
  dispose(): void;
}

export function createPoltavaExit(scene: Scene, surface: SurfaceIndex): PoltavaExit {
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
  const signs = createCorridorSigns(scene);
  const label = 'Н-12 · Виїзд на Полтаву';
  hud.textContent = label;
  let focus = { x: POLTAVA_EXIT_START.x, z: POLTAVA_EXIT_START.z };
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
      return 'Н-12 · Полтава';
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
    focus = { x, z };
    focusRadius = radius;
    if (!tiles.size || abort.signal.aborted) return;
    const cell = `${keyAt(x, z)}:${radius}`;
    if (cell !== previousCell) {
      previousCell = cell;
      wanted = new Set();
      if (z >= POLTAVA_EXIT_SEAM_Z - PRELOAD_M)
        for (let dx = -radius; dx <= radius; dx++)
          for (let dz = -radius; dz <= radius; dz++) {
            const key = keyAt(x + dx * tileM, z + dz * tileM);
            if (tiles.has(key) || artIndex.land?.[key]) wanted.add(key);
          }
      for (const [key, request] of pending) {
        if (wanted.has(key)) continue;
        request.abort();
        pending.delete(key);
      }
      const count = loaded.size;
      for (const [key, { mesh }] of loaded) {
        if (wanted.has(key)) continue;
        surface.removeTile(`poltava-exit:${key}`);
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
      void fetchSurveyTile(BASE, tiles.has(key), artIndex, key, request.signal)
        .then(([bytes, art]) => {
          if (request.signal.aborted || abort.signal.aborted) return;
          const [i, j] = key.split('_').map(Number) as [number, number];
          const x0 = i * tileM,
            z0 = j * tileM;
          const layers: SurfaceGeometry[] = [];
          const { mesh } = decode(bytes, `poltava-exit:${key}`, palette, (layer, points) => {
            const clipped = fitPoltavaExit(layer, points, z0);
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
            return fitPoltavaExit(layer, points, z0);
          });
          mesh.position.set(x0, 0, z0);
          const ground = buildGroundTile(layers);
          surface.installPreparedTile?.(`poltava-exit:${key}`, ground);
          loaded.set(key, {
            mesh,
            ground,
            cutout: ground || art.length ? surveyLandCutout(x0, z0) : [],
          });
          updateCutouts();
          if (ground) signs.load(key, heightAt);
          retry.delete(key);
          show(status());
        })
        .catch(() => {
          if (request.signal.aborted || abort.signal.aborted) return;
          retry.set(key, performance.now() + RETRY_MS);
          show('Н-12 · Повторне завантаження тайла');
        })
        .finally(() => {
          if (pending.get(key) === request) pending.delete(key);
        });
    }
  }

  void fetch(`${BASE}/index.json`, { cache: 'no-cache', signal: abort.signal })
    .then(response => {
      if (!response.ok) throw new Error(BASE);
      return response.json() as Promise<Index>;
    })
    .then(async index => {
      artIndex = await readSurveyArt(BASE, abort.signal).catch(() => ({}));
      if (abort.signal.aborted) return;
      for (const key of index.tiles) {
        const row = Number(key.split('_')[1]);
        if ((row + 1) * tileM > POLTAVA_EXIT_SEAM_Z) tiles.add(key);
      }
      destination = index.route.at(-1);
      update(focus.x, focus.z, focusRadius);
    })
    .catch(() => {
      if (abort.signal.aborted) return;
      indexFailed = true;
      show('Н-12 · Пакет Полтави недоступний');
    });

  function heightAt(x: number, z: number): number | null {
    const ground = loaded.get(keyAt(x, z))?.ground;
    if (!ground || z < POLTAVA_EXIT_SEAM_Z) return null;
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
        if (pz < POLTAVA_EXIT_SEAM_Z) continue;
        if (heightAt(px, pz) === null) {
          if (!indexFailed) show('Н-12 · Дорога ще завантажується або ви поза ділянкою');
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
        surface.removeTile(`poltava-exit:${key}`);
        mesh.dispose();
      }
      cutouts = new Float32Array(0);
      signs.dispose();
      palette.materials.dispose(false, true, true);
      unmountHud(hud);
    },
  };
}

export function enablePoltavaExit(s: Session): PoltavaExit {
  if (!s.poltavaExit) {
    s.scene.getMeshByName('horizon')?.setEnabled(false);
    const exit = createPoltavaExit(s.scene, s.surfaceIndex);
    s.poltavaExit = exit;
    s.onDispose(exit.dispose);
  }
  return s.poltavaExit;
}
