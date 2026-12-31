// From the bytes of a tile file to everything the game needs of it. Pure, runs in the worker.
import {
  buildGroundTile,
  buildWaterTile,
  isGroundSurface,
  isWaterSurface,
  surfaceBuffers,
  waterTriangles,
  type PreparedSurface,
  type SurfaceGeometry,
} from '../../drive/surface-arrays';
import { lowRoofs } from '../../drive/low-roofs';
import { paintYaroslavskoho } from '../../site/yaroslavskoho/mural';
import { decodeMeshoptGlb, type MeshoptLike } from '../tile-decode';
import { repairTileBuffer } from '../tile-repair-buffer';
import { repairLandmarks } from './heroes/landmark-repair';
import { drawGroundKinds, type GroundKinds } from './ground-kinds';
import { drapeBumps } from './ground/bumps';
import { drapeDashes } from './ground/markings';
import { markRibbons } from './ground/ribbons';
import { withoutParkedCars } from './page-cars';
import { findLights, type LightSite } from './night/light-sites';
import { findChimneys } from './smoke/chimneys';
import { bucketOf, groundLevel } from './page-classify';
import { BUCKET, type CityPage } from './page-format';
import { groundUnder, packPage, type PackOptions } from './page-pack';
import { findPageProps } from './page-prop-find';
import { packProps } from './page-prop-pack';
import { propBuffers } from './page-props';
import { readTile, type SourcePart } from './page-source';
import { planThings } from './page-things';
import { pitchVillageRoofs } from './village-roofs';
import { kitFrames } from './architecture/kit-faces';
import { openGoals } from './goal-nets';
import { dressWalls } from './shop-fronts';
import { prepareWater, tileHeights, type TileHeights } from './water/water-parts';

export interface BuiltPage {
  page: CityPage;
  /** What wheels and feet stand on, and where water is. */
  ground: PreparedSurface | null;
  water: PreparedSurface | null;
  /** Roofs low enough to climb; only the detailed tiles near the player have them. */
  roofs: PreparedSurface | null;
  /** What covers the ground, metre by metre; only the detailed tiles near the player have it. */
  kinds: GroundKinds | null;
  /** What shines in it besides its windows. */
  lamps: LightSite[];
  /** Mouths of the chimneys of its private houses. */
  chimneys: Float32Array;
  /** Height of the bare ground as it is drawn; null in the region around the town. */
  heights: TileHeights | null;
}

const pick = (parts: readonly SourcePart[], wanted: (material: string) => boolean) =>
  parts.filter(({ material }) => wanted(material)) satisfies SurfaceGeometry[];

const isGround = (material: string): boolean => bucketOf(material) === BUCKET.ground;

const isWater = (material: string): boolean =>
  material === 'region_water' || isWaterSurface(material);

export async function buildPage(
  file: ArrayBuffer,
  decoder: MeshoptLike,
  options: PackOptions,
): Promise<BuiltPage> {
  const read = repairLandmarks(readTile(repairTileBuffer(await decodeMeshoptGlb(file, decoder))));
  if (options.id === '5_5') paintYaroslavskoho(read);
  const groundAt = groundUnder(read, options.bounds);
  const houses = withoutParkedCars(read.parts, groundAt);
  pitchVillageRoofs(houses);
  const source = openGoals(dressWalls(houses, read.looks, options.bounds), read.looks);

  markRibbons(source, material => bucketOf(material) === BUCKET.solid);
  const terrain = source.filter(
    ({ material }) => isGround(material) && groundLevel(material) === 0,
  );
  prepareWater(
    source.filter(({ material }) => isWater(material)),
    terrain,
  );
  // Paint has no thickness under the wheels. Raised tables enter separately.
  const ground = buildGroundTile(
    pick(source, name => name !== 'road_marking' && isGroundSurface(name)),
  );
  if (ground) {
    for (const part of source) if (part.material === 'road_marking') drapeDashes(part, ground);
    drapeBumps(
      source.filter(({ material }) => /^bump_/.test(material)),
      ground,
      options.bounds,
    );
  }
  const parts = source.filter(part => part.indices.length > 0);
  const props = findPageProps(options.variant === 'near' ? parts : [], groundAt);
  const packed = packPage({ ...read, parts }, planThings(parts, props), options, groundAt);
  const water = waterTriangles(pick(parts, isWater));
  return {
    page: {
      ...packed,
      things: packed.things.filter(({ kind }) => kind !== 'prop'),
      trim: options.trim && options.variant === 'near' ? kitFrames(parts, groundAt) : undefined,
      props: packProps(packed, props, packed.things),
    },
    ground,
    water: water.length ? buildWaterTile(water) : null,
    roofs:
      options.variant === 'near'
        ? lowRoofs(
            parts.filter(({ material }) => bucketOf(material) === BUCKET.solid),
            groundAt,
          )
        : null,
    kinds:
      options.variant === 'near'
        ? drawGroundKinds(
            parts.filter(({ material }) => isGround(material)),
            options.bounds,
          )
        : null,
    lamps: findLights(parts),
    chimneys: findChimneys(parts),
    heights: tileHeights(terrain, options.bounds),
  };
}

export function builtBuffers({
  page,
  ground,
  water,
  roofs,
  kinds,
  heights,
}: BuiltPage): ArrayBuffer[] {
  return [
    page.vertices,
    page.indices,
    page.ranges.buffer as ArrayBuffer,
    page.boxes.buffer as ArrayBuffer,
    ...propBuffers(page.props),
    ...(page.trim ? [page.trim.buffer as ArrayBuffer] : []),
    ...surfaceBuffers(ground, water, roofs),
    ...(kinds ? [kinds.data.buffer as ArrayBuffer] : []),
    ...(heights ? [heights.data.buffer as ArrayBuffer] : []),
  ];
}
