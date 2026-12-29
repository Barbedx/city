// The touch button «Дах»: only in the convertible, big enough, over nothing, and it moves the roof.
import { afterAll, beforeAll, expect, test } from 'bun:test';
import type { Browser } from 'playwright-core';
import { buildClient, launchChrome, openClient, startPreview } from '../../tools/shots';
import { readHudLayout } from './layout';

const MIN_TARGET_PX = 44;
let browser: Browser;
let stop: (() => void) | undefined;

beforeAll(async () => {
  if (process.env.BELL_SKIP_BUILD !== '1') await buildClient();
  stop = await startPreview();
  browser = await launchChrome();
});
afterAll(async () => {
  await browser?.close();
  stop?.();
});

test('the button «Дах» opens the roof of the convertible and leaves with it', async () => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  await context.route(/^https:/, route => route.abort());
  const page = await openClient(context, {
    query: 'quality=low&radius=60&audio=0&minimal=0',
    width: 390,
    height: 844,
    touch: true,
  });
  page.setDefaultTimeout(30_000);
  const button = page.locator('.bell-touch-button[data-action^=roof]');
  const door = page.locator('.bell-touch-button[data-action=exit]');
  await page.waitForFunction(() => window.__bell!.city?.().mode === 'driving');
  expect(await button.isVisible()).toBe(false);
  await door.tap();
  await page.waitForFunction(() => window.__bell!.city!().mode === 'onfoot');
  // It waits by the spawn (app/roof.ts): stand at the driver's door.
  await page.waitForFunction(() => window.__bell!.city!().parked.some(c => c.kind === 'hatchback'));
  await page.evaluate(() => {
    const { city, player } = window.__bell!;
    const { x, z, yaw } = city!().parked.find(car => car.kind === 'hatchback')!;
    const y = player.get().y;
    player.teleport(x - 1.9 * Math.cos(yaw), y, z + 1.9 * Math.sin(yaw), yaw);
  });
  await page.waitForFunction(() => window.__bell!.city!().candidate?.kind === 'hatchback');
  await page.locator('.bell-touch-button[data-action=enter]').tap();
  await page.waitForFunction(() => window.__bell!.city!().driven?.model === 'cabriolet');
  await button.waitFor();
  for (const [width, height] of [
    [320, 568],
    [568, 320],
    [844, 390],
    [390, 844],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.evaluate(
      () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))),
    );
    const box = (await button.boundingBox())!;
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(MIN_TARGET_PX);
    expect({ width, problems: (await readHudLayout(page)).problems }).toEqual({
      width,
      problems: [],
    });
  }
  const says = (label: string) =>
    page.locator(`.bell-touch-button[aria-label="${label}"]`).waitFor();
  await says('Відкрити дах');
  await button.tap();
  await says('Дах відкривається. Закрити');
  await page.waitForFunction(() => window.__bell!.city!().driven?.roof === 1);
  await says('Закрити дах');
  // A new quality level starts the page again at the wheel: the roof stays open.
  await page.keyboard.press('Escape');
  await page.locator('#bell-tab-graphics').tap();
  await Promise.all([
    page.waitForNavigation({ waitUntil: 'domcontentloaded' }),
    page.locator('#bell-settings-quality [data-value=medium]').tap(),
  ]);
  await page.waitForFunction(() => window.__bell?.city?.().driven?.model === 'cabriolet');
  expect(await page.evaluate(() => window.__bell!.city!().driven!.roof)).toBe(1);
  await button.tap();
  await page.waitForFunction(() => !window.__bell!.city!().driven?.roof);
  await door.tap();
  await page.waitForFunction(() => window.__bell!.city!().mode === 'onfoot');
  expect(await button.isVisible()).toBe(false);
  await context.close();
});
