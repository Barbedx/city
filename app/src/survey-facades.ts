import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { SurveyArt } from './survey-art';
import type { SurveyGeometry } from './survey-materials';

// art_facades.py: one code per non-horizontal triangle, in physical layer 7 order.
export const FACADE = 34;
export function facadeCodes(art: SurveyArt): Uint16Array | undefined {
  const bytes = art.find(([name]) => name === 'facades')?.[1];
  if (!bytes) return;
  const view = new DataView(bytes);
  if (
    bytes.byteLength < 8 ||
    view.getUint32(0, true) !== FACADE ||
    8 + view.getUint32(4, true) * 2 !== bytes.byteLength
  )
    throw Error('Invalid survey facade layer');
  return new Uint16Array(bytes, 8);
}

const BASEMENT_M = 0.5;
const BAY_M = 3.4;
// 1–60 are storeys. The service code selects a non-residential bay layout.
export const SERVICE = 61;
export const SERVICE_STYLES = 6;
const INDUSTRIAL_BAY_M = 5;
const SERVICE_ROW = 8;
// Both exporters emit A,B,topA and topA,B,topB. Use the whole quad, not a
// triangle-local origin: otherwise doors and balcony stacks split on slopes.
export function dressWalls(groups: SurveyGeometry, codes: Uint16Array) {
  const points = groups.get(7);
  // Fitting the Okhtyrka seam can clip walls. Never shift ids onto unrelated faces.
  if (!points || points.length !== codes.length * 9 || codes.length % 2) return;
  const legacy: number[] = [],
    styled: number[] = [],
    uv: number[] = [];
  for (let i = 0; i < points.length; i += 18) {
    const code = codes[i / 9]!,
      field = (code >> 4) & 63,
      style = code & 7;
    const length = Math.hypot(points[i + 3]! - points[i]!, points[i + 5]! - points[i + 2]!);
    const base = (points[i + 1]! + points[i + 4]!) / 2 + BASEMENT_M;
    const height = points[i + 7]! - base;
    const service = field === SERVICE && style < SERVICE_STYLES;
    const industrial = service && (style === 2 || style === 3);
    const pitch = industrial ? INDUSTRIAL_BAY_M : BAY_M;
    const levels = service ? Math.max(1, Math.round(height / pitch)) : field;
    if (
      !levels ||
      codes[i / 9 + 1] !== code ||
      length < 1.6 ||
      height < levels * 1.7 ||
      (!service && height > levels * 6) ||
      levels > 60
    ) {
      legacy.push(...points.slice(i, i + 18));
      continue;
    }
    const bays = Math.min(240, Math.max(1, Math.round(length / pitch)));
    const door = (code & 8) !== 0;
    // Integer bands carry the variant and row without adding a vertex buffer.
    // Keep the door in bay zero. On even fronts use the right central bay
    // rather than stretching a single door panel across a two-bay facade.
    const u = 256 * (((code >> 10) % 16) * 2 + Number(door)) + 128 + (bays % 2) * 0.5;
    const v = 128 * (service ? SERVICE_ROW + style : style) + 4;
    for (let k = 0; k < 6; k++) {
      const j = i + k * 3;
      styled.push(points[j]!, points[j + 1]!, points[j + 2]!);
      const right = k === 1 || k === 4 || k === 5;
      uv.push(u + (right ? 0.5 : -0.5) * bays, v + ((points[j + 1]! - base) * levels) / height);
    }
  }
  groups.set(7, legacy);
  groups.set(FACADE, styled);
  return uv;
}

export class AtlasFacade extends MaterialPluginBase {
  constructor(material: StandardMaterial) {
    super(material, 'SurveyAtlas', 219, {});
    this._enable(true);
  }
  // Babylon keys its effect cache by plugin class, not the material name.
  override getClassName(): string {
    return 'AtlasFacade';
  }

  override getCustomCode(stage: string): Record<string, string> | null {
    if (stage !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: /* glsl */ `
      vec2 band = floor(vDiffuseUV / vec2(256.,128.));
      vec2 bay = vDiffuseUV - band*vec2(256.,128.) - vec2(128.,4.);
      float seed = floor(band.x*0.5);
      float row = band.y;
      float column = floor(bay.x);
      float level = floor(bay.y);
      bool entry = mod(band.x,2.) > 0.5 && column == 0. && level <= 0.;
      float unit = mod(column*7. + level*3. + seed, 11.);
      float variant = mod(unit, 3.);
      if(row < 4.) {
        bool balcony = level > 0. && mod(column + seed, 4.) == 1.;
        variant = balcony ? 2. : step(7., unit);
      }
      if(entry) variant = 3.;
      bool paintGate = false;
      if (row >= 8.) {
        // Service rows: red brick, timber, silicate works and metal warehouse.
        // 12 repeats gates on the long front; 13 uses brick for a shed.
        bool gates = row == 12. && mod(band.x,2.) > 0.5 && level <= 0.;
        bool shed = row == 9. || row == 13.;
        bool works = row == 10.;
        variant = step(works ? 3. : 9., unit);
        if (entry || gates) variant = shed ? 2. : 3.;
        if (row >= 12.) row = 8.;
        paintGate = row == 8. && variant == 3.;
      }
      vec2 scale = vec2(0.25,1./12.);
      vec2 cell = fract(bay);
      if (bay.y < 0.) cell.y = 0.;
      vec2 pos = (vec2(variant,11.-row) + mix(vec2(0.035),vec2(0.965),cell))*scale;
      #if __VERSION__ >= 300
        vec2 dx = dFdx(vDiffuseUV)*scale;
        vec2 dy = dFdy(vDiffuseUV)*scale;
        baseColor.rgb = textureGrad(diffuseSampler,pos,dx,dy).rgb;
      #else
        baseColor.rgb = texture2D(diffuseSampler,pos).rgb;
      #endif
      // The NB3 blue steel gate is cooler than the surrounding red brick.
      // Vary the paint per bay while retaining hinges, rust and mortar.
      if (paintGate) {
        float paint = smoothstep(0.01, 0.08, baseColor.b - baseColor.r);
        vec3 tint = unit < 3. ? vec3(0.80,1.,0.64) :
                    unit < 5. ? vec3(1.40,0.72,0.53) :
                    unit < 7. ? vec3(1.18,1.,0.83) : vec3(1.);
        baseColor.rgb *= mix(vec3(1.), tint, paint);
      }
      baseColor.rgb *= 0.94 + mod(seed,5.) * 0.026;
    `,
    };
  }
}
