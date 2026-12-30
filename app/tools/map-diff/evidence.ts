import { CELL_M, type Inventory } from '../../src/build/inventory';
import type { Change } from './compare';
import type { Snapshot } from './package';

// Spatial context is not authorship. Only link explicit observations from this exact baseline.
export function annotate(
  inventory: Inventory,
  base: Pick<Snapshot, 'world' | 'street' | 'files'>,
  changes: Change[],
) {
  if (
    inventory.world !== base.world ||
    inventory.version !== 1 ||
    inventory.sources['app/public/assets/things/street.json']?.sha256 !== base.street
  )
    throw Error('Inventory does not describe the baseline street plan');
  const prefix = 'app/public/okhtyrka/';
  for (const [name, source] of Object.entries(inventory.sources))
    if (name.startsWith(prefix) && source.sha256 !== base.files[name.slice(prefix.length)])
      throw Error(`Stale inventory: ${name}`);
  const cells = new Map<string, string[]>();
  for (const [x, z, , , , refs] of inventory.cells)
    if (refs.length)
      cells.set(
        `${x}/${z}`,
        refs.map(i => inventory.records[i]!.id),
      );
  const direct = new Map<string, string>();
  for (const record of inventory.records) {
    if (record.status !== 'matched') continue;
    const { id, observed } = record;
    if (id.startsWith('edit/')) direct.set('edits/' + id, id);
    if (id.startsWith('model/')) direct.set('heroes/' + id.slice(6), id);
    if (Array.isArray(observed) && record.group && id.startsWith(record.group + '/')) {
      const model = id.slice(record.group.length + 1).split('/')[0];
      direct.set(`street/${model}/${observed[0]}/${observed[2]}`, id);
    }
  }
  for (const change of changes) {
    const ref = direct.get(`${change.layer}/${change.key}`);
    if (ref && change.before.length && change.kind !== 'ambiguous') change.evidence = [ref];
    const nearby = new Set<string>();
    for (const { at } of [...change.before, ...change.after])
      if (at) {
        const cell = at.map(n => Math.floor(n / CELL_M)).join('/');
        for (const id of cells.get(cell) ?? []) if (!change.evidence?.includes(id)) nearby.add(id);
      }
    if (nearby.size) change.nearby = [...nearby].sort();
  }
  return inventory.records
    .filter(r => Array.isArray(r.observed) && r.status === 'matched' && r.group)
    .map(r => ({
      id: r.id,
      origin: r.origin,
      source: r.source,
      prs: inventory.sources[r.source]?.prs,
      changes: changes.filter(c => c.evidence?.includes(r.id)).map(c => c.key),
    }));
}
