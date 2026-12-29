import type { BusKind, BusRoute } from './types';

// Assign vehicles to timetable slots, not to loaded meshes: the same bus always returns
// after streaming, and peers can reconstruct the interior from a route and a slot.
const local: BusKind[] = ['gazelle', 'ruta', 'gazelle', 'bogdan', 'ruta', 'gazelle', 'ruta'];
const district: BusKind[] = [
  'gazelle',
  'ruta',
  'gazelle',
  'sprinter',
  'bogdan',
  'ruta',
  'gazelle',
  'sprinter',
];
export function fleetKind(route: BusRoute, slot: number): BusKind {
  switch (route.id) {
    case 'r1':
      return slot === 0 || slot === 4 ? 'city' : local[slot % local.length]!;
    case 'r101':
      return slot === 0 ? 'intercity' : district[slot % district.length]!;
    case 'r102':
      return district[(slot + 3) % district.length]!;
    case 'r103':
      return district[(slot + 5) % district.length]!;
    default:
      return route.kind;
  }
}
export function busKind({ line, bus }: { line: { route: BusRoute }; bus: number }): BusKind {
  return fleetKind(line.route, bus);
}
