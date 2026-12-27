import { describe, expect, test } from 'bun:test';
import { GAP, MARGIN, nearest, placeMarker, spread } from '../../src/ui/compass-math';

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
