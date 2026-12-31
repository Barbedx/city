import { WALK, KERB, VERGE, SHOULDER } from './survey-walks';
// The survey uses the same material scans and ground treatment as the city.
// Mesh UVs stay in the tile's metre frame even when the viewer rebases the camera.
import { isPanel, panelUV, YARD_DRIVE, YARD_PANEL } from './survey-yards';
import { EARTH, isSign, SIGN, signUV } from './survey-signs';
import { AtlasFacade, FACADE } from './survey-facades';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import { Material } from '@babylonjs/core/Materials/material';
import { MultiMaterial } from '@babylonjs/core/Materials/multiMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { SubMesh } from '@babylonjs/core/Meshes/subMesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { GroundPlugin, GROUND_PLUGIN_NAME } from './render/ground-plugin';

const looks: Record<number, [string, string, string?]> = {
  [WALK]: ['sidewalk', '#dfd6c8', 'paving_slabs'],
  [KERB]: ['survey-kerb', '#efece0', 'concrete_ground'],
  [VERGE]: ['ground_grass_1', '#a5b184', 'grass_wild'],
  [SHOULDER]: ['road_gravel', '#c7b496', 'gravel'],
  [YARD_PANEL]: ['survey-fence', '#ffffff'],
  [YARD_DRIVE]: ['survey-drive', '#cebfa9', 'gravel'],
  [FACADE]: ['survey-urban', '#ffffff'],
  [SIGN]: ['survey-sign', '#ffffff'],
  [EARTH]: ['road_dirt', '#cdbda3', 'dirt_road'],
  0: ['ground_grass_1', '#a5b184', 'grass_wild'],
  1: ['green_forest', '#677b52', 'grass_wild'],
  2: ['survey-stream', '#638183'],
  3: ['survey-water', '#668b90'],
  4: ['road_gravel', '#cabb9e', 'gravel'],
  5: ['asphalt_plain', '#bfc2c2', 'asphalt_main'],
  6: ['asphalt_plain', '#c5cac7', 'asphalt_old'],
  7: ['survey-facade', '#d9ccb4', 'plaster_smooth'],
  9: ['survey-paint', '#eee9d7'],
  10: ['survey-white-post', '#eae7d8'],
  11: ['survey-black-post', '#323a36'],
  12: ['ground_grass_1', '#a5b184', 'grass_wild'],
  14: ['survey-slate', '#abaeb1', 'roof_slate'],
  15: ['survey-metal-red', '#b66a51', 'roof_metal_tile'],
  16: ['survey-metal-brown', '#9b7862', 'roof_metal_tile'],
  17: ['survey-metal-green', '#718f73', 'roof_seam'],
  18: ['survey-metal-blue', '#6a8a9f', 'roof_seam'],
  19: ['survey-tree-bark', '#5c5741'],
  20: ['survey-leaf-warm', '#e0eac2'],
  21: ['survey-leaf-deep', '#bac9a1'],
  22: ['survey-leaf-light', '#eef2c9'],
  23: ['survey-flat-roof', '#adaba1', 'roof_felt'],
  24: ['terrain_crop', '#c6b77c', 'grass_wild'],
  25: ['terrain_furrows', '#c3a073', 'soil_garden'],
  26: ['terrain_meadow', '#aaba83', 'grass_wild'],
  27: ['terrain_orchard', '#929b72', 'grass_wild'],
  28: ['survey-painted-steel', '#575f61'],
  29: ['survey-lamp-glass', '#e6dfbc'],
  30: ['survey-bus-sign', '#547ca4'],
  32: ['survey-rail-ballast', '#77746b', 'gravel'],
  33: ['survey-rail-steel', '#7b7771'],
  31: ['ground_grass_1', '#a5b184', 'grass_wild'],
};

class SurveyFacade extends MaterialPluginBase {
  constructor(material: StandardMaterial) {
    super(material, 'SurveyFacade', 219, {});
    this._enable(true);
  }

  // Babylon keys its effect cache by plugin class, not the material name.
  override getClassName(): string {
    return 'SurveyFacade';
  }

  override getCustomCode(shaderType: string): Record<string, string> | null {
    if (shaderType !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: /* glsl */ `
        vec2 bay = vDiffuseUV;
        vec2 cell = fract(bay);
        float aa = clamp(max(fwidth(bay.x), fwidth(bay.y)), 0.002, 0.14);
        vec2 d = abs(cell - vec2(0.5, 0.56)) - vec2(0.24, 0.22);
        float glass = 1.0 - smoothstep(-aa, aa, max(d.x, d.y));
        float frame = 1.0 - smoothstep(-aa, aa, max(d.x, d.y) - 0.045);
        float mullion = 1.0 - smoothstep(0.018, 0.038 + aa, abs(cell.x - 0.5));
        float lit = fract(sin(dot(floor(bay) + floor(bay * 0.071),
          vec2(12.9898, 78.233))) * 43758.55);
        vec3 pane = mix(vec3(0.11, 0.15, 0.16), vec3(0.30, 0.36, 0.36), lit);
        pane += clamp(cell.y - 0.5, 0.0, 0.25) * vec3(0.18, 0.24, 0.28);
        baseColor.rgb = mix(baseColor.rgb, vec3(0.59, 0.53, 0.44), frame * 0.78);
        baseColor.rgb = mix(baseColor.rgb, pane, glass * (1.0 - mullion));
      `,
    };
  }
}

export interface SurveyPalette {
  scene: Scene;
  materials: MultiMaterial;
  slot(kind: number): number;
}

