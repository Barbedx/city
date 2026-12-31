import { WALK, WALK_FIELDS, streetProfiles } from './survey-walks';
import { PANEL_FIELDS, YARD_PANEL, yardPanels } from './survey-yards';
import { SIGN, SIGN_FIELDS, streetSigns } from './survey-signs';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { surveyMesh, type SurveyGeometry, type SurveyPalette } from './survey-materials';

const RULES = [
  'land',
  'roads',
  'buildings',
  'vegetation',
  'fields',
  'street',
  'railways',
  'facades',
  'yards',
  'walks',
  'signs',
] as const;
type Rule = (typeof RULES)[number];
export type SurveyArtIndex = Partial<Record<Rule, Record<string, string>>>;
export type SurveyArt = Awaited<ReturnType<typeof fetchSurveyArt>>;

export async function readSurveyArt(base: string, signal?: AbortSignal): Promise<SurveyArtIndex> {
  const response = await fetch(`${base}/art/index.json`, { signal, cache: 'no-cache' });
  if (!response.ok || !response.headers.get('content-type')?.includes('json')) return {};
  const value = await response.json();
  return value.version === 1 && value.rules && typeof value.rules === 'object' ? value.rules : {};
}

export async function fetchSurveyArt(
  base: string,
  index: SurveyArtIndex,
  key: string,
  signal: AbortSignal,
): Promise<Array<[Rule, ArrayBuffer]>> {
  return Promise.all(
    RULES.flatMap(rule => {
      const stamp = index[rule]?.[key];
      if (!stamp || !/^[0-9a-f]{16}$/.test(stamp)) return [];
      return [
        fetch(`${base}/art/${rule}/${key}.${stamp}.bin`, { signal }).then(async response => {
          if (!response.ok) throw new Error(`Survey artwork ${key} ${rule}: ${response.status}`);
          return [rule, await response.arrayBuffer()] as [Rule, ArrayBuffer];
        }),
      ];
    }),
  );
}

// The survey builder reserves low vegetation for shrubs. Use the same leaf
// materials and UVs as trees, but grow outwards from ground level without a bole.
const SHRUB_HEIGHT_M = 2;

function plant(
  groups: SurveyGeometry,
  x: number,
  y: number,
  z: number,
  height: number,
  seed: number,
) {
  const kind = 20 + Math.floor(seed * 3);
  const crown = groups.get(kind) ?? [];
  groups.set(kind, crown);
  if (height < SHRUB_HEIGHT_M) {
    for (let i = 0; i < 4; i++) {
      const angle = ((i + seed) * Math.PI) / 4;
      const dx = Math.cos(angle) * height * 0.64;
      const dz = Math.sin(angle) * height * 0.64;
      const top = y + height * (1 - (i % 2) * 0.15);
      const left = [x - dx, y, z - dz];
      const right = [x + dx, y, z + dz];
      const upper = [x + dx, top, z + dz];
      const other = [x - dx, top, z - dz];
      crown.push(...left, ...right, ...upper, ...left, ...upper, ...other);
    }
    return;
  }
  const trunk = groups.get(19) ?? [];
  groups.set(19, trunk);
  const radius = height * (0.2 + (seed % 0.28) * 0.35);
  const r = height * 0.025;
  for (let i = 0; i < 5; i++) {
    const a = ((i + seed) * Math.PI * 2) / 5,
      b = a + (Math.PI * 2) / 5;
    const ax = Math.cos(a),
      az = Math.sin(a),
      bx = Math.cos(b),
      bz = Math.sin(b);
    const stemA = [x + ax * r, y, z + az * r];
    const stemB = [x + bx * r, y, z + bz * r];
    const stemTop = [x, y + height * 0.7, z];
    trunk.push(...stemA, ...stemB, ...stemTop);
  }
  // Branch cards in multiple directions also show a crown from a helicopter.
  for (let i = 0; i < 12; i++) {
    const t = (i + 0.5) / 12;
    const a = (i + seed) * 2.39996;
    const span = Math.sqrt(1 - (t * 2 - 1) ** 2) * radius;
    const cx = x + Math.cos(a) * span * 0.57;
    const cy = y + height * (0.47 + t * 0.42);
    const cz = z + Math.sin(a) * span * 0.57;
    const tilt = ((i % 4) - 1.5) * 0.62;
    const w = radius * (0.68 + (i % 3) * 0.08);
    const ux = Math.cos(a) * w,
      uz = Math.sin(a) * w;
    const vx = -Math.sin(a) * Math.sin(tilt) * w;
    const vy = Math.cos(tilt) * w;
    const vz = Math.cos(a) * Math.sin(tilt) * w;
    const left = [cx - ux - vx, cy - vy, cz - uz - vz];
    const right = [cx + ux - vx, cy - vy, cz + uz - vz];
    const upper = [cx + ux + vx, cy + vy, cz + uz + vz];
    const other = [cx - ux + vx, cy + vy, cz - uz + vz];
    crown.push(...left, ...right, ...upper, ...left, ...upper, ...other);
  }
}

