// A page and a running game small enough for the tests of the police and the station.
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Scene } from '@babylonjs/core/scene';
import { afterAll, afterEach, beforeAll } from 'bun:test';
import type { Session } from '../../src/app/session';
import { DEFAULT_LOOK } from '../../src/render/avatars/player-look';
import { DEFAULT_SCENARIOS } from '../../src/scenarios/scenarios';
import { toWorld } from '../../src/site/police/plan';

/** Just enough of an element for the HUD. */
export class FakeElement {
  hidden = false;
  id = '';
  textContent = '';
  children: unknown[] = [];
  dataset: Record<string, string> = {};
  parentElement: FakeElement | null = null;
  style = { setProperty: () => undefined };
  classList = { add: () => undefined, remove: () => undefined, toggle: () => undefined };
  append(...children: unknown[]): void {
    this.children.push(...children);
    for (const child of children) if (child instanceof FakeElement) child.parentElement = this;
  }
  prepend(...children: unknown[]): void {
    this.children.unshift(...children);
  }
  replaceChildren(...children: unknown[]): void {
    this.children = children;
  }
  setAttribute(): void {}
  addEventListener(): void {}
  remove(): void {}
}

let made: FakeElement[] = [];
let keys: ((event: unknown) => void)[] = [];
/** The storage of the tab. */
export const stored = new Map<string, string>();
const GLOBALS = ['document', 'addEventListener', 'removeEventListener', 'sessionStorage'];
const holder = globalThis as Record<string, unknown>;
const before = new Map(GLOBALS.map(name => [name, Object.getOwnPropertyDescriptor(holder, name)]));
const define = (name: string, value: unknown): void =>
  void Object.defineProperty(holder, name, { value, configurable: true, writable: true });

/** For the whole test file. */
export function usePage(): void {
  beforeAll(() => {
    define('document', {
      hidden: false,
      body: new FakeElement(),
      removeEventListener: () => undefined,
      createElement: () => {
        const element = new FakeElement();
        made.push(element);
        return element;
      },
    });
    define('addEventListener', (_: string, act: (event: unknown) => void) => void keys.push(act));
    define('removeEventListener', () => undefined);
    define('sessionStorage', {
      getItem: (key: string) => stored.get(key) ?? null,
      setItem: (key: string, value: string) => void stored.set(key, value),
      removeItem: (key: string) => void stored.delete(key),
    });
  });
  afterAll(() => {
    for (const [name, was] of before)
      if (was) Object.defineProperty(holder, name, was);
      else delete holder[name];
  });
  afterEach(() => {
    engine?.dispose();
    engine = null;
  });
}

let engine: NullEngine | null = null;

export const press = (code: string): void =>
  keys.forEach(act => act({ code, repeat: false, preventDefault: () => undefined }));
export const element = (id: string): FakeElement => made.findLast(each => each.id === id)!;

/** A new page of the same tab. */
export function reload(): void {
  made = [];
  keys = [];
}

/** The player stands in the town; `more` replaces parts of the session. */
export function fakeGame(more: object = {}) {
  reload();
  engine?.dispose();
  engine = new NullEngine();
  const scene = new Scene(engine);
  scene.activeCamera = new FreeCamera('test', Vector3.Zero(), scene);
  let at = { x: 0, y: 0, z: 0, yaw: 0 };
  let fallen: string | null = null;
  const none = (): undefined => undefined;
  const solids = new Set<number>();
  const session = {
    params: { mode: 'drive' },
    scenarios: { ...DEFAULT_SCENARIOS },
    scene,
    look: DEFAULT_LOOK,
    walk: true,
    current: at,
    pedestrians: { calm: none, addOfficer: () => null },
    station: { load: none, loaded: false, floor: () => 0 },
    collision: {
      setSolid: (id: number) => void solids.add(id),
      removeSolid: (id: number) => void solids.delete(id),
    },
    walker: {
      get: () => at,
      place: (x: number, z: number, yaw: number) => void (at = { x, y: 0, z, yaw }),
      groundAt: () => 0,
    },
    playerCamera: {
      body: { handAt: () => false, act: none, stop: none, cuff: none },
      borrow: none,
      setLook: none,
      setScene: none,
      standUp: none,
    },
    input: { setLook: none },
    impacts: { kind: () => fallen },
    audio: { play: none },
    onFoot: () => true,
    keyboardOwned: () => false,
    snapToWalker: none,
    refreshStreaming: none,
    onDispose: none,
    ...more,
  } as unknown as Session;
  return {
    session,
    solids,
    at: () => at,
    go({ u, v }: { u: number; v: number }): void {
      const { x, z } = toWorld(u, v);
      session.walker!.place(x, z, 0);
    },
    fall: (kind: string | null) => void (fallen = kind),
  };
}
