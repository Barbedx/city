// Ordinary scene statistics count attempted draws. WebGL can reject both
// halves of the fade without reporting a shader compile or a page error.
import { expect } from 'bun:test';
import type { Page } from 'playwright-core';

export async function checkLandmark(page: Page) {
  await page.evaluate(() => window.__bell!.worldComplete);
  const state = await page.evaluate(async () => {
    const game = window.__bell!;
    const gl = document.querySelector('canvas')!.getContext('webgl2')!;
    const block = () => game.heroes?.().find(h => h.id === 'peremohy-11');
    const errors = new Set<number>();
    const draw = async () => {
      await game.renderOnce();
      const code = gl.getError();
      if (code !== gl.NO_ERROR) errors.add(code);
    };
    const deadline = performance.now() + 25_000;
    while (!block()?.loaded && performance.now() < deadline) await draw();
    const initial = block()?.mode;
    // Inside the preload radius. Both moves face the same block and stay
    // within its transition range, so it never jumps to a different model.
    game.camera.set({ x: 851, y: 38, z: 239, yaw: -0.38, pitch: -0.16 });
    do {
      await draw();
    } while (block()?.mode !== 'full' && performance.now() < deadline);
    const close = block()?.mode;
    game.camera.set({ x: 875, y: 44, z: 448, yaw: 0, pitch: -0.06 });
    await draw();
    return { initial, close, away: block()?.mode, errors: [...errors] };
  });
  expect(state).toEqual({ initial: 'lod', close: 'full', away: 'lod', errors: [] });
}
