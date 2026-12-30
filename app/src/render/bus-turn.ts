// Draws a share of the pixels of a mesh, for the moment when the near and the road body of a bus
// change places. The share is a uniform: another material would leave the bus out while it compiles.
import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { SubMesh } from '@babylonjs/core/Meshes/subMesh';
import type { Scene } from '@babylonjs/core/scene';
import { registerPerMeshPlugin, type PerMeshPlugin } from './fast-draws';
import { LEVEL_NOISE_GLSL } from './level-turn';

const PRIORITY = 235;

/** Above zero the share of a mesh that comes, below it that of one that goes. */
const shares = new WeakMap<AbstractMesh, number>();

export class SharePlugin extends MaterialPluginBase implements PerMeshPlugin {
  constructor(material: StandardMaterial) {
    super(material, 'BusShare', PRIORITY);
    this.registerForExtraEvents = true; // hardBindForSubMesh
    registerPerMeshPlugin(material, this);
    this._enable(true);
  }

  override getClassName(): string {
    return 'SharePlugin';
  }

  override getUniforms() {
    return { externalUniforms: ['busShare'] };
  }

  override hardBindForSubMesh(
    ubo: UniformBuffer,
    scene: Scene,
    _engine: AbstractEngine,
    part: SubMesh,
  ): void {
    this.bindMesh(ubo, scene, part);
  }

  readsMesh(): boolean {
    return true;
  }

  bindMesh(_ubo: UniformBuffer, _scene: Scene, part: SubMesh): void {
    part.effect?.setFloat('busShare', shares.get(part.getMesh()) ?? 1);
  }

  override getCustomCode(shaderType: string): Record<string, string> | null {
    if (shaderType !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: 'uniform float busShare;',
      CUSTOM_FRAGMENT_MAIN_BEGIN: /* glsl */ `
float busTurn = ${LEVEL_NOISE_GLSL};
if (busShare > 0.0 ? busTurn >= busShare : busTurn < 1.0 + busShare) discard;
`,
    };
  }
}

/** Lets every mesh with this material be drawn in part. */
export function turnsInPixels(material: StandardMaterial): void {
  new SharePlugin(material);
}

/** Draws the share `coming` (0 … 1) of a mesh, or what another one with that share leaves of it. */
export function showShare(mesh: AbstractMesh, coming: number, leaving: boolean): void {
  shares.set(mesh, leaving ? Math.min(coming - 1, -0.001) : Math.max(coming, 0.001));
}

/** Draws all of a mesh again. */
export function showWhole(mesh: AbstractMesh): void {
  shares.delete(mesh);
}

/** Babylon leaves out a mesh while its shader is being compiled. */
export const compiling = (mesh: AbstractMesh): boolean =>
  mesh.subMeshes.some(({ effect }) => effect && !effect.isReady());
