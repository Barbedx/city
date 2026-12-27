// Pins the wardrobe IDs and Ukrainian names to a Humans checkout. Run before baking an updated checkout.
import { format, resolveConfig } from 'prettier';
import { resolve } from 'node:path';

const repo = resolve(process.env.HUMANS ?? '../../../humans');
const catalog = await Bun.file(resolve(repo, 'catalog.json')).json();
const { NAMES } = await import(resolve(repo, 'demo/i18n.js'));
const labels: Record<string, string> = {};
const characters = Object.fromEntries(
  await Promise.all(
    Object.entries(catalog.characters).map(async ([body, character]) => {
      const { items } = character as { items: Record<string, string[]> };
      const model = await Bun.file(resolve(repo, `models/human_${body}.json`)).json();
      for (const id of Object.values(items).flat()) {
        if (!NAMES.uk[id]) throw new Error(`Missing Ukrainian label for ${id}`);
        labels[id] = NAMES.uk[id];
      }
      return [
        body,
        {
          items,
          shortTops: items.top!.filter(id => model.items.top[id].short),
          onePiece: items.top!.filter(id => model.items.top[id].onepiece),
          looseHats: items.hat!.filter(id => model.items.hat[id].loose),
        },
      ];
    }),
  ),
);
const source = Bun.spawnSync(['git', '-C', repo, 'rev-parse', 'HEAD']).stdout.toString().trim();
if (!source) throw new Error(`Humans checkout not found at ${repo}`);
await Bun.write(
  resolve(import.meta.dir, '../../../src/render/avatars/humans-wardrobe.json'),
  JSON.stringify({ source, characters, labels }, null, 2) + '\n',
);

const artPath = resolve(import.meta.dir, '../../../src/render/avatars/humans-prints.js');
const artwork = await Bun.file(resolve(repo, 'babylon/prints.js')).text();
await Bun.write(
  artPath,
  await format(artwork, { ...(await resolveConfig(artPath)), filepath: artPath }),
);
