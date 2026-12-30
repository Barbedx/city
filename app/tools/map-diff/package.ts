import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Pt } from '../../src/build/geometry';
import type { LibraryJson } from '../../src/render/city/things/library-types';
import type { Row } from './compare';
import { buildings, roads, street, trees } from './layers';

export const sha256 = (data: Buffer) => createHash('sha256').update(data).digest('hex');
export function validate(world: string, chunks: string, plan: { world: string; version: number }) {
  if (!world || chunks !== world || plan.world !== world || plan.version !== 1)
    throw Error(
      `Mismatched or unsupported inputs: map ${world}, chunks ${chunks}, street ${plan.world} v${plan.version}`,
    );
}
interface Edit {
  id: string;
  x?: number;
  z?: number;
  poly?: Pt[];
  pts?: Pt[];
}
function edits(doc: Record<string, Edit[]>) {
  return Object.entries(doc).flatMap(([layer, rows]) =>
    Array.isArray(rows)
      ? rows.map((r): Row => ({
          key: `edit/${layer}/${r.id}`,
          at: r.x !== undefined && r.z !== undefined ? [r.x, r.z] : (r.poly?.[0] ?? r.pts?.[0]),
          value: { operation: r },
        }))
      : [],
  );
}
interface Located {
  id: string | number;
  position?: number[];
  centre?: Pt;
  points?: number[][];
  x?: number;
  z?: number;
}
function located(rows: Located[]): Row[] {
  return rows.map(r => {
    const p = r.position ?? r.points?.[0];
    const at: Pt | undefined = p
      ? [p[0]!, p[2]!]
      : (r.centre ?? (r.x !== undefined && r.z !== undefined ? [r.x, r.z] : undefined));
    return { key: String(r.id), at, value: { ...r } };
  });
}

// Read the bytes of both packages, not just the digests advertised by their manifests.
export function snapshot(dir: string, streetPath: string, library: LibraryJson) {
  const files: Record<string, string> = Object.create(null);
  const read = (path: string) => {
    const data = readFileSync(join(dir, path));
    files[path] = sha256(data);
    return data.toString();
  };
  const json = (file: string) => JSON.parse(read(file + '.json'));
  const world = read('world.version').trim();
  const planBytes = readFileSync(streetPath),
    plan = JSON.parse(planBytes.toString());
  validate(world, json('chunks').world, plan);
  const w = json('world'),
    d = json('drive'),
    t = json('trees'),
    c = json('crossings');
  const layers: Record<string, Row[]> = {
    street: street(plan.things, library),
    trees: trees(t),
    ...buildings(w, d),
    ...roads(d),
    heroes: located(json('heroes').heroes),
    edits: edits(json('edits.applied')),
    places: located(w.places),
    crossings: located(c.crossings),
    rails: located(c.rails),
    registry: [{ key: 'infill', value: w.infillRegistry }],
  };
  for (const [name, rows] of Object.entries(layers)) {
    const unique = ['buildings', 'roads', 'heroes', 'edits', 'places'].includes(name);
    const seen = new Set<string>();
    for (const row of rows) {
      if (!row.key || (row.at && !row.at.every(Number.isFinite)) || (unique && seen.has(row.key)))
        throw Error(`Invalid or duplicate ${name} key: ${row.key}`);
      if (unique) seen.add(row.key);
    }
  }
  for (const path of Array.from(
    new Bun.Glob('**/*').scanSync({ cwd: dir, onlyFiles: true }),
  ).sort())
    if (!files[path]) files[path] = sha256(readFileSync(join(dir, path)));
  return {
    world,
    street: sha256(planBytes),
    files,
    layers,
    spawn: d.spawn as { x: number; z: number },
  };
}
export type Snapshot = ReturnType<typeof snapshot>;

export function fileDiff(a: Snapshot, b: Snapshot) {
  return Array.from(new Set([...Object.keys(a.files), ...Object.keys(b.files)]))
    .sort()
    .filter(file => a.files[file] !== b.files[file])
    .map(file => ({ file, before: a.files[file] ?? null, after: b.files[file] ?? null }));
}
