// Where a direction marker stands on the screen, and which of many places get one. Pure.

export interface Screen {
  width: number;
  height: number;
  /** Vertical field of view, rad. */
  fov: number;
  /** A passenger needs the whole windscreen and the driver clear. */
  cabin?: boolean;
  subject?: ScreenBounds;
  minimap?: Pick<DOMRect, 'left' | 'top' | 'bottom' | 'width'> | null;
}

interface ScreenBounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Project the eight corners of the vehicle or walker with the same view as the markers.
 * The view is camera-relative and already includes the orbit and zoom. */
export function projectBounds(
  pose: { x: number; y: number; z: number; yaw: number },
  size: { length: number; width: number; height: number },
  screen: Screen,
  view: ArrayLike<number>,
  forward: number,
): ScreenBounds | undefined {
  const scale = screen.height / (2 * Math.tan(screen.fov / 2));
  const sin = Math.sin(pose.yaw),
    cos = Math.cos(pose.yaw);
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity;
  for (let corner = 0; corner < 8; corner++) {
    const side = corner & 1 ? size.width / 2 : -size.width / 2;
    const back = corner & 2 ? size.length / 2 : -size.length / 2;
    const x = pose.x + side * cos + back * sin;
    const z = pose.z - side * sin + back * cos;
    const y = pose.y + (corner & 4 ? size.height : 0);
    const depth = forward * (view[2]! * x + view[6]! * y + view[10]! * z + view[14]!);
    if (depth <= 0) continue;
    const u =
      screen.width / 2 + ((view[0]! * x + view[4]! * y + view[8]! * z + view[12]!) * scale) / depth;
    const v =
      screen.height / 2 -
      ((view[1]! * x + view[5]! * y + view[9]! * z + view[13]!) * scale) / depth;
    left = Math.min(left, u);
    right = Math.max(right, u);
    top = Math.min(top, v);
    bottom = Math.max(bottom, v);
  }
  return left <= right ? { left, top, right, bottom } : undefined;
}

/** A target in the camera's own axes, m: right of the view, above it, ahead of the lens. */
export interface Seen {
  side: number;
  up: number;
  ahead: number;
}

export interface Placed {
  x: number;
  y: number;
  /** The target is out of view: the marker waits at the edge and points. */
  edge: boolean;
  /** Where the arrow points, rad clockwise from up. */
  angle: number;
  /** Reserve room for wider labels, px. */
  halfWidth?: number;
}

/** The part of the screen markers may use; the HUD keeps the rest, px. */
export const MARGIN = { side: 64, top: 112, bottom: 150 } as const;

export function placeMarker(seen: Seen, screen: Screen): Placed {
  const { width, height } = screen;
  const left = MARGIN.side;
  const right = width - MARGIN.side;
  const top = MARGIN.top;
  const bottom = height - MARGIN.bottom;
  if (!screen.cabin && seen.ahead > 0.1) {
    const half = Math.tan(screen.fov / 2) * seen.ahead;
    const x = (width / 2) * (1 + seen.side / (half * (width / height)));
    const y = (height / 2) * (1 - seen.up / half);
    if (x >= left && x <= right && y >= top && y <= bottom)
      return { x, y, edge: false, angle: Math.PI };
  }
  // Compass, not projection: ahead is the top edge and behind is the bottom one.
  const angle = Math.atan2(seen.side, seen.ahead);
  const dx = Math.sin(angle);
  const dy = -Math.cos(angle);
  const cx = width / 2;
  const cy = (top + bottom) / 2;
  const reach = Math.min(
    (right - cx) / Math.max(1e-6, Math.abs(dx)),
    (bottom - cy) / Math.max(1e-6, Math.abs(dy)),
  );
  let x = cx + dx * reach;
  const y = cy + dy * reach;
  if (screen.cabin) {
    // Use side rails for rear bearings; preserve the arrow towards the target.
    const overhead = y <= top + 1 && x > PANELS.left.width;
    if (!overhead) x = dx >= 0 ? right : left;
    return { x, y: overhead ? top : clearOfPanels(x, y, screen), edge: true, angle };
  }
  return { x, y: clearOfPanels(x, y, screen), edge: true, angle };
}

