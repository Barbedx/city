import type { SurveyGeometry } from './survey-materials';

// art_walks.py stores two sections: edge XYZ, verge XYZ, rise (cm), profile.
export const WALK_FIELDS = 16;
export const WALK = 37;
export const KERB = 38;
export const VERGE = 39;
export const SHOULDER = 49;
export const walkSurfaces = new Map([
  [WALK, 'sidewalk'],
  [KERB, 'sidewalk'],
  [VERGE, 'ground_grass_1'],
  [SHOULDER, 'road_gravel'],
]);
const PAVED = 1,
  LAWN = 2,
  GRAVEL = 3;
const BEVEL_M = 0.045;
const KERB_M = 0.2;
const LIP_M = 0.25;
const GRASS_LIFT_M = 0.025;
const MIN_WALK_M = 1.2;
const MAX_CROSSFALL = 0.025;
const APRON_LIFT_M = 0.04;
const BANDS: Record<number, number[]> = {
  [PAVED]: [KERB, KERB, WALK, VERGE],
  [LAWN]: [KERB, KERB, VERGE],
  [GRAVEL]: [SHOULDER],
};

type Point = [number, number, number];
function section(rows: Uint16Array, i: number, style: number) {
  const x = rows[i]! / 50,
    y = rows[i + 1]! / 100,
    z = rows[i + 2]! / 50;
  const dx = rows[i + 3]! / 50 - x,
    h = rows[i + 4]! / 100,
    dz = rows[i + 5]! / 50 - z;
  const width = Math.hypot(dx, dz);
  const rise = rows[i + 6]! / 100;
  if (
    width < (style === PAVED ? KERB_M + MIN_WALK_M + LIP_M : 0.8) ||
    width > 2.4 ||
    rows[i + 7] !== style ||
    (rise !== 0 && (rise !== 0.1 || style === GRAVEL))
  )
    throw Error('Invalid street profile');
  const at = (u: number, height: number): Point => [
    x + (dx * u) / width,
    height,
    z + (dz * u) / width,
  ];
  const edge = at(0, y);
  const outer = at(width, h + GRASS_LIFT_M);
  if (style === GRAVEL) return [edge, outer];
  const top = at(KERB_M, y + rise);
  const face = [edge, at(BEVEL_M, y + rise), top];
  // At aprons run down to the driveway instead of leaving a step behind the kerb.
  if (style === PAVED) {
    // Keep a walkable crossfall on a bank. The lawn takes the remaining grade.
    const lip = Math.min(width - KERB_M - MIN_WALK_M, Math.max(LIP_M, y + rise - h));
    const run = width - KERB_M - lip;
    face.push(at(width - lip, rise ? y + rise - run * MAX_CROSSFALL : h + APRON_LIFT_M));
  }
  face.push(outer);
  return face;
}

export function streetProfiles(groups: SurveyGeometry, rows: Uint16Array) {
  for (let i = 0; i < rows.length; i += WALK_FIELDS) {
    const style = rows[i + 7]!;
    const kinds = BANDS[style];
    if (!kinds) throw Error('Unknown street profile');
    const a = section(rows, i, style),
      b = section(rows, i + 8, style);
    for (const [j, kind] of kinds.entries()) {
      const points = groups.get(kind) ?? [];
      points.push(...a[j]!, ...a[j + 1]!, ...b[j + 1]!, ...a[j]!, ...b[j + 1]!, ...b[j]!);
      groups.set(kind, points);
    }
  }
}
