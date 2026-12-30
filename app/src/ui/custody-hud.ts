// The words of a detention: what happens, the time left in the cell, the things to do there, and
// the short dark between two places.
import './custody-hud.css';
import type { Choice, Phase } from '../police/detention';
import { mountHud, unmountHud } from './hud-regions';

/** A thing to answer with one of the large buttons. */
export interface Asked {
  icon: string;
  title: string;
  note: string;
  options: readonly { icon: string; name: string; colour?: string }[];
  /** The button that is shown as the right one. */
  hint: number | null;
  /** The key of the only button instead of 1. */
  key?: string;
}

/** How far the work in the yard is. */
export interface Progress {
  icon: string;
  all: number;
  done: number;
  note: string;
}

export interface CustodyHud {
  /** The line of what happens now; null hides it. */
  caption(text: string | null, phase?: Phase): void;
  /** Seconds left behind bars; null outside the cell. */
  countdown(leftS: number | null): void;
  /** The ways to close the case and what each costs. */
  choice(
    offer: { cellS: number; litter: number; stones: number; fine: number; money: number } | null,
  ): void;
  /** Null outside the yard. */
  work(state: Progress | null): void;
  ask(asked: Asked | null): void;
  /** Shows the button of the dinner. */
  dinner(waits: boolean): void;
  /** Dark at once, lifts by itself. */
  blink(): void;
  dispose(): void;
}

export interface CustodyActions {
  skip(): void;
  sit(): void;
  lie(): void;
  emotes(): void;
  eat(): void;
  choose(what: Choice): void;
  answer(index: number): void;
}

