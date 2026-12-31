import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Session } from '../app/session';
import { pointInQuad, rowCorners } from '../build/geometry';
import { CELL_M, type Inventory } from '../build/inventory';
import type { BellDebug } from '../debug/bell-debug';

export function pick(s: Session, clientX: number, clientY: number) {
  const r = s.canvas.getBoundingClientRect();
  const hit = s.scene.pick(
    clientX - r.left,
    clientY - r.top,
    m =>
      m.isVisible &&
      m.isEnabled() &&
      !m.name.startsWith('edit/') &&
      !!(m.layerMask & s.scene.activeCamera!.layerMask),
  );
  if (!hit?.pickedPoint) return null;
  const { x, y, z } = hit.pickedPoint;
  const rows = s.surface?.buildings;
  const ids = s.worldSource?.json.buildingIds;
  const index = rows?.findIndex(row => pointInQuad([x, z], rowCorners(row))) ?? -1;
  return {
    x,
    y,
    z,
    mesh: hit.pickedMesh?.name,
    footprintId: Array.isArray(ids) ? ids[index] : undefined,
  };
}
export type Pin = NonNullable<ReturnType<typeof pick>>;

export function context(s: Session, debug: BellDebug, pin: Pin | null, inventory?: Inventory) {
  const cell =
    pin && inventory?.world === debug.version.map
      ? inventory?.cells.find(
          ([i, j]) => i === Math.floor(pin.x / CELL_M) && j === Math.floor(pin.z / CELL_M),
        )
      : undefined;
  const nearbySources = cell?.[5].slice(0, 8).map(i => {
    const { source, id, origin } = inventory!.records[i]!;
    return { source, id, origin };
  });
  return {
    route: location.pathname,
    version: debug.version,
    camera: debug.camera.inspect(),
    player: s.driveActive ? s.drive?.pose() : debug.player.get(),
    stats: debug.stats(),
    selection: pin,
    nearbySourcesNotExactMatches: nearbySources,
    canPlant: !!(pin && debug.build?.treePreview),
  };
}

export function screenshot(s: Session): Promise<string> {
  return new Promise((resolve, reject) => {
    const frames = s.scene.onAfterRenderObservable;
    const observer = frames.addOnce(() => {
      clearTimeout(timer);
      try {
        const canvas = document.createElement('canvas');
        const scale = Math.min(1, 960 / Math.max(s.canvas.width, s.canvas.height));
        canvas.width = s.canvas.width * scale;
        canvas.height = s.canvas.height * scale;
        canvas.getContext('2d')!.drawImage(s.canvas, 0, 0, canvas.width, canvas.height);
        const image = canvas.toDataURL('image/jpeg', 0.8).split(',')[1];
        if (!image) throw Error();
        resolve(image);
      } catch {
        reject(Error('Не вдалося зробити знімок.'));
      }
    });
    const timer = setTimeout(() => {
      frames.remove(observer);
      reject(Error('Кадр недоступний.'));
    }, 4000);
  });
}

export function trackPin(s: Session, marker: HTMLElement, point: () => Pin | null) {
  const frames = s.scene.onAfterRenderObservable;
  const observer = frames.add(() => {
    const pin = point(),
      camera = s.scene.activeCamera;
    marker.hidden = true;
    if (!pin || !camera) return;
    const r = s.canvas.getBoundingClientRect();
    const v = Vector3.Project(
      new Vector3(pin.x, pin.y, pin.z),
      Matrix.IdentityReadOnly,
      s.scene.getTransformMatrix(),
      camera.viewport.toGlobal(r.width, r.height),
    );
    if (v.z < 0 || v.z > 1 || !Number.isFinite(v.x)) return;
    marker.hidden = false;
    marker.style.left = `${v.x + r.left}px`;
    marker.style.top = `${v.y + r.top}px`;
  });
  return () => frames.remove(observer);
}
