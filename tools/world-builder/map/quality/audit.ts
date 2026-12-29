import { Surface } from './surface';
export const LIMIT_M = 0.03;
export type Issue = {
  code: string;
  pack: string;
  tile: string;
  x: number;
  z: number;
  actual: number | null;
  expected: number | null;
  critical: boolean;
};
export class Audit {
  counts: Record<string, number> = {};
  issues: Issue[] = [];
  failures = 0;
  private seen = new Set<string>();
  count(key: string) {
    this.counts[key] = (this.counts[key] ?? 0) + 1;
  }
  flag(
    pack: string,
    tile: string,
    code: string,
    x: number,
    z: number,
    actual: number | null,
    expected: number | null,
    critical = true,
  ) {
    this.count(`${pack}:${code}`);
    if (critical) this.failures++;
    const key = [pack, tile, code, Math.floor(x / 20), Math.floor(z / 20), critical].join('/');
    if (this.seen.has(key)) return;
    this.seen.add(key);
    this.issues.push({ pack, tile, code, x, z, actual, expected, critical });
  }
}
export class TileAudit {
  terrain = new Surface();
  deck = new Surface();
  paved = new Surface();
  path = new Surface();
  other = new Surface();
  ballast = new Surface();
  steel = new Surface();
  boards = new Surface();
  constructor(
    readonly report: Audit,
    readonly pack: string,
    readonly key: string,
  ) {
    report.count(`${pack}:tiles`);
  }
  flag(
    code: string,
    x: number,
    z: number,
    actual: number | null,
    expected: number | null,
    critical = true,
  ) {
    this.report.flag(this.pack, this.key, code, x, z, actual, expected, critical);
  }
  check(
    physics: (x: number, z: number) => number | null,
    lift: number,
    raised: (x: number, z: number) => boolean,
  ) {
    const support = (x: number, y: number, z: number) => {
      this.report.count(`${this.pack}:surface`);
      const h = physics(x, z);
      // Encoded X/Z round to float32 when uploaded; at 80 km that can move an edge by 4 mm.
      if (
        (h === null || h < y - LIMIT_M) &&
        ![
          [-0.01, 0],
          [0.01, 0],
          [0, -0.01],
          [0, 0.01],
        ].some(([dx, dz]) => (physics(x + dx!, z + dz!) ?? -Infinity) >= y - LIMIT_M)
      )
        this.flag('MISSING_SUPPORT', x, z, h, y);
    };
    this.deck.visit(support);
    this.path.visit(support);
    this.ballast.visit((x, y, z) => {
      const ground = this.terrain.height(x, z);
      if (ground === null || raised(x, z)) return;
      // Road embankments overlap the lower terrain. Only the exposed bed is drivable.
      if ((this.ballast.height(x, z) ?? y) > y + LIMIT_M) return;
      this.report.count(`${this.pack}:ballast`);
      if (
        ground + lift > y + LIMIT_M &&
        Math.abs(y - (this.terrain.height(x, z, y - lift + LIMIT_M) ?? Infinity) - lift) <= LIMIT_M
      ) {
        this.flag('COVERED_BED', x, z, y, ground + lift, false);
        return;
      }
      if (Math.abs(y - ground - lift) > LIMIT_M) {
        // The survey polygon overlay rounds to a 2 cm XY grid. Distinguish a
        // boundary snapped onto another face from the interior of a bad span.
        const boundary = [
          [-0.02, 0],
          [0.02, 0],
          [0, -0.02],
          [0, 0.02],
        ].some(
          ([dx, dz]) =>
            Math.abs(y - (this.terrain.height(x + dx!, z + dz!, y) ?? Infinity) - lift) <= LIMIT_M,
        );
        this.flag(boundary ? 'BED_EDGE' : 'BALLAST_HEIGHT', x, z, y, ground + lift, !boundary);
      } else support(x, y, z);
    }, true);
    this.steel.visit((x, y, z) => {
      const base = this.ballast.height(x, z);
      if (base !== null && (this.steel.height(x, z) ?? y) <= base && !raised(x, z))
        this.flag('BURIED_RAIL', x, z, y, base);
    });
  }
}
