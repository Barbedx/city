// Under the health bar: the money, how full the player is, and the button of the bag. Short notes
// about money and hunger appear below.
import './economy.css';
import { mountStatus } from './player-status';
import { symbol } from './hud-symbol';
import { mountHud, unmountHud } from './hud-regions';

const LOW_SHARE = 0.3;
const NOTE_MS = 4000;
const COMPACT_AT_UAH = 100_000;
const compact = new Intl.NumberFormat('uk', { notation: 'compact', maximumFractionDigits: 1 });

export interface EconomyHud {
  show(money: number, share: number, items: number): void;
  say(text: string): void;
  /** Without hunger there is no «Ситість» bar. */
  setHunger(on: boolean): void;
  setVisible(visible: boolean): void;
  dispose(): void;
}

export function createEconomyHud(openBag: () => void): EconomyHud {
  const root = document.createElement('div');
  root.id = 'bell-economy';
  root.className = 'bell-economy';
  const money = document.createElement('span');
  money.className = 'bell-economy__money';
  const hunger = document.createElement('div');
  hunger.className = 'bell-economy__food';
  hunger.title = 'Ситість';
  const value = document.createElement('span');
  const track = document.createElement('div');
  track.className = 'bell-economy__track';
  track.setAttribute('role', 'meter');
  track.setAttribute('aria-label', 'Ситість');
  const fill = document.createElement('div');
  fill.className = 'bell-economy__fill';
  track.append(fill);
  const bag = document.createElement('button');
  bag.type = 'button';
  bag.className = 'bell-economy__bag';
  bag.title = 'Сумка з їжею (I)';
  bag.setAttribute('aria-label', 'Сумка з їжею');
  bag.onclick = () => {
    bag.blur();
    openBag();
  };
  hunger.append(symbol('food'), track, value);
  const itemsInBag = document.createElement('span');
  bag.append(symbol('bag'), itemsInBag);
  root.append(hunger, money, bag);
  root.hidden = true;
  const note = document.createElement('div');
  note.className = 'bell-chip bell-economy__note';
  note.setAttribute('role', 'status');
  note.hidden = true;
  const remove = mountStatus(root);
  mountHud(note, 'top-left', { order: 4 });
  let timer = 0;
  let funds = -1,
    fullness = -1,
    count = -1;

  return {
    show(sum, share, items) {
      const percent = Math.ceil(share * 100);
      if (sum !== funds) {
        money.textContent = `${sum >= COMPACT_AT_UAH ? compact.format(sum) : sum} ₴`;
        money.title = `${sum} ₴`;
        money.setAttribute('aria-label', money.title);
        funds = sum;
      }
      if (percent !== fullness) {
        fill.style.transform = `scaleX(${percent / 100})`;
        value.textContent = String(percent);
        root.toggleAttribute('data-low', !track.hidden && share <= LOW_SHARE);
        track.setAttribute('aria-valuenow', String(percent));
        fullness = percent;
      }
      if (items !== count) {
        itemsInBag.textContent = items ? String(items) : '';
        bag.title = items ? `Сумка · ${items} (I)` : 'Сумка порожня (I)';
        bag.setAttribute('aria-label', items ? `Сумка з їжею, предметів ${items}` : 'Сумка з їжею');
        count = items;
      }
    },
    say(text) {
      note.textContent = text;
      note.hidden = false;
      clearTimeout(timer);
      timer = window.setTimeout(() => (note.hidden = true), NOTE_MS);
    },
    setHunger(on) {
      hunger.hidden = track.hidden = !on;
      if (!on) root.removeAttribute('data-low');
      else
        root.toggleAttribute(
          'data-low',
          Number(track.getAttribute('aria-valuenow')) <= LOW_SHARE * 100,
        );
    },
    setVisible(visible) {
      if (root.hidden === visible) root.hidden = !visible;
      if (!visible) note.hidden = true;
    },
    dispose() {
      clearTimeout(timer);
      remove();
      unmountHud(note);
    },
  };
}
