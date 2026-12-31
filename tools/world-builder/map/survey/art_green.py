"""Urban planting: propose in world metres, accept against the final survey mesh."""
from collections import Counter, defaultdict
import math

import osmium
import shapely as s

from art_rules import houses
from art_surface import TILE, plan
from navigation import LOCAL, MAJOR, project
from urban_form import positive
from urban_inputs import WIDTH
from urban_plan import plan_rows
from urban_space import SIDEWALK

AVENUES = (MAJOR | LOCAL) - {'motorway', 'trunk', 'service'}
# Keep enough room to check the entire footprint in the owning tile, including
# spacing from earlier orchard/wood trees (at least 1.7 m inside the next tile).
MARGIN = 4.5
EPS = 1e-6
TREE_GAP = 5
PRIORITY = ('actual', 'avenue', 'verge', 'court', 'garden', 'shore', 'shrub')
SHORE_STEP, SHORE_CLUMP, SHORE_SHARE = 9, 70, 0.6   # willows and bushes in clumps, meadow between them


def avenue(line, width, setback=SIDEWALK + 1.15):
    """Sample both verges in canonical direction, independent of OSM node order."""
    line = line.normalize()
    step = 14 if width >= 6 else 17
    for distance in range(6, int(line.length) - 4, step):
        a, p, b = s.line_interpolate_point(line, [distance - 2, distance, distance + 2])
        if a.distance(b) < 3.8:
            continue
        nx, nz = (a.y - b.y) / a.distance(b), (b.x - a.x) / a.distance(b)
        for side in (-1, 1):
            # Leave a walkable strip at the kerb, then the planting strip.
            offset = side * (width / 2 + setback)
            yield p.x + nx * offset, p.y + nz * offset


def gardens(row):
    front = row['front']
    if row['use'] != 'detached' or front['yardDepthM'] < 7:
        return
    a, b = front['wall']
    length = math.dist(a, b)
    tx, tz = (b[0] - a[0]) / length, (b[1] - a[1]) / length
    x, z = front['yardOrigin']
    if houses.pick(x, z, 114) > 0.45:
        return
    # The profile's exterior ring is CCW. Follow its inward normal past the rear wall.
    for depth in (4, 10):
        if front['yardDepthM'] >= depth + 3:
            yield x - tz * depth, z + tx * depth


def courtyard(row):
    """Loose groups on broad apartment lawns, never down the entrance axis."""
    if row['use'] != 'apartments':
        return
    front = row['front']
    a, b = front['wall']
    length = math.dist(a, b)
    tx, tz = (b[0] - a[0]) / length, (b[1] - a[1]) / length
    for side in (-1, 1):
        for shift in range(6, int(length / 2) + 6, 13):
            x = (a[0] + b[0]) / 2 + side * shift * tx
            z = (a[1] + b[1]) / 2 + side * shift * tz
            depth = 6 + 5 * houses.pick(x, z, 122)
            if depth + 3 < front['setbackM']:
                yield x + tz * depth, z - tx * depth
            if depth + 3 < front['yardDepthM']:
                rx, rz = front['yardOrigin']
                yield rx + side * shift * tx - tz * depth, rz + side * shift * tz + tx * depth


