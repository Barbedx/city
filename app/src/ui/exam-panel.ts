// The windows of the driving exam: the invitation, a question at a stop and the marked sheet.
import './exam.css';
import { EXAMINER, FAULTS, PASS_MARK, verdict, type Mistake } from '../game/driving-exam';
import type { Question } from '../game/exam-questions';
import { pushEscapeLayer } from './escape';
import { mountHud, unmountHud } from './hud-regions';

export interface ExamPanel {
  readonly isOpen: boolean;
  menu(state: { running: boolean; best: number; obstacle: string | null }): void;
  /** `done` is called once; a closed window counts as a wrong answer. */
  ask(question: Question, done: (right: boolean) => void): void;
  result(mark: number, mistakes: readonly Mistake[], best: number): void;
  close(): void;
  dispose(): void;
}

export interface ExamPanelOptions {
  onStart(): void;
  onQuit(): void;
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
const button = (cls: string, text: string, click: () => void): HTMLButtonElement => {
  const node = el('button', cls, text);
  node.type = 'button';
  node.onclick = click;
  return node;
};

export function createExamPanel(options: ExamPanelOptions): ExamPanel {
  const panel = el('div', 'bell-exam-sheet');
  panel.id = 'bell-exam-sheet';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'Автошкола');
  panel.hidden = true;
  const title = el('span', '');
  const head = el('div', 'bell-exam-sheet__head');
  const body = el('div', 'bell-exam-sheet__body');
  let leaveEscape: (() => void) | null = null;
  /** What closing the window means now. */
  let leave: (() => void) | null = null;

  const close = (): void => {
    if (panel.hidden) return;
    panel.hidden = true;
    leaveEscape?.();
    leaveEscape = null;
    removeEventListener('keydown', onKeyDown);
    options.onClose();
    const then = leave;
    leave = null;
    then?.();
  };
  /** 1, 2, 3 press the buttons of the window. */
  const onKeyDown = (event: KeyboardEvent): void => {
    const n = /^(?:Digit|Numpad)([1-9])$/.exec(event.code);
    if (!n || event.repeat) return;
    body.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')[Number(n[1]) - 1]?.click();
  };
  const shut = button('bell-exam-sheet__close', '✕', close);
  shut.setAttribute('aria-label', 'Закрити');
  head.append(title, shut);
  panel.append(head, body);
  mountHud(panel, 'center');

  const show = (heading: string, ...content: HTMLElement[]): void => {
    title.textContent = heading;
    body.replaceChildren(...content);
    const opened = panel.hidden;
    panel.hidden = false;
    body.scrollTop = 0;
    if (!opened) return;
    leaveEscape = pushEscapeLayer(close);
    addEventListener('keydown', onKeyDown);
    options.onOpen();
  };
  const text = (words: string): HTMLElement => el('p', 'bell-exam-sheet__text', words);
  const go = (words: string, click: () => void): HTMLButtonElement =>
    button('bell-exam-sheet__go', words, () => {
      leave = null;
      close();
      click();
    });

  return {
    get isOpen() {
      return !panel.hidden;
    },
    menu({ running, best, obstacle }) {
      if (running)
        return show(
          'Іспит триває',
          go('Їхати далі', () => undefined),
          go('Почати спочатку', options.onStart),
          go('Завершити без оцінки', options.onQuit),
        );
      const begin = go('Почати іспит', options.onStart);
      begin.disabled = obstacle !== null;
      show(
        'Автошкола: іспит',
        text(
          `${EXAMINER} сідає поруч. Три проїзди на світлофор, коло і чотири запитання, хвилин на п’ять. Авто саме опиниться на старті.`,
        ),
        text(
          `Стоп-ліній на асфальті нема, тож на червоне стій перед переходом або перехрестям. Складено від ${PASS_MARK} балів.`,
        ),
        ...(best ? [text(`Твоя найкраща оцінка: ${best} з 12.`)] : []),
        ...(obstacle ? [text(obstacle)] : []),
        begin,
      );
    },
    ask({ ask, options: answers, why }, done) {
      let right = false;
      const order = answers.map((words, i) => ({ words, i, key: Math.random() }));
      order.sort((a, b) => a.key - b.key);
      const choices = order.map(({ words, i }, n) =>
        button('bell-exam-sheet__answer', `${n + 1}. ${words}`, () => {
          right = i === 0;
          choices.forEach((choice, k) => {
            choice.disabled = true;
            if (order[k]!.i === 0) choice.toggleAttribute('data-right', true);
          });
          choices[n]!.toggleAttribute('data-chosen', true);
          body.append(
            text(`${right ? '✓ Правильно.' : '✗ Ні.'} ${why}`),
            button('bell-exam-sheet__go', 'Їдемо далі', close),
          );
          body.scrollTop = body.scrollHeight;
        }),
      );
      show(`${EXAMINER} питає`, text(ask), ...choices);
      leave = () => done(right);
    },
    result(mark, mistakes, best) {
      const passed = mark >= PASS_MARK;
      const stamp = el('div', 'bell-exam-sheet__mark', `${mark}`);
      stamp.toggleAttribute('data-passed', passed);
      stamp.append(el('small', '', passed ? 'СКЛАДЕНО' : 'НЕ СКЛАДЕНО'));
      const list = el('ul', 'bell-exam-sheet__list');
      for (const kind of new Set(mistakes)) {
        const times = mistakes.filter(other => other === kind).length;
        const { title: name, why, cost } = FAULTS[kind];
        const item = el('li', '');
        const label = `${name}${times > 1 ? ` ×${times}` : ''}: −${cost * times}. `;
        item.append(el('b', '', label), why);
        list.append(item);
      }
      show(
        `Оцінка: ${mark} з 12`,
        stamp,
        text(`${EXAMINER}: «${verdict(mark)}»`),
        ...(mistakes.length ? [list] : []),
        text(`Найкраща оцінка: ${best} з 12.`),
        go('Перескласти', options.onStart),
        go('Їхати вільно', () => undefined),
      );
    },
    close() {
      // Closed by the game and not by the player: nothing has been answered.
      leave = null;
      close();
    },
    dispose() {
      leave = null;
      close();
      unmountHud(panel);
    },
  };
}
