import { expect } from 'bun:test';
import type { Browser } from 'playwright-core';
import { openClient } from '../../tools/shots';

/** At DPR 2, phones draw directly into the page without multisampling. */
export async function checkPhoneCanvas(browser: Browser): Promise<void> {
  const width = 844;
  const height = 390;
  const context = await browser.newContext({
    viewport: { width, height },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 2,
  });
  try {
    const page = await openClient(context, {
      width,
      height,
      touch: true,
      query: 'quality=low&time=day&season=summer&weather=clear&radius=90&touch=1',
    });
    // The trees finish streaming after the first frame.
    await page.waitForFunction(() => {
      const forest = (window as Window & { __forest?: { stats: { solid: number } } }).__forest;
      return (forest?.stats.solid ?? 0) > 0;
    });
    const pixels = await page.evaluate(async () => {
      const gl = document.querySelector('canvas')!.getContext('webgl2')!;
      await window.__bell!.renderOnce();
      const { drawingBufferWidth: w, drawingBufferHeight: h } = gl;
      const rgba = new Uint8Array(w * h * 4);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
      let transparent = 0;
      for (let i = 3; i < rgba.length; i += 4) if (rgba[i] !== 255) transparent++;
      return { samples: gl.getParameter(gl.SAMPLES), transparent, error: gl.getError() };
    });
    expect(pixels).toEqual({ samples: 0, transparent: 0, error: 0 });
  } finally {
    await context.close();
  }
}
