import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

const city = resolve(import.meta.dir, '..');
const adjacent = resolve(city, '../world-builder');
export const worldBuilder = resolve(
  process.env.WORLD_BUILDER_ROOT ??
    (existsSync(resolve(adjacent, 'map/build.sh')) ? adjacent : resolve(city, '../../world-builder')),
);
export const worldRoot = resolve(process.env.WORLD_ROOT ?? resolve(worldBuilder, '../world'));
