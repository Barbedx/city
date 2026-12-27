// Stable page and mesh identifiers, never geometry, impulse or individual shards.
const PROP =
  /^(?:concretePole|woodPole|lamp|trafficLight|sign|bin|bench|shelter|kiosk|fence|masonry):(-?\d{1,5}\.\d):(-?\d{1,5}\.\d):-?\d{1,5}\.\d$/;
export function breakAt(key: unknown) {
  const match = typeof key === 'string' && PROP.exec(key);
  return match ? { x: Number(match[1]), z: Number(match[2]) } : null;
}

/** Kept even before the scene, the collision index or a particular tile exists. */
export class RoomBreaks {
  readonly keys = new Set<string>();
  revision = 0;
  constructor(private report: (key: string) => void) {}
  replace(keys: readonly string[]) {
    this.keys.clear();
    for (const key of keys) if (breakAt(key)) this.keys.add(key);
    this.revision++;
  }
  change(key: string, broken: boolean) {
    if (!breakAt(key) || this.keys.has(key) === broken) return;
    if (broken) this.keys.add(key);
    else this.keys.delete(key);
    this.revision++;
  }
  hit(key: string) {
    if (this.keys.has(key) || !breakAt(key)) return;
    this.change(key, true);
    this.report(key);
  }
}
