import type { RepairPart } from './tile-repair';

// Replace only the solid legacy cages inside Naftovyk. Its current posts and open
// string nets are drawn by stadium-build on both render paths.
export function removeCages({ positions, values, indices }: RepairPart) {
  const packed = positions instanceof Int16Array;
  const stride = packed ? 4 : 3,
    unit = packed ? 1 / 32767 : 1;
  const sx = values[3]! * unit,
    sz = values[5]! * unit;
  const inside = (index: number) => {
    const i = index * stride,
      x = positions[i]! * sx + values[0]!,
      z = positions[i + 2]! * sz + values[2]!;
    return (
      (Math.abs(x - 222.43) < 4.5 && Math.abs(z - 1413.56) < 4.5) ||
      (Math.abs(x - 189.45) < 4.5 && Math.abs(z - 1486.13) < 4.5)
    );
  };
  for (let i = 0; i < indices.length; i += 3)
    if (inside(indices[i]!) && inside(indices[i + 1]!) && inside(indices[i + 2]!))
      indices[i + 1] = indices[i + 2] = indices[i]!;
}
