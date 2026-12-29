// The front assembly, including both mirror heads, is raked as one piece.
// Keep the driver's view and both levels of bodywork on the same brackets.
import type { BusShape } from '../bus/seats';
import { NOSE_SILL_M, RAKE } from './bus-windows';

const OUT_M = 0.211;
// Only the driver's side can be seen through a side window. The opposite
// mirror needs a longer arm ahead of the windscreen to clear the A-pillar.
const PASSENGER_ARM_M = 0.437;
const BRACKET_M = 1.975;
const STANDOFF_M = 0.004;
export const BUS_PANES = [
  { drop: 0.271, back: 0.085, height: 0.368, depth: 0.032, pitch: 0 },
  { drop: 0.512, back: 0.082, height: 0.127, depth: 0.033, pitch: 0.079 },
] as const;

export function busBracket({ width, length, floor, van }: BusShape, side: number) {
  if (van) return { x: side * (width / 2 + OUT_M), y: 1.859, z: -length / 2 + 1.02 };
  return {
    x: side * (width / 2 + OUT_M),
    y: floor + BRACKET_M,
    z: -length / 2 - OUT_M - (side > 0 ? PASSENGER_ARM_M : 0),
  };
}

export function busGlass(shape: BusShape, side: number, pane: (typeof BUS_PANES)[number]) {
  const mount = busBracket(shape, side);
  const y = mount.y - pane.drop;
  const z = mount.z + pane.back + pane.depth / 2 + STANDOFF_M;
  return {
    x: mount.x,
    y,
    z: shape.van ? mount.z + 0.082 : z + (y - shape.floor - NOSE_SILL_M) * RAKE,
    slope: RAKE + Math.tan(pane.pitch),
  };
}
