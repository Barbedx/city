// Regenerate the signal locations after an Okhtyrka map rebuild.
import { resolve } from 'node:path';
import { ensureInstalled } from '../../scripts/offline';
import { worldBuilder } from '../../scripts/world-paths';

const map = resolve(worldBuilder, 'map');
ensureInstalled(map);
const result = Bun.spawnSync(
  ['bun', resolve(map, 'generator/signal-lamp-points.ts'), resolve(import.meta.dir, '..')],
  { stdio: ['inherit', 'inherit', 'inherit'] },
);
process.exit(result.exitCode);
