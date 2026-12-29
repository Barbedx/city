// The summer cafés come last: nothing that stood in the streets before moves or changes its paint.
import { putNear, SQUARES } from './places';
import { SOFT, SOFT_OR_PAVED, type Site } from './site';

/** Armiiska street 6: a green tent, a low fence along the pavement and two spruces beside them. */
const ARMIISKA = {
  at: [281.6, 904.9],
  yaw: 2.955,
  /** Middles of the sections from the tent on, and how far the fence stands before it, m. */
  fence: [4.1, 6.51, 8.92, 11.33, 13.74],
  ahead: 2.1,
} as const;
/** Sections all but touch. */
const TOUCH_M = 0;
/** The seed that leaves a tent in the first paint of its model. */
const GREEN_SEED = 0;
const SLOPE_M = 0.45;

export function furnishCafes(site: Site): void {
  const { at, yaw, fence, ahead } = ARMIISKA;
  // Along the street to the east, and forward to the pavement.
  const [ux, uz] = [-Math.cos(yaw), Math.sin(yaw)];
  const [fx, fz] = [-Math.sin(yaw), -Math.cos(yaw)];
  const spot = (name: string, along: number, front: number) => ({
    name,
    x: at[0] + ux * along + fx * front,
    z: at[1] + uz * along + fz * front,
    // The post of a section is at its left end, seen from the lawn.
    yaw: yaw + Math.PI,
  });
  const group = [
    { ...spot('summer-tent', 0, 0), yaw },
    ...fence.map(along => spot('brick-fence', along, ahead)),
    spot('brick-post', fence.at(-1)! + 1.44, ahead),
  ];
  if (!site.putGroup(group, SOFT, TOUCH_M, SLOPE_M))
    throw new Error('The café of Armiiska street does not fit');
  site.rows['summer-tent']!.at(-1)![4] = GREEN_SEED;
  // One tent on every square where people wait and meet.
  SQUARES.forEach(({ at: middle, from, reach }, n) =>
    putNear(site, 'summer-tent', middle, {
      from,
      reach,
      yaw: 'middle',
      kinds: SOFT_OR_PAVED,
      seed: n / SQUARES.length,
    }),
  );
}
