// bun tools/bench-contextual-movement.ts. Planning only, not the render or simulation frame.
import { createCityCollision } from '../src/drive/city-collision';
import { sit, type Plan } from '../src/drive/context/sit';
import { jump } from '../src/drive/context/jump';

const flat = () => 0;
const base = {
  terrain: {
    x0: -500,
    z0: -500,
    cell: 250,
    n: 4,
    heights: Array.from({ length: 5 }, () => [0, 0, 0, 0, 0]),
  },
  buildings: [],
};
const report = (label: string, stats: number[]) => {
  stats.sort((a, b) => a - b);
  console.log(
    label,
    'ms p50/p95/p99:',
    ...[0.5, 0.95, 0.99].map(q => stats[Math.floor(stats.length * q)]!.toFixed(4)),
  );
};
// One long pause per person; retain the previous reservations until the whole crowd is placed.
for (const count of [32, 60, 100]) {
  const supports = Array.from({ length: count }, (_, i) => ({
    key: String(i),
    kind: 'backed' as const,
    x: (i % 10) * 9,
    y: 0.46,
    z: Math.floor(i / 10) * 9,
    width: 1.7,
    depth: 0.4,
    yaw: 0,
  }));
  const city = createCityCollision({ ...base, supports });
  const world = { city, floor: flat, wet: () => false };
  const stats: number[] = [];
  for (let loop = 0; loop < 150; loop++) {
    const people = supports.map(({ x, z }) => ({ x, y: 0, z: z - 1.2, yaw: Math.PI }));
    const active: Plan[] = [];
    for (let start = 0; start < count; start += 2) {
      const t = performance.now();
      for (let j = start; j < start + 2; j++) {
        const plan = sit(world, people[j]!, 1, 0.3);
        if (!plan?.step(1 / 30)) throw Error('no seat');
        active.push(plan);
      }
      if (loop >= 20) stats.push(performance.now() - t);
    }
    for (const plan of active) plan.cancel(true);
  }
  report(`2 seats + first step (${count} people)`, stats);
}
const city = createCityCollision(base);
const panel = {
  kind: 'fence',
  minY: 0,
  maxY: 1,
  box: { cx: 0, cz: -1, hu: 2, hv: 0.06, ux: 1, uz: 0, vx: 0, vz: 1 },
};
city.setThings((_x, _z, _r, visit) => visit(panel));
const world = { city, floor: flat, wet: () => false };
const stats: number[] = [];
for (let i = 0; i < 3500; i++) {
  const t = performance.now();
  for (let j = 0; j < 2; j++)
    if (!jump(world, { x: 0, y: 0, z: 0, yaw: 0 }, 1, 0.38, 0, -4)) throw Error('no leap');
  if (i >= 500) stats.push(performance.now() - t);
}
report('2 jumps', stats);
