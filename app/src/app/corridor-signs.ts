import { Color3 } from '@babylonjs/core/Maths/math.color';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder';
import type { Scene } from '@babylonjs/core/scene';
import { keyAt } from '../survey-tile';
import {
  corridorAtlas,
  corridorPlaces,
  insideCorridorPlace,
  CorridorRoute,
  corridorRoutes,
  type RoutePoint,
} from './corridor-navigation';

type Sign = {
  x: number;
  z: number;
  yaw: number;
  road: RoutePoint;
  text: string;
  kind: 'entry' | 'exit' | 'direction';
};
const ROAD_EDGE_M = 7.7;
const SIGN_BASE_M = 1.8;

function place(road: RoutePoint, text: string, kind: Sign['kind'], reverse = false): Sign {
  const yaw = road.yaw + (reverse ? Math.PI : 0);
  return {
    road,
    yaw,
    text,
    kind,
    x: road.x + Math.cos(yaw) * ROAD_EDGE_M,
    z: road.z - Math.sin(yaw) * ROAD_EDGE_M,
  };
}

export function planSigns(id: string, destination: string): Sign[] {
  const route = corridorRoutes[id];
  const atlas = corridorAtlas[id];
  if (!route || !atlas) return [];
  const signs: Sign[] = [];
  const directionSign = (p: RoutePoint, name: string, text: string, reverse = false) => {
    const sign = place(p, text, 'direction', reverse);
    if (
      !corridorPlaces.some(town => town.name === name && insideCorridorPlace(town, sign.x, sign.z))
    )
      signs.push(sign);
  };
  for (const town of corridorPlaces) {
    if (town.corridor !== id) continue;
    const branch = atlas.access?.[town.name];
    const townRoad = branch && branch.length >= 2 ? new CorridorRoute(branch) : route;
    const peak = townRoad.nearest(town.x, town.z);
    const inside = (m: number) => {
      const p = townRoad.at(m);
      return insideCorridorPlace(town, p.x, p.z);
    };
    if (!inside(peak.metres)) continue;
    for (const direction of [-1, 1] as const) {
      let edge = peak.metres;
      while (edge > 0 && edge < townRoad.length && inside(edge)) edge += direction * 5;
      if (edge <= 0 || edge >= townRoad.length) continue;
      signs.push(place(townRoad.at(edge - 8), town.name, direction < 0 ? 'entry' : 'exit'));
      signs.push(place(townRoad.at(edge + 8), town.name, direction < 0 ? 'exit' : 'entry', true));
    }
  }
  for (let km = 25; km * 1000 < route.length; km += 5) {
    const m = km * 1000;
    directionSign(
      route.at(m),
      destination,
      `↑  ${destination} ${Math.round((route.length - m) / 1000)} км`,
    );
    directionSign(route.at(m + 25), 'Охтирка', `↑  Охтирка ${km} км`, true);
  }
  for (let i = 1; i < route.segments.length; i++) {
    const m = route.segments[i]!.start;
    if (m < 21500 || m > route.length - 250) continue;
    const incoming = route.at(m - 25),
      outgoing = route.at(m + 25);
    const bend = Math.atan2(
      Math.sin(outgoing.yaw - incoming.yaw),
      Math.cos(outgoing.yaw - incoming.yaw),
    );
    if (Math.abs(bend) < 0.65) continue;
    const previous = signs.find(
      s => s.kind === 'direction' && Math.abs(m - 100 - s.road.metres) < 160,
    );
    if (!previous)
      directionSign(
        route.at(m - 100),
        destination,
        `${bend > 0 ? '←' : '→'}  ${destination} ${Math.round((route.length - m) / 1000)} км`,
      );
  }
  for (const [name, branch] of Object.entries(atlas.access ?? {})) {
    if (branch.length < 2) continue;
    const start = branch[0]!,
      next = branch[1]!;
    const junction = route.nearest(start[0], start[1]);
    if (junction.distance > 5) continue;
    const bearing = Math.atan2(start[0] - next[0], start[1] - next[1]);
    const arrow = (yaw: number) => {
      const relative = Math.atan2(Math.sin(bearing - yaw), Math.cos(bearing - yaw));
      return Math.abs(relative) < 0.35 ? '↑' : relative > 0 ? '←' : '→';
    };
    const km = Math.max(
      1,
      Math.round(
        branch
          .slice(1)
          .reduce(
            (length, [x, z], i) => length + Math.hypot(x - branch[i]![0], z - branch[i]![1]),
            0,
          ) / 1000,
      ),
    );
    const before = route.at(junction.metres - 85),
      after = route.at(junction.metres + 85);
    directionSign(before, name, `${arrow(before.yaw)} ${name} ${km} км`);
    directionSign(after, name, `${arrow(after.yaw + Math.PI)} ${name} ${km} км`, true);
  }
  return signs;
}

