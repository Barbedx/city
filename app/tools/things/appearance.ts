// Planning input only. Never learn an appearance from the plan being overwritten.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { worldRoot } from '../../../scripts/world-paths';

const REFERENCE_SHA256 = '006d5428ac03da25d5313790ddd3ab24ef57645bbe38727d97441528ae26b895';
interface Reference {
  seeds: Record<string, [x: number, z: number, seed: number][]>;
  squareTents: [cx: number, cz: number, x: number, z: number][];
}

// Use exactly the coordinates stored in street.json, not raw samples or the height of the ground.
function readReference() {
  const bytes = readFileSync(join(worldRoot, 'map/measured/street-appearance.json'));
  if (createHash('sha256').update(bytes).digest('hex') !== REFERENCE_SHA256)
    throw Error('Unreviewed Okhtyrka street appearance registry');
  const { seeds, squareTents } = JSON.parse(bytes.toString()) as Reference;
  const saved = new Map<string, number>();
  function remember(key: string, seed: number) {
    if (saved.has(key) || !Number.isFinite(seed) || seed < 0 || seed > 1)
      throw Error(`Invalid street appearance: ${key}`);
    saved.set(key, seed);
  }
  for (const [model, rows] of Object.entries(seeds))
    for (const [x, z, seed] of rows) remember(`${model}/${x}/${z}`, seed);
  for (const [cx, cz, x, z] of squareTents)
    remember(`square/${cx}/${cz}/summer-tent`, saved.get(`summer-tent/${x}/${z}`)!);
  return saved;
}
let saved: Map<string, number> | undefined;
function appearance(key: string): number {
  const seed = (saved ??= readReference()).get(key);
  if (seed !== undefined) return seed;
  // Stable domain and two decimal places, as in the original plan. No placement counter.
  const bits = createHash('sha256')
    .update(`okhtyrka/street/appearance/v1/${key}`)
    .digest()
    .readUInt32BE(0);
  return (bits % 100) / 100;
}
export const streetSeed = (model: string, x: number, z: number) => appearance(`${model}/${x}/${z}`);
// A tent belongs to its square even if putNear has to pick another spot there.
export const squareTentSeed = ([x, z]: readonly [number, number]) =>
  appearance(`square/${x}/${z}/summer-tent`);
