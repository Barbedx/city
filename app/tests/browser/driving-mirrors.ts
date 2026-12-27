import { expect } from 'bun:test';
import type { Page } from 'playwright-core';
import type { CityContext } from '../../src/render/city/city-layer';

// A real WebGL draw, including the viewport restoration after rendering the
// small target. Read the game's own ledger, without touching live GL state.
function mirrorBytes() {
  const city = (window as Window & { __city?: { renderer: { context: CityContext } } }).__city;
  return city?.renderer.context.memory.rows().find(row => row.name === 'дзеркала')?.bytes ?? -1;
}
export async function checkDrivingMirrors(
  page: Page,
  shot: (page: Page, name: string) => Promise<Buffer>,
) {
  await page.waitForFunction(() => window.__bell!.city?.().mode === 'driving');
  await page.evaluate(() => window.__bell!.worldComplete);
  expect(await page.evaluate(mirrorBytes)).toBe(0);
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press('v');
    await page.evaluate(() => window.__bell!.renderOnce());
  }
  const until = Date.now() + 10000;
  while ((await page.evaluate(mirrorBytes)) === 0 && Date.now() < until)
    await page.evaluate(() => window.__bell!.renderOnce());
  expect(await page.evaluate(mirrorBytes)).toBe(405 * 1024);
  await shot(page, 'driving-mirrors');
  await page.keyboard.press('v');
  await page.evaluate(() => window.__bell!.renderOnce());
  expect(await page.evaluate(() => window.__bell!.shaderErrors())).toEqual([]);
  expect(await page.evaluate(() => window.__bell!.errors)).toEqual([]);
}
