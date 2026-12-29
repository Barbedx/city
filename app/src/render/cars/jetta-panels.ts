import type { CarGeometryData } from '../../traffic/car-wheels';

// Leave room in 15k for the tyres, cabin, working wipers, trim and lamps.
const SHEET_TRIANGLES = 7000;
const ERROR_M = 0.009;

/** Collapse flat patches after rounding the silhouette, keeping the atlas seams and materials. */
export async function jettaPanels(body: CarGeometryData): Promise<CarGeometryData> {
  const { MeshoptSimplifier } = await import('meshoptimizer/simplifier');
  await MeshoptSimplifier.ready;
  const { positions, normals, uvs, colours } = body;
  const attrs = new Float32Array(positions.length * 2);
  for (let i = 0; i < positions.length / 3; i++) {
    for (let k = 0; k < 3; k++) attrs[6 * i + k] = normals[3 * i + k]!;
    attrs[6 * i + 3] = uvs?.[2 * i] ?? 0;
    attrs[6 * i + 4] = uvs?.[2 * i + 1] ?? 0;
    attrs[6 * i + 5] = colours[4 * i + 3]!;
  }
  const [indices] = MeshoptSimplifier.simplifyWithAttributes(
    body.indices as Uint32Array<ArrayBuffer>,
    positions,
    3,
    attrs,
    6,
    [0.027, 0.027, 0.027, 0.4, 0.4, 1],
    null,
    3 * SHEET_TRIANGLES,
    ERROR_M,
    ['ErrorAbsolute'],
  );
  return { ...body, indices };
}
