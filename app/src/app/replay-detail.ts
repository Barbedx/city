import type { Session } from './session';

// Spend the pixels saved by cropping the city's draw radius on the replay itself.
// Leave the user's quality preset and the streaming cache alone.
export function replayDetail(s: Session) {
  if (!s.scene.getEngine().getRenderingCanvas()) return () => {};
  const saved = s.engine.getHardwareScalingLevel();
  const before = s.quality.get();
  const scale = Math.min(
    saved,
    Math.max(0.78, Math.sqrt((s.canvas.clientWidth * s.canvas.clientHeight) / 3200000)),
  );
  s.engine.setHardwareScalingLevel(scale);
  const restore = s.quality.focus(440);
  return () => {
    restore();
    if (s.quality.get() === before) s.engine.setHardwareScalingLevel(saved);
  };
}
