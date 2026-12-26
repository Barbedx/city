import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import type { Scene } from '@babylonjs/core/scene';
import { drawPattern, drawPrint } from './humans-prints';
import type { PlayerLook } from './player-look';
import { ART_ATLAS_CELL, ART_ATLAS_COLUMNS, ART_ATLAS_PAD, ART_SLOTS } from './wardrobe-art';

const SOURCE_SIDE = 512;
const ATLAS_CONTENT = ART_ATLAS_CELL - 2 * ART_ATLAS_PAD;

export function createPlayerArtTexture(scene: Scene) {
  const atlas = document.createElement('canvas');
  atlas.width = ART_ATLAS_CELL * ART_ATLAS_COLUMNS;
  atlas.height = ART_ATLAS_CELL * ART_SLOTS.length;
  const target = atlas.getContext('2d')!;
  const scratch = document.createElement('canvas');
  scratch.width = scratch.height = SOURCE_SIDE;
  const source = scratch.getContext('2d')!;
  const texture = new DynamicTexture('civilian-wardrobe-art', atlas, scene, false);
  texture.hasAlpha = true;
  let current = '';

  return {
    texture,
    update(art: NonNullable<PlayerLook['art']>) {
      const key = JSON.stringify(art);
      if (key === current) return;
      current = key;
      target.clearRect(0, 0, atlas.width, atlas.height);
      const cell = (row: number, column: number): void => {
        target.drawImage(
          scratch,
          column * ART_ATLAS_CELL + ART_ATLAS_PAD,
          row * ART_ATLAS_CELL + ART_ATLAS_PAD,
          ATLAS_CONTENT,
          ATLAS_CONTENT,
        );
      };
      ART_SLOTS.forEach((slot, row) => {
        const style = art[slot];
        if (!style) return;
        const { pattern, ink, trim } = style;
        if (pattern !== 'none') {
          source.clearRect(0, 0, SOURCE_SIDE, SOURCE_SIDE);
          drawPattern(source, pattern, 'rgba(0,0,0,0)', trim);
          cell(row, 0);
        }
        for (const [id, text, column] of [
          [style.front, style.frontText, 1],
          [style.back, style.backText, 2],
        ] as const) {
          if (id === 'none' && !text) continue;
          drawPrint(source, { id, text, color: ink, color2: trim });
          cell(row, column);
        }
      });
      texture.update(false);
    },
  };
}
