import { TICKET_UAH, type BoxOffice } from '../site/cinema/show';
import { pushEscapeLayer } from './escape';
import { mountHud, unmountHud } from './hud-regions';
import './box-office.css';

export function createProgrammePanel(office: BoxOffice, owns: (on: boolean) => void) {
  const panel = document.createElement('dialog');
  panel.className = 'bell-bill';
  panel.setAttribute('aria-label', 'Розклад кінотеатру');
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text: string) => {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
  };
  const closeButton = el('button', 'Закрити');
  const header = el('header', 'КНЄЖА  /  КІНОАФІША');
  header.append(closeButton);
  const message = el('p', '');
  message.setAttribute('role', 'status');
  const list = el('section', '');
  panel.append(header, message, list);
  mountHud(panel, 'center');
  const date = new Intl.DateTimeFormat('uk-UA', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Kyiv',
  });
  const time = new Intl.DateTimeFormat('uk-UA', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Kyiv',
  });
  let detach: (() => void) | undefined;
  let timer: number | undefined;
  const close = () => {
    if (!panel.open) return;
    clearInterval(timer);
    detach?.();
    panel.close();
    owns(false);
  };
  closeButton.onclick = close;
  panel.oncancel = e => {
    e.preventDefault();
    close();
  };
  function refresh(note = 'Час київський · Вхід за квитком від початку сеансу') {
    message.textContent = note;
    const shows = office.shows();
    const remaining = el('span', '');
    list.replaceChildren(
      ...shows.map((s, i) => {
        const card = el('article', '');
        const from = date.format(Date.parse(s.from));
        const to = date.format(Date.parse(s.to));
        const when = `${from} – ${from.slice(0, 5) === to.slice(0, 5) ? time.format(Date.parse(s.to)) : to}`;
        const label = el('div', '');
        label.append(
          el('small', (i === 0 ? 'ЗАРАЗ  ·  ' : '') + when),
          el('strong', s.title),
          el('span', s.note),
        );
        if (!i) label.append(remaining);
        const owned = office.has(s);
        const button = el('button', owned ? '✓ Квиток' : `Купити · ${TICKET_UAH} ₴`);
        button.disabled = owned;
        button.onclick = () => {
          const result = office.buy(s);
          refresh(
            result === 'money'
              ? 'Недостатньо грошей'
              : result === 'expired'
                ? 'Сеанс завершено'
                : `Квиток на «${s.title}» · ${when}`,
          );
        };
        card.append(label, button);
        return card;
      }),
    );
    clearInterval(timer);
    const tick = () => {
      const seconds = Math.max(0, Math.ceil((Date.parse(shows[0]!.to) - Date.now()) / 1000));
      remaining.textContent = `До кінця: ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
    };
    tick();
    timer = window.setInterval(() => {
      if (office.shows() !== shows) refresh();
      else tick();
    }, 1000);
  }
  return {
    open() {
      if (panel.open) return;
      document.exitPointerLock?.();
      owns(true);
      refresh();
      panel.showModal();
      detach = pushEscapeLayer(close, true);
    },
    close,
    dispose() {
      close();
      unmountHud(panel);
      panel.remove();
    },
  };
}
