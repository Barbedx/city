"""The yards of a village (fences, open gates, fruit trees) and the pass that dresses every
footprint of the villages: houses (village_houses), large or irregular ones (village_halls).
"""
import math

import shapely
from shapely import STRtree
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union

import village_halls
import building_grade
import gate_patterns
import village_houses as vh
from village_houses import Emit, pick

# The plot, as app/src/render/city/ground-map/plot-planner.ts lays it out: the runtime draws the
# beds, fruit trees, sheds, drive and paths inside these lines.
FENCE_BEHIND_ROAD_M = 1.5
SIDE_M = 12.0
SECOND_ROW_M = 26.0
DRIVE_WIDTH_M = 2.6
GATE_M = 3.2
FENCE_H_M = 1.35
FENCE_STEP_M = 7.0        # a fence follows the ground in pieces of this length
YARD_BEHIND_M = 12.0
NEIGHBOUR_M = 60.0
CLEAR_M = 0.35            # from a fence to a road, a porch and another fence
WALL_M = 0.05             # from the end of a fence to the wall it meets
FENCE_STRIPS = (0, 1, 2, 3, 4, 5)   # painted and bare boards, profiled sheet
SHEET_STRIPS = (4, 5)               # of them the sheet: a gate of it has a drawing
FENCE_TILE_M = 1.2

def plot_lines(corners, road, neighbours):
    """Fence lines of the yard of a house and the line of its gate, or (None, None).

    road: (point, unit direction, half width) of the nearest road; neighbours: corners of the
    houses around.
    """
    (rx, rz), (ux, uz), half = road
    cx, cz = sum(p[0] for p in corners) / 4.0, sum(p[1] for p in corners) / 4.0
    side = 1.0 if (cx - rx) * -uz + (cz - rz) * ux >= 0 else -1.0
    vx, vz = -uz * side, ux * side          # from the road into the plot

    def extent(ring):
        s = [(x - cx) * ux + (z - cz) * uz for x, z in ring]
        b = [(x - cx) * vx + (z - cz) * vz for x, z in ring]
        return min(s), max(s), min(b), max(b)

    _, half_s, _, half_b = extent(corners)
    edge = half - ((cx - rx) * vx + (cz - rz) * vz)     # road edge, seen from the house
    front = min(edge + FENCE_BEHIND_ROAD_M, -half_b)
    if -half_b - edge > SECOND_ROW_M or edge + FENCE_BEHIND_ROAD_M > -half_b + 0.01:
        return None, None
    left, right = -half_s - SIDE_M, half_s + SIDE_M
    for ring in neighbours:
        s0, s1, b0, b1 = extent(ring)
        ds, db = (s0 + s1) / 2, (b0 + b1) / 2
        if abs(db) > 18:
            continue
        if ds > 0:
            right = min(right, max(half_s + 0.5, (half_s + s0) / 2))
        else:
            left = max(left, min(-half_s - 0.5, (-half_s + s1) / 2))

    def at(s, b):
        return (cx + ux * s + vx * b, cz + uz * s + vz * b)

    room_right, room_left = right - half_s, -left - half_s
    drive_side = 1.0 if room_right >= room_left else -1.0
    room = max(room_left, room_right)
    gate = (drive_side * (half_s + min(1.0, room - DRIVE_WIDTH_M - 0.4) + DRIVE_WIDTH_M / 2)
            if room >= DRIVE_WIDTH_M + 0.6 else 0.0)
    back = half_b + YARD_BEHIND_M
    g0, g1 = max(left, gate - GATE_M / 2), min(right, gate + GATE_M / 2)
    lines = [LineString([at(left, front), at(g0, front)]), LineString([at(g1, front), at(right, front)]),
             LineString([at(left, front), at(left, back)]), LineString([at(right, front), at(right, back)])]
    return [line for line in lines if line.length > 0.8], LineString([at(g0, front), at(g1, front)])


def open_gate(gate, cx, cz):
    """The two leaves of a gate, swung open towards the house."""
    (ax, az), (bx, bz) = gate.coords[0], gate.coords[-1]
    length = math.hypot(bx - ax, bz - az)
    if length < 1.0:
        return []
    nx, nz = -(bz - az) / length, (bx - ax) / length
    if (cx - ax) * nx + (cz - az) * nz < 0:
        nx, nz = -nx, -nz
    half = length / 2
    return [LineString([(x, z), (x + nx * half, z + nz * half)]) for x, z in ((ax, az), (bx, bz))]


