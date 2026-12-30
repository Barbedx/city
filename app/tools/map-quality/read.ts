import { regionVillages, recordVillageCentres, surveyVillage } from './villages';
import { WallColumns } from '../../../tools/world-builder/map/quality/buildings';
import { Surface } from '../../../tools/world-builder/map/quality/surface';
import { walkSurfaces } from '../../src/survey-walks';
import { isPanel } from '../../src/survey-yards';
import { checkFacades } from './facades';
import { walls } from '../../../tools/world-builder/map/quality/clearance';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { readTile } from '../../src/render/city/page-source';
import { decodeMeshoptGlb } from '../../src/render/tile-decode';
import { repairTileBuffer } from '../../src/render/tile-repair-buffer';
import {
  buildGroundTile,
  isGroundSurface,
  surfaceHeightAt,
  surfaceTopAt,
  type PreparedSurface,
} from '../../src/drive/surface-arrays';
import { decodeLayers } from '../../src/survey-tile';
import { decodeSurveyArt } from '../../src/survey-art';
import { surveyGround, surveyEdgeHeight } from '../../src/app/survey-ground';
import { signedSurveyDistance, type SurveyPackage } from '../../src/app/survey-catalog';
import { TileAudit } from '../../../tools/world-builder/map/quality/audit';

