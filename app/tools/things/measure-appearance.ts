// One-time extraction from the reviewed street plan, never from a candidate during planning.
// git show 6b473a85d11c420e081f91581d8198eb33e22803:app/public/assets/things/street.json | bun app/tools/things/measure-appearance.ts
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { SQUARES } from './places';
import type { Row } from './site';

const bytes = readFileSync(0);
const sha256 = createHash('sha256').update(bytes).digest('hex');
if (sha256 !== 'db73f3365792dda03cc3479c7338a36f885aac046da3bf331a7f9355bbc8abd5')
  throw Error('Expected the reviewed Okhtyrka street plan including PR #169');
const { world, things } = JSON.parse(bytes.toString()) as {
  world: string;
  things: Record<string, Row[]>;
};
const tents = SQUARES.map(({ at: [cx, cz], from, reach }) => {
  const matches = things['summer-tent']!.filter(([x, , z]) => {
    const d = Math.hypot(cx - x, cz - z);
    return d >= from && d <= reach;
  });
  if (matches.length !== 1) throw Error(`Missing or ambiguous square tent at ${cx},${cz}`);
  const [x, , z] = matches[0]!;
  return [cx, cz, x, z];
});
const groups = Object.entries(things).map(([name, rows]) => {
  const seeds = rows.map(([x, , z, , seed]) => [x, z, seed]);
  return `${JSON.stringify(name)}:${JSON.stringify(seeds)}`;
});
process.stdout.write(
  `{"version":1,"world":"${world}","streetSha256":"${sha256}","squareTents":${JSON.stringify(tents)},"seeds":{\n${groups.join(',\n')}\n}}\n`,
);
