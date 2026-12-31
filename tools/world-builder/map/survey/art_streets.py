"""What stands and lies in the streets of a survey: priority signs, zebras, earth lanes, poles, benches.

World places are proposed once from the mapped roads; every tile accepts them against its final mesh.
"""
from collections import Counter, defaultdict
import math

import numpy as np
import shapely as s
from shapely.affinity import translate

from art_railways import drape
from art_rules import embankments, houses
from art_surface import TILE, Surface, plan
from sign_places import CELLS, plate_code, proposed_signs, place_signs, sight_lines  # noqa: F401

SIGN, EARTH, PAINT, STEEL, GLASS, WOOD = 50, 51, 9, 28, 29, 19
ROAD_ROOM_M, HOUSE_ROOM_M, GATE_ROOM_M = 0.45, 0.4, 2.3
ZEBRA_M, STRIPE_M, STRIPE_GAP_M = 3.0, 0.45, 0.55
POLE_STEP_M, LAMP_STEP_M, LAMP_NEAR_M = 36.0, 42.0, 60.0
POLE_ASIDE_M = 0.95
BENCH_SHARE = 0.12
EARTH_LIFT_M = 0.02


def proposed_furniture(streets, drives, lamps):
    """[(kind, x, z, tx, tz)]: poles of private streets, lamps of the others, benches beside gates."""
    result = []
    known = s.STRtree(s.points(lamps)) if len(lamps) else s.STRtree([])
    for road, line in zip(streets.roads, streets.lines):
        if road['bridge'] or not (road['private'] or road['built']):
            continue
        private = road['private']
        step = POLE_STEP_M if private else LAMP_STEP_M
        side = 1 if houses.pick(*road['pts'][0], 141) < 0.5 else -1
        for k in range(int(line.length // step)):
            d = (k + 0.5) * step
            a, p, b = (line.interpolate(d + t) for t in (-1, 0, 1))
            length = a.distance(b)
            if length < 1.5 or not private and len(known.query(p, predicate='dwithin', distance=LAMP_NEAR_M)):
                continue
            tx, tz = (b.x - a.x) / length, (b.y - a.y) / length
            out = side * (road['drawWidth'] / 2 + POLE_ASIDE_M)
            result.append(('pole' if private else 'lamp', p.x - tz * out, p.y + tx * out, tx, tz))
    for gate, _, axis, _ in drives:
        (ax, az), (bx, bz) = gate.coords
        if houses.pick(ax, az, 142) >= BENCH_SHARE:
            continue
        (cx, cz), (hx, hz) = axis.coords[0], axis.coords[-1]
        away = math.hypot(cx - hx, cz - hz) or 1.0
        nx, nz = (cx - hx) / away, (cz - hz) / away
        ux, uz = (bx - ax) / gate.length, (bz - az) / gate.length
        result.append(('bench', bx + ux * 1.6 + nx * 0.5, bz + uz * 1.6 + nz * 0.5, ux, uz))
    return result


def by_tile(rows, at):
    tiles = defaultdict(list)
    for row in rows:
        x, z = at(row)
        tiles[math.floor(x / TILE) * TILE, math.floor(z / TILE) * TILE].append(row)
    return tiles


def bench(x, y, z, tx, tz):
    """A plank on two boards, 1.5 m long."""
    def board(along, half, low, high):
        ends = [(x + tx * along - tz * q, y, z + tz * along + tx * q) for q in (-half, half)]
        return embankments._wall(*ends, low, high)
    a, b = [(x + tx * q, z + tz * q) for q in (-0.75, 0.75)]
    w = 0.17
    corners = [(a[0] - tz * w, y + 0.45, a[1] + tx * w), (b[0] - tz * w, y + 0.45, b[1] + tx * w),
               (b[0] + tz * w, y + 0.45, b[1] - tx * w), (a[0] + tz * w, y + 0.45, a[1] - tx * w)]
    return board(-0.55, 0.15, -0.1, 0.44) + board(0.55, 0.15, -0.1, 0.44) + [
        (corners[0], corners[1], corners[2]), (corners[0], corners[2], corners[3])]


class StreetScene:
    def __init__(self, streets, drives, fences, lamps):
        self.signs = by_tile(proposed_signs(streets), lambda row: row[2][0][:2])
        self.things = by_tile(proposed_furniture(streets, drives, lamps), lambda row: row[1:3])
        self.zebras = streets.zebras()
        self.zebra_tree = s.STRtree([s.Point(at) for at, _ in self.zebras])
        self.gates = s.STRtree([axis for _, _, axis, _ in drives])
        self.fences = s.STRtree(fences)
        soft = [line.buffer(road['drawWidth'] / 2 + 0.3) for road, line in zip(streets.roads, streets.lines)
                if road['soft'] and not road['bridge']]
        self.soft = s.STRtree(soft)
        self.hard = s.STRtree([line.buffer(road['drawWidth'] / 2 + 0.05) for road, line in zip(streets.roads, streets.lines)
                               if not road['soft']])
        self.streets, self.tile_signs = streets, []
        self.stood, self.undrawn, self.sight = {}, [], None   # signs by tile, wants off the map, their view
        self.placed = []          # what the audit reads: world signs, poles, lamps, benches
        self.counts = Counter()

    def earth_area(self, origin):
        """The part of a tile where the road is bare earth, in tile metres."""
        ox, oz = origin
        box = s.box(ox, oz, ox + TILE, oz + TILE)
        found = self.soft.query(box, predicate='intersects')
        if not len(found):
            return None
        area = s.union_all(self.soft.geometries[found]).intersection(box)
        over = self.hard.query(area, predicate='intersects')
        if len(over):
            area = area.difference(s.union_all(self.hard.geometries[over]))
        return translate(area, -ox, -oz)

    def unpainted(self, origin):
        """A test for the centre line: no paint on earth, and none through a zebra."""
        earth = self.earth_area(origin)
        if earth is not None:
            s.prepare(earth)

        def free(x, z):
            if len(self.zebra_tree.query(s.Point(x + origin[0], z + origin[1]), predicate='dwithin', distance=4.5)):
                return False
            return earth is None or not earth.intersects(s.Point(x, z))
        return free

    def paint(self, layers, origin):
        """{material: vertices}: earth over the asphalt of lanes, and the stripes of crossings."""
        output = {}
        earth = self.earth_area(origin)
        road = Surface(layers['road'])
        if earth is not None and len(road.faces):
            parts = s.get_parts(earth)
            hits = road.tree.query(parts, predicate='intersects')
            rows = [row for i, part in enumerate(parts) for row in drape(
                part, road.faces[hits[1, hits[0] == i]], EARTH_LIFT_M)]
            if rows:
                output[EARTH] = rows
                self.counts['earth m2'] += round(earth.area)
        stripes = []
        ox, oz = origin
        box = s.box(ox + 12, oz + 12, ox + TILE - 12, oz + TILE - 12)
        for i in sorted(self.zebra_tree.query(box, predicate='contains')):
            (x, z), way = self.zebras[i]
            line = s.LineString(way['pts'])
            d = line.project(s.Point(x, z))
            a, p, b = (line.interpolate(d + t) for t in (-1, 0, 1)) if 1 < d < line.length - 1 else (
                line.interpolate(max(0, d - 1)), line.interpolate(d), line.interpolate(min(line.length, d + 1)))
            length = a.distance(b)
            tx, tz = (b.x - a.x) / length, (b.y - a.y) / length
            pitch, drawn = STRIPE_M + STRIPE_GAP_M, 0
            count = int((way['drawWidth'] - 0.4) / pitch)
            for k in range(count):
                q = (k - (count - 1) / 2) * pitch
                quad = [(p.x - ox + tx * u - tz * (q + v), p.y - oz + tz * u + tx * (q + v))
                        for u, v in ((-ZEBRA_M / 2, -STRIPE_M / 2), (ZEBRA_M / 2, -STRIPE_M / 2),
                                     (ZEBRA_M / 2, STRIPE_M / 2), (-ZEBRA_M / 2, STRIPE_M / 2))]
                shape = s.Polygon(quad)
                faces = road.faces[road.tree.query(shape, predicate='intersects')]
                if len(faces):
                    stripes.extend(drape(shape, faces, 0.035))
                    drawn = 1
            self.counts['zebras'] += drawn
        if stripes:
            output[PAINT] = stripes
        return output

    def room(self, layers, origin, margin=0.8):
        """(x, z, radius) → the height of the ground where a thing may stand, else None."""
        asphalt = s.STRtree(np.concatenate([plan(layers[k]) for k in ('road', 'bridge')]))
        hard = s.STRtree(np.concatenate([plan(layers[k]) for k in ('house', 'water', 'channel')]))
        ground = Surface(layers['ground'], layers['path'], layers['wood'])
        ox, oz = origin

        def at(wx, wz, road_room=ROAD_ROOM_M, gate_room=GATE_ROOM_M, fence_room=0.3):
            x, z = wx - ox, wz - oz
            here, world = s.Point(x, z), s.Point(wx, wz)
            if not (margin < x < TILE - margin and margin < z < TILE - margin):
                return None
            if len(asphalt.query(here, predicate='dwithin', distance=road_room)) or len(
                    hard.query(here, predicate='dwithin', distance=HOUSE_ROOM_M)):
                return None
            if len(self.gates.query(world, predicate='dwithin', distance=gate_room)) or len(
                    self.fences.query(world, predicate='dwithin', distance=fence_room)):
                return None
            return ground.at(x, z)
        at.asphalt, at.ground = asphalt, ground.tree
        return at

    def place_all(self, tiles):
        """Stand every sign first: the planting keeps out of their view, across tile borders.
        tiles: (origin, layers) of the whole package."""
        covered = set()
        for origin, layers in tiles:
            self.sign_rows(layers, origin)
            covered.add(origin)
        self.undrawn.extend(list(node) for origin, rows in self.signs.items() if origin not in covered
                            for *_, node in rows if node)
        self.sight = s.STRtree(sight_lines([sign for _, signs in self.stood.values() for sign in signs]))

    def sign_rows(self, layers, origin):
        if origin not in self.stood:
            self.stood[origin] = place_signs(self, layers, origin)
        rows, signs = self.stood[origin]
        self.tile_signs = signs
        return {SIGN: rows} if rows else {}

    def furniture(self, layers, origin):
        output, at = defaultdict(list), self.room(layers, origin)
        for kind, x, z, tx, tz in self.things.get(origin, ()):
            for step in (0.0, 3.0, -3.0, 6.0, -6.0) if kind != 'bench' else (0.0,):
                px, pz = x + tx * step, z + tz * step
                y = at(px, pz, 0.7) if kind != 'bench' else at(px, pz, 0.9, 1.9, 0.25)
                if y is not None and not any(math.dist((px, pz), p[:2]) < 1.2 for p in self.tile_signs):
                    break
            else:
                continue
            here = (px - origin[0], y, pz - origin[1])
            if kind == 'bench':
                output[WOOD].extend(bench(*here, tx, tz))
            else:
                top = 7.2 if kind == 'pole' else 6.0
                output[STEEL].extend(embankments._post(here, 0.11 if kind == 'pole' else 0.075, -0.3, top))
                output[GLASS].extend(embankments._post(here, 0.19, top - 0.02, top + 0.15))
            self.placed.append((kind, px, pz, tx, tz))
            self.counts[kind] += 1
        return output

    def layout(self):
        """The placed things in the form `street_audit.py` reads for Okhtyrka."""
        def of(kind):
            return [list(row[1:]) for row in self.placed if row[0] == kind]
        signs = [list(sign) for _, rows in self.stood.values() for sign in rows]
        return {'undrawn': self.undrawn, 'roads': [{'id': str(road['id']), 'kind': road['kind'], 'name': road['name'], 'place': road['place'], 'width': road['drawWidth'],
                           'pts': [list(p) for p in road['pts']], 'surface': road['surface'], 'class': road['class'],
                           'oneway': road['oneway'], 'mapped': bool(road['surfaceTag']) or not road['private'],
                           'walk': 'dirt' if road['private'] or road['class'] == 'lane' else 'paved'}
                          for road in self.streets.roads],
                'signs': signs, 'poles': of('pole'), 'lamps': of('lamp'), 'gateBenches': of('bench'),
                'plots': [], 'plates': [], 'signals': [], 'dashes': [], 'cars': [], 'trees': [], 'rivers': []}


def load(target, path, package, yards=None):
    import osmium

    from art_yards import Yards
    from navigation import project
    from street_plan import Plan
    yards = yards or Yards.load(target, path)
    lamps = [project(obj.location) for obj in osmium.FileProcessor(str(path), osmium.osm.NODE)
             if obj.tags.get('highway') == 'street_lamp']
    return StreetScene(Plan.load(target, path, package), yards.drives, [line for _, line, _ in yards.lines], lamps)
