// Height of the road under traffic: the rendered surface, a bridge deck, or the DEM. Pure.
import { wheelSupport } from '../drive/car-ground';
import type { SurfaceHeightSource } from '../drive/surface-index';
import { readBridges } from './bridge-height';
import { surfaceHeightAt, type TrafficTerrain } from './traffic-terrain';

/** Asphalt sits a few centimetres above the DEM, like the drive-mode car. */
export const ROAD_LIFT_M = 0.2;

export type RoadHeight = (x: number, z: number) => number;

export function createRoadHeight(
  source: { terrain: TrafficTerrain; regionTerrain?: TrafficTerrain; bridges?: unknown },
  drawn: SurfaceHeightSource | null,
): RoadHeight {
  const { terrain, regionTerrain } = source;
  const bridges = readBridges(source.bridges);
  return (x, z) => {
    const deck = bridges.heightAt(x, z);
    return (
      wheelSupport(
        deck,
        drawn?.heightAt(x, z) ?? null,
        deck !== null ? drawn?.kindAt?.(x, z) : null,
      ) ?? surfaceHeightAt(terrain, regionTerrain, x, z) + ROAD_LIFT_M
    );
  };
}