def fence_parts(emit, line, strip, height, tall=FENCE_H_M, pattern=0):
    """One upright strip along a straight line, following the ground. pattern: the drawing on the
    leaf of a gate (gate_patterns.py), 0 for none."""
    count = max(1, math.ceil(line.length / FENCE_STEP_M))
    points = [line.interpolate(i / count, normalized=True) for i in range(count + 1)]
    for p, q in zip(points, points[1:]):
        length = math.hypot(q.x - p.x, q.y - p.y) or 1.0
        out = ((q.y - p.y) / length, 0.0, -(q.x - p.x) / length)
        a, b = height(p.x, p.y), height(q.x, q.y)
        v, u0, u = (strip + 0.5) / 9.0, 0.0, length / FENCE_TILE_M
        low = high = v
        if pattern and length >= gate_patterns.NARROWEST_M:
            u0, u, foot, top = gate_patterns.leaf_uv(pattern, length, tall + 0.1)
            low, high = (strip + 1.0 - foot) / 9.0, (strip + 1.0 - top) / 9.0   # v runs down here
        emit.quad(vh.FENCE, (p.x, a - 0.1, p.y), (q.x, b - 0.1, q.y),
                  (q.x, b + tall, q.y), (p.x, a + tall, p.y), out,
                  ((u0, low), (u, low), (u, high), (u0, high)))


def clear_of(line, tree, shapes, clear=CLEAR_M):
    """The pieces of a line that stand on free ground."""
    for index in tree.query(line.buffer(clear), predicate='intersects'):
        line = line.difference(shapes[int(index)].buffer(clear))
        if line.is_empty:
            return []
    pieces = getattr(line, 'geoms', [line])
    return [piece for piece in pieces if piece.geom_type == 'LineString' and piece.length > 0.8]


JOIN_M = 0.65             # a slit this narrow is closed: nobody fits through it (WALKER_M on both sides)
AHEAD = 0.5               # cosine: what stands more to the side is not where the piece leads


def join(own, tree, fences, gate, taken):
    """The fence number `own` with its ends led on to another one that stands just ahead: clear_of
    leaves a slit at it. An end at the own gate stays. taken(line): something else is there."""
    piece = fences[own]
    for i in (0, 1):
        x, z = piece.coords[-i]
        ox, oz = piece.coords[i - 1]
        here = Point(x, z)
        if gate.distance(here) < 0.05:
            continue
        length = math.hypot(x - ox, z - oz)
        ux, uz = (x - ox) / length, (z - oz) / length
        ahead = LineString([(x, z), (x + ux * JOIN_M, z + uz * JOIN_M)])
        near = [fences[int(k)] for k in tree.query(here, predicate='dwithin', distance=JOIN_M) if k != own]
        ends = [q for line in near for q in shapely.get_coordinates(ahead.intersection(line)).tolist()]
        # Not straight ahead: the nearest point of a fence a little aside.
        ends = ends or [q for line in near for q in line.interpolate(line.project(here)).coords
                        if (q[0] - x) * ux + (q[1] - z) * uz > AHEAD * math.hypot(q[0] - x, q[1] - z)]
        if ends:
            end = min(ends, key=lambda q: math.hypot(q[0] - x, q[1] - z))
            longer = LineString([(ox, oz), end] if i else [end, (ox, oz)])
            if not taken(longer):
                piece = longer
    return piece


def lies_on(leaf, tree, fences):
    """An open leaf along a standing fence."""
    return any(fences[int(k)].buffer(0.1).intersection(leaf).length > 0.4
               for k in tree.query(leaf, predicate='dwithin', distance=0.1))


FRUIT_TREES = 3           # at most, behind a house
FRUIT_HEIGHT_M = (3.2, 5.2)


def orchard(cx, cz, toward_road, half, free):
    """(x, z, height) of the fruit trees behind a house. The yard planner of the game asks for
    them (yard-patches.ts) but has no model, so they stand in trees.json like every other tree."""
    dx, dz = cx - toward_road[0], cz - toward_road[1]
    length = math.hypot(dx, dz)
    if length < 1.0:
        return []
    dx, dz = dx / length, dz / length
    trees = []
    for k in range(FRUIT_TREES):
        back = half + 3.5 + pick(cx, cz, 31 + k) * 6.0
        aside = (k - 1) * 4.0 + (pick(cx, cz, 41 + k) - 0.5) * 1.5
        x, z = cx + dx * back - dz * aside, cz + dz * back + dx * aside
        if free(x, z):
            low, high = FRUIT_HEIGHT_M
            trees.append((x, z, low + pick(cx, cz, 51 + k) * (high - low)))
    return trees


WALKER_M = 0.35          # WALKER_RADIUS_M of the game


