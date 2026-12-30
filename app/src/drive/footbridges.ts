// 31_footbridges.py emits a pair of transverse car stops per deck, including in
// packages where the wooden handrails are still long, unlabelled building boxes.
import { readBridges } from '../traffic/bridge-height';
import type { GroundBox } from './city-collision';

const STOP_OFFSET_M = 0.9;
const POST_M = 0.1;
const OUTER_M = 0.25;
const ROUNDING_M = 0.03;
export const HANDRAIL_M = 1.14;

export function footbridges(stops: number[][] = [], bridges: number[][] = []) {
  const spans: GroundBox[] = [];
  const middle = (row: number[], i: number) => (row[i]! + row[i + 4]!) / 2;
  for (let i = 1; i < stops.length; i += 2) {
    const a = stops[i - 1]!,
      b = stops[i]!;
    const x = middle(a, 0),
      z = middle(a, 1),
      dx = middle(b, 0) - x,
      dz = middle(b, 1) - z;
    const length = Math.hypot(dx, dz);
    if (!(length > 2 * STOP_OFFSET_M)) continue;
    const cx = x + dx / 2,
      cz = z + dz / 2;
    const deck = bridges.find(row => readBridges([row]).heightAt(cx, cz) !== null);
    if (!deck) continue;
    const ux = dx / length,
      uz = dz / length;
    spans.push({ cx, cz, ux, uz, vx: -uz, vz: ux, hu: length / 2 - STOP_OFFSET_M, hv: deck[0]! });
  }
  return spans;
}

export function fitHandrail(box: GroundBox, spans: GroundBox[]) {
  for (const s of spans) {
    const dx = box.cx - s.cx,
      dz = box.cz - s.cz,
      side = dx * s.vx + dz * s.vz;
    if (
      Math.abs(box.hu - s.hu) > ROUNDING_M ||
      Math.abs(dx * s.ux + dz * s.uz) > ROUNDING_M ||
      Math.abs(Math.abs(side) - s.hv - OUTER_M) > ROUNDING_M ||
      Math.abs(box.ux * s.ux + box.uz * s.uz) < 0.999
    )
      continue;
    const v = Math.sign(side) * (s.hv - POST_M / 2);
    Object.assign(box, { ...s, cx: s.cx + s.vx * v, cz: s.cz + s.vz * v, hv: POST_M / 2 });
    return true;
  }
  return false;
}

/** Project the entire body, including yaw, into the gap between the posts. */
export function fitsDeck(stop: GroundBox, body: GroundBox, spans: GroundBox[], width: number) {
  return spans.some(s => {
    const dx = stop.cx - s.cx,
      dz = stop.cz - s.cz;
    if (
      Math.abs(Math.abs(dx * s.ux + dz * s.uz) - s.hu - STOP_OFFSET_M) > ROUNDING_M ||
      Math.abs(dx * s.vx + dz * s.vz) > ROUNDING_M
    )
      return false;
    const off = Math.abs((body.cx - s.cx) * s.vx + (body.cz - s.cz) * s.vz);
    return (
      off +
        body.hu * Math.abs(body.ux * s.vx + body.uz * s.vz) +
        Math.max(body.hv, width / 2) * Math.abs(body.vx * s.vx + body.vz * s.vz) <=
      s.hv - POST_M
    );
  });
}
