// Drive HUD for the Okhtyrka experiment: a rotating minimap. The shared place panel names the street.
// The map is a pre-rendered picture of the same triangles (minimap-image.ts); the canvas only
// crops and rotates it, so no vector road network is needed for drawing.
import type { DriveSurface } from './drive';
import { mountHud, unmountHud } from '../ui/hud-regions';
import { createMinimapImage } from './minimap-image';
import { drawWaypoint, minimapOffset, type Waypoint } from '../ui/waypoint';
import { drawFoodPin } from '../ui/food-pin';
import MACHINES from './vending-spots.json';

export interface DriveHud {
  update(x: number, z: number, yaw: number): void;
  setActive(active: boolean): void;
  dispose(): void;
}

export interface DriveHudOptions {
  /** Clicking the round minimap opens the interactive city & region map. */
  onOpenMap?: () => void;
  waypoint?(): Waypoint | null;
}

const MAP_URL = '/okhtyrka/minimap.jpg';
/** Visible ground width of the round minimap, metres. */
const SPAN_M = 900;
/** Canvas backing store is 2× the CSS size (200 px) for crisp text/lines on retina screens. */
const CANVAS = 400;
const HALF = CANVAS / 2;
const DRAW_INTERVAL_MS = 80;
const FOOD_PIN_PX = 14;
const WAYPOINT_RADIUS_PX = 17;
const WAYPOINT_LIMIT_PX = HALF - WAYPOINT_RADIUS_PX - 6;

export function createDriveHud(surface: DriveSurface, options?: DriveHudOptions): DriveHud {
  const root = document.createElement('div');
  root.id = 'bell-drive-map';
  root.className = 'bell-drive-map';
  root.style.display = 'none';
  const canvas = document.createElement('canvas');
  canvas.width = CANVAS;
  canvas.height = CANVAS;
  if (options?.onOpenMap) {
    canvas.className = 'bell-drive-map__clickable';
    canvas.title = 'Відкрити карту міста (M)';
    canvas.setAttribute('role', 'button');
    canvas.setAttribute('aria-label', 'Відкрити карту міста');
    canvas.tabIndex = 0;
    canvas.addEventListener('click', () => options.onOpenMap?.());
    canvas.addEventListener('keydown', event => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) options.onOpenMap?.();
    });
  }
  root.append(canvas);
  mountHud(root, 'right');

  const context = canvas.getContext('2d');
  // The map file keeps its name across builds; the query makes a stale local cache impossible.
  const minimap = createMinimapImage(`${MAP_URL}?v=23`, () => {
    dirty = true;
  });

  const { terrain } = surface;
  const map = surface.map;
  const worldSize = map?.size ?? terrain.n * terrain.cell;
  const mapX0 = map?.x0 ?? terrain.x0;
  const mapZ0 = map?.z0 ?? terrain.z0;
  const zoom = CANVAS / SPAN_M;

  let x = 0;
  let z = 0;
  let yaw = 0;
  let dirty = true;
  let active = false;
  let lastDraw = 0;
  let targetX: number | undefined;
  let targetZ: number | undefined;

  const draw = (target: Waypoint | null): void => {
    if (!context) return;
    context.clearRect(0, 0, CANVAS, CANVAS);
    context.save();
    context.beginPath();
    context.arc(HALF, HALF, HALF - 2, 0, Math.PI * 2);
    context.clip();
    context.fillStyle = '#1d271a';
    context.fillRect(0, 0, CANVAS, CANVAS);

    const image = minimap.picture();
    if (image) {
      const srcW = image.naturalWidth;
      const srcH = image.naturalHeight;
      const px = ((x - mapX0) / worldSize) * srcW;
      const pz = ((z - mapZ0) / worldSize) * srcH;
      const imageScale = zoom / (srcW / worldSize);
      context.translate(HALF, HALF);
      // yaw 0 faces −z; rotating by yaw puts the car's heading up on the map.
      context.rotate(yaw);
      context.imageSmoothingEnabled = true;
      context.drawImage(
        image,
        -px * imageScale,
        -pz * imageScale,
        srcW * imageScale,
        srcH * imageScale,
      );
      context.setTransform(1, 0, 0, 1, 0, 0);
    }

    // Food machines, upright however the map is turned.
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);
    for (const machine of MACHINES) {
      const dx = (machine.x - x) * zoom;
      const dz = (machine.z - z) * zoom;
      if (Math.abs(dx) > HALF || Math.abs(dz) > HALF) continue;
      drawFoodPin(context, HALF + dx * cos - dz * sin, HALF + dx * sin + dz * cos, FOOD_PIN_PX);
    }

    if (target) {
      const offset = minimapOffset(target, { x, z, yaw }, zoom, WAYPOINT_LIMIT_PX);
      drawWaypoint(context, HALF + offset.x, HALF + offset.y, WAYPOINT_RADIUS_PX);
    }

    // A dark ring keeps the arrow visible even over a pale road or a food pin.
    context.beginPath();
    context.arc(HALF, HALF, 20, 0, Math.PI * 2);
    context.fillStyle = '#0a1a2c';
    context.fill();
    context.lineWidth = 3;
    context.strokeStyle = '#fff';
    context.stroke();
    context.beginPath();
    context.moveTo(HALF, HALF - 13);
    context.lineTo(HALF + 9, HALF + 10);
    context.lineTo(HALF, HALF + 5);
    context.lineTo(HALF - 9, HALF + 10);
    context.closePath();
    context.fillStyle = '#69edff';
    context.fill();

    context.restore();

    context.beginPath();
    context.arc(HALF, HALF, HALF - 2, 0, Math.PI * 2);
    context.lineWidth = 4;
    context.strokeStyle = 'rgba(255, 255, 255, 0.2)';
    context.stroke();
  };

  return {
    update(nextX, nextZ, nextYaw) {
      if (!minimap.visible(active)) return;
      const now = performance.now();
      if (!dirty && now - lastDraw < DRAW_INTERVAL_MS) return;
      const target = options?.waypoint?.() ?? null;
      if (
        !dirty &&
        x === nextX &&
        z === nextZ &&
        yaw === nextYaw &&
        target?.x === targetX &&
        target?.z === targetZ
      )
        return;
      x = nextX;
      z = nextZ;
      yaw = nextYaw;
      targetX = target?.x;
      targetZ = target?.z;
      dirty = false;
      lastDraw = now;
      draw(target);
    },
    setActive(next) {
      active = next;
      root.style.display = next ? 'flex' : 'none';
      if (next) dirty = true;
      // The download starts here, not with the first frame of driving.
      minimap.visible(next);
    },
    dispose() {
      unmountHud(root);
    },
  };
}
