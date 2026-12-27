import { afterEach, describe, expect, test } from 'bun:test';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Effect } from '@babylonjs/core/Materials/effect';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Scene } from '@babylonjs/core/scene';
import { WATER_MASK_ALPHA, createZpPostProcess } from '../../src/render/zp-postprocess';
import { createFeatureList } from '../../src/render/pace/features';
import { lensOf } from '../../src/render/post/pass';
import type { ZpPostProcess } from '../../src/render/zp-postprocess';

const cleanup: Array<() => void> = [];

afterEach(() => {
  while (cleanup.length > 0) cleanup.pop()!();
});

function setup(quality?: 'low' | 'medium' | 'high') {
  const engine = new NullEngine();
  // As on every GPU that can render into half-float textures.
  engine.getCaps().colorBufferHalfFloat = true;
  const scene = new Scene(engine);
  const camera = new FreeCamera('cam-a', new Vector3(0, 2, 0), scene);
  const other = new FreeCamera('cam-b', new Vector3(10, 2, 0), scene);
  scene.activeCamera = camera;
  let pp: ZpPostProcess | null = null;
  cleanup.push(() => {
    pp?.dispose();
    scene.dispose();
    engine.dispose();
  });
  pp = createZpPostProcess(scene, camera, quality);
  return { scene, engine, camera, other, pp };
}

describe('zp post-process shader', () => {
  test('is registered with depth reconstruction and water mirror hooks', () => {
    const shader = Effect.ShadersStore['zpPostFragmentShader'] ?? '';
    expect(shader).toContain('depthSampler');
    expect(shader).toContain('waterMirror');
    expect(shader).toContain('gl_FragColor = vec4');
    expect(shader).toContain('viewMat');
  });

  test('shares the water mask alpha constant', () => {
    expect(WATER_MASK_ALPHA).toBe(0.25);
  });
});

describe('depth of the finished scene', () => {
  test('the lens numbers turn a depth value back into metres and the view point', () => {
    const { scene, camera } = setup('low');
    camera.minZ = 0.2;
    camera.maxZ = 20000;
    scene.useRightHandedSystem = true;
    const projection = camera.getProjectionMatrix(true);
    const [px, py, pz, pw] = lensOf(projection);
    const point = new Vector3(3, -2, -47);
    const clip = Vector3.TransformCoordinates(point, projection);
    const metres = pw / (clip.z + pz);
    expect(metres).toBeCloseTo(47, 3);
    expect((clip.x * metres) / px).toBeCloseTo(3, 4);
    expect((clip.y * metres) / py).toBeCloseTo(-2, 4);
  });
});

describe('zp post-process lifecycle', () => {
  test('only high pays for it', () => {
    const { pp } = setup('low');
    expect(pp.isEnabled()).toBe(false);
    pp.setQuality('medium');
    expect(pp.isEnabled()).toBe(false);
    pp.setQuality('high');
    expect(pp.isEnabled()).toBe(true);
    pp.setQuality('low');
    expect(pp.isEnabled()).toBe(false);
  });

  test('attaches, switches and detaches cameras cleanly', () => {
    const { pp, camera, other } = setup('high');
    expect(pp.isEnabled()).toBe(true);
    expect(() => pp.attachCamera(other)).not.toThrow();
    expect(pp.isEnabled()).toBe(true);
    expect(() => pp.attachCamera(null)).not.toThrow();
    expect(pp.isEnabled()).toBe(false);
    expect(() => pp.attachCamera(camera)).not.toThrow();
    expect(pp.isEnabled()).toBe(true);
  });

  test('night and water SSR toggles do not recreate or throw', () => {
    const { pp, camera, other } = setup('high');
    expect(() => {
      pp.setNight(true);
      pp.setWaterSsrEnabled(false);
      pp.setNight(false);
      pp.setWaterSsrEnabled(true);
      pp.attachCamera(other);
      pp.attachCamera(camera);
    }).not.toThrow();
    expect(pp.isEnabled()).toBe(true);
  });

  test('dispose releases the pass and is idempotent', () => {
    const { pp } = setup('high');
    expect(pp.isEnabled()).toBe(true);
    expect(() => pp.dispose()).not.toThrow();
    expect(pp.isEnabled()).toBe(false);
    expect(() => {
      pp.dispose();
      pp.setQuality('high');
      pp.attachCamera(null);
    }).not.toThrow();
    expect(pp.isEnabled()).toBe(false);
  });
});

test('on pages a pace cut or an oversized target frees the pass and it can return after resize', () => {
  const { scene, engine, camera, other } = setup('low');
  const features = createFeatureList();
  Object.defineProperty(engine, 'webGLVersion', { value: 2 });
  let width = 1920;
  engine.getRenderWidth = () => width;
  engine.getRenderHeight = () => 1080;
  const post = createZpPostProcess(scene, camera, 'high', features);
  cleanup.push(() => post.dispose());
  expect(post.isEnabled()).toBe(true);
  const feature = features.all[0]!;
  feature.apply(1);
  post.attachCamera(other);
  expect(post.isEnabled()).toBe(false);
  feature.apply(0);
  expect(post.isEnabled()).toBe(true);
  width = 3840;
  engine.onResizeObservable.notifyObservers(engine);
  expect(post.isEnabled()).toBe(false);
  width = 1280;
  engine.onResizeObservable.notifyObservers(engine);
  expect(post.isEnabled()).toBe(true);
  post.setQuality('medium');
  feature.apply(0);
  expect(post.isEnabled()).toBe(false);
  post.dispose();
  feature.apply(0);
  expect(post.isEnabled()).toBe(false);
});
