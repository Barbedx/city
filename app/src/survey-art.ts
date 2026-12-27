import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { surveyMesh, type SurveyGeometry, type SurveyPalette } from './survey-materials';

const RULES = ['land', 'roads', 'buildings', 'vegetation', 'fields', 'street', 'railways'] as const;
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

function plant(
  groups: SurveyGeometry,
  x: number,
  y: number,
  z: number,
  height: number,
  seed: number,
) {
  const trunk = groups.get(19) ?? [];
  groups.set(19, trunk);
  const radius = height * (0.2 + (seed % 0.28) * 0.35);
  const crown = groups.get(20 + Math.floor(seed * 3)) ?? [];
  groups.set(20 + Math.floor(seed * 3), crown);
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
): void {
  const groups: SurveyGeometry = new Map();
  for (const [, buffer] of art) {
    const view = new DataView(buffer);
    for (let offset = 0; offset < buffer.byteLength;) {
      const kind = view.getUint32(offset, true),
        count = view.getUint32(offset + 4, true);
      offset += 8;
      const fields = kind === 13 ? 5 : 3;
      if (offset + fields * count * 2 > buffer.byteLength)
        throw new Error('Invalid survey artwork');
      const values = new Uint16Array(buffer, offset, fields * count);
      if (kind === 13) {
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
  if (groups.size) surveyMesh(`${parent.name}/art`, palette, groups).parent = parent;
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
