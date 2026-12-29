// bun tools/bench-editor-picks.ts (from app, with the published map installed)
import { deepStrictEqual } from 'node:assert';
import { alignBuildingRows } from '../src/build/building-rows';
import { pointInQuad, type Pt } from '../src/build/geometry';
import { Selection } from '../src/build/selection';
import { parseEdits } from '../src/build/session';
import { SessionStore } from '../src/build/session-store';
import { ViewState } from '../src/build/view-state';
import { allLayersOn } from '../src/render/layers';

const root = import.meta.dir + '/../public/okhtyrka/';
const drive = await Bun.file(root + 'drive.json').json();
const world = await Bun.file(root + 'world.json').json();
const rows = alignBuildingRows(world, drive.buildings);
const applied = parseEdits(await Bun.file(root + 'edits.applied.json').text(), true);
if (!rows || !applied) throw new Error('Expected the pinned Okhtyrka package');
const store = new SessionStore({ ...rows, drive, applied: applied.session, worldHash: null });
const view = new ViewState();
const layers = allLayersOn();
const selection = new Selection({
  store,
  camera: { radius: 150 },
  visible: () => layers,
  isHidden: target => view.isHidden(target),
  refresh() {},
  snapPoint: ([x, z]) => [x, z],
});

// The original picker. Keep placed objects, visibility, and removal checks in both runs.
function scan(point: Pt) {
  const quads = store.current();
  for (let index = 0; index < quads.length; index++) {
    if (!store.ids[index] || store.isRemoved(index)) continue;
    const target = { kind: 'building' as const, index };
    if (!view.isHidden(target) && pointInQuad(point, quads[index]!)) return target;
  }
  return selection.pickPlaced(point);
}

// Alternate building centres with off-centre points across the city.
const points: Pt[] = Array.from({ length: 500 }, (_, i) =>
  i % 2 === 0
    ? store.centres[(i * 127) % store.centres.length]!
    : [((i * 3703) % 9200) - 4600, ((i * 7717) % 9200) - 4600],
);
function sample(pick: typeof scan) {
  const start = performance.now();
  const result = points.map(pick);
  return { ms: performance.now() - start, result };
}
const indexed = (p: Pt) => selection.pick(p);
const first = sample(indexed);
deepStrictEqual(first.result, sample(scan).result);
const median = (pick: typeof scan) =>
  Array.from({ length: 7 }, () => sample(pick).ms).sort((a, b) => a - b)[3]!;
const scanMs = median(scan);
const indexedMs = median(indexed);
console.log({
  rows: store.ids.length,
  picks: points.length,
  hits: first.result.filter(Boolean).length,
  firstIndexedBatchMs: first.ms,
  scanMs,
  indexedMs,
  speedup: scanMs / indexedMs,
});
