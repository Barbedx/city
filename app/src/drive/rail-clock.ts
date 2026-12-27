// Run the same timetable ticks even when frames arrive at different rates. Seeking an older
// room advances only the small train state, never thousands of mesh transforms or impacts.
const HZ = 30;
const MAX_STEPS = 6000;
const ARM_HISTORY_S = 12; // release delay plus raising and lowering
export function railClock(
  elapsed: () => number,
  advance: (dt: number, barriers: boolean) => void,
  draw: (time: number, sweep: boolean) => void,
) {
  let tick = 0;
  let seeking = true;
  return () => {
    const wanted = Math.floor(elapsed() * HZ);
    const end = Math.min(wanted, tick + MAX_STEPS);
    const sweep = !seeking && wanted > tick && wanted - tick <= HZ / 5;
    // A small backward clock correction simply holds the train until time catches up.
    while (tick < end) {
      tick++;
      advance(1 / HZ, tick > wanted - HZ * ARM_HISTORY_S);
    }
    seeking = tick < wanted;
    if (!seeking) draw(tick / HZ, sweep);
  };
}
