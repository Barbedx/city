"""Where a fence stands: what it must leave free and the corner two neighbours share. Pure."""
import math

import shapely
from shapely import STRtree
from shapely.geometry import LineString, Point

CLEAR_M = 0.35            # from a fence to a wall or to the asphalt
SHORTEST_M = 0.7          # a shorter piece is no fence
NEIGHBOUR_GAP_M = 3.5     # a wider space between two front fences is a passage
NEIGHBOUR_ASIDE_M = 3.0   # front fences farther apart than this stand in two rows
NEIGHBOUR_STRAIGHT = 0.94  # cosine of the turn between neighbours of one street
GATE_CLEAR_M = 0.3        # a corner stays this far from the gate


class Obstacles:
    """Shapes no fence may cross."""

    def __init__(self, shapes):
        self.shapes = [shape for shape in shapes if not shape.is_empty]
        self.tree = STRtree(self.shapes)

    def near(self, line):
        return [self.shapes[i] for i in sorted(self.tree.query(line.buffer(CLEAR_M), predicate='intersects'))]

    def clear(self, a, b):
        """The pieces of the line a-b that stand on free ground, from a to b."""
        line = LineString([a, b])
        for shape in self.near(line):
            line = line.difference(shape.buffer(CLEAR_M))
        pieces = [part for part in shapely.get_parts(line)
                  if part.geom_type == 'LineString' and part.length >= SHORTEST_M]
        start = Point(a)
        pieces.sort(key=lambda part: start.distance(part))
        return [(part.coords[0], part.coords[-1]) for part in pieces]


def without(pieces, points, half):
    """The pieces of one straight line less `half` m on both sides of every point's foot on it."""
    result = [(tuple(p), tuple(q)) for p, q in pieces]
    for x, z in points:
        cut = []
        for (ax, az), (bx, bz) in result:
            length = math.hypot(bx - ax, bz - az)
            if length < 1e-6:
                continue
            dx, dz = (bx - ax) / length, (bz - az) / length
            foot = (x - ax) * dx + (z - az) * dz
            for start, end in ((0.0, min(length, foot - half)), (max(0.0, foot + half), length)):
                if end - start > 1e-6:
                    cut.append(((ax + dx * start, az + dz * start), (ax + dx * end, az + dz * end)))
        result = cut
    return result


def place_opening(pieces, a, width, wanted):
    """Where an opening of this width starts on the free pieces of a line, as near to `wanted` as it
    fits: metres from the start `a` of the line. None: no piece is long enough."""
    starts = []
    for p, q in pieces:
        first, last = math.dist(a, p), math.dist(a, q) - width
        if first <= last:
            starts.append(min(max(wanted, first), last))
    return min(starts, key=lambda start: abs(start - wanted), default=None)


def _toward(front, x, z):
    """(end of the front on the side of (x, z), end of its gate there)."""
    (ax, az), (bx, bz) = front['a'], front['b']
    side = (x - front['cx']) * (ax - bx) + (z - front['cz']) * (az - bz)
    return ('a', 'gate_a') if side > 0 else ('b', 'gate_b')


def _shared_corner(one, two, passages):
    """The corner in the middle between the facing ends of two fronts, or None: no neighbours."""
    dx, dz = two['cx'] - one['cx'], two['cz'] - one['cz']
    far = math.hypot(dx, dz)
    if far < 1e-6:
        return None
    units = []
    for front in (one, two):
        ex, ez = front['a'][0] - front['b'][0], front['a'][1] - front['b'][1]
        length = math.hypot(ex, ez)
        units.append((ex / length, ez / length))
    (ux, uz), (vx, vz) = units
    if abs(ux * vx + uz * vz) < NEIGHBOUR_STRAIGHT or abs(dx * uz - dz * ux) > NEIGHBOUR_ASIDE_M:
        return None
    if one['out'][0] * two['out'][0] + one['out'][1] * two['out'][1] < 0:
        return None
    end, gate = _toward(one, two['cx'], two['cz'])
    other, other_gate = _toward(two, one['cx'], one['cz'])
    (px, pz), (qx, qz) = one[end], two[other]
    dx, dz = dx / far, dz / far
    if (qx - px) * dx + (qz - pz) * dz > NEIGHBOUR_GAP_M:
        return None
    corner = ((px + qx) / 2, (pz + qz) / 2)
    if ((corner[0] - one[gate][0]) * dx + (corner[1] - one[gate][1]) * dz < GATE_CLEAR_M
            or (two[other_gate][0] - corner[0]) * dx + (two[other_gate][1] - corner[1]) * dz < GATE_CLEAR_M):
        return None
    if any(line.intersects(LineString([one[gate], two[other_gate]])) for line in passages.near(
            LineString([one[gate], two[other_gate]]))):
        return None
    return corner


def share_corners(fronts, passages):
    """Front fences of neighbours that nearly meet or overlap end in one common corner.

    fronts: dicts with the ends `a` and `b`, the gate between `gate_a` and `gate_b`, the middle
    `cx`, `cz` and the direction `out` to the street; `a` and `b` move. passages: ways between plots.
    Returns the pairs of indices that share a corner.
    """
    if not fronts:
        return []
    tree = STRtree([Point(front['cx'], front['cz']) for front in fronts])
    choice = {}
    for i, front in enumerate(fronts):
        reach = 2 * math.dist(front['a'], front['b'])
        for j in tree.query(Point(front['cx'], front['cz']), predicate='dwithin', distance=reach):
            j = int(j)
            if j == i:
                continue
            corner = _shared_corner(front, fronts[j], passages)
            if corner is None:
                continue
            key = (i, _toward(front, fronts[j]['cx'], fronts[j]['cz'])[0])
            away = math.dist((front['cx'], front['cz']), (fronts[j]['cx'], fronts[j]['cz']))
            if key not in choice or (away, j) < choice[key][:2]:
                choice[key] = (away, j, corner)
    # Only when each is the nearest neighbour of the other on that side.
    moves = [(i, end, j, corner) for (i, end), (_, j, corner) in choice.items()
             if any(choice.get((j, other), (0, -1))[1] == i for other in ('a', 'b'))]
    for i, end, _, corner in moves:
        fronts[i][end] = corner
    return sorted((i, j) for i, _, j, _ in moves if i < j)