export function createSurveyPalette(scene: Scene): SurveyPalette {
  const materials = new MultiMaterial('survey-materials', scene);
  const slots = new Map<number, number>();
  const textures = new Map<string, Texture>();
  return {
    scene,
    materials,
    slot(kind) {
      if (isPanel(kind)) kind = YARD_PANEL;
      if (isSign(kind)) kind = SIGN;
      const existing = slots.get(kind);
      if (existing !== undefined) return existing;
      const [name, colour, scan] = looks[kind] ?? looks[0]!;
      const material = new StandardMaterial(name, scene);
      material.diffuseColor = Color3.FromHexString(colour);
      material.backFaceCulling = false;
      // Survey faces come from several exporters and do not share a winding.
      // Their explicit terrain normals always point up.
      material.twoSidedLighting = false;
      material.specularColor =
        kind === 2 || kind === 3 ? new Color3(0.3, 0.34, 0.37) : Color3.Black();
      material.specularPower = 28;
      if (scan) {
        let texture = textures.get(scan);
        if (!texture) {
          texture = new Texture(`/assets/surfaces/${scan}-small.webp`, scene);
          texture.anisotropicFilteringLevel = 4;
          textures.set(scan, texture);
        }
        material.diffuseTexture = texture;
      }
      if (kind >= 20 && kind <= 22) {
        const name = ['oak', 'linden0', 'beech'][kind - 20]!;
        const texture = new Texture(`/assets/zp-pbr/trees/${name}_diffuse.webp`, scene);
        texture.hasAlpha = true;
        texture.wrapU = texture.wrapV = Texture.CLAMP_ADDRESSMODE;
        material.diffuseTexture = texture;
        material.useAlphaFromDiffuseTexture = true;
        material.transparencyMode = Material.MATERIAL_ALPHATEST;
        material.alphaCutOff = 0.38;
      }
      if (!material.pluginManager?.getPlugin(GROUND_PLUGIN_NAME)) new GroundPlugin(material);
      if (kind === 7) new SurveyFacade(material);
      if (kind === YARD_PANEL || kind === SIGN) {
        const sheet = kind === SIGN ? 'signs' : 'fences';
        const atlas = new Texture(`/assets/survey/${sheet}.webp`, scene);
        atlas.hasAlpha = true;
        if (kind === SIGN) atlas.wrapU = Texture.CLAMP_ADDRESSMODE;
        atlas.wrapV = Texture.CLAMP_ADDRESSMODE;
        material.diffuseTexture = atlas;
        material.transparencyMode = Material.MATERIAL_ALPHATEST;
        material.useAlphaFromDiffuseTexture = true;
      }
      if (kind === FACADE) {
        material.diffuseTexture = new Texture('/assets/survey/facades.webp', scene);
        new AtlasFacade(material);
      }
      const slot = materials.subMaterials.length;
      materials.subMaterials.push(material);
      slots.set(kind, slot);
      return slot;
    },
  };
}

export type SurveyGeometry = Map<number, number[]>;

export function surveyMesh(
  name: string,
  palette: SurveyPalette,
  groups: SurveyGeometry,
  facadeUV?: number[],
): Mesh {
  const mesh = new Mesh(name, palette.scene);
  const positions: number[] = [],
    normals: number[] = [],
    uvs: number[] = [];
  const slices: { slot: number; start: number; count: number }[] = [];
  for (const [kind, points] of groups) {
    if (!points.length) continue;
    slices.push({
      slot: palette.slot(kind),
      start: positions.length / 3,
      count: points.length / 3,
    });
    for (let i = 0; i + 8 < points.length; i += 9) {
      const ax = points[i]!,
        ay = points[i + 1]!,
        az = points[i + 2]!;
      const bx = points[i + 3]! - ax,
        by = points[i + 4]! - ay,
        bz = points[i + 5]! - az;
      const cx = points[i + 6]! - ax,
        cy = points[i + 7]! - ay,
        cz = points[i + 8]! - az;
      let nx = by * cz - bz * cy,
        ny = bz * cx - bx * cz,
        nz = bx * cy - by * cx;
      const magnitude = Math.hypot(nx, ny, nz) || 1;
      if (ny < -0.01) {
        nx = -nx;
        ny = -ny;
        nz = -nz;
      }
      for (let vertex = i; vertex < i + 9; vertex += 3) {
        const x = points[vertex]!,
          y = points[vertex + 1]!,
          z = points[vertex + 2]!;
        positions.push(x, y, z);
        normals.push(nx / magnitude, ny / magnitude, nz / magnitude);
        if (kind === FACADE && facadeUV) {
          const j = (vertex / 3) * 2;
          uvs.push(facadeUV[j]!, facadeUV[j + 1]!);
        } else if (isPanel(kind)) {
          panelUV(kind, points, vertex, uvs);
        } else if (isSign(kind)) {
          signUV(kind, vertex / 3, uvs);
        } else if (kind === 7) {
          const along = (x * nz - z * nx) / magnitude;
          uvs.push(along / 3.2, (y - Math.min(ay, ay + by, ay + cy)) / 3);
        } else if (kind >= 20 && kind <= 22) {
          const corner = (vertex / 3) % 6;
          uvs.push(
            corner === 1 || corner === 2 || corner === 4 ? 1 : 0,
            corner >= 2 && corner !== 3 ? 1 : 0,
          );
        } else uvs.push(x / 4, z / 4);
      }
    }
  }
  if (!positions.length) return mesh;
  const data = new VertexData();
  data.positions = positions;
  data.normals = normals;
  data.uvs = uvs;
  data.indices = Array.from({ length: positions.length / 3 }, (_, i) => i);
  data.applyToMesh(mesh);
  mesh.material = palette.materials;
  mesh.releaseSubMeshes();
  for (const { slot, start, count } of slices) new SubMesh(slot, start, count, start, count, mesh);
  return mesh;
}
