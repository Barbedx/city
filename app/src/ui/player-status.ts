import './player-status.css';
import { mountHud, unmountHud } from './hud-regions';

/** The street, health and inventory are owned by separate game systems.
 * Give them one panel, including during delayed load and level changes. */
let card: HTMLElement | null = null;
export function mountStatus(view: HTMLElement) {
  if (!card) {
    card = document.createElement('section');
    card.className = 'bell-status';
    card.setAttribute('aria-label', 'Місце та стан героя');
    mountHud(card, 'top-left', { order: 1 });
  }
  card.append(view);
  return () => {
    view.remove();
    if (card && !card.childElementCount) {
      unmountHud(card);
      card = null;
    }
  };
}

const DIRECTIONS = ['Пн', 'Пн-Сх', 'Сх', 'Пд-Сх', 'Пд', 'Пд-Зх', 'Зх', 'Пн-Зх'];
export function heading(yaw: number) {
  const count = DIRECTIONS.length;
  const index = Math.round((-yaw * count) / (Math.PI * 2));
  return DIRECTIONS[((index % count) + count) % count]!;
}