export function createCorridorSigns(scene: Scene, id: string, destination: string) {
  const plans = planSigns(id, destination);
  const shown = new Map<string, (() => void)[]>();
  const remove = (key: string) => {
    shown.get(key)?.forEach(dispose => dispose());
    shown.delete(key);
  };

  return {
    load(key: string, heightAt: (x: number, z: number) => number | null) {
      const signs = plans.filter(s => keyAt(s.x, s.z) === key);
      if (!signs.length) return;
      const dispose: (() => void)[] = [];
      shown.set(key, dispose);
      for (const sign of signs) {
        const ground = heightAt(sign.x, sign.z) ?? heightAt(sign.road.x, sign.road.z);
        if (ground === null) continue;
        const direction = sign.kind === 'direction';
        const width = Math.max(2.4, Math.min(4.8, sign.text.length * 0.23));
        const height = direction ? 0.94 : 0.64;
        const material = new StandardMaterial('route-sign', scene);
        const texture = new DynamicTexture(
          'route-sign-face',
          { width: 512, height: 128 },
          scene,
          true,
        );
        const ctx = texture.getContext() as CanvasRenderingContext2D;
        ctx.fillStyle = direction ? '#074997' : '#fff';
        ctx.fillRect(0, 0, 512, 128);
        ctx.lineWidth = 6;
        ctx.strokeStyle = direction ? '#fff' : '#151515';
        ctx.strokeRect(5, 5, 502, 118);
        ctx.fillStyle = direction ? '#fff' : '#181818';
        ctx.font = 'bold 70px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(
          sign.kind === 'direction' ? sign.text : sign.text.toLocaleUpperCase('uk'),
          256,
          66,
          478,
        );
        if (sign.kind === 'exit') {
          ctx.strokeStyle = '#c02326';
          ctx.lineWidth = 10;
          ctx.beginPath();
          ctx.moveTo(20, 110);
          ctx.lineTo(492, 18);
          ctx.stroke();
        }
        texture.update();
        // Babylon's plane front reads U from right to left in this driving orientation.
        texture.uScale = -1;
        texture.uOffset = 1;
        material.disableLighting = true;
        material.emissiveTexture = texture;
        material.diffuseColor = Color3.Black();
        const face = CreatePlane('corridor-sign', { width, height }, scene);
        face.rotation.y = sign.yaw + Math.PI;
        face.material = material;
        face.position.set(sign.x, ground + SIGN_BASE_M + height / 2, sign.z);
        face.isPickable = false;
        const post = CreatePlane(
          'corridor-sign-post',
          { width: 0.085, height: SIGN_BASE_M },
          scene,
        );
        post.rotation.y = face.rotation.y;
        post.position.set(sign.x, ground + SIGN_BASE_M / 2, sign.z);
        post.isPickable = false;
        const metal = new StandardMaterial('route-sign-metal', scene);
        metal.diffuseColor = new Color3(0.38, 0.41, 0.43);
        metal.backFaceCulling = false;
        post.material = metal;
        dispose.push(() => {
          face.dispose(false, true);
          post.dispose(false, true);
        });
      }
    },
    remove,
    dispose() {
      for (const key of shown.keys()) remove(key);
    },
  };
}
