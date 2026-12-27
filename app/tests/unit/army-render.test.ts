import { expect, test } from 'bun:test';
import { boxFromPose, createCityCollision } from '../../src/drive/city-collision';
import { lightClassOf } from '../../src/render/light/babylon-light-kinds';
import { tankHull } from '../../src/render/army/hull';
import { turret, barrel } from '../../src/render/army/turret';
import { belt } from '../../src/render/army/tracks';
import { blades } from '../../src/render/army/rotors';
import { fuselage } from '../../src/render/army/undercarriage';
import { spatial } from '../../src/audio/army-sound';
import { contactOffset } from '../../src/ui/pursuit-map';

test('both vehicles fit one small set of indexed meshes and all fittings have valid normals', () => {
  let triangles = 0;
  for (const make of [
    tankHull,
    turret,
    barrel,
    fuselage,
    () => blades(false, false),
    () => blades(true, false),
    () => blades(false, true),
  ]) {
    const data = make();
    const points = Array.from(data.positions!),
      normals = Array.from(data.normals!);
    expect(points.every(Number.isFinite)).toBe(true);
    expect(normals.length).toBe(points.length);
    let valid = true;
    for (let i = 0; i < normals.length; i += 3)
      if (!(Math.abs(1 - Math.hypot(normals[i]!, normals[i + 1]!, normals[i + 2]!)) < 0.001))
        valid = false;
    expect(valid).toBe(true);
    expect(Array.from(data.indices!).every(index => index < points.length / 3)).toBe(true);
    expect(data.colors!.length).toBe((points.length / 3) * 4);
    triangles += data.indices!.length / 3;
  }
  expect(triangles).toBeLessThan(26000);
});

test('the return runs travel in opposite directions and keep touching the road in reverse', () => {
  const data = new Float32Array(64 * 16);
  belt(data, 0, 1, 0);
  const bottom = data[14]!,
    top = data[16 * 32 + 14]!;
  belt(data, 0, 1, 0.12);
  expect(data[14]!).toBeCloseTo(bottom + 0.12);
  expect(data[16 * 32 + 14]!).toBeCloseTo(top - 0.12);
  belt(data, 0, 1, -1.6);
  for (let i = 0; i < 64; i++) {
    expect(data[16 * i + 13]).toBeGreaterThan(0.06);
    expect(Math.hypot(data[16 * i + 9]!, data[16 * i + 10]!)).toBeCloseTo(1);
  }
});

test('a moving solid skips its own footprint only, including during a sight probe', () => {
  const collision = createCityCollision({
    terrain: {
      cell: 10,
      x0: -20,
      z0: -20,
      n: 4,
      heights: Array.from({ length: 5 }, () => [0, 0, 0, 0, 0]),
    },
    buildings: [],
  });
  collision.setSolid(31, boxFromPose(0, 0, 0, 3.2, 1.7));
  collision.setSolid(32, boxFromPose(0, -12, 0, 3, 2));
  expect(collision.isClear(0, 0, 1)).toBe(false);
  expect(collision.isClear(0, 0, 1, 31)).toBe(true);
  expect(collision.collideCircle(0, -1, 0.1, 31, true).hit).toBe(false);
  expect(collision.collideCircle(0, -12, 0.1, 31, true).hit).toBe(true);
  collision.removeSolid(31);
  expect(collision.isClear(0, 0, 1)).toBe(true);
});

test('rotating the map keeps nearby units clear of the player arrow and far contacts inside the rim', () => {
  const player = { x: 1, z: 2, yaw: Math.PI / 2 };
  const ahead = contactOffset({ x: -55, z: 2 }, player, 2, 170);
  expect(ahead.y).toBeCloseTo(-112);
  expect(ahead.x).toBeCloseTo(0);
  expect(contactOffset(player, player, 2, 170).y).toBeLessThan(-30);
  expect(contactOffset({ x: 1, z: 1500 }, player, 2, 170).x).toBeCloseTo(-170);
});

test('cabin and distance soften the mix, which follows the camera instead of the car', () => {
  const at = { x: 5, z: 0 };
  const ear = { at: { x: 0, z: 0 }, right: [1, 0, 0], inside: false };
  const exposed = spatial(at, ear);
  const inside = spatial(at, { ...ear, inside: true });
  expect(exposed.pan).toBeGreaterThan(0.7);
  expect(spatial(at, { ...ear, right: [-1, 0, 0] }).pan).toBeCloseTo(-exposed.pan);
  expect(inside.hz).toBeLessThan(exposed.hz);
  expect(inside.gain).toBeLessThan(exposed.gain);
  expect(spatial({ x: 75, z: 0 }, ear).gain).toBeLessThan(exposed.gain);
});

test('the city light pass preserves warning colours and the flash in the dust', () => {
  for (const name of ['amber', 'flash', 'beam'])
    expect(lightClassOf('army/' + name).kind).toBe('glow');
  expect(lightClassOf('army/burst').kind).toBe('dust');
});
