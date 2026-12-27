// A line shown for a moment: the station name of the car radio, one-off hints.
import { symbol } from './hud-symbol';
import { mountHud, unmountHud } from './hud-regions';

const VISIBLE_MS = 2600;

export interface StationToast {
  show(text: string, ms?: number): void;
  hide(): void;
  dispose(): void;
}

/** `id` must be unique in the page: every caller but the radio names its own. */
export function createStationToast(id = 'bell-station'): StationToast {
  const element = document.createElement('div');
  element.id = id;
  element.className = 'bell-toast';
  element.setAttribute('role', 'status');
  element.hidden = true;
  const radio = id === 'bell-station';
  const label = document.createElement('span');
  if (radio) element.append(symbol('signal'));
  element.append(label);
  mountHud(element, radio ? 'top-right' : 'center', { order: radio ? 1 : -1 });
  let timer: ReturnType<typeof setTimeout> | undefined;
  const hide = (): void => {
    clearTimeout(timer);
    element.hidden = true;
  };
  return {
    show(text, ms = VISIBLE_MS) {
      hide();
      label.textContent = text;
      element.hidden = false;
      timer = setTimeout(hide, ms);
    },
    hide,
    dispose() {
      hide();
      unmountHud(element);
    },
  };
}