/** The HUD's panels: health and money top-left, speed and the map bottom-right, px. */
const PANELS = { left: { width: 360, height: 270 }, right: { width: 330, height: 330 } } as const;

/** Slides a marker at the edge out from under a panel. */
function clearOfPanels(x: number, y: number, { width, height }: Screen): number {
  if (x < PANELS.left.width && y < PANELS.left.height) return PANELS.left.height;
  const { right } = PANELS;
  if (x > width - right.width && y > height - right.height) return height - right.height;
  return y;
}

/** Two markers closer than this cover each other, px. */
export const GAP = { x: 136, y: 46 } as const;

const LABEL_PAD_PX = 8;
const marginFor = (m: Placed) => Math.max(MARGIN.side, (m.halfWidth ?? 0) + LABEL_PAD_PX);
const touchesSubject = (x: number, y: number, subject: ScreenBounds, side: number): boolean =>
  x > subject.left - side &&
  x < subject.right + side &&
  y > subject.top - GAP.y / 2 &&
  y < subject.bottom + GAP.y / 2;

function fits(
  x: number,
  y: number,
  screen: Screen,
  placed: readonly Placed[],
  marker: Placed,
): boolean {
  const side = marginFor(marker);
  const { width, height, minimap, subject } = screen;
  if (x < side || x > width - side || y < MARGIN.top || y > height - MARGIN.bottom) return false;
  if (clearOfPanels(x, y, screen) !== y || (subject && touchesSubject(x, y, subject, side)))
    return false;
  if (
    minimap &&
    minimap.width > 0 &&
    x > minimap.left - side &&
    y > minimap.top - GAP.y / 2 &&
    y < minimap.bottom + GAP.y / 2
  )
    return false;
  for (const other of placed)
    if (
      Math.abs(other.x - x) < (marker.halfWidth ?? GAP.x / 2) + (other.halfWidth ?? GAP.x / 2) &&
      Math.abs(other.y - y) < GAP.y
    )
      return false;
  return true;
}

/** In view, keep the target below its marker. At the edge, slide sideways
 * along that edge. Omit a lower-priority marker if there is no clear slot. */
export function spread<T extends Placed>(markers: readonly T[], screen: Screen): T[] {
  const done: T[] = [];
  const { subject, minimap: map } = screen;
  for (const marker of markers) {
    const onSide =
      marker.edge && (marker.x <= MARGIN.side + 1 || marker.x >= screen.width - MARGIN.side - 1);
    let { x, y } = marker;
    const side = marginFor(marker);
    x = Math.max(side, Math.min(x, screen.width - side));
    if (
      map &&
      map.width > 0 &&
      x > map.left - side &&
      y >= map.top - GAP.y / 2 &&
      y <= map.bottom + GAP.y / 2
    )
      x = map.left - side;
    if (subject && touchesSubject(x, y, subject, side)) {
      if (!marker.edge || onSide) y = subject.top - GAP.y / 2;
      else x = x < (subject.left + subject.right) / 2 ? subject.left - side : subject.right + side;
    }
    const horizontal = marker.edge && !onSide;
    const slots = Math.ceil(horizontal ? screen.width / GAP.x : screen.height / GAP.y);
    for (let i = 0; i <= (marker.edge ? 2 : 1) * slots; i++) {
      const delta = marker.edge ? Math.ceil(i / 2) * (i % 2 ? 1 : -1) : -i;
      const u = horizontal ? x + delta * GAP.x : x;
      const v = horizontal ? y : y + delta * GAP.y;
      if (!fits(u, v, screen, done, marker)) continue;
      done.push({ ...marker, x: u, y: v });
      break;
    }
  }
  return done;
}

/** The nearest of the places within `withinM` of the player; null when there is none. */
export function nearest<T extends { x: number; z: number }>(
  places: readonly T[],
  from: { x: number; z: number },
  withinM = Infinity,
): T | null {
  let best: T | null = null;
  let bestM = withinM;
  for (const place of places) {
    const far = Math.hypot(place.x - from.x, place.z - from.z);
    if (far <= bestM) [best, bestM] = [place, far];
  }
  return best;
}
