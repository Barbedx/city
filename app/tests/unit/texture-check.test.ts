import { expect, test } from 'bun:test';
import type { LayerPress } from '../../src/render/city/blocks/layer-press';
import { pressWorks, testPicture } from '../../src/render/city/blocks/press-test';
import { fakeGl } from './city-fake-gl';
import { runFullscreen } from '../../src/render/city/gl-program';

const COMPLETE = 0x91b1;
const press: LayerPress = {
  family: 'etc',
  ready: () => true,
  createArray: (kind, side, layers) => ({ kind, side, layers, bytes: 0, texture: {} }),
  *press() {},
  rest() {},
  dispose() {},
};

test('the texture check yields while linking and shares one reader across both formats', () => {
  let polls = 0;
  let links = 0;
  let released = 0;
  let textures = 0;
  const { side, data } = testPicture();
  const gl = fakeGl({
    getExtension: () => ({ COMPLETION_STATUS_KHR: COMPLETE }),
    getProgramParameter: (_: unknown, key: number) => key !== COMPLETE || ++polls >= 3,
    linkProgram: () => links++,
    deleteProgram: () => released++,
    deleteTexture: () => textures++,
    readPixels: (...args: unknown[]) => (args.at(-1) as Uint8Array).set(data),
  });
  const steps = pressWorks(gl, press, { colour: side, pair: side });
  expect(steps.next().done).toBe(false);
  expect(polls).toBe(1);
  expect(steps.next().done).toBe(false);
  expect(polls).toBe(2);
  expect(steps.next()).toEqual({ value: true, done: true });
  expect(links).toBe(1);
  expect(released).toBe(1);
  expect(textures).toBe(2);
});

test('one-off bakes release both shaders and all temporary resources when setup fails', () => {
  const calls: string[] = [];
  const gl = fakeGl(
    Object.fromEntries(
      ['deleteProgram', 'deleteFramebuffer', 'deleteVertexArray', 'deleteShader'].map(name => [
        name,
        () => calls.push(name),
      ]),
    ),
  );
  expect(() =>
    runFullscreen(gl, '', { target: {}, width: 1, height: 1 }, () => {
      throw new Error('test');
    }),
  ).toThrow('test');
  expect(calls.sort()).toEqual([
    'deleteFramebuffer',
    'deleteProgram',
    'deleteShader',
    'deleteShader',
    'deleteVertexArray',
  ]);
});

test('defer deletion when LINK_STATUS succeeds before the parallel query finishes', async () => {
  let complete = false;
  let released = 0;
  let drawn = 0;
  let done!: () => void;
  const disposed = new Promise<void>(resolve => {
    done = resolve;
  });
  const gl = fakeGl({
    getExtension: () => ({ COMPLETION_STATUS_KHR: COMPLETE }),
    getProgramParameter: (_: unknown, key: number) => key !== COMPLETE || complete,
    deleteProgram: () => {
      released++;
      done();
    },
    drawArrays: () => drawn++,
  });
  runFullscreen(gl, '', { target: {}, width: 1, height: 1 }, () => {});
  expect(drawn).toBe(1);
  expect(released).toBe(0);
  complete = true;
  await disposed;
  expect(released).toBe(1);
});
