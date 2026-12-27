// Switch just the camera part of the shared light block. Both vehicle
// reflections need the live sun and sky, and neither may disturb the main view.
import { FRAME, writeVec4, type FrameBlock } from '../light/frame-block';
import type { PageView } from './page-view';

export function createCaptureFrame(frame: FrameBlock) {
  const { values } = frame;
  const saved = new Float32Array(values.length);
  function aim(view: PageView) {
    saved.set(values);
    values.set(view.viewProjection, FRAME.viewProjection);
    writeVec4(values, FRAME.eye, view.eye, values[FRAME.eye + 3]!);
    writeVec4(values, FRAME.right, view.right, view.depthPerPixel);
    writeVec4(values, FRAME.up, view.up, values[FRAME.up + 3]!);
    // sunProjection takes positions relative to the main camera.
    for (let i = 0; i < 4; i++) {
      const row = FRAME.sunProjection + i;
      for (let axis = 0; axis < 3; axis++)
        values[row + 12]! += saved[row + 4 * axis]! * (view.eye[axis]! - saved[FRAME.eye + axis]!);
    }
    frame.upload();
  }

  return (view: PageView, draw: (view: PageView) => void): void => {
    aim(view);
    try {
      draw(view);
    } finally {
      values.set(saved);
      frame.upload();
    }
  };
}
