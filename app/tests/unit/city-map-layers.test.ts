import { afterEach, expect, test } from 'bun:test';
import { createCityMapUi, type CityMapPose } from '../../src/ui/city-map';
import type { QuestMapPin } from '../../src/ui/quest-pin';

const globals = globalThis as Record<string, unknown>;
const saved = new Map<string, unknown>();
afterEach(() => {
  for (const [key, value] of saved)
    if (value === undefined) delete globals[key];
    else globals[key] = value;
  saved.clear();
});

/**
 * An open map on a fake page: `clears` counts the redraws of every canvas by its class,
 * `diamonds` the destinations drawn (only their sign is made of rectangles), `texts` the text nodes
 * replaced: each one makes the browser restyle the whole page.
 */
function openMap(options: { pose(): CityMapPose; pins(): QuestMapPin[] }) {
  const size = { width: 640, height: 480 };
  const clears: Record<string, number> = {};
  const texts: string[] = [];
  const nodes: {
    className: string;
    textContent: string;
    send(type: string, event?: object): void;
  }[] = [];
  let diamonds = 0;
  let now = 0;
  const element = () => {
    let text: { data: string } | null = null;
    const listeners = new Map<string, (event: object) => void>();
    const node = {
      className: '',
      dataset: {},
      style: {},
      classList: { toggle() {} },
      getContext: () =>
        new Proxy({} as Record<string, unknown>, {
          get: (own, key) => {
            if (key === 'measureText') return () => ({ width: 40 });
            if (key === 'clearRect')
              return () => (clears[node.className] = (clears[node.className] ?? 0) + 1);
            if (key === 'fillRect' && node.className === 'bell-map__marks')
              return () => void diamonds++;
            return own[key as string] ?? (() => {});
          },
        }),
      getBoundingClientRect: () => ({ left: 0, top: 0, ...size }),
      addEventListener: (type: string, run: (event: object) => void) => listeners.set(type, run),
      send: (type: string, event = {}) => listeners.get(type)?.(event),
      setAttribute() {},
      append() {},
      prepend() {},
      replaceChildren() {},
      remove() {},
      get firstChild() {
        return text;
      },
      get textContent() {
        return text?.data ?? '';
      },
      set textContent(next: string) {
        text = { data: next };
        texts.push(next);
      },
    };
    nodes.push(node);
    return node;
  };
  const page = {
    document: {
      body: element(),
      createElement: element,
      createElementNS: element,
      createDocumentFragment: element,
    },
    window: { devicePixelRatio: 1 },
    requestAnimationFrame: (run: () => void) => run(),
    performance: { now: () => now },
    Image: undefined,
    ResizeObserver: undefined,
  };
  for (const [key, value] of Object.entries(page)) {
    saved.set(key, globals[key]);
    globals[key] = value;
  }
  const map = createCityMapUi({
    places: [],
    getPose: options.pose,
    questPins: options.pins,
    onTeleport() {},
  });
  map.open();
  const tick = () => {
    now += 100;
    clears['bell-map__canvas'] = clears['bell-map__marks'] = texts.length = diamonds = 0;
    map.update();
    return { map: clears['bell-map__canvas'], marks: clears['bell-map__marks'], texts: [...texts] };
  };
  const send = (name: string, type: string, event?: object) =>
    nodes.find(({ className }) => className.split(' ').includes(name))!.send(type, event);
  const text = (name: string) => nodes.find(({ className }) => className === name)!.textContent;
  return { map, tick, page, send, text, texts, clears, size, diamonds: () => diamonds };
}

test('an open map redraws only what has changed', () => {
  let pose = { x: 0, z: 0, yaw: 0 };
  let pins: QuestMapPin[] = [{ x: 10, z: 10, label: 'Дзвін', done: false }];
  const { map, tick, page } = openMap({ pose: () => pose, pins: () => pins });

  expect(tick()).toEqual({ map: 0, marks: 0, texts: [] });

  // A moving player leaves the picture, the roads and the names alone.
  pose = { x: 5, z: 0, yaw: 0.1 };
  expect(tick()).toEqual({ map: 0, marks: 1, texts: [] });

  // A found quest thing changes its pin; no text of the page is written again.
  pins = [{ ...pins[0]!, done: true }];
  expect(tick()).toEqual({ map: 1, marks: 1, texts: [] });

  page.window.devicePixelRatio = 2;
  expect(tick()).toEqual({ map: 1, marks: 1, texts: [] });
  expect(tick()).toEqual({ map: 0, marks: 0, texts: [] });
  map.dispose();
});

