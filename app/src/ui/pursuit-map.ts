import type { Unit } from '../army/engagement';
import type { Point } from '../police/route';

export type Pursuit = {
  tank: Point | null;
  helicopter: Point & { searching: boolean };
  shot: { unit: Unit } | null;
};

type Driver = Point & { yaw: number };
const ICON_PX = 17;
const SEPARATION_PX = 2 * ICON_PX + 8;
const CENTRE_PX = 45;

/** Keep the player arrow legible even with a unit directly overhead. */
export function contactOffset(target: Point, car: Driver, zoom: number, limit: number) {
  const dx = target.x - car.x,
    dz = target.z - car.z;
  const length = Math.hypot(dx, dz);
  const c = Math.cos(car.yaw),
    s = Math.sin(car.yaw);
  if (length < 0.001) return { x: 0, y: -CENTRE_PX };
  const scale = Math.min(limit, Math.max(CENTRE_PX, zoom * length)) / length;
  return { x: (dx * c - dz * s) * scale, y: (dx * s + dz * c) * scale };
}

function icon(ctx: CanvasRenderingContext2D, x: number, y: number, unit: Unit, firing: boolean) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = firing ? '#ff643c' : '#17232d';
  ctx.strokeStyle = firing ? '#fff' : '#ffaf72';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, ICON_PX, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = ctx.strokeStyle = '#fff';
  if (unit === 'tank') {
    ctx.fillRect(-10, -5, 4, 15);
    ctx.fillRect(6, -5, 4, 15);
    ctx.fillRect(-5, -6, 10, 14);
    ctx.fillRect(-1.5, -13, 3, 10);
  } else {
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-9, -7);
    ctx.lineTo(5, -7);
    ctx.moveTo(-2, -7);
    ctx.lineTo(-2, 1);
    ctx.lineTo(10, 1);
    ctx.lineTo(12, -2);
    ctx.moveTo(-8, 8);
    ctx.lineTo(2, 8);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(-4, 1, 7, 4.7, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function paintPursuit(
  ctx: CanvasRenderingContext2D,
  car: Driver,
  zoom: number,
  half: number,
  squad: Pursuit,
) {
  const limit = half - ICON_PX - 6;
  const ground = squad.tank && contactOffset(squad.tank, car, zoom, limit);
  const air = squad.helicopter.searching && contactOffset(squad.helicopter, car, zoom, limit);
  if (ground && air && Math.hypot(ground.x - air.x, ground.y - air.y) < SEPARATION_PX) {
    const distance = Math.hypot(ground.x, ground.y);
    const shift = distance + SEPARATION_PX <= limit ? SEPARATION_PX : -SEPARATION_PX;
    const ratio = (distance + shift) / Math.hypot(air.x, air.y);
    air.x *= ratio;
    air.y *= ratio;
  }
  if (ground) icon(ctx, half + ground.x, half + ground.y, 'tank', squad.shot?.unit === 'tank');
  if (air) icon(ctx, half + air.x, half + air.y, 'helicopter', squad.shot?.unit === 'helicopter');
}
