// From app/: bun tools/bench-routing.ts. Run the same script on both revisions with
// the same drive.json. Road graph construction is reported separately from replans.
import { routeBetween, type Point, type RoadRow } from '../src/police/route';

const { roads }: { roads: RoadRow[] } = await Bun.file(
  new URL('../public/okhtyrka/drive.json', import.meta.url),
).json();
const points = roads.flatMap(([kind, line]) => (kind === 'pedestrian' ? [] : line));
const pick = (i: number) => {
  const point = points[i % points.length]!;
  return { x: point[0]!, z: point[1]! };
};
const startsM = [53, 80, 120, 150];
const local = Array.from({ length: 512 }, (_, i) => {
  const { x, z } = pick(i * 307);
  const reach = startsM[i % startsM.length]!;
  const angle = i * 2.39;
  return {
    from: { x: x + Math.cos(angle) * reach, z: z + Math.sin(angle) * reach },
    to: { x: x + 4, z: z + 3 },
  };
});
const across = Array.from({ length: 96 }, (_, i) => ({
  from: pick(103 * i),
  to: pick(29 + 197 * i),
}));

function measure(name: string, queries: typeof local, leads?: (point: Point) => boolean) {
  const route = ({ from, to }: (typeof local)[number]) => routeBetween(roads, from, to, leads);
  const paths = queries.map(route);
  const checksum = Bun.hash(JSON.stringify(paths)).toString(16);
  const batches = [];
  let total = 0;
  for (let i = 0; i < 7; i++) {
    const start = performance.now();
    let runs = 0;
    do {
      for (const q of queries) total += route(q)?.length ?? 0;
      runs++;
    } while (performance.now() - start < 50);
    batches.push(((performance.now() - start) * 1000) / (runs * queries.length));
  }
  if (!total) throw Error('No routes found');
  const median = batches.sort((a, b) => a - b)[3]!;
  console.log(`${name}  ${queries.length} routes  ${median.toFixed(2)} µs/route  ${checksum}`);
}

const started = performance.now();
routeBetween(roads, local[0]!.from, local[0]!.to);
console.log(`Graph and first route  ${(performance.now() - started).toFixed(2)} ms`);
measure('Pursuit and rescue', local);
// A repeatable stand-in for the final walkability test. No collision checks are timed.
measure('Pursuit with exit checks', local, point => point.z % 4 > 0);
measure('Across town', across);
