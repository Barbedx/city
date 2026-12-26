"""Planar geometry for the frontage heuristic (world metres)."""

import math

Point = tuple[float, float]
Ring = tuple[Point, ...]
Bounds = tuple[float, float, float, float]


def bounds(points: tuple[Point, ...]) -> Bounds:
    xs, zs = zip(*points)
    return min(xs), min(zs), max(xs), max(zs)


def bounds_within(a: Bounds, b: Bounds, margin: float) -> bool:
    return (
        a[0] <= b[2] + margin and b[0] <= a[2] + margin
        and a[1] <= b[3] + margin and b[1] <= a[3] + margin
    )


def edges(ring: Ring):
    return zip(ring, ring[1:] + ring[:1])


def contains(ring: Ring, point: Point) -> bool:
    x, z = point
    inside = False
    for (ax, az), (bx, bz) in edges(ring):
        if (az > z) != (bz > z) and x < ax + (bx - ax) * (z - az) / (bz - az):
            inside = not inside
    return inside


def _turn(a: Point, b: Point, p: Point) -> float:
    return (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])


def _point_segment_distance(p: Point, a: Point, b: Point) -> float:
    dx, dz = b[0] - a[0], b[1] - a[1]
    length_squared = dx * dx + dz * dz
    if length_squared == 0:
        return math.dist(p, a)
    t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / length_squared
    t = max(0.0, min(1.0, t))
    return math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dz))


def _segment_distance(a: Point, b: Point, c: Point, d: Point) -> float:
    if _turn(a, b, c) * _turn(a, b, d) < 0 and _turn(c, d, a) * _turn(c, d, b) < 0:
        return 0.0
    return min(
        _point_segment_distance(a, c, d), _point_segment_distance(b, c, d),
        _point_segment_distance(c, a, b), _point_segment_distance(d, a, b),
    )


def ring_segment_distance(ring: Ring, a: Point, b: Point) -> float:
    if contains(ring, a) or contains(ring, b):
        return 0.0
    return min(_segment_distance(c, d, a, b) for c, d in edges(ring))


def ring_distance(first: Ring, second: Ring) -> float:
    if contains(first, second[0]) or contains(second, first[0]):
        return 0.0
    return min(
        _segment_distance(a, b, c, d)
        for a, b in edges(first) for c, d in edges(second)
    )


def rectangle(x: float, z: float, yaw: float, length: float, width: float) -> Ring:
    c, s = math.cos(yaw), math.sin(yaw)
    half_l, half_w = length / 2, width / 2
    return tuple(
        (x + lx * c + lz * s, z - lx * s + lz * c)
        for lx, lz in ((-half_l, -half_w), (half_l, -half_w), (half_l, half_w), (-half_l, half_w))
    )