def unreachable(doors, polys, houses, fenced, roads):
    """The porches nobody can walk to from the road, round the houses and fences."""
    fences = STRtree(fenced)
    shut = {}
    for index, porch in doors.items():
        here = porch.centroid
        road = Point(roads(here.x, here.y))
        reach = max(30.0, here.distance(road) + 10.0)
        area = here.buffer(reach, quad_segs=3)
        walls = [fenced[int(i)].buffer(WALKER_M, quad_segs=2)
                 for i in fences.query(area, predicate='intersects')]
        walls += [polys[int(i)].buffer(WALKER_M - 0.05, join_style=2)
                  for i in houses.query(area, predicate='intersects')]
        free = area.difference(unary_union(walls)) if walls else area
        pieces = getattr(free, 'geoms', [free])
        if not any(p.intersects(porch.buffer(0.5)) and p.distance(road) < 3.0 for p in pieces):
            shut[index] = porch
    return shut


def open_the_way(doors, polys, houses, fenced, roads):
    """Take down the fences, the nearest first, that shut a porch in. Returns the porches that
    stay shut: those are closed in by the footprints of the data themselves."""
    shut = unreachable(doors, polys, houses, [line for line, *_ in fenced], roads)
    for index, porch in list(shut.items()):
        near = sorted((i for i, (line, *_) in enumerate(fenced) if line.distance(porch) < 6.0),
                      key=lambda i: fenced[i][0].distance(porch))
        gone = set()
        for i in near:
            gone.add(i)
            left = [line for k, (line, *_) in enumerate(fenced) if k not in gone]
            if not unreachable({index: porch}, polys, houses, left, roads):
                del shut[index]
                fenced[:] = [row for k, row in enumerate(fenced) if k not in gone]
                break
    return shut


