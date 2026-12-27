import type { CarKind, CarRole, Dimensions, Wheel } from './types';

interface CityModel extends Dimensions {
  id: string;
  name: string;
  kind: CarKind;
  role: CarRole;
  weight?: number;
  file: string;
  bytes: number;
  sha256: string;
  credits: string;
  levels: number[];
  paint?: [number, number, number];
  wheels?: { front: Wheel; rear: Wheel };
}

const record = (value: unknown): Record<string, unknown> | undefined =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;

const nonEmpty = (value: unknown): value is string =>
  typeof value === 'string' && value.trim() !== '';

const finite = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

const positive = (value: unknown): value is number => finite(value) && value > 0;
const count = (value: unknown): value is number => positive(value) && Number.isSafeInteger(value);

function parseWheel(value: unknown): Wheel | undefined {
  const { x, z, radius, width } = record(value) ?? {};
  if (positive(x) && finite(z) && positive(radius) && positive(width))
    return { x, z, radius, width };
}

function parseModel(value: unknown, index: number): CityModel {
  const {
    id,
    name,
    kind,
    role,
    weight,
    file,
    bytes,
    sha256,
    credits,
    length,
    width,
    height,
    triangles,
    levels,
    paint,
    wheels,
  } = record(value) ?? {};
  const invalid = (field: string): never => {
    const row = nonEmpty(id) ? `${index} (${id})` : String(index);
    throw new TypeError(`Invalid City car manifest row ${row}: ${field}`);
  };

  if (
    !nonEmpty(id) ||
    !nonEmpty(name) ||
    (kind !== 'sedan' && kind !== 'hatchback' && kind !== 'van') ||
    (role !== 'car' && role !== 'bus' && role !== 'hero' && role !== 'police')
  )
    return invalid('identity');

  if (
    !nonEmpty(file) ||
    !/^[a-z0-9][a-z0-9._-]*\.glb$/i.test(file) ||
    !count(bytes) ||
    !nonEmpty(sha256) ||
    !/^[0-9a-f]{64}$/.test(sha256) ||
    !nonEmpty(credits)
  )
    return invalid('asset');

  if (!positive(length) || !positive(width) || !positive(height)) return invalid('dimensions');

  if (
    !count(triangles) ||
    !Array.isArray(levels) ||
    levels[0] !== triangles ||
    ![...levels].every(count) ||
    levels.some((level, i) => i > 0 && level > levels[i - 1])
  )
    return invalid('LOD counts');

  const model: CityModel = {
    id,
    name,
    kind,
    role,
    length,
    width,
    height,
    file,
    bytes,
    sha256,
    credits,
    levels: [...levels],
  };
  if (weight !== undefined) {
    if (!count(weight)) return invalid('weight');
    model.weight = weight;
  }
  if (paint !== undefined) {
    if (!Array.isArray(paint) || paint.length !== 3) return invalid('paint');
    const [r, g, b]: unknown[] = paint;
    if (!finite(r) || !finite(g) || !finite(b) || [r, g, b].some(v => v < 0 || v > 1))
      return invalid('paint');
    model.paint = [r, g, b];
  }
  if (wheels !== undefined) {
    const axles = record(wheels);
    const front = parseWheel(axles?.front);
    const rear = parseWheel(axles?.rear);
    if (!front || !rear || front.z >= rear.z) return invalid('wheels');
    model.wheels = { front, rear };
  }
  return model;
}

export function parseCityManifest(value: unknown): { license: string; models: CityModel[] } {
  const { version, license, models } = record(value) ?? {};
  if (version !== 1) throw new TypeError('Expected City car manifest version 1');
  if (!nonEmpty(license) || !Array.isArray(models) || models.length === 0)
    throw new TypeError('Expected a license notice and models in the City car manifest');

  const ids = new Set<string>();
  const parsed = Array.from(models, (row, index) => {
    const model = parseModel(row, index);
    if (ids.has(model.id)) throw new TypeError(`Duplicate City car id: ${model.id}`);
    ids.add(model.id);
    return model;
  });
  return { license, models: parsed };
}
