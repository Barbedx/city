import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';

export function fixture() {
  const labels: string[] = [];
  const engine = new NullEngine();
  // The route number uses a canvas. This test needs only the physical meshes around it.
  engine.createCanvas = (width, height) =>
    ({
      width,
      height,
      getContext: () => ({
        save() {},
        restore() {},
        translate() {},
        scale() {},
        fillRect() {},
        fillText(text: string) {
          labels.push(text);
        },
        measureText: () => ({ width: 90 }),
      }),
    }) as unknown as ReturnType<typeof engine.createCanvas>;
  const scene = new Scene(engine);
  return { engine, scene, labels };
}
