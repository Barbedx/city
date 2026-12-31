"""Where the priority and crossing signs of a survey stand: proposed from the roads, accepted by the mesh."""
import math

import shapely as s

from art_surface import TILE
import road_furniture

# Cells of the sign atlas of Okhtyrka (stages/21_street_furniture.py): row * 4 + column.
CELLS = {'50': 0, '30': 1, 'children': 2, 'crossing': 3, 'give_way': 4, 'stop': 5, 'main': 6, 'no_entry': 7,
         'ring': 29, 'main_end': 30}
PLATES = {'turn_ahead': 0, 'turn_right': 1, 'turn_both': 2}
ASIDE_M = 1.1
WIDER_M = (0.0, 0.9, 1.9)      # where the asphalt is wider than the road says; still the road's own sign
MORE_BACK_M = (0.0, 1.5, 3.0, 4.5, 6.0, 10.0, 14.0, 19.0, 25.0)
SAME_SIGN_M = 15.0
DRAWN_M = 10.0                 # a sign whose road has no asphalt and ground so near is off the map
SAME_FACE = 0.8
SIGHT_M = 14.0


def plate_code(plate):
    """0 none, 1 the ring sign, 2.. picture * 4 + clockwise quarter turns."""
    if plate is None:
        return 0
    return 1 if plate == 'ring' else 2 + PLATES[plate[0]] * 4 + plate[1]


def with_foot(line, place):
    """(x, z, nx, nz, x, z of the road axis beside it)."""
    foot = line.interpolate(line.project(s.Point(place[:2])))
    return (*place, foot.x, foot.y)


def proposed_signs(streets):
    """[(kind, plate code, [(x, z, nx, nz, foot x, foot z)], junction)]: places from the best one on."""
    result = []
    roads = streets.roads
    for want in streets.signs():
        road = roads[want['road']]
        side, places, line = road['drawWidth'] / 2 + ASIDE_M, [], s.LineString(road['pts'])
        for more, wider in [(m, w) for m in MORE_BACK_M for w in WIDER_M]:
            if want['kind'] == 'no_entry':
                x, z, dx, dz = road_furniture.along(road['pts'], want['idx'], want['step'], want['back'] + more)
                aside = side + wider
                place = x - dz * aside, z + dx * aside, -dx, -dz
            else:
                place = road_furniture.beside(road['pts'], want['idx'], want['step'], want['back'] + more, side + wider)
            places.append(with_foot(line, place))
        result.append((want['kind'], plate_code(want['plate']), places, want['node']))

    def both_ways(road, at, kind, distances):
        line = s.LineString(road['pts'])
        d = line.project(s.Point(at))
        a, foot, b = (line.interpolate(min(line.length, max(0, d + t))) for t in (-1, 0, 1))
        for sign in (1,) if road['oneway'] else (1, -1):
            travel = ((b.x - a.x) * sign, (b.y - a.y) * sign)
            found = [road_furniture.before(road['pts'], (foot.x, foot.y), travel, distance,
                                           road['drawWidth'] / 2 + ASIDE_M + wider)
                     for distance in distances for wider in WIDER_M]
            if any(found):
                result.append((kind, 0, [with_foot(line, place) for place in found if place], None))

    for at, road in streets.zebras():
        both_ways(road, at, 'crossing', (3.6, 5.5, 8.0, 11.0))
    for x, z in streets.schools:
        used = set()
        for _, road in streets.near(x, z, 150):
            if road['class'] == 'lane' or (road['name'] or road['id']) in used or len(used) == 2:
                continue
            used.add(road['name'] or road['id'])
            both_ways(road, (x, z), 'children', (38.0, 32.0, 44.0))
            both_ways(road, (x, z), '30', (58.0, 50.0, 66.0))
    return result


def place_signs(scene, layers, origin):
    """(packed rows, [(x, z, nx, nz, kind)]) of one tile: never on a road, in a gateway or behind a fence."""
    rows, put, at = [], [], scene.room(layers, origin, 0.1)
    ox, oz = origin
    for kind, plate, places, node in scene.signs.get(origin, ()):
        first = s.Point(places[0][0] - ox, places[0][1] - oz)
        if not all(len(tree.query(first, predicate='dwithin', distance=DRAWN_M)) for tree in (at.asphalt, at.ground)):
            if node:
                scene.undrawn.append(list(node))
            continue
        for x, z, nx, nz, fx, fz in places:
            if any(other[4] == kind and nx * other[2] + nz * other[3] > SAME_FACE
                   and math.dist((x, z), other[:2]) < SAME_SIGN_M for other in put):
                break              # said already
            if any(math.dist((x, z), other[:2]) < 1.2 for other in put):
                continue           # another post stands here: the next place
            here = s.Point(x, z)
            if len(scene.hard.query(here, predicate='intersects')) or len(scene.soft.query(here, predicate='intersects')):
                continue
            if len(scene.fences.query(s.LineString([(x, z), (fx, fz)]), predicate='intersects')):
                continue
            y = at(x, z)
            if y is None:
                continue
            put.append((x, z, nx, nz, kind))
            rows.append((x - ox, y, z - oz, nx + 1, nz + 1, CELLS[kind], plate, 0))
            scene.counts[kind] += 1
            break
    return rows, put


def sight_lines(signs):
    """The stretch in front of each face that has to stay open, world metres."""
    return [s.LineString([(x + nx * 0.3, z + nz * 0.3), (x + nx * SIGHT_M, z + nz * SIGHT_M)])
            for x, z, nx, nz, _ in signs]


def clear_view(plants, origin, sight):
    """Vegetation rows (x, y, z, height, turn) without what would hide a sign: bushes too."""
    if sight is None:
        return plants
    ox, oz = origin
    return [row for row in plants if not len(sight.query(s.Point(row[0] + ox, row[2] + oz), predicate='dwithin',
                                                        distance=1.5 if row[3] < 2 else min(3.0, max(2.0, row[3] * 0.3))))]
