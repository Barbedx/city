// One greyscale detail map for every cabin. Tint the cloth with the livery's
// vertex colours. The unmapped fittings sample the white corner.
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { Scene } from '@babylonjs/core/scene';
import { busScales, DASH } from './bus-instruments';
import { turnsInPixels } from './bus-turn';
import type { Patch } from './bus-details';

const SIDE_PX = 256;
export const CLOTH: Patch = [12 / SIDE_PX, 80 / SIDE_PX, 112 / SIDE_PX, 164 / SIDE_PX];
// The instrument panel faces backwards. Its local top points to the floor.
export const INSTRUMENTS: Patch = [
  16 / SIDE_PX,
  64 / SIDE_PX,
  DASH.widthPx / SIDE_PX,
  -DASH.heightPx / SIDE_PX,
];

function swatch(pen: CanvasRenderingContext2D) {
  pen.fillStyle = '#fff';
  pen.fillRect(0, 0, SIDE_PX, SIDE_PX);
  pen.fillStyle = '#e3ded9';
  pen.fillRect(8, 8, 121, 174);
  for (let row = 0; row < 9; row++)
    for (let i = 0; i < 6; i++) {
      const x = 18 + 18 * i + (row % 2) * 8,
        y = 17 + 19 * row;
      pen.fillStyle = '#746a68';
      for (let j = 0; j < 7; j++) {
        const angle = ((j + row) * Math.PI) / 5;
        pen.fillRect(x + Math.cos(angle) * 4, y + Math.sin(angle) * 4, 2.7, 2.7);
      }
      pen.fillStyle = '#fefefe';
      pen.fillRect(x - 4, y + 6, 3, 2);
      pen.fillRect(x + 6, y - 5, 2, 2);
    }
  for (let y = 8; y < 181; y += 3) {
    pen.fillStyle = 'rgba(0,0,0,.07)';
    pen.fillRect(8, y, 121, 1);
  }
  pen.fillStyle = '#111721';
  pen.fillRect(12, 188, 234, 64);
  for (const [x, r, start] of [
    [37, 14, 2],
    [219, 14, 9],
  ] as const) {
    for (let n = 0; n < 27; n++) {
      const a = 2.32 + n * 0.18;
      pen.fillStyle = n > 22 ? '#ed6237' : '#f3edc6';
      for (let j = 0; j < (n % 3 === 0 ? 5 : 2); j++)
        pen.fillRect(x + (r - j) * Math.cos(a), 219 + (r - j) * Math.sin(a), 1.6, 1.6);
    }
    const a = 2.32 + start * 0.18;
    pen.fillStyle = '#ff4838';
    for (let n = 0; n < r - 3; n++)
      pen.fillRect(x + n * Math.cos(a), 219 + n * Math.sin(a), 2.1, 2.1);
  }
  busScales(pen);
  pen.fillStyle = '#8cba94';
  pen.fillRect(110, 206, 36, 26);
  pen.fillStyle = '#1f3839';
  pen.font = 'bold 11px monospace';
  pen.fillText('24.0V', 112, 218, 32);
  pen.fillText('14827', 112, 229, 32);
}

const cabins = new WeakMap<Scene, StandardMaterial>();
export function cabinMaterial(scene: Scene) {
  let material = cabins.get(scene);
  if (!material) {
    material = new StandardMaterial('bus/cabin', scene);
    const texture = new DynamicTexture('bus/cloth', SIDE_PX, scene, true);
    swatch(texture.getContext() as CanvasRenderingContext2D);
    texture.wrapU = texture.wrapV = Texture.CLAMP_ADDRESSMODE;
    texture.update(true);
    material.diffuseTexture = texture;
    material.emissiveColor = new Color3(0.1, 0.105, 0.12);
    material.specularColor = new Color3(0.044, 0.045, 0.046);
    material.backFaceCulling = false;
    turnsInPixels(material);
    cabins.set(scene, material);
  }
  return material;
}
