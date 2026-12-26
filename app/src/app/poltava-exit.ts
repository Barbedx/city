import type { Scene } from '@babylonjs/core/scene';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import {
  buildGroundTile,
  surfaceHeightAt,
  type PreparedSurface,
  type SurfaceGeometry,
} from '../drive/surface-arrays';
import type { SurfaceIndex } from '../drive/surface-index';
import { decode, keyAt, tileM, type Index } from '../survey-tile';
import { mountHud, unmountHud } from '../ui/hud-regions';

/** Pilot on Н-12, at the southern edge of the published Okhtyrka region. All distances in metres. */
export const POLTAVA_EXIT_START = { x: -9301.4, z: 15580, yaw: Math.PI - 0.336 };
export const POLTAVA_EXIT_SEAM_Z = 15640;
const END_Z = 16940;
const END_NOTICE_M = 8;
const PRELOAD_M = 850;
const LOOK_AHEAD_M = 350;
const RAMP_M = 160;
const NOSE_M = 3;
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
  update(x: number, z: number): void;
  heightAt(x: number, z: number): number | null;
  canMove(x: number, z: number, yaw: number): boolean;
  dispose(): void;
}

export function createPoltavaExit(scene: Scene, surface: SurfaceIndex): PoltavaExit {
  const material = new StandardMaterial('poltava-exit', scene);
  material.disableLighting = true;
  material.backFaceCulling = false;
  material.emissiveColor = Color3.White();
  const abort = new AbortController();
  const tiles = new Set<string>();
  const pending = new Set<string>();
  const loaded = new Map<
    string,
    { mesh: ReturnType<typeof decode>['mesh']; ground: PreparedSurface | null }
  >();
  const hud = document.createElement('div');
  hud.className = 'bell-chip';
  mountHud(hud, 'top-left');
  const label = 'Н-12 · Виїзд на Полтаву';
  hud.textContent = label;
  let focus = { x: POLTAVA_EXIT_START.x, z: POLTAVA_EXIT_START.z };
  let previousCell = '';
  let error = false;
  const show = (message: string) => {
    if (hud.textContent !== message) hud.textContent = message;
  };

  function update(x: number, z: number) {
    focus = { x, z };
    if (z < POLTAVA_EXIT_SEAM_Z - PRELOAD_M || !tiles.size || abort.signal.aborted) return;
    const cell = keyAt(x, z);
    if (cell === previousCell) return;
    previousCell = cell;
    const wanted = new Set<string>();
    for (const dx of [-tileM, 0, tileM])
      for (const dz of [0, LOOK_AHEAD_M, tileM + LOOK_AHEAD_M]) {
        const key = keyAt(x + dx, z + dz);
        if (tiles.has(key)) wanted.add(key);
      }
    for (const key of wanted) {
      if (loaded.has(key) || pending.has(key)) continue;
      pending.add(key);
      void fetch(`${BASE}/${key}.bin`, { signal: abort.signal })
        .then(response => {
          if (!response.ok) throw new Error(key);
          return response.arrayBuffer();
        })
        .then(bytes => {
          if (abort.signal.aborted) return;
          const [i, j] = key.split('_').map(Number) as [number, number];
          const x0 = i * tileM,
            z0 = j * tileM;
          const layers: SurfaceGeometry[] = [];
          const { mesh } = decode(
            bytes,
            `poltava-exit:${key}`,
            scene,
            material,
            (layer, points) => {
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
            },
          );
          mesh.position.set(x0, 0, z0);
          const ground = buildGroundTile(layers);
          surface.installPreparedTile?.(`poltava-exit:${key}`, ground);
          loaded.set(key, { mesh, ground });
          if (!error) show(label);
        })
        .catch(() => {
          if (abort.signal.aborted) return;
          error = true;
          show('Н-12 · Не вдалося завантажити продовження дороги');
        })
        .finally(() => pending.delete(key));
    }
  }

  void fetch(`${BASE}/index.json`, { signal: abort.signal })
    .then(response => {
      if (!response.ok) throw new Error(BASE);
      return response.json() as Promise<Index>;
    })
    .then(index => {
      if (abort.signal.aborted) return;
      for (const key of index.tiles) {
        const [i, j] = key.split('_').map(Number) as [number, number];
        if (i >= -11 && i <= -9 && j >= 15 && j <= 17) tiles.add(key);
      }
      update(focus.x, focus.z);
    })
    .catch(() => {
      if (abort.signal.aborted) return;
      error = true;
      show('Н-12 · Пакет Полтави недоступний');
    });

  function heightAt(x: number, z: number): number | null {
    const ground = loaded.get(keyAt(x, z))?.ground;
    return ground ? surfaceHeightAt(ground, x, z) : null;
  }

  return {
    update,
    heightAt,
    canMove(x, z, yaw) {
      const frontX = x - Math.sin(yaw) * NOSE_M;
      const frontZ = z - Math.cos(yaw) * NOSE_M;
      if (Math.max(z, frontZ) > END_Z) {
        show('Н-12 · Кінець відкритої ділянки');
        return false;
      }
      for (const [px, pz] of [
        [x, z],
        [frontX, frontZ],
      ] as const) {
        if (pz < POLTAVA_EXIT_SEAM_Z) continue;
        if (heightAt(px, pz) === null) {
          if (!error) show('Н-12 · Дорога ще завантажується або ви поза ділянкою');
          return false;
        }
      }
      if (!error) show(z >= END_Z - END_NOTICE_M ? 'Н-12 · Кінець відкритої ділянки' : label);
      return true;
    },
    dispose() {
      abort.abort();
      for (const [key, { mesh }] of loaded) {
        surface.removeTile(`poltava-exit:${key}`);
        mesh.dispose();
      }
      material.dispose();
      unmountHud(hud);
    },
  };
}
