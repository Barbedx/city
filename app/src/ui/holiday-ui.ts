// The calendar on screen: the greeting, the quest line of the HUD, the window of a thing
// (holiday-dialog.ts) and the card in the menu.
import { targets, complete, type Progress } from '../calendar/quest';
import { readingMs } from '../calendar/reading';
import type { Day, Step } from '../calendar/types';
import type { Album } from '../nature/tree-album';
import { albumCard } from './tree-album';
import { artPicture } from './holiday-art';
import { createHolidayDialog, type DialogHooks } from './holiday-dialog';
import { button, make } from './holiday-dom';
import './holiday.css';
import { symbol } from './hud-symbol';
import { mountHud, unmountHud } from './hud-regions';
import { readingGate, type Gate } from './reading-gate';

const GREETING_MS = 25_000;
const FLASH_MS = 350;

export interface Card {
  element: HTMLElement;
  sync(): void;
}

export interface CardFacts {
  album?: Album;
  progress(): Progress;
  /** The money of the day, the way included, ₴. */
  reward(): number;
  /** Where a target stands, «Залужани · 2,3 км»; empty when unknown. */
  where(index: number): string;
}

/** The day's card: what is celebrated, the quest and how far it is. */
export function createCard(currentDay: () => Day | null, facts: CardFacts): Card {
  const element = make('div', 'bell-holiday__card');
  const sync = (): void => {
    const day = currentDay();
    if (!day) {
      element.replaceChildren(make('p', '', 'На сьогодні немає завдання.'));
      if (facts.album) element.append(albumCard(facts.album));
      return;
    }
    const state = facts.progress();
    const list = make('ul', 'bell-holiday__list');
    targets(day).forEach((step, i) => {
      const done = state.done.includes(i);
      const where = done ? '' : facts.where(i);
      const text = `${done ? '✓' : '○'} ${step.name}${where ? ` — ${where}` : ''}`;
      list.append(make('li', done ? 'is-done' : '', text));
    });
    const reward = complete(day, state)
      ? `Виконано! Отримано ${facts.reward()} ₴.`
      : `Нагорода: ${facts.reward()} ₴ (що далі йти, то більше). Місця позначені на карті (M).`;
    element.replaceChildren(
      make('h3', 'bell-holiday__name', day.name),
      artPicture(`theme-${day.day}`),
      make('p', '', day.about),
      make('p', 'bell-holiday__task', day.task),
      list,
      make('p', 'bell-holiday__reward', reward),
    );
    if (facts.album) element.append(albumCard(facts.album));
  };
  return { element, sync };
}

export interface QuestLine {
  progress: string;
  direction?: string;
  area?: string;
}

export interface HolidayUi {
  greet(): void;
  /** The quest line; null hides it. */
  dismiss(): void;
  track(line: QuestLine | null): void;
  say(text: string): void;
  /** The window of a thing; `solved` follows the reading and the answers. */
  show(step: Step, solved: () => void, study?: HTMLElement): void;
  readonly isOpen: boolean;
  close(): void;
  flash(): void;
  dispose(): void;
}

export function createHolidayUi(
  day: Day | null,
  hooks: DialogHooks & { openCard(): void },
): HolidayUi {
  const chip = button('', hooks.openCard, 'bell-holiday__track');
  chip.id = 'bell-holiday';
  const progress = make('strong', '');
  const direction = make('span', '');
  chip.append(symbol('calendar'), make('b', '', 'Завдання дня'), progress, direction);
  chip.hidden = true;
  const note = make('div', 'bell-holiday__note');
  note.setAttribute('role', 'status');
  note.hidden = true;
  const greeting = make('div', 'bell-holiday bell-holiday__greeting');
  greeting.id = 'bell-holiday-greeting';
  greeting.hidden = true;
  const dialog = createHolidayDialog(hooks);
  mountHud(chip, 'top-left', { order: 5 });
  mountHud(note, 'top-center', { order: 5 });
  mountHud(greeting, 'top-center', { order: 4 });
  mountHud(dialog.element, 'center');
  let noteTimer = 0;
  let greetingTimer = 0;
  let greetingGate: Gate | null = null;
  let flash: HTMLElement | null = null;

  const hideGreeting = (): void => {
    greetingGate?.stop();
    greeting.hidden = true;
  };

  return {
    greet() {
      if (!day) return;
      const row = make('div', 'bell-holiday__row');
      const buttons = [
        button('Завдання', () => {
          hideGreeting();
          hooks.openCard();
        }),
        button('Гаразд', hideGreeting),
      ];
      row.append(...buttons);
      greetingGate = readingGate(readingMs(day.about, day.task), buttons, hooks.paused, () => {
        greetingTimer = window.setTimeout(hideGreeting, GREETING_MS);
      });
      greeting.replaceChildren(
        make('h3', 'bell-holiday__name', `Сьогодні: ${day.name}`),
        artPicture(`theme-${day.day}`),
        make('p', '', day.about),
        make('p', 'bell-holiday__task', day.task),
        greetingGate.bar,
        row,
      );
      greeting.hidden = false;
    },
    dismiss() {
      hideGreeting();
      clearTimeout(greetingTimer);
      clearTimeout(noteTimer);
      chip.hidden = true;
      note.hidden = true;
      dialog.close();
    },
    track(line) {
      if (chip.hidden === !!line) chip.hidden = !line;
      if (!line || !day) return;
      const label = [day.name, line.progress, line.direction, line.area]
        .filter(Boolean)
        .join(' · ');
      if (chip.title === label) return;
      chip.title = label;
      chip.setAttribute('aria-label', 'Завдання дня · ' + label);
      progress.textContent = line.progress;
      direction.textContent = line.direction ?? '';
    },
    say(text) {
      note.textContent = text;
      note.hidden = false;
      clearTimeout(noteTimer);
      noteTimer = window.setTimeout(() => (note.hidden = true), 6000);
    },
    show(step, solved, study) {
      hideGreeting();
      dialog.show(step, solved, study);
    },
    get isOpen() {
      return dialog.isOpen;
    },
    close: dialog.close,
    flash() {
      flash?.remove();
      flash = make('div', 'bell-holiday__flash');
      document.body.append(flash);
      window.setTimeout(() => flash?.remove(), FLASH_MS);
    },
    dispose() {
      dialog.close();
      hideGreeting();
      clearTimeout(noteTimer);
      clearTimeout(greetingTimer);
      flash?.remove();
      for (const node of [chip, note, greeting, dialog.element]) unmountHud(node);
    },
  };
}
