// Three LED boards and both number plates share a draw. Changing the destination
// only repaints the small sign texture, without rebuilding a bus or its shadows.
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { busNeedles } from './bus-instruments';
import { SHAPES, type BusShape } from '../bus/seats';
import type { BusKind } from '../bus/types';
import { weatherNow } from '../weather/state';
import { wipers } from './bus-wipers';
import { filaments } from './bus-lamps';
import { PLATE_OUT_M } from './bus-trim';
import { rake, vanCrownM } from './bus-windows';
import { boardSurface } from './bus-board';

const WIDTH_PX = 512;
const HEIGHT_PX = 128;
type Panel = readonly [left: number, top: number, width: number, height: number];
const FRONT: Panel = [4, 4, 372, 56];
const SIDE: Panel = [4, 68, 360, 56];
const BACK: Panel = [372, 68, 136, 56];
const PLATE: Panel = [384, 16, 124, 28];

function faces({ width, length, floor, height, van }: BusShape) {
  const positions: number[] = [],
    normals: number[] = [],
    indices: number[] = [],
    uvs: number[] = [];
  function panel(
    [l, t, w, h]: Panel,
    x: number,
    y: number,
    z: number,
    nx: number,
    nz: number,
    span: number,
    tall: number,
  ) {
    const first = positions.length / 3;
    for (const [u, v] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ] as const) {
      // Local right is up cross the outward normal, in a right-handed world.
      const along = (u - 0.5) * span;
      positions.push(x + nz * along, y + (0.5 - v) * tall, z - nx * along);
      normals.push(nx, 0, nz);
      uvs.push((l + u * w) / WIDTH_PX, 1 - (t + v * h) / HEIGHT_PX);
    }
    indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }
  const end = length / 2 + 0.022;
  const top = height - 0.237;
  if (van) {
    const crown = vanCrownM(length);
    panel(FRONT, 0, 2.29, -end + crown, 0, -1, 1.32, 0.196);
    panel(BACK, 0.55, 2.29, end, 0, 1, 0.41, 0.175);
    for (const side of [-1, 1]) panel(PLATE, 0, 0.39, side * end, 0, side, 0.49, 0.108);
  } else {
    panel(FRONT, 0, top, -end, 0, -1, 1.94, 0.264);
    panel(SIDE, width / 2 + 0.011, top, -1.8, 1, 0, 1.63, 0.261);
    panel(BACK, 0.6, top, end, 0, 1, 0.6, 0.264);
    for (const side of [-1, 1])
      panel(PLATE, 0, floor - 0.103, side * (length / 2 + PLATE_OUT_M), 0, side, 0.49, 0.108);
  }
  const data = new VertexData();
  data.positions = positions;
  data.normals = normals;
  data.indices = indices;
  data.uvs = uvs;
  return data;
}

export function busSigns(root: Mesh, kind: BusKind, number: string, towards: string) {
  const shape = SHAPES[kind];
  const scene = root.getScene();
  const signs = new Mesh('bus/signs', scene);
  signs.parent = root;
  const data = faces(shape);
  const u = 447 / WIDTH_PX,
    v = 1 - 53 / HEIGHT_PX;
  const blades = wipers(data, shape, u, v);
  const pointers = busNeedles(data, kind, u, v);
  const bulbs = filaments(data, shape, u, v);
  if (!shape.van) rake(data, shape);
  blades.park();
  pointers.park();
  data.applyToMesh(signs, true);
  bulbs(signs, false);
  const texture = new DynamicTexture(
    signs.name,
    { width: WIDTH_PX, height: HEIGHT_PX },
    scene,
    true,
  );
  const surface = boardSurface(signs, texture);
  surface.diffuseColor.setAll(0.28);
  const pen = texture.getContext() as CanvasRenderingContext2D;
  function text([x, y, w, h]: Panel, value: string) {
    pen.fillStyle = '#ffb52e';
    pen.font = 'bold 43px sans-serif';
    pen.fillText(value, x + w / 2, y + h * 0.54, w - 18);
  }
  function change(destination: string) {
    pen.fillStyle = '#101419';
    pen.fillRect(0, 0, WIDTH_PX, HEIGHT_PX);
    pen.textBaseline = 'middle';
    pen.textAlign = 'center';
    const line = (number + ' ' + destination).trim();
    text(FRONT, line);
    text(SIDE, line);
    text(BACK, number);
    // Fictitious fleet plate, like the cars' ГЕРОЙ numbers.
    const [x, y, w, h] = PLATE;
    pen.fillStyle = '#ffcb32';
    pen.fillRect(x + 1, y + 1, w - 2, h - 2);
    pen.fillStyle = '#fff';
    pen.fillRect(423, 46, 48, 14);
    pen.fillStyle = '#1560b1';
    pen.fillRect(x + 1, y + 1, 10, h - 2);
    pen.fillStyle = '#ffda32';
    pen.fillRect(x + 3, y + 8, 6, 3);
    pen.fillStyle = '#15171a';
    pen.font = 'bold 22px sans-serif';
    pen.fillText('РЕЙС ' + number, x + w / 2 + 5, y + h * 0.54, w - 18);
    texture.update(true);
  }
  change(towards);
  return {
    change,
    update(night: boolean, speed?: number, throttle?: number) {
      const rain = weatherNow.kind === 'rain';
      bulbs(signs, night || rain || weatherNow.kind === 'fog', speed);
      const swept = blades.update(signs, root, rain && speed !== undefined);
      if (pointers.update(root, speed, throttle) || swept)
        signs.updateVerticesData('position', data.positions!);
    },
  };
}
