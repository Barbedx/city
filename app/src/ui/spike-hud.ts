import './spike-hud.css';
import { mountHud, unmountHud } from './hud-regions';
import { SERVICE_S } from '../police/spike-strip';

export function createSpikeHud() {
  const panel = document.createElement('div');
  panel.className = 'bell-road-alert';
  panel.hidden = true;
  const title = document.createElement('strong');
  title.setAttribute('role', 'status');
  const detail = document.createElement('span');
  panel.append(title, detail);
  mountHud(panel, 'top-center');
  let last = '';
  function text(kind: string, name: string, note: string, amount: number) {
    const value = kind + name + note;
    if (last !== value) {
      last = value;
      panel.hidden = false;
      panel.dataset.kind = kind;
      title.textContent = name;
      detail.textContent = note;
    }
    const percent = Math.round(100 * Math.max(0, Math.min(1, amount))) + '%';
    if (panel.style.getPropertyValue('--progress') !== percent)
      panel.style.setProperty('--progress', percent);
  }
  return {
    warn(metres: number, lead: number) {
      text('warn', 'Шипи попереду', Math.max(1, Math.round(metres)) + ' м', 1 - metres / lead);
    },
    flat(count: number, stopped: number) {
      if (stopped > 0.25)
        text('fix', 'Ремонт шин', Math.ceil(SERVICE_S - stopped) + ' с', stopped / SERVICE_S);
      else text('flat', 'Прокол · ' + count + '/4', 'Зупинись на ' + SERVICE_S + ' с', count / 4);
    },
    done() {
      text('done', 'Шини відновлено', 'Можна їхати', 1);
    },
    hide() {
      panel.hidden = true;
      last = '';
    },
    dispose() {
      unmountHud(panel);
    },
  };
}
