import { pushEscapeLayer } from './escape';
import { mountHud, unmountHud } from './hud-regions';
import { symbol } from './hud-symbol';
import './context-hud.css';

const PLACES = {
  cathedral: [
    'Покровський собор',
    'У центральній наві можна роздивитися іконостас, розписи та купол.',
  ],
  cinema: [
    'Кінотеатр «Кнєжа»',
    'У фойє є каса й буфет. Придбайте квиток на сеанс і займіть вільне місце в залі.',
  ],
  lyceum: [
    'Ліцей № 3',
    'У центрі будівлі — атріум зі скляним дахом. Сходами можна піднятися до навчальних кабінетів.',
  ],
  school: [
    'Школа у Високому',
    'У кабінеті № 4 можна пройти тест з англійської мови й отримати винагороду.',
  ],
  station: ['Відділок поліції', 'Тут працює чергова частина й розташовані камери для затриманих.'],
  intake: [
    'Кабінет перевірки',
    'Тут оформлюють документи й повідомляють про рішення за результатами перевірки.',
  ],
} as const;
export type Interior = keyof typeof PLACES;

export function createPlaceInfo() {
  const root = document.createElement('div');
  root.className = 'bell-place-info';
  root.hidden = true;
  const button = document.createElement('button');
  button.type = 'button';
  button.append(symbol('info'));
  const panel = document.createElement('div');
  panel.id = 'bell-place-details';
  panel.hidden = true;
  const title = document.createElement('strong'),
    note = document.createElement('span');
  panel.append(title, note);
  button.setAttribute('aria-controls', panel.id);
  button.setAttribute('aria-expanded', 'false');
  root.append(button, panel);
  mountHud(root, 'top-left', { order: -1 });
  let current: Interior | null = null,
    pinned = false,
    removeEscape: (() => void) | undefined;
  function close() {
    pinned = false;
    panel.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    removeEscape?.();
    removeEscape = undefined;
    document.removeEventListener('pointerdown', outside, true);
  }
  function outside(e: PointerEvent) {
    if (!root.contains(e.target as Node)) close();
  }
  function show() {
    if (!current || !panel.hidden) return;
    panel.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    removeEscape = pushEscapeLayer(close);
    document.addEventListener('pointerdown', outside, true);
  }
  button.onclick = () => {
    if (pinned) close();
    else {
      show();
      pinned = true;
    }
  };
  button.onpointerenter = e => {
    if (e.pointerType === 'mouse') show();
  };
  root.onpointerleave = () => {
    if (!pinned) close();
  };
  button.onblur = close;
  return {
    update(place: Interior | null) {
      if (current === place) return;
      close();
      current = place;
      root.hidden = !place;
      if (!place) return;
      const [name, description] = PLACES[place];
      button.setAttribute('aria-label', `Про місце: ${name}`);
      title.textContent = name;
      note.textContent = description;
    },
    dispose() {
      close();
      unmountHud(root);
    },
  };
}