export type Crossing = { x: number; z: number; upper: string | null; kind: string };
function support(ground: PreparedSurface | null) {
  return (x: number, z: number) => (ground ? surfaceHeightAt(ground, x, z) : null);
}
export async function city(
  tile: TileAudit,
  path: string,
  region?: ReturnType<typeof regionVillages>,
) {
  const parts = readTile(
    repairTileBuffer(await decodeMeshoptGlb(await Bun.file(path).arrayBuffer(), MeshoptDecoder)),
  ).parts;
  for (const part of parts) {
    const m = part.material;
    if (/^(terrain|ground_)/.test(m)) tile.terrain.add(part);
    if (/^(region_)?road_(major|minor|service|concrete|dirt|gravel)$/.test(m)) tile.deck.add(part);
    if (/^(region_)?road_(major|minor)$/.test(m)) tile.paved.add(part);
    if (m === 'sidewalk' || m === 'path') tile.path.add(part);
    if (m === 'rail_ballast' || m === 'region_rail') tile.ballast.add(part);
    if (/^(green_|shoulder_|yard_|asphalt_plain|house_path|path_river_)/.test(m))
      tile.other.add(part);
    if (m === 'balcony_board') tile.boards.add(part);
    if (m === 'rail_metal') tile.steel.add(part);
  }
  region?.(tile, parts);
  for (const p of parts)
    if (/^(lamp_pole|pole_concrete|pole_wood)$/.test(p.material)) walls(tile, 'POLE', p);
  const ground = buildGroundTile(
    parts.filter(p => p.material !== 'road_marking' && isGroundSurface(p.material)),
  );
  const physics = support(ground);
  tile.check(physics, 0.12, () => false);
  return (x: number, z: number) => (ground ? surfaceTopAt(ground, x, z) : null);
}
export async function survey(
  tile: TileAudit,
  path: string,
  pack: SurveyPackage,
  rules: Record<string, Record<string, string>>,
  crossings: Crossing[],
) {
  const [x0, z0] = tile.key.split('_').map(n => Number(n) * 1000) as [number, number];
  const source = surveyGround(pack, x0, z0);
  const stamp = rules.facades?.[tile.key];
  if (stamp !== undefined && !/^[0-9a-f]{16}$/.test(stamp))
    throw Error(`Invalid facade stamp ${tile.key}`);
  const facade = stamp
    ? await Bun.file(`${path}/art/facades/${tile.key}.${stamp}.bin`).arrayBuffer()
    : null;
  const base = decodeLayers(
    await Bun.file(`${path}/${tile.key}.bin`).arrayBuffer(),
    (id, points) => {
      if (id === 7 && facade && stamp) checkFacades(tile.key, stamp, facade, points);
      return source.base(id, points);
    },
  );
  for (const [id, surface] of [
    [0, tile.terrain],
    [4, tile.path],
    [5, tile.deck],
    [6, tile.deck],
  ] as const)
    surface.add({ positions: base.groups.get(id)! }, x0, z0);
  for (const layer of [5, 6]) tile.paved.add({ positions: base.groups.get(layer)! }, x0, z0);
  // Validate the clipped walls actually loaded by the game. Layer 6 is a bridge,
  // not ground under the building. Check before adding optional artwork.
  const columns = new WallColumns();
  columns.add({ positions: base.groups.get(7)! });
  const street = new Surface();
  street.add({ positions: base.groups.get(5)! }, x0, z0);
  const grade = (x: number, z: number) => {
    const h = Math.max(
      tile.terrain.height(x, z) ?? -Infinity,
      tile.path.height(x, z) ?? -Infinity,
      street.height(x, z) ?? -Infinity,
    );
    return h === -Infinity ? null : h;
  };
  recordVillageCentres(tile, x0, z0, grade);
  columns.check(
    tile,
    (x, z) => grade(x, z) ?? surveyEdgeHeight(x, z, grade),
    surveyVillage,
    x0,
    z0,
  );
  walls(tile, 'BUILDING', { positions: base.groups.get(7)! }, x0, z0);
  for (const rule of ['street', 'vegetation', 'railways', 'yards', 'walks'] as const) {
    const stamp = rules[rule]?.[tile.key];
    if (stamp === undefined) continue;
    if (!/^[0-9a-f]{16}$/.test(stamp)) throw Error(`Invalid ${rule} stamp ${tile.key}`);
    const file = Bun.file(`${path}/art/${rule}/${tile.key}.${stamp}.bin`);
    const groups = decodeSurveyArt([[rule, await file.arrayBuffer()]], source.art);
    if (rule === 'walks') {
      if (!groups.size) throw Error(`Empty street profiles ${tile.key}`);
      for (const [kind, positions] of groups) {
        if (!walkSurfaces.has(kind)) throw Error(`Invalid street material ${kind}`);
        tile.path.add({ positions }, x0, z0);
      }
    } else if (rule === 'yards') {
      for (const [kind, positions] of groups)
        if (isPanel(kind)) walls(tile, 'FENCE', { positions }, x0, z0);
    } else if (rule === 'railways') {
      if (!groups.has(32) && !groups.has(33)) throw Error(`Empty railway artwork ${tile.key}`);
      for (const [id, surface] of [
        [32, tile.ballast],
        [33, tile.steel],
      ] as const)
        surface.add({ positions: groups.get(id) ?? [] }, x0, z0);
    } else
      walls(
        tile,
        rule === 'street' ? 'POLE' : 'TREE',
        { positions: groups.get(rule === 'street' ? 28 : 19) ?? [] },
        x0,
        z0,
      );
  }
  const direct = support(source.build());
  const physics = (x: number, z: number) => direct(x, z) ?? surveyEdgeHeight(x, z, direct);
  const upper = crossings.filter(
    c => c.upper === 'rail' && Math.abs(c.x - x0 - 500) <= 621 && Math.abs(c.z - z0 - 500) <= 621,
  );
  tile.check(physics, 0.055, (x, z) => upper.some(c => Math.hypot(x - c.x, z - c.z) < 121));
  for (const c of crossings)
    if (
      c.kind === 'level_crossing' &&
      c.x >= x0 &&
      c.x < x0 + 1000 &&
      c.z >= z0 &&
      c.z < z0 + 1000 &&
      signedSurveyDistance(pack, c.x, c.z) >= 0
    ) {
      tile.report.count(`${tile.pack}:crossings`);
      if (physics(c.x, c.z) === null) {
        // OSM includes crossings outside the clipped drive corridor. No layer there
        // is different from a hole between the two approaches.
        const mapped = [-1, 0, 1].some(dx =>
          [-1, 0, 1].some(
            dz =>
              tile.deck.height(c.x + dx, c.z + dz) !== null ||
              tile.path.height(c.x + dx, c.z + dz) !== null,
          ),
        );
        tile.flag(mapped ? 'CROSSING_GAP' : 'OUTSIDE_CROSSING', c.x, c.z, null, null, mapped);
      }
    }
  return physics;
}
