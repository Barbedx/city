import { describe, expect, test } from 'bun:test';
import {
  GAP,
  MARGIN,
  nearest,
  placeMarker,
  projectBounds,
  spread,
} from '../../src/ui/compass-math';

const screen = { width: 1920, height: 1080, fov: Math.PI / 3 };

describe('placeMarker', () => {
  test('a thing straight ahead stands in view', () => {
    const placed = placeMarker({ side: 0, up: 0, ahead: 50 }, screen);
    expect(placed).toMatchObject({ x: 960, y: 540, edge: false });
  });

  test('a thing to the right waits at the right edge and points there', () => {
    const placed = placeMarker({ side: 80, up: 0, ahead: 0 }, screen);
    expect(placed.edge).toBe(true);
    expect(placed.x).toBeCloseTo(screen.width - MARGIN.side);
    expect(placed.angle).toBeCloseTo(Math.PI / 2);
  });

  test('a thing behind waits at the bottom edge', () => {
    const placed = placeMarker({ side: 0, up: 0, ahead: -40 }, screen);
    expect(placed.edge).toBe(true);
    expect(placed.y).toBeCloseTo(screen.height - MARGIN.bottom);
    expect(Math.abs(placed.angle)).toBeCloseTo(Math.PI);
  });
});

test('a marker at the edge stays clear of the top-left panels', () => {
  const placed = placeMarker({ side: -80, up: 0, ahead: 50 }, screen);
  expect(placed.x >= 360 || placed.y >= 270).toBe(true);
});

test('spread keeps markers apart', () => {
  const one = placeMarker({ side: 0, up: 0, ahead: -40 }, screen);
  const out = spread([one, one, one], screen);
  for (const [i, a] of out.entries())
    for (const b of out.slice(i + 1))
      expect(Math.abs(a.x - b.x) >= GAP.x || Math.abs(a.y - b.y) >= GAP.y).toBe(true);
});

test('a named settlement marker at the side stays on screen and clears other markers', () => {
  const edge = placeMarker({ side: 80, up: 0, ahead: 0 }, screen);
  const [food, settlement] = spread([edge, { ...edge, halfWidth: 114 }], screen);
  expect(settlement!.x + settlement!.halfWidth!).toBeLessThan(screen.width);
  expect(Math.abs(food!.y - settlement!.y)).toBeGreaterThanOrEqual(GAP.y);
});

test('nearest keeps within the distance', () => {
  const places = [
    { x: 100, z: 0 },
    { x: 0, z: 30 },
  ];
  expect(nearest(places, { x: 0, z: 0 })).toBe(places[1]!);
  expect(nearest(places, { x: 0, z: 0 }, 10)).toBeNull();
});

test('right-edge directions stay clear of the minimap', () => {
  const minimap = { left: 1700, top: 180, bottom: 388, width: 208 };
  const marker = { x: 1856, y: 220, angle: 0, edge: true };
  const [moved] = spread([marker], { ...screen, minimap });
  expect(moved!.x).toBeLessThanOrEqual(minimap.left - MARGIN.side);
  expect(spread([marker], screen)[0]!.x).toBe(marker.x);
});

test('a trailing direction slides past the plate and a projected target stays above the roof', () => {
  const car = { left: 511, right: 769, top: 354, bottom: 609 };
  const small = { ...screen, width: 1280, height: 720, subject: car };
  const rear = { x: 673, y: 570, angle: Math.PI, edge: true };
  const ahead = { x: 600, y: 434, angle: Math.PI, edge: false };
  const placed = spread([rear, ahead], small);
  expect(placed.length).toBe(2);
  expect(placed[0]!.x).toBeGreaterThanOrEqual(car.right + MARGIN.side);
  expect(placed[0]!.angle).toBe(Math.PI);
  expect(placed[1]!.x).toBe(ahead.x);
  expect(placed[1]!.y).toBeLessThanOrEqual(car.top - GAP.y / 2);
});

