// The health bar of the player, in the top left corner of the HUD.

import { mountStatus } from './player-status';
import { symbol } from './hud-symbol';

const LOW_SHARE = 0.35;

export interface HealthHud {
  show(share: number, visible: boolean): void;
  dispose(): void;
}

export function createHealthHud(): HealthHud {
  const root = document.createElement('div');
  root.id = 'bell-health';
  root.className = 'bell-health';
  root.setAttribute('role', 'meter');
  root.setAttribute('aria-label', 'Здоров’я');
  root.title = 'Здоров’я';
  const value = document.createElement('span');
  const track = document.createElement('div');
  track.className = 'bell-health__track';
  const fill = document.createElement('div');
  fill.className = 'bell-health__fill';
  track.append(fill);
  root.append(symbol('heart'), track, value);
  root.hidden = true;
  const remove = mountStatus(root);
  let shown = -1;
  return {
    show(share, visible) {
      if (root.hidden === visible) root.hidden = !visible;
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
