// Regression sites on the actual streamed map. The offline audit checks the full routes;
// Chrome checks that the renderer and driving mode really install the corresponding surfaces.
import { expect, test } from 'bun:test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { buildClient, launchChrome, openClient, OUTPUT_DIR, startPreview } from '../../tools/shots';

const sites = [
  {
    name: 'bridge',
    x: 503.7,
    z: 381.8,
    yaw: 0.6,
    kind: 'asphalt',
    height: 17.245,
    camera: { x: 509.2, y: 18.4, z: 381.2, yaw: 1.65, pitch: -0.19 },
  },
  {
    name: 'rail',
    x: 1960,
    z: -706.3,
    yaw: 1.31,
    kind: 'gravel',
    height: 22.451,
    camera: { x: 1966.1, y: 25.1, z: -704.4, yaw: 1.31, pitch: -0.15 },
  },
];

test('the bridge landing and the station track support the car after streaming', async () => {
  mkdirSync(OUTPUT_DIR, { recursive: true });
  if (process.env.BELL_SKIP_BUILD !== '1') await buildClient();
  const stop = await startPreview();
  try {
    const browser = await launchChrome();
    try {
      const page = await openClient(browser, {
        query:
          'city=pages&touch=0&camera=third&quality=medium&minimal=1&season=summer&weather=clear&time=day',
      });
      await page.waitForFunction(() => window.__bell?.city?.().mode === 'driving');
      await page.evaluate(() => window.__bell!.worldComplete);
      for (const site of sites) {
        await page.evaluate(({ x, z, yaw, camera }) => {
          window.__bell!.drive!.place(x, z, yaw);
          window.__bell!.camera.set(camera);
        }, site);
        await page.waitForFunction(
          ({ x, z, kind }) => window.__bell!.surfaceAt(x, z) === kind,
          site,
        );
        const pose = await page.evaluate(async ({ x, z, yaw }) => {
          const drive = window.__bell!.drive!;
          for (let i = 0; i < 10; i++) await new Promise(requestAnimationFrame);
          // Read the resting height before traffic can move the car off the test point.
          drive.place(x, z, yaw);
          return drive.pose();
        }, site);
        await page.screenshot({ path: join(OUTPUT_DIR, `quality-${site.name}.png`) });
        expect(pose.x).toBeCloseTo(site.x, 1);
        expect(pose.z).toBeCloseTo(site.z, 1);
        expect(Math.abs(pose.y - site.height)).toBeLessThanOrEqual(0.03);
      }
    } finally {
      await browser.close();
    }
  } finally {
    stop();
  }
}, 300_000);
