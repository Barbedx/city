import type { Goal } from './goal-shot';

export interface Footballer {
  id: number;
  team: number;
  number: number;
  role: string;
  start: number | null;
  end: number | null;
  goals: number;
  yellow: number;
  red: number;
  minutes: number;
}
export interface Attempt {
  frame: number;
  row: number;
  goal: boolean;
}
export interface MatchInfo {
  date_time: string;
  stadium: { city: string; name: string };
  teams: { name: string; kit: { jersey_color: string; number_color: string } }[];
  players: Footballer[];
  shots: Attempt[];
  reconstructedFinish: number[];
}
export const FIRST = 10,
  SECOND = 30250,
  END = 61300;
const HALF_BREAK = 9000;
const STRIDE = 7 + 22 * 5;
// Start on every even UTC hour, including the 15-minute interval and stoppage time.
export function matchTime(now: number) {
  const ticks = (now % 7200000) / 100;
  const half = ticks >= 30230 && ticks < 30230 + HALF_BREAK;
  const frame = half ? 30239 : ticks < 30230 ? ticks + FIRST : ticks - 30230 - HALF_BREAK + SECOND;
  return {
    frame: Math.min(frame, END - 1),
    breakLabel: half ? 'Перерва' : frame >= END ? 'Матч завершено' : '',
  };
}
export function minute(frame: number) {
  const s = Math.floor(frame >= SECOND ? 2700 + (frame - SECOND) / 10 : (frame - FIRST) / 10);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}
export function highlights(shots: Attempt[]) {
  const cuts: Attempt[] = [];
  for (const shot of shots) {
    const previous = cuts.at(-1);
    if (previous && shot.frame - previous.frame < 80) {
      if (!previous.goal) cuts.pop();
      else continue;
    }
    cuts.push(shot);
  }
  return cuts;
}
export function football(file: ArrayBuffer, goal: Goal) {
  if (file.byteLength !== (END - FIRST) * STRIDE) throw new Error('Invalid match length');
  const view = new DataView(file);
  const scale = goal.width / 7.32;
  const length = (96 * scale) / 105,
    width = (58 * scale) / 68;
  const read = (i: number) => view.getInt16(i, true);
  let a = 0,
    b = 0,
    t = 0,
    lo = 0,
    hi = 0;
  const value = (i: number) => (read(a + i) * (1 - t) + read(b + i) * t) / 100;
  const spot = (i: number) => ({
    along: (value(i) - 52.5) * length,
    across: -value(i + 2) * width,
    up: 0,
  });
  return {
    seek(frame: number) {
      const end = frame < SECOND ? 30239 : END - 1;
      const f = Math.min(end, Math.max(FIRST, frame));
      const offset = (n: number) =>
        (Math.min(end, Math.max(end === 30239 ? FIRST : SECOND, n)) - FIRST) * STRIDE;
      const n = Math.floor(f);
      a = offset(n);
      b = offset(n + 1);
      lo = offset(n - 2);
      hi = offset(n + 2);
      t = f - n;
      return { ...spot(0), up: value(4), estimated: !!view.getUint8(a + 6) };
    },
    player(slot: number) {
      const i = 7 + 5 * slot;
      const vel = (k: number) => ((read(hi + k) - read(lo + k)) * STRIDE) / (10 * (hi - lo));
      const dx = vel(i + 1) * length,
        dy = vel(i + 3) * width;
      const speed = Math.hypot(dx, dy);
      const pos = spot(i + 1),
        ball = spot(0);
      const yaw =
        speed > 0.65
          ? Math.atan2(dy, dx)
          : Math.atan2(pos.across - ball.across, ball.along - pos.along);
      return { ...pos, speed, yaw, row: view.getUint8(a + i) };
    },
  };
}
