// Six figures of our own out of Ukrainian tales and the woods around the town. None of them repeats a
// real sculpture. Every one is a single log: the stump it grew on is its foot.
import { bear, owl, rooster } from './animals';
import type { Figure } from './shapes';
import { fox, mitten, woodsman } from './tales';

export const FIGURES = {
  'wood-owl': owl,
  'wood-bear': bear,
  'wood-woodsman': woodsman,
  'wood-fox': fox,
  'wood-mitten': mitten,
  'wood-rooster': rooster,
} as const satisfies Record<string, (far: boolean) => Figure>;
