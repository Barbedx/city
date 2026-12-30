import { afterEach, beforeEach, expect, mock, spyOn, test } from 'bun:test';
import type { Session } from '../../src/app/session';
import { START } from '../../src/game/driving-exam';
import { setCarRenderer } from '../../src/traffic/car-renderer';

mock.module('../../src/ui/exam.css', () => ({}));
const { createDrivingExam } = await import('../../src/app/driving-exam');

/** As much of the page as the button and the windows of the exam touch. */
class PageElement extends EventTarget {
  hidden = false;
  disabled = false;
  id = '';
  className = '';
  text = '';
  scrollTop = 0;
  scrollHeight = 0;
  style = {};
  isContentEditable = false;
  children: PageElement[] = [];
  parentElement: PageElement | null = null;
  onclick: (() => void) | null = null;
  readonly attributes = new Set<string>();
  constructor(readonly tagName = 'DIV') {
    super();
  }
  get textContent(): string {
    return this.text + this.children.map(child => child.textContent).join(' ');
  }
  set textContent(text: string) {
    this.text = text;
    this.children = [];
  }
  append(...nodes: (PageElement | string)[]): void {
    for (const node of nodes) {
      const child = typeof node === 'string' ? new PageElement('#text') : node;
      if (typeof node === 'string') child.text = node;
      child.parentElement = this;
      this.children.push(child);
    }
  }
  replaceChildren(...nodes: PageElement[]): void {
    this.children = [];
    this.append(...nodes);
  }
  remove(): void {
    const { parentElement } = this;
    if (parentElement)
      parentElement.children = parentElement.children.filter(child => child !== this);
  }
  setAttribute(name: string): void {
    this.attributes.add(name);
  }
  hasAttribute(name: string): boolean {
    return this.attributes.has(name);
  }
  toggleAttribute(name: string, on: boolean): void {
    if (on) this.attributes.add(name);
    else this.attributes.delete(name);
  }
  blur(): void {}
  click(): void {
    if (!this.disabled) this.onclick?.();
  }
  find(match: (element: PageElement) => boolean): PageElement | undefined {
    if (match(this)) return this;
    for (const child of this.children) {
      const found = child.find(match);
      if (found) return found;
    }
    return undefined;
  }
}

const NAMES = [
  'document',
  'window',
  'HTMLElement',
  'addEventListener',
  'removeEventListener',
] as const;
const globals = globalThis as unknown as Record<string, unknown>;
let real: [string, PropertyDescriptor | undefined][] = [];
let made: PageElement[] = [];
let keys = new EventTarget();
let leave: (() => void)[] = [];

beforeEach(() => {
  real = NAMES.map(name => [name, Object.getOwnPropertyDescriptor(globalThis, name)]);
  made = [];
  keys = new EventTarget();
  const createElement = (tag: string) => {
    const element = new PageElement(tag.toUpperCase());
    made.push(element);
    return element;
  };
  const page: Record<(typeof NAMES)[number], unknown> = {
    document: { createElement, body: new PageElement('BODY') },
    window: globalThis,
    HTMLElement: PageElement,
    addEventListener: keys.addEventListener.bind(keys),
    removeEventListener: keys.removeEventListener.bind(keys),
  };
  for (const name of NAMES)
    Object.defineProperty(globalThis, name, {
      configurable: true,
      writable: true,
      value: page[name],
    });
});
afterEach(() => {
  leave.forEach(run => run());
  leave = [];
  for (const [name, own] of real)
    if (own) Object.defineProperty(globalThis, name, own);
    else delete globals[name];
});

/** A town with one driven car far from the start. */
function town() {
  const pose = { x: 0, y: 0, z: 0, yaw: 0, speed: 0 };
  const mesh = { position: pose, rotation: {} };
  const body: { rider?: string } = {};
  const scene = {};
  setCarRenderer(scene as never, { bodyOf: () => body } as never);
  const place = mock(
    (x: number, z: number, yaw: number) => void Object.assign(pose, { x, z, yaw }),
  );
  let owner: string | null = null;
  let stars = 0;
  let blow: string | null = null;
  const session = {
    scene,
    walk: true,
    driveActive: true,
    heliActive: false,
    editor: null,
    site: null,
    drive: { pose: () => pose, place, motion: () => ({}) },
    drivenCar: { mesh, kind: 'sedan' },
    fleet: null,
    walker: { get: () => at },
    collision: {},
    surface: { roads: [] },
    scenarios: { drivingSchool: true },
    law: { stars: () => stars, detained: () => false },
    impacts: { kind: () => blow },
    orders: { target: () => null as object | null },
    keyboardOwned: () => owner !== null,
    setKeyboardOwner: (name: string, on: boolean) => void (owner = on ? name : null),
    refreshStreaming: () => undefined,
    onDispose: (run: () => void) => void leave.push(run),
  };
  const at = { x: START.x, z: START.z };
  const exam = createDrivingExam(session as unknown as Session, null);
  const root = made.find(({ id }) => id === 'bell-exam')!;
  const sheet = made.find(({ id }) => id === 'bell-exam-sheet')!;
  const line = made.find(({ className }) => className === 'bell-exam__line')!;
  const button = (words: string) =>
    sheet.find(({ tagName, textContent }) => tagName === 'BUTTON' && textContent.includes(words));
  return {
    session,
    exam,
    place,
    pose,
    body,
    at,
    root,
    sheet,
    button,
    said: () => (line.hidden ? '' : line.textContent),
    owner: () => owner,
    wanted: (n: number) => void (stars = n),
    hit: (kind: string | null) => void (blow = kind),
    press: (code: string, more: object = {}) =>
      void keys.dispatchEvent(Object.assign(new Event('keydown'), { code, ...more })),
    async start() {
      this.press('KeyL');
      button('Почати іспит')!.click();
      await Bun.sleep(0);
    },
    /** Answers the open question, so that the car may go. */
    answer() {
      button('1. ')!.click();
      button('Їдемо далі')!.click();
    },
  };
}

