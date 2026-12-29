import type { Scene } from '@babylonjs/core/scene';
import { RIDE_KINDS, RIDE_NAMES, hasPedals, type RideKind } from '../drive/ride-spots';
import {
  createRideModel,
  loadRideShape,
  METRES_PER_TURN,
  type RideModel,
  type RideShape,
} from '../render/ride-mesh';
import type { StudioEntry } from './vehicles';

// In the game the origin is at the rider; in the studio centre the actual geometry (sidecar too).
export function measureRide(id: RideKind, shape: RideShape) {
  const lo = [Infinity, Infinity, Infinity],
    hi = [-Infinity, -Infinity, -Infinity];
  let triangles = 0;
  for (const { data, pivot } of Object.values(shape)) {
    const base = pivot.asArray(),
      v = data.positions!;
    triangles += data.indices!.length / 3;
    for (let i = 0; i < v.length; i++) {
      const k = i % 3,
        value = v[i]! + base[k]!;
      lo[k] = Math.min(lo[k]!, value);
      hi[k] = Math.max(hi[k]!, value);
    }
  }
  const span = (k: number) => Math.ceil(1000 * (hi[k]! - lo[k]!)) / 1000;
  const entry: StudioEntry = {
    id,
    name: RIDE_NAMES[id],
    dimensionsM: { width: span(0), height: span(1), length: span(2) },
    levels: [triangles],
  };
  return { id, entry, shape, x: -(lo[0]! + hi[0]!) / 2, z: -(lo[2]! + hi[2]!) / 2 };
}

export async function studioRides(scene: Scene) {
  const rows = await Promise.all(
    RIDE_KINDS.map(async id => measureRide(id, await loadRideShape(scene, id))),
  );
  let model: RideModel | undefined,
    metres = 0;
  let pedals = false;
  return {
    entries: rows.map(r => r.entry),
    active: () => !!model,
    show(id: string) {
      const row = rows.find(r => r.id === id);
      if (!row) return false;
      model = createRideModel(scene, row.id, row.shape);
      model.root.position.set(row.x, 0, row.z);
      pedals = hasPedals(row.id);
      metres = 0;
      return true;
    },
    step(dt: number) {
      if (!model) return;
      metres += dt * 3;
      model.turn(metres, 0, pedals ? metres / METRES_PER_TURN : 0);
    },
    clear() {
      model?.dispose();
      model = undefined;
    },
  };
}