test('crowded markers cannot be pushed under the map, over the car or off screen', () => {
  const small = {
    ...screen,
    width: 1200,
    height: 700,
    minimap: { left: 1010, top: 130, bottom: 320, width: 180 },
    subject: { left: 319, top: 248, right: 930, bottom: 518 },
  };
  const edge = { x: 1200 - MARGIN.side, y: 300, angle: 1.55, edge: true };
  const group = Array.from({ length: 6 }, (_, priority) => ({ ...edge, priority }));
  const placed = spread(group, small);
  expect(placed[0]?.priority).toBe(0);
  for (const [i, p] of placed.entries()) {
    expect(p.x >= MARGIN.side && p.x <= small.width - MARGIN.side).toBe(true);
    expect(p.y >= MARGIN.top && p.y <= small.height - MARGIN.bottom).toBe(true);
    expect(
      p.x <= small.minimap.left - MARGIN.side ||
        p.y >= small.minimap.bottom + GAP.y / 2 ||
        p.y <= small.minimap.top - GAP.y / 2,
    ).toBe(true);
    expect(
      p.x <= small.subject.left - MARGIN.side ||
        p.x >= small.subject.right + MARGIN.side ||
        p.y <= small.subject.top - GAP.y / 2 ||
        p.y >= small.subject.bottom + GAP.y / 2,
    ).toBe(true);
    for (const other of placed.slice(i + 1))
      expect(Math.abs(other.x - p.x) >= GAP.x || Math.abs(other.y - p.y) >= GAP.y).toBe(true);
  }
});

test('a side marker beside the minimap moves up to clear the car without disappearing', () => {
  const small = {
    ...screen,
    width: 1200,
    height: 700,
    minimap: { left: 984, top: 168, bottom: 378, width: 196 },
    subject: { left: 453, top: 268, right: 923, bottom: 594 },
  };
  const heli = { x: 885, y: 112, angle: 0, edge: true };
  const cafe = { x: 1200 - MARGIN.side, y: 261, angle: 1.55, edge: true };
  const placed = spread([heli, cafe], small);
  expect(placed.length).toBe(2);
  expect(placed[1]!.x).toBeLessThanOrEqual(small.minimap.left - MARGIN.side);
  expect(placed[1]!.y).toBeLessThanOrEqual(small.subject.top - GAP.y / 2);
});

test('marker clearance follows the view and the model dimensions', () => {
  const at = { x: 0, y: 0, z: -10, yaw: 0 };
  const size = { width: 2, length: 4, height: 1.5 };
  const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  const square = { width: 1000, height: 1000, fov: Math.PI / 2 };
  const rear = projectBounds(at, size, square, identity, -1)!;
  expect(rear.left).toBeCloseTo(437.5);
  expect(rear.right).toBeCloseTo(562.5);
  expect(rear.top).toBeCloseTo(406.25);
  const side = projectBounds({ ...at, yaw: Math.PI / 2 }, size, square, identity, -1)!;
  expect(side.right).toBeGreaterThan(rear.right);
  expect(projectBounds(at, size, square, identity, 1)).toBeUndefined();
});

test('bottom markers share the space on either side of the walker', () => {
  const subject = { left: 573, top: 410, right: 707, bottom: 706 };
  const small = { ...screen, width: 1280, height: 720, subject };
  const along = (x: number) => ({ x, y: 570, edge: true, angle: Math.PI });
  const result = spread([along(658), along(641), along(632)], small);
  expect(result).toHaveLength(3);
  for (const { x, y } of result) {
    expect(y).toBe(570);
    expect(x <= subject.left - MARGIN.side || x >= subject.right + MARGIN.side).toBe(true);
  }
});

test('in a passenger seat the forward, side and rear bearings stay off the cabin', () => {
  const cabin = { ...screen, width: 1280, height: 720, cabin: true };
  const views = [0.1, 0.13, -1.3, 2.4, 2.68, -2.9];
  const pins = spread(
    views.map(yaw =>
      placeMarker({ side: Math.sin(yaw) * 90, ahead: Math.cos(yaw) * 90, up: 0 }, cabin),
    ),
    cabin,
  );
  expect(pins).toHaveLength(views.length);
  for (const { x, y, edge, angle } of pins) {
    expect(edge).toBe(true);
    expect(y === MARGIN.top || x === MARGIN.side || x === cabin.width - MARGIN.side).toBe(true);
    expect(views.some(yaw => Math.abs(angle - yaw) < 1e-6)).toBe(true);
  }
});