const clock = (whole: number): string =>
  `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;

/** The player walks about by themselves. */
const FREE: readonly Phase[] = ['cell', 'open', 'work', 'closed'];

export function createCustodyHud(actions: CustodyActions): CustodyHud {
  const make = (tag: string, id: string): HTMLElement => {
    const element = document.createElement(tag);
    element.id = id;
    element.hidden = true;
    return element;
  };
  const caption = make('div', 'bell-custody');
  caption.setAttribute('role', 'status');
  const label = document.createElement('span');
  const line = document.createElement('strong');
  const action = (key: string, name: string, act: () => void) => {
    const button = document.createElement('button');
    button.type = 'button';
    const hint = document.createElement('kbd');
    hint.textContent = key;
    button.setAttribute('aria-keyshortcuts', key);
    button.append(hint, name);
    button.addEventListener('click', () => {
      button.blur();
      act();
    });
    return button;
  };
  const skip = action('K', 'Пропустити поїздку', actions.skip);
  skip.id = 'bell-ride-skip';
  skip.hidden = true;
  caption.append(label, line, skip);
  const cell = make('div', 'bell-cell');
  const time = document.createElement('div');
  time.className = 'bell-cell__time';
  const row = document.createElement('div');
  row.className = 'bell-cell__actions';
  const eat = action('F', 'Поїсти', actions.eat);
  row.append(
    action('Z', 'Сісти', actions.sit),
    action('X', 'Лягти', actions.lie),
    action('E', 'Рухи', actions.emotes),
    eat,
  );
  eat.hidden = true;
  cell.append(time, row);
  const choice = make('div', 'bell-choice');
  const offer = (key: string, icon: string, name: string, what: Choice) => {
    const button = action(key, name, () => actions.choose(what));
    const picture = document.createElement('span');
    picture.className = 'bell-choice__icon';
    picture.textContent = icon;
    picture.setAttribute('aria-hidden', 'true');
    const note = document.createElement('small');
    button.prepend(picture);
    button.append(note);
    choice.append(button);
    return { button, note };
  };
  const byCell = offer('1', '🛏️', 'Камера', 'cell');
  const byWork = offer('2', '🧹', 'Посортувати сміття', 'work');
  const byStones = offer('3', '⛏️', 'Довбати каміння', 'stones');
  const byFine = offer('4', '💰', 'Штраф', 'fine');
  const yard = make('div', 'bell-yard');
  const bar = document.createElement('progress');
  const tool = document.createElement('span');
  const tally = document.createElement('span');
  yard.append(tool, bar, tally);
  const ask = make('div', 'bell-ask');
  ask.setAttribute('role', 'group');
  const askTitle = document.createElement('strong');
  const askNote = document.createElement('p');
  askNote.setAttribute('role', 'status');
  const askRow = document.createElement('div');
  askRow.className = 'bell-ask__row';
  ask.append(askTitle, askNote, askRow);
  let options: Asked['options'] | null = null;
  const dark = document.createElement('div');
  dark.id = 'bell-custody-dark';
  document.body.append(dark);
  mountHud(caption, 'top-center');
  mountHud(cell, 'bottom');
  mountHud(choice, 'bottom');
  mountHud(ask, 'bottom');
  mountHud(yard, 'top-center', { order: 1 });

  return {
    caption(text, phase) {
      if (caption.hidden !== (text === null)) caption.hidden = text === null;
      if (text !== null && line.textContent !== text) line.textContent = text;
      if (caption.dataset.phase === (phase ?? '')) return;
      caption.dataset.phase = phase ?? '';
      caption.classList.toggle('bell-stage', !!phase && !FREE.includes(phase));
      label.textContent =
        phase === 'drive' || phase === 'unload'
          ? 'Дорога'
          : phase === 'desk' || phase === 'process' || phase === 'choice' || phase === 'lead'
            ? 'Відділок'
            : phase === 'cell' || phase === 'open'
              ? 'Камера'
              : phase === 'work' || phase === 'closed'
                ? 'Двір'
                : 'Поліція';
      skip.hidden = phase !== 'drive';
    },
    countdown(leftS) {
      if (cell.hidden !== (leftS === null)) cell.hidden = leftS === null;
      if (leftS === null) return;
      const whole = Math.ceil(leftS);
      const text = whole > 0 ? `Залишилось ${clock(whole)}` : 'Двері відчинено';
      if (time.textContent !== text) time.textContent = text;
    },
    choice(what) {
      if (choice.hidden !== (what === null)) choice.hidden = what === null;
      if (what === null) return;
      const { cellS, litter, stones, fine, money } = what;
      const poor = money < fine;
      byCell.note.textContent = `${cellS} с`;
      byWork.note.textContent = `речей: ${litter}`;
      byStones.note.textContent = `каменів: ${stones}`;
      byFine.button.disabled = poor;
      byFine.note.textContent = poor ? `Треба ${fine} ₴, а в тебе ${money} ₴` : `${fine} ₴`;
    },
    work(state) {
      if (yard.hidden !== (state === null)) yard.hidden = state === null;
      if (state === null) return;
      const { icon, all, done, note } = state;
      const text = `${done}/${all} ${note}`;
      if (tally.textContent === text) return;
      tally.textContent = text;
      tool.textContent = icon;
      bar.max = all;
      bar.value = done;
    },
    ask(asked) {
      if (ask.hidden !== (asked === null)) ask.hidden = asked === null;
      if (asked === null) return;
      const title = `${asked.icon} ${asked.title}`;
      if (askTitle.textContent !== title) askTitle.textContent = title;
      if (askNote.textContent !== asked.note) askNote.textContent = asked.note;
      if (options !== asked.options) {
        options = asked.options;
        askRow.replaceChildren(
          ...options.map(({ icon, name, colour }, i) => {
            const button = action(asked.key ?? String(i + 1), name, () => actions.answer(i));
            const picture = document.createElement('span');
            picture.textContent = icon;
            picture.setAttribute('aria-hidden', 'true');
            button.prepend(picture);
            if (colour) button.style.setProperty('--bin', colour);
            return button;
          }),
        );
      }
      [...askRow.children].forEach((button, i) =>
        button.classList.toggle('bell-ask__hint', i === asked.hint),
      );
    },
    dinner(waits) {
      if (eat.hidden === waits) eat.hidden = !waits;
    },
    blink() {
      dark.classList.remove('bell-blink');
      void dark.offsetWidth;
      dark.classList.add('bell-blink');
    },
    dispose() {
      unmountHud(caption);
      unmountHud(cell);
      unmountHud(choice);
      unmountHud(yard);
      unmountHud(ask);
      dark.remove();
    },
  };
}