test('L opens the invitation and closes it, and the start puts the car at the first question', async () => {
  const game = town();
  game.press('KeyL');
  expect(game.sheet.hidden).toBe(false);
  expect(game.owner()).toBe('exam');
  game.press('KeyL');
  expect(game.sheet.hidden).toBe(true);
  expect(game.owner()).toBeNull();
  expect(game.exam.active()).toBe(false);

  await game.start();
  expect(game.pose).toMatchObject({ x: START.x, z: START.z, yaw: START.yaw });
  expect(game.exam.active()).toBe(true);
  expect(game.body.rider).toBeDefined();
  expect(game.sheet.textContent).toContain('питає');
  game.answer();
  expect(game.sheet.hidden).toBe(true);
  expect(game.exam.target()).not.toBeNull();
  game.exam.update(1 / 60);
  expect(game.exam.active()).toBe(true);
});

test('L stays quiet with modifiers, in a text field, on foot, for another window and switched off', () => {
  const game = town();
  const quiet = (code = 'KeyL', more = {}) => {
    game.press(code, more);
    expect(game.sheet.hidden).toBe(true);
  };
  quiet('KeyL', { ctrlKey: true });
  quiet('KeyL', { repeat: true });
  game.session.setKeyboardOwner('map', true);
  quiet();
  game.session.setKeyboardOwner('map', false);
  game.session.driveActive = false;
  quiet();
  game.session.driveActive = true;
  game.session.scenarios.drivingSchool = false;
  quiet();
  game.session.scenarios.drivingSchool = true;
  const typed = Object.assign(new Event('keydown'), { code: 'KeyL' });
  Object.defineProperty(typed, 'target', { value: new PageElement('INPUT') });
  keys.dispatchEvent(typed);
  expect(game.sheet.hidden).toBe(true);
});

test('stars and an order keep the exam from starting and the window says why', () => {
  const game = town();
  game.wanted(1);
  game.press('KeyL');
  expect(game.button('Почати іспит')!.disabled).toBe(true);
  expect(game.sheet.textContent).toContain('патрулем');
  game.press('KeyL');
  game.wanted(0);
  game.session.orders.target = () => ({});
  game.press('KeyL');
  expect(game.button('Почати іспит')!.disabled).toBe(true);
  expect(game.sheet.textContent).toContain('замовлення');
});

for (const name of ['throws', 'misses'])
  test(`a jump to the start that ${name} is told to the player, and the next try works`, async () => {
    const log = spyOn(console, 'error').mockImplementation(() => undefined);
    const game = town();
    game.place.mockImplementationOnce(() => {
      if (name === 'throws') throw new Error('no ground');
    });
    await game.start();
    expect(game.exam.active()).toBe(false);
    expect(game.said()).toContain('не доїхало до старту');
    expect(game.sheet.hidden).toBe(true);
    expect(game.owner()).toBeNull();
    expect(game.body.rider).toBeUndefined();
    expect(log).toHaveBeenCalledTimes(name === 'throws' ? 1 : 0);
    log.mockRestore();
    await game.start();
    expect(game.exam.active()).toBe(true);
  });

test('switched off on a question or on the way to the start, the exam lets the player go', async () => {
  const game = town();
  await game.start();
  game.exam.cancel();
  expect(game.exam.active()).toBe(false);
  expect(game.sheet.hidden).toBe(true);
  expect(game.owner()).toBeNull();
  expect(game.body.rider).toBeUndefined();
  expect(game.exam.target()).toBeNull();
  expect(game.said()).toContain('вимкнено');

  game.press('KeyL');
  game.button('Почати іспит')!.click();
  game.exam.cancel();
  await Bun.sleep(0);
  expect(game.exam.active()).toBe(false);
  await game.start();
  expect(game.exam.active()).toBe(true);
});

type Town = ReturnType<typeof town>;
for (const [name, words, break_] of [
  ['a chase', 'інша комісія', game => game.wanted(1)],
  ['a fall into the water or a blow', 'Плавання', game => game.hit('train')],
  [
    'walking away',
    'водій пішов',
    game => {
      game.session.driveActive = false;
      game.at.x += 60;
    },
  ],
  [
    'another car',
    'іншій машині',
    game =>
      void (game.session.drivenCar = {
        ...game.session.drivenCar,
        mesh: { position: game.pose, rotation: {} },
      }),
  ],
  ['a pedestrian knocked down', 'пішохід', game => game.exam.knock()],
] as [string, string, (game: Town) => void][])
  test(`${name} ends the exam without a mark`, async () => {
    const game = town();
    await game.start();
    game.answer();
    break_(game);
    game.exam.update(1 / 60);
    expect(game.exam.active()).toBe(false);
    expect(game.said()).toContain(words);
    expect(game.body.rider).toBeUndefined();
    expect(game.owner()).toBeNull();
  });

test('the examiner waits while the driver stands beside the car', async () => {
  const game = town();
  await game.start();
  game.answer();
  game.session.driveActive = false;
  game.at.x += 10;
  game.exam.update(1 / 60);
  expect(game.exam.active()).toBe(true);
});
