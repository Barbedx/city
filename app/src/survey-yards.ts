import type { SurveyGeometry } from './survey-materials';

// art_yards.py writes one segment for both the rendered panel and the solid fence.
export const YARD_PANEL = 35;
export const YARD_DRIVE = 36;
export const PANEL_FIELDS = 8;
const STRIPS = 9;
const GATE_LEAF = 16;
const BASE = 40;
const SINK_M = 0.12;
export const isPanel = (kind: number) => kind >= BASE && kind < BASE + STRIPS;

/** The Okhtyrka atlas runs from top to bottom. Keep a gutter at each strip edge. */
export function panelUV(kind: number, points: number[], i: number, result: number[]) {
  const strip = kind - BASE;
  const corner = (i / 3) % 6;
  const start = i - corner * 3;
  const length = Math.hypot(
    points[start + 3]! - points[start]!,
    points[start + 5]! - points[start + 2]!,
  );
  const pitch = [1.2, 1.2, 1.2, 1.2, 1.2, 1.2, 0.9, 1.5, 1.6][strip]!;
  result.push(
    corner === 1 || corner === 2 || corner === 4 ? length / pitch : 0,
    1 - (strip + (corner >= 2 && corner !== 3 ? 0.04 : 0.96)) / STRIPS,
  );
}

export function yardPanels(
  groups: SurveyGeometry,
  values: Uint16Array,
  adapt?: (kind: number, positions: number[]) => number[],
  solids?: number[][],
) {
  for (let i = 0; i < values.length; i += PANEL_FIELDS) {
    const ax = values[i]! / 50,
      ay = values[i + 1]! / 100,
      az = values[i + 2]! / 50;
    const bx = values[i + 3]! / 50,
      by = values[i + 4]! / 100,
      bz = values[i + 5]! / 50;
    const h = values[i + 6]! / 100,
      code = values[i + 7]!;
    const kind = BASE + (code & ~GATE_LEAF);
    if (
      !isPanel(kind) ||
      !h ||
      h > 3 ||
      Math.hypot(ax - bx, az - bz) > 5.05 ||
      Math.max(ax, az, bx, bz) > 1000
    )
      throw Error('Invalid survey yard panel');
    const a = [ax, ay - SINK_M, az],
      b = [bx, by - SINK_M, bz],
      c = [bx, by + h, bz],
      d = [ax, ay + h, az];
    const points = [...a, ...b, ...c, ...a, ...c, ...d];
    const panel = adapt ? adapt(YARD_PANEL, points) : points;
    // At the Okhtyrka cut, omit any partial quad and its matching solid together.
    if (
      panel.length !== points.length ||
      panel[0] !== ax ||
      panel[2] !== az ||
      panel[3] !== bx ||
      panel[5] !== bz
    )
      continue;
    const batch = groups.get(kind) ?? [];
    batch.push(...panel);
    groups.set(kind, batch);
    solids?.push([ax, az, bx, bz]);
    if (code & GATE_LEAF) {
      const posts = groups.get(28) ?? [];
      const y = panel[1]!,
        top = y + h + 0.24;
      for (const [dx, dz] of [
        [0.08, 0],
        [0, 0.08],
      ] as const) {
        const p = [ax - dx, y, az - dz],
          q = [ax + dx, y, az + dz],
          r = [ax + dx, top, az + dz],
          s = [ax - dx, top, az - dz];
        posts.push(...p, ...q, ...r, ...p, ...r, ...s);
      }
      groups.set(28, posts);
    }
  }
}
