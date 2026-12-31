// The installed map predates the fix in sports_pitch: its south goal points north-east.
// Rotate the baked goal around the same centre as the goal line, once, on this map only.
const X = 222.43,
  Z = 1413.56;
const c = Math.cos(2 * 1.9973),
  s = Math.sin(2 * 1.9973);
export function correctGoalRows(rows: number[][]) {
  for (const row of rows) {
    if (Math.abs(row[0]! - 225.17) > 0.02 || Math.abs(row[1]! - 1412.32) > 0.02) continue;
    const points = row.slice(0, 8);
    for (let i = 0; i < 8; i += 2) {
      const x = points[i]! - X,
        z = points[i + 1]! - Z;
      points[i] = X + c * x - s * z;
      points[i + 1] = Z + s * x + c * z;
    }
    row.splice(0, 8, ...points);
  }
}

export function onPitch(x: number, z: number) {
  const dx = x - 205.94,
    dz = z - 1449.85;
  return (
    Math.abs(dx) < 54 &&
    Math.abs(dz) < 60 &&
    Math.abs(-0.414 * dx + 0.91 * dz) < 52 &&
    Math.abs(0.91 * dx + 0.414 * dz) < 26
  );
}
