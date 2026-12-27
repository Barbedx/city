// The suspension of the driven car, a bar under the health of the player.
import { mountStatus } from './player-status';
import { symbol } from './hud-symbol';

const LOW_SHARE = 0.35;

export interface SuspensionHud {
  /** `share` 0…1; null outside a car. */
  show(share: number | null): void;
  dispose(): void;
}

export function createSuspensionHud(): SuspensionHud {
  const root = document.createElement('div');
  root.id = 'bell-suspension';
  root.className = 'bell-health bell-suspension';
  root.setAttribute('role', 'meter');
  root.setAttribute('aria-label', 'Підвіска');
  root.title = 'Підвіска';
  const value = document.createElement('span');
  const track = document.createElement('div');
  track.className = 'bell-health__track';
  const fill = document.createElement('div');
  fill.className = 'bell-health__fill';
  track.append(fill);
  root.append(symbol('spring'), track, value);
  root.hidden = true;
  const remove = mountStatus(root);
  let shown = -1;
  return {
    show(share) {
      const hidden = share === null;
      if (root.hidden !== hidden) root.hidden = hidden;
      if (share === null) return;
      const percent = Math.round(share * 100);
      if (percent === shown) return;
      shown = percent;
      fill.style.transform = `scaleX(${percent / 100})`;
      value.textContent = String(percent);
      root.toggleAttribute('data-low', share < LOW_SHARE);
      root.setAttribute('aria-valuenow', String(percent));
    },
    dispose() {
      remove();
    },
  };
}
