import type { Goal } from '../game/goal-shot';
import type { Session } from './session';
import type { loadMatch } from './stadium-match';

const WATCH_M = 180;

export function createStadiumReplay(s: Session) {
  let pending: AbortController | null = null;
  let match: Awaited<ReturnType<typeof loadMatch>>;
  function drop() {
    pending?.abort();
    pending = null;
    match?.dispose();
    match = undefined;
  }
  s.onDispose(drop);
  return (goal: Goal | null, practice: boolean) => {
    const eye = s.scene.activeCamera?.globalPosition;
    if (
      !goal ||
      !eye ||
      s.site ||
      Math.hypot(eye.x - goal.x, eye.y - goal.y, eye.z - goal.z) > WATCH_M ||
      s.surfaceIndex.heightAt(goal.x, goal.z) === null
    )
      return drop();
    if (!pending) {
      pending = new AbortController();
      const { signal } = pending;
      void import('./stadium-match')
        .then(({ loadMatch }) => loadMatch(s, goal, signal))
        .then(result => {
          if (signal.aborted) result?.dispose();
          else match = result;
        })
        .catch(error => {
          if (!signal.aborted) console.warn('Stadium replay:', error);
        });
    }
    match?.frame(Date.now(), practice);
  };
}
