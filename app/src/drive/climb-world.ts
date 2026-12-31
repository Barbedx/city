// Everything a walker can stand on above the street: roofs, sheds and other yard things, cars.
import type { HelicopterWorld } from './helicopter-obstacles';
import { reachOf, topOf, type VisitTops } from './tops';

export type Roofs = Pick<HelicopterWorld, 'roofAt' | 'walkPush' | 'deckEdges'> & {
  /** Cars and things near a point. */
  bodies?: VisitTops;
};

/** The bodies whose upper side may cover (x, z). */
export const over =
  (bodies: VisitTops): VisitTops =>
  (x, z, reach, visit) =>
    bodies(x, z, reach, body => {
      if (Math.hypot(body.x - x, body.z - z) <= reachOf(body) + reach) visit(body);
    });

/** The roofs of the houses with the tops of the bodies among them. */
export function climbWorld(world: HelicopterWorld, near: VisitTops): Roofs {
  const bodies = over(near);
  return {
    ...(world.deckEdges && { deckEdges: world.deckEdges }),
    walkPush: world.walkPush,
    bodies,
    roofAt(x, z, limit = Infinity) {
      let best = world.roofAt(x, z, limit);
      bodies(x, z, 0, body => {
        const top = body.weak ? null : topOf(body, x, z);
        if (top !== null && top <= limit && (!best || top > best.top))
          best = { top, flat: false, drawn: true };
      });
      return best;
    },
  };
}
