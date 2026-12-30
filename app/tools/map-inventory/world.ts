import { isDeepStrictEqual } from 'node:util';
import { latLonToLocal, type LatLon } from '../../src/app/geo';
import { rectQuad, type Pt } from '../../src/build/geometry';
import type { Evidence } from '../../src/build/inventory';
import { files, fingerprint, json } from './input';

interface Rule {
  id?: string | number;
  op?: string;
  remove?: boolean;
  x?: number;
  z?: number;
  kind?: string;
  poly?: Pt[];
  pts?: Pt[];
  points?: (Pt | LatLon)[];
  centres?: Pt[];
  outlineWorld?: Pt[];
  geometry?: LatLon[];
  reservoirAt?: LatLon;
  centre?: Pt;
  length?: number;
  width?: number;
  yaw?: number;
  within?: string;
  wayIds?: number[];
}
export type Targets = Map<string, readonly Pt[]>;
type Session = Record<string, Rule[]>;
const fromGeo = ({ lat, lon }: LatLon): Pt => {
  const { x, z } = latLonToLocal(lat, lon);
  return [x, z];
};
function shape(r: Rule, lookup?: readonly Pt[], line = false): Pick<Evidence, 'points' | 'shape'> {
  if (r.reservoirAt) return { shape: 'point', points: [fromGeo(r.reservoirAt)] };
  const area = r.poly ?? r.outlineWorld ?? r.geometry?.map(fromGeo);
  if (area) return { shape: 'area', points: area };
  if (r.pts || r.centres) return { shape: 'line', points: r.pts ?? r.centres! };
  if (r.x !== undefined && r.z !== undefined) return { shape: 'point', points: [[r.x, r.z]] };
  if (r.centre && r.length && r.width)
    return { shape: 'area', points: rectQuad(...r.centre, r.yaw ?? 0, r.length, r.width) };
  return { shape: line ? 'line' : 'area', points: lookup ?? [] };
}
export function edits(
  records: Evidence[],
  sessions: Record<string, Session>,
  applied: Session,
  targets: Targets,
) {
  const seen = new Set<string>();
  const add = (source: string, key: string, r: Rule, status: Evidence['status']) => {
    const id = `edit/${key}/${r.id}`;
    if (seen.has(id)) throw Error(`Duplicate edit ${id}`);
    seen.add(id);
    const negative = r.remove || r.op === 'clear' || (key === 'zones' && r.kind === 'none');
    records.push({
      id,
      source,
      origin: negative ? 'excluded' : r.op === 'scatter' ? 'mixed' : 'authored',
      ...shape(r, targets.get(`${r.id}`), key === 'roads'),
      intent: r,
      status,
    });
  };
  for (const [source, doc] of Object.entries(sessions)) {
    for (const [key, rows] of Object.entries(doc))
      if (Array.isArray(rows))
        for (const r of rows) {
          const matches = applied[key]?.filter(item => item.id === r.id) ?? [];
          add(
            source,
            key,
            r,
            !matches.length
              ? 'missing'
              : matches.length > 1
                ? 'ambiguous'
                : isDeepStrictEqual(matches[0], r)
                  ? 'matched'
                  : 'different',
          );
        }
  }
  for (const [key, rows] of Object.entries(applied))
    if (Array.isArray(rows))
      for (const r of rows) {
        if (!seen.has(`edit/${key}/${r.id}`))
          add('app/public/okhtyrka/edits.applied.json', key, r, 'package-only');
      }
}

export function rules(records: Evidence[], targets: Targets) {
  const ways: Targets = new Map();
  for (const path of ['world/map/region-inputs/osm-region.json', 'world/map/inputs/osm.json'])
    for (const w of json(path).elements) {
      if (w.type === 'way' && w.geometry) ways.set(`osm/${w.id}`, w.geometry.map(fromGeo));
    }
  const docPaths = files('world/map/edits/*.json');
  edits(
    records,
    Object.fromEntries(docPaths.map(p => [p, json(p)])),
    json('app/public/okhtyrka/edits.applied.json'),
    new Map([...ways, ...targets]),
  );
  for (const source of files('world/map/sources/*/*.json')) {
    const kind = source.split('/')[3]!;
    const doc = json(source);
    const rows: Rule[] = Array.isArray(doc) ? doc : (doc.entries ?? [doc]);
    for (const r of rows) {
      const id = `${kind}/${r.id ?? (r.x !== undefined && r.z !== undefined ? `${r.x}/${r.z}` : source.split('/').at(-1))}`;
      const origin =
        kind === 'no-infill' ? 'excluded' : r.within || kind === 'parking' ? 'mixed' : 'candidate';
      const item = { id, source, origin, intent: r } as const;
      if (r.wayIds) {
        for (const way of r.wayIds) {
          const ref = `osm/${way}`;
          records.push({
            ...item,
            id: `${id}/${ref}`,
            shape: 'line',
            points: ways.get(ref) ?? targets.get(ref) ?? [],
          });
        }
      } else if (r.points && kind === 'water-depths') {
        for (const p of r.points as LatLon[])
          records.push({
            ...item,
            id: `${id}/${p.lat}/${p.lon}`,
            shape: 'point',
            points: [fromGeo(p)],
          });
      } else if (r.points) records.push({ ...item, shape: 'line', points: r.points as Pt[] });
      else
        records.push({
          ...item,
          ...shape(r, r.within ? ways.get(r.within.replace(':', '/')) : undefined),
        });
    }
  }
}

export function models(records: Evidence[]) {
  const heroes = json('app/public/okhtyrka/heroes.json').heroes;
  const regional = 'world/map/assets/region/school-hero.json';
  const school = json(regional).hero;
  const entries = files('world/map/assets/*/*/asset.json').map(source => ({
    source,
    asset: json(source),
  }));
  entries.push({
    source: regional,
    asset: {
      id: school.id,
      model: school.full,
      lod: school.lod,
      placement: { x: school.position[0], z: school.position[2], yaw: school.yaw },
    },
  });
  for (const { source, asset } of entries) {
    const { x, z } = asset.placement;
    // Only standalone full models have a dedicated package entry. Do not claim that
    // a placement manifest proves that a model was included in a merged tile.
    const matches = heroes.filter((h: { id: string }) => h.id === asset.id);
    const hero = matches.length === 1 ? matches[0] : undefined;
    let status: Evidence['status'];
    if (matches.length > 1) status = 'ambiguous';
    else if (!hero && asset.lod) status = 'missing';
    else if (hero) {
      const url = `heroes/${asset.id}.glb`;
      if (hero.full.url !== url || !/^[\w-]+$/.test(asset.id))
        throw Error(`Unexpected model ${asset.id}`);
      const hash = fingerprint(`app/public/okhtyrka/${url}`);
      status = hash === asset.model.sha256 && hash === hero.full.sha256 ? 'matched' : 'different';
    }
    records.push({
      id: 'model/' + asset.id,
      source,
      origin: 'authored',
      shape: 'point',
      points: [[x, z]],
      intent: { placement: asset.placement, sha256: asset.model.sha256 },
      status,
      observed: hero,
    });
  }
  for (const h of heroes)
    if (!entries.some(e => e.asset.id === h.id)) {
      records.push({
        id: 'hero/' + h.id,
        source: 'app/public/okhtyrka/heroes.json',
        origin: 'candidate',
        shape: 'point',
        points: [[h.position[0], h.position[2]]],
        observed: h,
        status: 'package-only',
      });
    }
}
