// The windows of the five shots: the invitation with the rules and the record, and the result. They
// look like the windows of the driving exam.
import './exam.css';
import { ATTEMPTS, MOST_POINTS, verdict } from '../game/five-shots';
import { pushEscapeLayer } from './escape';
import { mountHud, unmountHud } from './hud-regions';

export interface KicksPanel {
  readonly isOpen: boolean;
  /** `best`: null before the first full round. */
  menu(best: number | null, obstacle: string | null): void;
  result(points: number, best: number, record: boolean): void;
  close(): void;
  dispose(): void;
}

export interface KicksPanelOptions {
  /** Whether the player aims with a finger. */
  touch(): boolean;
  onStart(): void;
  onOpen(): void;
  onClose(): void;
}

const el = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls: string,
  text = '',
): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  node.className = cls;
  node.textContent = text;
  return node;
};

export function createKicksPanel(options: KicksPanelOptions): KicksPanel {
  const panel = el('div', 'bell-exam-sheet');
  panel.id = 'bell-kicks-sheet';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'П’ять ударів по воротах');
  panel.hidden = true;
  const title = el('span', '');
  const body = el('div', 'bell-exam-sheet__body');
  const head = el('div', 'bell-exam-sheet__head');
  let leaveEscape: (() => void) | null = null;

  const close = (): void => {
    if (panel.hidden) return;
    panel.hidden = true;
    leaveEscape?.();
    leaveEscape = null;
    removeEventListener('keydown', onKeyDown);
    options.onClose();
  };
  const button = (cls: string, words: string, click: () => void): HTMLButtonElement => {
    const node = el('button', cls, words);
    node.type = 'button';
    node.onclick = click;
    return node;
  };
  /** 1 and 2 press the buttons of the window. */
  const onKeyDown = (event: KeyboardEvent): void => {
    const n = /^(?:Digit|Numpad)([12])$/.exec(event.code);
    if (!n || event.repeat) return;
    body.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')[Number(n[1]) - 1]?.click();
  };
  const shut = button('bell-exam-sheet__close', '✕', close);
  shut.setAttribute('aria-label', 'Закрити');
  head.append(title, shut);
  panel.append(head, body);
  mountHud(panel, 'center');

  const text = (words: string): HTMLElement => el('p', 'bell-exam-sheet__text', words);
  const go = (words: string, click: () => void): HTMLButtonElement =>
    button('bell-exam-sheet__go', words, () => {
      close();
      click();
    });
  const show = (heading: string, ...content: HTMLElement[]): void => {
    title.textContent = heading;
    body.replaceChildren(...content);
    body.scrollTop = 0;
    if (!panel.hidden) return;
    panel.hidden = false;
    leaveEscape = pushEscapeLayer(close);
    addEventListener('keydown', onKeyDown);
    options.onOpen();
  };

  return {
    get isOpen() {
      return !panel.hidden;
    },
    menu(best, obstacle) {
      const begin = go('Почати', options.onStart);
      begin.disabled = obstacle !== null;
      show(
        '⚽ П’ять ударів по воротах',
        text(
          options.touch()
            ? 'Веди пальцем по екрану, щоб прицілитись. Тримай «Удар» і відпусти, коли смужка зелена.'
            : 'Цілься мишкою або стрілками. Тримай пробіл чи кнопку мишки й відпусти, коли смужка зелена.',
        ),
        text(
          `М’ячів ${ATTEMPTS.length}, часу скільки хочеш. Гол: 1 очко. Гол у жовту мішень: ще 2.`,
        ),
        ...(best === null ? [] : [text(`Твій рекорд: ${best} з ${MOST_POINTS}.`)]),
        ...(obstacle ? [text(obstacle)] : []),
        begin,
      );
    },
    result(points, best, record) {
      show(
        `Результат: ${points} з ${MOST_POINTS}`,
        text(verdict(points)),
        text(record ? '🏆 Новий рекорд!' : `Твій рекорд: ${best} з ${MOST_POINTS}.`),
        go('Ще раз', options.onStart),
        go('Повернутися в місто', () => undefined),
      );
    },
    close,
    dispose() {
      close();
      unmountHud(panel);
    },
  };
}
