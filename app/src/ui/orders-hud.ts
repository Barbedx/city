// The orders of the driver for hire: a button while the car is empty, then the pay with the tip
// that melts, and what the client says. Not a `bell-chip`: it shows on phones too.
import './orders.css';
import { mountHud, unmountHud } from './hud-regions';

const LINE_MS = 6000;

export interface OrdersHud {
  /** The order on hand; null = none. `mood` 0…1. */
  show(trip: { icon: string; fare: number; tip: number; mood: number } | null): void;
  say(text: string): void;
  setVisible(visible: boolean): void;
  dispose(): void;
}

export function createOrdersHud(icon: string, open: () => void): OrdersHud {
  const root = document.createElement('div');
  root.id = 'bell-orders';
  root.className = 'bell-orders';
  root.hidden = true;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'bell-orders__button';
  button.title = 'Замовлення (J)';
  button.setAttribute('aria-label', 'Замовлення');
  button.onclick = () => {
    button.blur();
    open();
  };
  const sign = document.createElement('span');
  const pay = document.createElement('span');
  pay.className = 'bell-orders__pay';
  const track = document.createElement('div');
  track.className = 'bell-orders__track';
  track.setAttribute('role', 'meter');
  track.setAttribute('aria-label', 'Чайові');
  const fill = document.createElement('div');
  fill.className = 'bell-orders__fill';
  track.append(fill);
  button.append(sign, pay, track);
  const line = document.createElement('div');
  line.className = 'bell-orders__line';
  line.setAttribute('role', 'status');
  line.hidden = true;
  root.append(button, line);
  mountHud(root, 'top-left', { order: 6 });
  let timer = 0;
  let shown = '';

  return {
    show(trip) {
      const next = trip ? `${trip.icon} ${trip.fare} ${trip.tip} ${trip.mood.toFixed(2)}` : '';
      if (next === shown && sign.textContent) return;
      shown = next;
      sign.textContent = trip?.icon ?? icon;
      pay.hidden = track.hidden = !trip;
      root.toggleAttribute('data-trip', trip !== null);
      if (!trip) return;
      pay.textContent = `${trip.fare} ₴ + ${trip.tip} ₴`;
      const percent = Math.round(trip.mood * 100);
      fill.style.width = `${percent}%`;
      track.setAttribute('aria-valuenow', String(percent));
    },
    say(text) {
      line.textContent = text;
      line.hidden = false;
      clearTimeout(timer);
      timer = window.setTimeout(() => (line.hidden = true), LINE_MS);
    },
    setVisible(visible) {
      if (root.hidden === visible) root.hidden = !visible;
    },
    dispose() {
      clearTimeout(timer);
      unmountHud(root);
    },
  };
}
