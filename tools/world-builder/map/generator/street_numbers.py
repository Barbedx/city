"""House numbers along a street that the source keeps as several lines. Pure."""
import math

from shapely.geometry import LineString, Point


def chain(lines):
    """The lines of one street in the order of a walk: from the end farthest from the rest, each next
    one the nearest, turned so that the walk goes on. A branch comes after the line it leaves."""
    rest = [list(line) for line in lines]
    if not rest:
        return []
    ends = [end for line in rest for end in (line[0], line[-1])]
    middle = (sum(x for x, _ in ends) / len(ends), sum(z for _, z in ends) / len(ends))
    at = max(ends, key=lambda end: (math.dist(end, middle), end))
    walk = []
    while rest:
        line = min(rest, key=lambda part: min(math.dist(at, part[0]), math.dist(at, part[-1])))
        rest.remove(line)
        if math.dist(at, line[-1]) < math.dist(at, line[0]):
            line.reverse()
        walk.append(line)
        at = line[-1]
    return walk


def numbers(lines, houses):
    """One number per house (x, z): odd on the left of the walk, even on the right, growing along it."""
    walk = [LineString(line) for line in chain(lines)]
    places = []
    for index, (x, z) in enumerate(houses):
        at = Point(x, z)
        if not walk:
            places.append((0, 0.0, 1, index))
            continue
        part = min(range(len(walk)), key=lambda i: walk[i].distance(at))
        line = walk[part]
        s = line.project(at)
        p, q = line.interpolate(max(0.0, s - 0.5)), line.interpolate(min(line.length, s + 0.5))
        right = (q.x - p.x) * (z - p.y) - (q.y - p.y) * (x - p.x) > 0
        places.append((part, s, 2 if right else 1, index))
    result = [0] * len(houses)
    following = {1: 1, 2: 2}
    for _, _, side, index in sorted(places):
        result[index] = following[side]
        following[side] += 2
    return result
