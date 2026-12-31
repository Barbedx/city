// Finish the plan last, without displacing a bench or changing the seed of another street thing.
import { garagePad, GARAGES, TOOL_PAD } from '../../src/drive/garages';
import machines from '../../src/drive/vending-spots.json';
import { GROUND_KIND } from '../../src/render/city/ground-kinds';
import { SOFT_OR_PAVED, yawTowards, type Site } from './site';

const FLAT_M = 0.09;
const GAP_M = 0.08;
const WINDOW_OUT_M = 0.86;
const MACHINE_CLEAR_M = 1.6;
const GENERATOR_SPACING_M = 32;
const FORECOURT = new Set([...SOFT_OR_PAVED, GROUND_KIND.asphalt, GROUND_KIND.track]);

// Across and backwards from the centre of the bay, m, then turn relative to it, radians.
// Stay on the side with the sign (2.9, -2.4) and tyre stack (2.9, 0.2).
const TOOLS = [
  ['tire-changer', 2.85, -1.14, Math.PI],
  ['tool-cart', 2.85, 1.28, 0],
  ['compressor', 2.85, 2.92, Math.PI / 2],
  ['floor-jack', 2.27, 0.23, Math.PI / 2],
] as const;

export function furnishEquipment(site: Site): void {
  for (const garage of GARAGES) {
    const { x, z, yaw } = garage;
    const pad = garagePad(garage, site.town.heightAt);
    if (!pad) throw new Error(`Missing garage surface at ${x}, ${z}`);
    const c = Math.cos(yaw),
      s = Math.sin(yaw);
    for (const [name, u, v, turn] of TOOLS) {
      const px = x + c * u + s * v,
        pz = z - s * u + c * v;
      if (!site.put(name, px, pz, yaw + turn, FORECOURT, GAP_M, TOOL_PAD.height))
        throw new Error(`${name} does not fit at ${x}, ${z}`);
      site.rows[name]!.at(-1)![1] = Math.round(pad.top * 100) / 100;
    }
  }
  // The panel of this model faces +Z, opposite to the usual front of a thing.
  for (const { x, z, tx, tz } of site.town.windows) {
    const px = x - tz * WINDOW_OUT_M,
      pz = z + tx * WINDOW_OUT_M;
    if (machines.some(m => Math.hypot(m.x - px, m.z - pz) < MACHINE_CLEAR_M)) continue;
    if (site.isNear(/^generator$/, px, pz, GENERATOR_SPACING_M)) continue;
    site.put('generator', px, pz, yawTowards(tz, -tx), SOFT_OR_PAVED, GAP_M, FLAT_M);
  }
  // In line with the counter, leaving the middle of the selling window clear for the player.
  for (const [kind, aside, front] of [
    ['kiosk_a', 1.8, 0.83],
    ['kiosk_b', 1.54, 0.76],
  ] as const)
    for (const [x, , z, yaw, seed] of site.rows[kind] ?? []) {
      if (kind === 'kiosk_a' && seed > 0.34) continue;
      const c = Math.cos(yaw),
        s = Math.sin(yaw);
      for (const u of [aside, -aside])
        if (
          site.put(
            'fridge',
            x + c * u - s * front,
            z - s * u - c * front,
            yaw,
            SOFT_OR_PAVED,
            GAP_M,
            FLAT_M,
          )
        )
          break;
    }
}
