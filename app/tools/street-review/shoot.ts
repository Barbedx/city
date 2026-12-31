// Takes the pictures of plan.ts: every place with the map before the change and with the map after it.
//   bun tools/street-review/shoot.ts --plan plan.json --before <package> --after <package> --out <dir>
//     [--after-street street.json] [--size 800x500] [--quality low] [--only before|after] [--gpu]
//     [--town sumy=<package>]  the package of another town after the change
// Only the scene is on the pictures. Pictures that exist are kept, so an interrupted run goes on.
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { launchBenchChrome, serveCity } from '../city-bench-host';
import type { PlannedStreet, Shot } from './plan';

const APP = resolve(import.meta.dir, '../..');
const { values } = parseArgs({
  args: process.argv.slice(2),
  options: {
    plan: { type: 'string', default: 'plan.json' },
    before: { type: 'string', default: join(APP, 'public/okhtyrka') },
    after: { type: 'string' },
    'after-street': { type: 'string' },
    out: { type: 'string', default: '../.cache/street-review' },
    size: { type: 'string', default: '800x500' },
    quality: { type: 'string', default: 'low' },
    only: { type: 'string' },
    town: { type: 'string', multiple: true, default: [] },
    gpu: { type: 'boolean', default: false },
  },
});
const [width, height] = values.size.split('x').map(Number) as [number, number];
const READY_MS = 600_000;
/** A new place waits this long for its tiles at most; two calm looks in a row end it earlier. */
const SETTLE_MS = 40_000;
/** The eye may differ this much from the planned height, m. */
const LIFT_M = 0.5;
const SURVEY_ROUTES: Record<string, string> = { Суми: 'sumy', Полтава: 'poltava' };
const plan = JSON.parse(readFileSync(values.plan, 'utf8')) as PlannedStreet[];
const out = resolve(values.out);

/** The streets in the order of a walk, so that most tiles of the next one are loaded already. */
function walk(streets: PlannedStreet[]): PlannedStreet[] {
  const rest = streets.filter(s => s.shots.length);
  const order: PlannedStreet[] = [];
  let [x, z] = [0, 0];
  const far = (s: PlannedStreet) => Math.hypot(s.shots[0]!.x - x, s.shots[0]!.z - z);
  while (rest.length) {
    const next = rest.reduce((best, s) => (far(s) < far(best) ? s : best));
    rest.splice(rest.indexOf(next), 1);
    order.push(next);
    ({ x, z } = next.shots.at(-1)!);
  }
  return order;
}

const towns = Object.fromEntries(values.town.map(t => t.split('=') as [string, string]));

async function shoot(side: 'before' | 'after', root: string, street?: string): Promise<void> {
  const jobs = walk(plan).flatMap(s =>
    s.shots.map((shot, i) => ({
      town: s.town,
      shot,
      file: join(out, 'shots', s.slug, `${i + 1}-${side}.jpg`),
    })),
  );
  const todo = jobs.filter(job => !existsSync(job.file));
  if (!todo.length) return;
  const poseOf = ({ x, y, z, yaw, pitch }: Shot) => ({ x, y, z, yaw, pitch });
  const server = serveCity(root, join(APP, 'dist'), 0, true, side === 'after' ? towns : {});
  const browser = await launchBenchChrome(false, values.gpu);
  try {
    const page = await browser.newPage({ viewport: { width, height } });
    page.setDefaultTimeout(READY_MS);
    page.on('pageerror', e => console.error(`[${side}] ${e.message}`));
    if (street)
      await page.route('**/assets/things/street.json', r =>
        r.fulfill({ contentType: 'application/json', body: readFileSync(street) }),
      );
    // Survey tiles are not in the streaming statistics: the requests in flight tell about them.
    const loading = new Set<object>();
    page.on('request', r => loading.add(r));
    page.on('requestfinished', r => loading.delete(r));
    page.on('requestfailed', r => loading.delete(r));
    const { x, y, z, yaw, pitch } = poseOf(todo[0]!.shot);
    // A survey town also needs its package. Always start in the free camera: with a route alone the
    // game starts in a car, and the tiles would keep streaming around that car, not the camera.
    const route = SURVEY_ROUTES[todo[0]!.town];
    const query = `frozen=1&time=day&weather=clear&season=summer&city=pages&quality=${values.quality}&freecam=${[x, y, z, yaw, pitch].join(',')}${route ? `&route=${route}` : ''}`;
    await page.goto(`${server.url}/drive?${query}`);
    await page.waitForFunction(() => window.__bell !== undefined);
    await page.evaluate(() => window.__bell!.ready);
    await page.addStyleTag({ content: 'body > :not(#scene) { visibility: hidden !important; }' });
    for (const [i, { shot, file }] of todo.entries()) {
      const started = Date.now();
      await page.evaluate(p => window.__bell!.camera.set(p), poseOf(shot));
      const settle = () =>
        page.evaluate(async limit => {
          const bell = window.__bell!;
          const until = Date.now() + limit;
          let calm = 0;
          let was = '';
          while (calm < 2 && Date.now() < until) {
            await bell.renderOnce();
            await new Promise(r => setTimeout(r, 120));
            const { tiles, meshes } = bell.stats() as {
              tiles?: { deferred: number };
              meshes: number;
            };
            const now = JSON.stringify([tiles, meshes]);
            calm = now === was && !tiles?.deferred ? calm + 1 : 0;
            was = now;
          }
          await bell.renderOnce();
        }, SETTLE_MS);
      const arrive = async () => {
        const since = Date.now();
        await settle();
        while (loading.size && Date.now() - since < SETTLE_MS) {
          await Bun.sleep(300);
          await settle();
        }
      };
      await arrive();
      // Until the ground of a new place is loaded, the floor of the camera may lift the eye far
      // above the road, and it stays up there: put it back now that the ground is here.
      const lift = () => page.evaluate(y => window.__bell!.camera.get().y - y, shot.y);
      if (Math.abs(await lift()) > LIFT_M) {
        await page.evaluate(p => window.__bell!.camera.set(p), poseOf(shot));
        await arrive();
        const left = await lift();
        if (Math.abs(left) > LIFT_M)
          console.error(`[${side}] eye ${left.toFixed(1)} m off: ${file}`);
      }
      if (loading.size) console.error(`[${side}] still loading ${loading.size}: ${file}`);
      const picture = await page.screenshot({ type: 'jpeg', quality: 82 });
      mkdirSync(join(file, '..'), { recursive: true });
      await Bun.write(file, picture);
      console.log(side, i + 1, '/', todo.length, Date.now() - started, 'ms', file);
    }
  } finally {
    await browser.close();
    server.stop();
  }
}

if (values.only !== 'after') await shoot('before', resolve(values.before));
if (values.only !== 'before') {
  if (!values.after) throw Error('--after is required');
  const street = values['after-street'];
  await shoot('after', resolve(values.after), street && resolve(street));
}
