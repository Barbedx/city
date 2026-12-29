// The driving exam on the screen: the button that opens it, then the lights behind and the mark
// so far, and what the examiner says.
import './exam.css';
import { mountHud, unmountHud } from './hud-regions';

/** A line stays for a moment and longer the more there is to read, ms. */
const LINE_MS = 3500;
const LETTER_MS = 55;

export interface ExamHud {
  /** The exam under way; null = none. */
  show(exam: { lights: number; of: number; mark: number } | null): void;
  say(text: string, mistake?: boolean): void;
  setVisible(visible: boolean): void;
  dispose(): void;
}

export function createExamHud(open: () => void): ExamHud {
  const root = document.createElement('div');
  root.id = 'bell-exam';
  root.className = 'bell-exam';
  root.hidden = true;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'bell-exam__button';
  button.title = 'Автошкола (L)';
  button.setAttribute('aria-label', 'Автошкола');
  const sign = document.createElement('span');
  sign.textContent = '🚦';
  const words = document.createElement('b');
  words.textContent = ' Іспит';
  button.append(sign, words);
  button.onclick = () => {
    button.blur();
    open();
  };
  const line = document.createElement('div');
  line.className = 'bell-exam__line';
  line.setAttribute('role', 'status');
  line.hidden = true;
  root.append(button, line);
  mountHud(root, 'top-left', { order: 7 });
  let hideAt = 0;
  let waiting: [text: string, mistake: boolean][] = [];

  const put = (text: string, mistake: boolean): void => {
    line.textContent = text;
    line.toggleAttribute('data-mistake', mistake);
    line.hidden = false;
    clearTimeout(hideAt);
    hideAt = window.setTimeout(
      () => {
        const next = waiting.shift();
        if (next) put(...next);
        else line.hidden = true;
      },
      LINE_MS + text.length * LETTER_MS,
    );
  };

  return {
    show(exam) {
      const text = exam ? ` ${exam.lights}/${exam.of} · оцінка ${exam.mark}` : ' Іспит';
      if (words.textContent !== text) words.textContent = text;
      root.toggleAttribute('data-exam', exam !== null);
      if (!exam) waiting = [];
    },
    say(text, mistake = false) {
      // The way must be heard at once; a joke about a mistake is not cut off by it.
      if (!mistake && !line.hidden && line.hasAttribute('data-mistake')) waiting = [[text, false]];
      else put(text, mistake);
    },
    setVisible(visible) {
      if (root.hidden === visible) root.hidden = !visible;
    },
    dispose() {
      clearTimeout(hideAt);
      unmountHud(root);
    },
  };
}
