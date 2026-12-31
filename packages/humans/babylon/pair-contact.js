// Shared by the studio skeletons and the packed street crowd. Metres in the actor's
// frame: +x to their left, +z ahead. The other person's feet are at (x,y,z).
export const contactSeconds = 3.6;
function smooth(t) {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
}

export function pairContact(kind, t, height, other, x, y, z, first) {
  const linked = kind === 'linked';
  const hug = kind === 'hug';
  const five = kind === 'highFive';
  const mean = (height + other) / 2;
  const low = Math.min(height, other + y);
  const weight = linked ? smooth(t / 0.5) : smooth(t / 0.85) * smooth((contactSeconds - t) / 0.85);
  const hand = (left, x, y, z) => ({ left, x, y, z, weight, exact: true });
  if (linked) {
    // One forearm curls over the crook of the other. Keep the outer arms swinging.
    const side = Math.sign(x);
    const elbow = mean * 0.63 + y / 2;
    const target = first
      ? hand(side > 0, x / 2 - side * 0.045, elbow + 0.07, 0.22 + z / 2)
      : hand(side > 0, x / 2 + side * 0.085, elbow + 0.04, 0.21 + z / 2);
    return { forward: 0, lateral: 0, target };
  }
  if (hug) {
    // Step to opposite sides to leave room for both heads. The upper and lower
    // paths cross the partner's back at different heights, never through the neck.
    const forward = ((z - mean * 0.18) * weight) / 2;
    const lateral = 0.085 * weight;
    const back = z - 2 * forward + 0.085;
    const level = 0.72 * low;
    return {
      forward,
      lateral,
      target: hand(false, x / 2 - 0.25, level + 0.065, back),
      secondTarget: hand(true, x / 2 + 0.065, level - 0.065, back),
    };
  }
  // Shorter arms need a closer meeting point. Both roles compute the same world height.
  const gap = Math.min(z, (five ? 0.43 : 0.49) * mean);
  const forward = ((z - gap) * weight) / 2;
  const reach = ((z - 2 * forward) * height) / (height + other);
  const level = five ? low * 0.94 : mean * 0.67 + y / 2 + 0.034 * Math.sin(t * 9);
  return {
    forward,
    lateral: 0,
    target: hand(five && !first, x / 2 + (five ? (first ? -1 : 1) * 0.105 : -0.015), level, reach),
  };
}