export function addSurveyArt(
  parent: Mesh,
  palette: SurveyPalette,
  art: SurveyArt,
  adapt?: (kind: number, positions: number[]) => number[],
  solids?: number[][],
): void {
  const groups = decodeSurveyArt(art, adapt, solids);
  if (groups.size) surveyMesh(`${parent.name}/art`, palette, groups).parent = parent;
}

export function decodeSurveyArt(
  art: SurveyArt,
  adapt?: (kind: number, positions: number[]) => number[],
  solids?: number[][],
) {
  const groups: SurveyGeometry = new Map();
  const panels: Uint16Array[] = [];
  const signs: Uint16Array[] = [];
  for (const [rule, buffer] of art) {
    if (rule === 'facades') continue;
    const view = new DataView(buffer);
    for (let offset = 0; offset < buffer.byteLength;) {
      const kind = view.getUint32(offset, true),
        count = view.getUint32(offset + 4, true);
      offset += 8;
      if ((rule === 'walks') !== (kind === WALK) || !count) throw Error('Invalid survey rule');
      const fields =
        kind === WALK ? WALK_FIELDS : kind === 13 ? 5 : kind === YARD_PANEL ? PANEL_FIELDS : kind === SIGN ? SIGN_FIELDS : 3; // prettier-ignore
      if (offset + fields * count * 2 > buffer.byteLength)
        throw new Error('Invalid survey artwork');
      const values = new Uint16Array(buffer, offset, fields * count);
      if (kind === WALK) streetProfiles(groups, values);
      else if (kind === YARD_PANEL) panels.push(values);
      else if (kind === SIGN) signs.push(values);
      else if (kind === 13) {
        for (let i = 0; i < values.length; i += fields)
          plant(
            groups,
            values[i]! / 50,
            values[i + 1]! / 100,
            values[i + 2]! / 50,
            values[i + 3]! / 100,
            Math.min(0.999, values[i + 4]! / 1000),
          );
      } else
        groups.set(
          kind,
          Array.from(values, (v, i) => v / (i % 3 === 1 ? 100 : 50)),
        );
      offset += values.byteLength;
    }
  }
  if (adapt) for (const [kind, points] of groups) groups.set(kind, adapt(kind, points));
  for (const rows of panels) yardPanels(groups, rows, adapt, solids);
  for (const rows of signs) streetSigns(groups, rows, adapt);
  return groups;
}

export async function fetchSurveyTile(
  base: string,
  physical: boolean,
  index: SurveyArtIndex,
  key: string,
  signal: AbortSignal,
) {
  const bytes = physical
    ? fetch(`${base}/${key}.bin`, { cache: 'no-cache', signal }).then(response => {
        if (!response.ok) throw new Error(`Survey tile ${key}: ${response.status}`);
        return response.arrayBuffer();
      })
    : null;
  const art = fetchSurveyArt(base, index, key, signal).catch(error => {
    if (!signal.aborted) console.warn(error);
    return [] as SurveyArt;
  });
  return Promise.all([bytes, art]);
}
