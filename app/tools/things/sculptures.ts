// The wooden figures in the park above the river, on both sides of the walk to «Knezha». Photographs
// of 2009 (world/map/refs/landmarks/wood-sculptures.md) show such a garden, but not its place: these
// spots are a guess. They come last, so that nothing else moves for them.
import { SOFT, yawTowards, type Site } from './site';

/** Where each stands, and the point it looks at. */
const FIGURES = [
  ['wood-owl', [395.6, 406.6], [397, 413]],
  ['wood-bear', [400.4, 405.4], [400.8, 413]],
  ['wood-mitten', [407.2, 408], [404, 414]],
  ['wood-fox', [391, 419.6], [394, 412]],
  ['wood-woodsman', [397.4, 421], [398, 412]],
  ['wood-rooster', [402.4, 419.4], [401, 412]],
] as const;
/** Free grass around a figure: people walk around it, m. */
const GAP_M = 0.8;

export function furnishSculptures(site: Site): void {
  for (const [name, [x, z], [lookX, lookZ]] of FIGURES)
    if (!site.put(name, x, z, yawTowards(lookX - x, lookZ - z), SOFT, GAP_M))
      throw new Error(`${name} does not fit in the park at ${x}, ${z}`);
}