def dress(buildings, polys, osm, villages, roadways, obstacles, height):
    """Give the footprints of the villages their building, collision top and drawn triangles.

    buildings and polys run in step; the first len(osm) come from OSM, with (polygon, tags).
    roadways: (axis line, width); obstacles: carriageways and water. A building drawn as several
    wings gets `parts`, their rectangles, for tight colliders. Returns (fruit trees, fences).
    """
    road_lines = [line for line, _ in roadways]
    lines = STRtree(road_lines)
    fenced, fenced_tree, pending = [], None, []
    drawn, leaves = [], []     # (line, owner, strip); gate leaves (leaf, owner, strip, drawing)
    porches, trees, doors = [], [], {}
    blockers = STRtree(obstacles)
    houses = STRtree(polys)

    def roads(x, z):
        here = Point(x, z)
        line = road_lines[int(lines.nearest(here))]
        near = line.interpolate(line.project(here))
        return near.x, near.y

    def repeated(index, area):
        """Two or more others of the same size stand close by."""
        near = houses.query(polys[index].centroid.buffer(90.0), predicate='intersects')
        return sum(1 for i in near
                   if int(i) != index and abs(polys[int(i)].area - area) < 0.12 * area) >= 2

    counts = {}
    for index, (b, poly) in enumerate(zip(buildings, polys)):
        tag = osm[index][1].get('building') if index < len(osm) else None
        if not vh.wanted(villages, tag, b['cx'], b['cz']):
            continue

        def blocked(ring, own=index):
            if len(blockers.query(ring, predicate='intersects')):
                return True
            return any(int(i) != own for i in houses.query(ring, predicate='intersects'))

        grounds = building_grade.levels(b['corners'], height)
        b['base'] = grounds[0] - 0.15
        box = vh.House(b['corners'])
        large = poly.area > vh.LARGEST_HOUSE_M2 or tag == 'ruins'
        irregular = poly.area < vh.RECT_FILL * 4 * box.hl * box.hw
        made, kind = None, 'house'
        if large or irregular:
            if large:
                x, z = roads(b['cx'], b['cz'])
                kind = village_halls.classify(tag, poly.area, 2 * box.hl, 2 * box.hw,
                                              math.hypot(x - b['cx'], z - b['cz']),
                                              repeated(index, poly.area))
            made = village_halls.build(poly, kind, grounds, roads)
        if made:
            b['village'], b['top'], b['parts'] = made
            b['ruin'] = kind == 'ruin'
        else:
            before = len(porches)
            b['village'], b['top'] = vh.build(b['corners'], poly.area, grounds, roads, blocked,
                                              porches)
            if len(porches) > before:
                doors[index] = porches[-1]
        if not large and poly.area >= vh.SHED_M2:
            pending.append(index)
        name = vh.village_at(villages, b['cx'], b['cz'])['id']
        counts.setdefault(name, {}).setdefault(kind, 0)
        counts[name][kind] += 1
    # fences after all houses; a line already fenced by the neighbour is not drawn twice
    landings, plots = STRtree(porches), []
    # A house without wings is drawn as its rectangle, which may stand out of the outline.
    solids = [Polygon(ring) for b, poly in zip(buildings, polys)
              for ring in (b.get('parts') or ([b['corners']] if 'village' in b else [poly.exterior.coords]))]
    walls = STRtree(solids)

    for index in pending:
        b = buildings[index]
        here = Point(b['cx'], b['cz'])
        line, width = roadways[int(lines.nearest(here))]
        t = line.project(here)
        p, q = line.interpolate(max(0.0, t - 3.0)), line.interpolate(min(line.length, t + 3.0))
        length = math.hypot(q.x - p.x, q.y - p.y)
        if length < 0.5:
            continue
        near = line.interpolate(t)
        around = [buildings[int(i)]['corners']
                  for i in houses.query(here.buffer(NEIGHBOUR_M), predicate='intersects')
                  if int(i) != index and polys[int(i)].area >= vh.SHED_M2]
        runs, gate = plot_lines(b['corners'], ((near.x, near.y), ((q.x - p.x) / length, (q.y - p.y) / length),
                                               width / 2.0), around)
        if runs is None:
            continue
        plots.append((index, near, runs, gate))
    gates = {index: gate for index, _, _, gate in plots}
    # The fence of a neighbour whose house stands closer or further would run across a gate.
    openings = [gate.buffer(CLEAR_M, cap_style=2) for gate in gates.values()]
    ways = STRtree(openings)

    def taken(line):
        return (any(len(t.query(line, predicate='intersects')) for t in (blockers, walls, landings))
                or any(openings[int(i)].intersection(line).length > 0.05 for i in ways.query(line)))

    for index, near, runs, gate in plots:
        b = buildings[index]

        def free(x, z):
            spot = Point(x, z).buffer(1.8)
            return not (len(houses.query(spot, predicate='intersects'))
                        or len(blockers.query(spot, predicate='intersects')))

        trees.extend(orchard(b['cx'], b['cz'], (near.x, near.y),
                             math.sqrt(polys[index].area) / 2, free))
        fence = int(pick(b['cx'], b['cz'], 23) * len(FENCE_STRIPS))
        gate_strip = (fence + 1 + int(pick(b['cx'], b['cz'], 29) * 5)) % len(FENCE_STRIPS)
        for run in runs:
            for piece in clear_of(run, blockers, obstacles):
                for piece in clear_of(piece, walls, solids, WALL_M):
                    for piece in clear_of(piece, landings, porches):
                        for piece in clear_of(piece, ways, openings, 0.01):
                            for part in (clear_of(piece, fenced_tree, fenced)
                                         if fenced_tree is not None else [piece]):
                                drawn.append((part, index, fence))
                                fenced.append(part)
        drawing = (gate_patterns.pattern_of(pick(b['cx'], b['cz'], 37)) if gate_strip in SHEET_STRIPS else 0)
        for leaf in open_gate(gate, b['cx'], b['cz']):
            if all(len(t.query(leaf, predicate='intersects')) == 0 for t in (blockers, walls)):
                leaves.append((leaf, index, gate_strip, drawing))
        fenced_tree = STRtree(fenced) if fenced else None
    shut = open_the_way(doors, solids, walls, drawn, roads)
    standing = [line for line, *_ in drawn]
    fenced_tree = STRtree(standing)
    for own, (_, index, strip) in enumerate(drawn):
        standing[own] = join(own, fenced_tree, standing, gates[index], taken)
        drawn[own] = (standing[own], index, strip)
    fenced_tree = STRtree(standing)
    leaves = [row for row in leaves if not lies_on(row[0], fenced_tree, standing)]
    emits = {}
    for line, index, strip in drawn:
        fence_parts(emits.setdefault(index, Emit()), line, strip, height)
    for line, index, strip, drawing in leaves:
        fence_parts(emits.setdefault(index, Emit()), line, strip, height, FENCE_H_M + 0.2, drawing)
    for index, emit in emits.items():
        for material, triangles in emit.parts.items():
            buildings[index]['village'].setdefault(material, []).extend(triangles)
    print('village buildings', counts, 'fence runs', len(drawn), 'fruit trees', len(trees),
          'porches', len(doors), 'shut in', len(shut), flush=True)
    return trees, [[*line.coords[0], *line.coords[-1]] for line, *_ in drawn]