def shore(layers, origin):
    """Willows and bushes 3 to 17 m from the drawn water of one tile, on either side of its edge."""
    water = plan(layers['water'])
    if not len(water):
        return
    edge = s.union_all(water, grid_size=0.02).simplify(1).boundary
    for ring in s.get_parts(edge):
        for k in range(int(ring.length // SHORE_STEP)):
            d = (k + 0.5) * SHORE_STEP
            a, b = ring.interpolate(d), ring.interpolate(min(ring.length, d + 1))
            length = a.distance(b)
            x, z = a.x + origin[0], a.y + origin[1]
            if not length or houses.pick(x // SHORE_CLUMP, z // SHORE_CLUMP, 131) > SHORE_SHARE:
                continue
            off = 3 + 14 * houses.pick(x, z, 132) ** 1.5
            height = 1.6 if houses.pick(x, z, 133) < 0.55 else 7 + 4 * houses.pick(x, z, 134)
            for side in (-off, off):
                yield 'shore', x - (b.y - a.y) / length * side, z + (b.x - a.x) / length * side, height


def spacing(a, b):
    if max(a, b) < 2:
        return 1.8
    return 3 if min(a, b) < 2 else TREE_GAP


def proposals(rows, path):
    """Collect mapped trees, frontages, access corridors and point exclusions before tiling."""
    curbs = defaultdict(list)
    obstacles, plants = [], []
    for row in rows:
        front = row['front']
        if not front:
            continue
        middle = s.LineString(front['wall']).centroid
        obstacles.append(s.LineString([middle, front['curb']]))
        if row['use'] not in ('utility', 'industrial') and row['areaM2'] >= 35:
            curbs[front['way']].append(front['curb'])
        for x, z in courtyard(row):
            plants.append(('court', x, z, 7 + 3 * houses.pick(x, z, 123)))
        for x, z in gardens(row):
            plants.append(('garden', x, z, 3.8 + houses.pick(x, z, 117)))

    roads, degree = [], Counter()
    for obj in osmium.FileProcessor(str(path)).with_locations():
        tags = obj.tags
        road = tags.get('highway')
        if obj.is_node() and obj.location.valid():
            if tags.get('natural') == 'tree':
                x, z = project(obj.location)
                height = positive(tags.get('height')) or 7.5
                plants.append(('actual', x, z, min(12, height)))
            if road in ('crossing', 'traffic_signals', 'bus_stop', 'stop', 'give_way'):
                obstacles.append(s.Point(project(obj.location)).buffer(5))
            elif road == 'street_lamp' or tags.get('entrance') or tags.get('barrier'):
                obstacles.append(s.Point(project(obj.location)).buffer(2))
            continue
        if not obj.is_way() or len(obj.nodes) < 2:
            continue
        rail = tags.get('railway') in ('rail', 'light_rail', 'tram')
        protected = tags.get('amenity') in ('parking', 'parking_space') or tags.get('leisure') in (
            'pitch', 'playground', 'sports_centre')
        if not (road or rail or protected or tags.get('barrier')):
            continue
        if tags.get('tunnel', 'no') != 'no' or not all(n.location.valid() for n in obj.nodes):
            continue
        points = [project(n.location) for n in obj.nodes]
        if protected and len(points) >= 4 and points[0] == points[-1]:
            obstacles.append(s.Polygon(points).buffer(0))
        if rail or tags.get('barrier') or road in ('track', 'service'):
            obstacles.append(s.LineString(points).buffer(2.5 if rail else 1.5))
        if road not in MAJOR | LOCAL or tags.get('bridge', 'no') != 'no' or tags.get('area') == 'yes':
            continue
        degree.update(points)
        degree.update(points[1:-1])
        if road in AVENUES and obj.id in curbs:
            roads.append((s.LineString(points), positive(tags.get('width')) or WIDTH.get(road, 4), obj.id))
    obstacles.extend(s.Point(p).buffer(8) for p, count in degree.items() if count >= 3)
    for line, width, way in roads:
        fronts = s.STRtree(s.points(curbs[way]))
        # A mapped sidewalk may leave a narrow grass verge between itself and
        # the road. Only use the inner row if the outer one cannot fit.
        for x, z in avenue(line, width, 1.35):
            if len(fronts.query(s.Point(x, z), predicate='dwithin', distance=42)):
                plants.append(('verge', x, z, 5.2 + 1.5 * houses.pick(x, z, 124)))
        for x, z in avenue(line, width):
            if not len(fronts.query(s.Point(x, z), predicate='dwithin', distance=42)):
                continue
            height = (7.4 if width >= 6 else 5.6) + 2 * houses.pick(x, z, 119)
            plants.append(('avenue', x, z, height))
            if houses.pick(x, z, 120) < 0.22:
                # A low pair behind the row, never on the walking strip.
                foot = line.interpolate(line.project(s.Point(x, z)))
                r = math.hypot(x - foot.x, z - foot.y)
                if r > 0:
                    nx, nz = (x - foot.x) / r, (z - foot.y) / r
                    for side in (-1, 1):
                        plants.append(('shrub', x + 3*nx - side*nz, z + 3*nz + side*nx, 1.6))
    return plants, obstacles


class Greenery:
    def __init__(self, plants, obstacles):
        self.tiles = defaultdict(list)
        self.obstacles = s.STRtree(obstacles)
        self.counts = Counter()
        for kind, x, z, height in plants:
            if not all(map(math.isfinite, (x, z, height))) or height <= 0:
                raise ValueError('Invalid urban plant')
            # Quantize BEFORE clearance, ordering, ground lookup and spacing.
            x, z = round(x * 50) / 50, round(z * 50) / 50
            origin = (math.floor(x / TILE) * TILE, math.floor(z / TILE) * TILE)
            self.tiles[origin].append((kind, x, z, height))

    @classmethod
    def load(cls, target, path):
        return cls(*proposals(plan_rows(target, path), path))

    def add(self, layers, origin, output, ground, blocked):
        candidates = [*self.tiles.get(origin, ()), *((kind, round(x * 50) / 50, round(z * 50) / 50, h)
                                                    for kind, x, z, h in shore(layers, origin))]
        if not candidates:
            return
        buildings = s.STRtree(plan(layers['house']))
        paths = s.STRtree(plan(layers['path']))
        neighbours = s.STRtree(s.points([(x, z) for x, _, z, *_ in output])) if output else s.STRtree([])
        cells = defaultdict(list)
        # Mapped trees win over speculative avenues, then gardens, then shrubs.
        for kind, wx, wz, h in sorted(candidates, key=lambda c: (PRIORITY.index(c[0]), c)):
            x, z = wx - origin[0], wz - origin[1]
            radius = h * 0.45 + 0.25
            margin = max(MARGIN, radius)
            if not (margin < x < TILE - margin and margin < z < TILE - margin):
                continue
            p = s.Point(x, z)
            if len(self.obstacles.query(s.Point(wx, wz), predicate='dwithin', distance=1.8)):
                continue
            curbside = kind == 'verge'
            if curbside and not len(paths.query(p, predicate='dwithin', distance=2.8)):
                continue
            gap = 1.05 if curbside else SIDEWALK + 0.4
            if len(blocked.query(p, predicate='dwithin', distance=gap + EPS)):
                continue
            if len(buildings.query(p, predicate='dwithin', distance=radius)):
                continue
            if len(neighbours.query(p, predicate='dwithin', distance=TREE_GAP)):
                continue
            i, j = int(x // TREE_GAP), int(z // TREE_GAP)
            if any(math.hypot(px - x, pz - z) < spacing(h, ph) - EPS
                   for u in range(i - 1, i + 2) for v in range(j - 1, j + 2)
                   for px, pz, ph in cells.get((u, v), ())):
                continue
            y = ground.at(x, z)
            if y is None:
                continue
            cells[i, j].append((x, z, h))
            output.append((x, y, z, h, houses.pick(wx, wz, 121)))
            self.counts[kind] += 1