test('an idle map is drawn again after the browser restores either canvas', () => {
  const { map, tick, send, clears } = openMap({
    pose: () => ({ x: 0, z: 0, yaw: 0 }),
    pins: () => [],
  });
  for (const layer of ['bell-map__canvas', 'bell-map__marks']) {
    expect(tick()).toEqual({ map: 0, marks: 0, texts: [] });
    send(layer, 'contextrestored');
    expect(clears).toMatchObject({ 'bell-map__canvas': 1, 'bell-map__marks': 1 });
  }
  map.dispose();
});

test('a destination appears and goes on the layer of the marks', () => {
  const pose = { x: 0, z: 0, yaw: 0 };
  const { map, tick, send, diamonds } = openMap({ pose: () => pose, pins: () => [] });

  // A tap picks a point and the button pins it, which closes the map.
  const finger = { pointerId: 1, pointerType: 'mouse', button: 0, clientX: 320, clientY: 240 };
  send('bell-map__canvas', 'pointerdown', finger);
  send('bell-map__canvas', 'pointerup', finger);
  tick();
  expect(diamonds()).toBe(0);
  send('bell-map__selection-pin', 'click');
  expect(map.isOpen()).toBe(false);
  expect(map.waypoint()).not.toBeNull();

  map.open();
  expect(diamonds()).toBeGreaterThan(0);
  expect(tick()).toEqual({ map: 0, marks: 0, texts: [] });

  // Taking the pin off must clear it from the open map without a new map under it.
  send('bell-map__clear-pin', 'click');
  expect(map.waypoint()).toBeNull();
  expect(tick()).toEqual({ map: 0, marks: 1, texts: [] });
  expect(diamonds()).toBe(0);
  expect(tick()).toEqual({ map: 0, marks: 0, texts: [] });
  map.dispose();
});

test('zooming redraws the map and changes its labels without restyling the page', () => {
  const pose = { x: 0, z: 0, yaw: 0 };
  const { map, tick, send, text, texts, clears } = openMap({ pose: () => pose, pins: () => [] });
  tick();
  const scales = new Set([text('bell-map__scale-text')]);
  for (let step = 0; step < 8; step++) {
    send('bell-map__canvas', 'wheel', { deltaY: 100, clientX: 9, clientY: 9, preventDefault() {} });
    scales.add(text('bell-map__scale-text'));
  }
  expect(scales.size).toBeGreaterThan(1);
  expect(clears['bell-map__canvas']).toBe(8);
  send('bell-map__canvas', 'pointermove', { pointerId: 1, clientX: 30, clientY: 40 });
  expect(texts).toEqual([]);
  map.dispose();
});

test('without ResizeObserver rotating the map keeps taps at the same centre', () => {
  const { map, size, tick, send } = openMap({
    pose: () => ({ x: 0, z: 0, yaw: 0 }),
    pins: () => [],
  });
  const pinCentre = () => {
    const tap = {
      pointerId: 1,
      pointerType: 'touch',
      isPrimary: true,
      clientX: size.width / 2,
      clientY: size.height / 2,
    };
    send('bell-map__canvas', 'pointerdown', tap);
    send('bell-map__canvas', 'pointerup', tap);
    send('bell-map__selection-pin', 'click');
    return map.waypoint();
  };
  const centre = pinCentre();
  expect(centre).not.toBeNull();
  map.open();
  send('bell-map__clear-pin', 'click');
  tick();
  [size.width, size.height] = [size.height, size.width];
  expect(tick()).toMatchObject({ map: 1, marks: 1 });
  expect(tick()).toMatchObject({ map: 0, marks: 0 });
  expect(pinCentre()).toEqual(centre);
  map.dispose();
});
