import { resolve } from 'node:path';

const city = resolve(import.meta.dir, '..');
export const worldBuilder = resolve(process.env.WORLD_BUILDER_ROOT ?? resolve(city, 'tools/world-builder'));
export const worldRoot = resolve(process.env.WORLD_ROOT ?? resolve(city, 'world'));
