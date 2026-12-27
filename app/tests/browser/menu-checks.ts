// Launch links and keyboard or touch input share one settings dialog.
import { expect } from 'bun:test';
import type { Browser } from 'playwright-core';
import { PREVIEW_URL } from '../../tools/shots';

export async function checkLaunchSettings(browser: Browser) {
  const page = await browser.newPage({ viewport: { width: 844, height: 390 }, hasTouch: true });
  await page.goto(`${PREVIEW_URL}/?season=winter&weather=fog&time=night&quality=low&radius=60`);
  await page.locator('#start-settings').tap();
  const choice = (group: string, value: string) =>
    page.locator(`#bell-settings-${group} [data-value=${value}]`);
  expect(await choice('season', 'winter').getAttribute('aria-pressed')).toBe('true');
  expect(await choice('weather', 'fog').getAttribute('aria-pressed')).toBe('true');
  await choice('season', 'summer').tap();
  await choice('weather', 'rain').tap();
  const href = '/drive?time=night&quality=low&radius=60';
  for (const link of await page.locator('[data-mode=drive]').all())
    expect(await link.getAttribute('href')).toBe(href);
  await page.locator('#bell-dashboard-resume').tap();
  await page.locator('#start-settings').tap();
  expect(await choice('weather', 'rain').getAttribute('aria-pressed')).toBe('true');
  expect(await choice('season', 'summer').getAttribute('aria-pressed')).toBe('true');
  await page.close();
}

export async function checkMenuControls(browser: Browser) {
  const page = await browser.newPage({ viewport: { width: 320, height: 568 }, hasTouch: true });
  await page.goto(PREVIEW_URL);
  await page.locator('#start-settings').tap();
  const search = page.getByRole('searchbox');
  await page.keyboard.press('Slash');
  expect(await search.isVisible()).toBe(true);
  await search.fill('  ГУЧНІСТЬ радіо  ');
  const volume = page.locator('#bell-settings-radio-volume');
  expect(await volume.isVisible()).toBe(true);
  expect(await page.getByRole('tab').count()).toBe(1);
  expect(await page.locator('#bell-settings-volume').isVisible()).toBe(false);
  await page.keyboard.press('Escape');
  expect(await search.inputValue()).toBe('');
  await volume.focus();
  const start = Number(await volume.inputValue());
  await page.keyboard.press('ArrowDown');
  expect(Number(await volume.inputValue())).toBeLessThan(start);
  await page.locator('#bell-tab-sound').focus();
  await page.keyboard.press('ArrowRight');
  expect(await page.locator('#bell-tab-controls').getAttribute('aria-selected')).toBe('true');
  await page.keyboard.press('Home');
  expect(await page.locator('#bell-tab-game').getAttribute('aria-selected')).toBe('true');
  await search.fill('ххххх');
  expect(await page.getByRole('tab').count()).toBe(0);
  await page.getByRole('button', { name: 'Очистити пошук' }).tap();
  expect(await page.getByRole('tab').count()).toBe(4);
  await page.keyboard.press('Escape');
  await page.locator('#bell-dashboard').waitFor({ state: 'hidden' });
  await page.close();
}
