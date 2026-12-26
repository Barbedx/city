"""Deterministic, review-only residential frontage suggestions for City."""

from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass
import hashlib
import json
import math

from footprint_geometry import (
    Point, Ring, bounds, bounds_within, rectangle, ring_distance, ring_segment_distance,
)

SOURCE = 'heuristic/residential-frontage/v1'
RESIDENTIAL = {'residential', 'unclassified', 'living_street'}
ROAD_WIDTHS = {
    'motorway': 22, 'trunk': 21, 'primary': 18, 'secondary': 15, 'tertiary': 11,
    'residential': 7, 'unclassified': 7, 'service': 6, 'living_street': 7,
    'pedestrian': 6, 'footway': 3, 'path': 2.6, 'cycleway': 3.2, 'track': 4, 'steps': 3,
}
SPACING = 20.0
MIN_ROAD_LENGTH = 22.0
CENTRE_OFFSET_FROM_ROAD_EDGE = 9.5
ROAD_CLEARANCE = 1.4
BUILDING_CLEARANCE = 1.6
CONTEXT_DISTANCE = 45.0
HOUSE_LENGTH = 10.0
HOUSE_WIDTH = 8.0
HOUSE_LEVELS = 1


@dataclass(frozen=True)
class Road:
    kind: str
    points: tuple[Point, ...]
    width: float
    ref: str | None


@dataclass(frozen=True)
class Evidence:
    road_kind: str
    road_ref: str | None
    station_m: float
    side: int
    road_width_m: float
    nearest_occupied_m: float
    road_clearance_min_m: float
    footprint_clearance_min_m: float


@dataclass(frozen=True)
class Suggestion:
    id: str
    source: str
    x: float
    z: float
    yaw: float
    footprint: Ring
    evidence: Evidence
    confidence: float

    def added_row(self, edit_id: str) -> dict:
        return {
            'id': edit_id, 'x': self.x, 'z': self.z, 'yaw': self.yaw,
            'length': HOUSE_LENGTH, 'width': HOUSE_WIDTH, 'levels': HOUSE_LEVELS,
        }


def _number(value) -> float:
    if type(value) not in (int, float) or not math.isfinite(value):
        raise ValueError('expected a finite number')
    return float(value) or 0.0


def _points(raw: Iterable[Sequence[float]]) -> tuple[Point, ...]:
    return tuple((_number(x), _number(z)) for x, z in raw)


def _road(row) -> Road:
    if isinstance(row, Mapping):
        kind, raw_points, ref = row['kind'], row['pts'], row.get('id')
        width = _number(row['width']) if 'width' in row else None
    else:
        kind, raw_points, *metadata = row
        if len(metadata) > 1:
            raise ValueError('road row must contain kind, points and an optional id')
        ref = metadata[0] if metadata else None
        width = None
    if not isinstance(kind, str) or not kind:
        raise ValueError('road kind must be a non-empty string')
    if ref is not None and (type(ref) not in (int, str) or ref == ''):
        raise ValueError('road id must be an integer, string or None')
    if width is None:
        width = ROAD_WIDTHS.get(kind, 5.0)
    if width <= 0:
        raise ValueError('road width must be positive')
    points: list[Point] = []
    for point in _points(raw_points):
        if not points or point != points[-1]:
            points.append(point)
    if len(points) < 2:
        raise ValueError('road must have two distinct consecutive points')
    forward = tuple(points)
    return Road(kind, min(forward, forward[::-1]), width, str(ref) if ref is not None else None)


def _occupied_ring(raw) -> Ring:
    ring = _points(raw)
    if ring and ring[0] == ring[-1]:
        ring = ring[:-1]
    if len(set(ring)) < 3:
        raise ValueError('occupied footprint must have at least three distinct points')
    return ring


def _stations(road: Road):
    segments = [(a, b, math.dist(a, b)) for a, b in zip(road.points, road.points[1:])]
    length = sum(size for _, _, size in segments)
    if length < MIN_ROAD_LENGTH:
        return
    count = int(length // SPACING)
    index, start = 0, 0.0
    for k in range(count):
        station = (k + 0.5) * length / count
        while station >= start + segments[index][2]:
            start += segments[index][2]
            index += 1
        a, b, size = segments[index]
        tx, tz = (b[0] - a[0]) / size, (b[1] - a[1]) / size
        yield station, a[0] + (station - start) * tx, a[1] + (station - start) * tz, tx, tz


def _rounded(value: float) -> float:
    return round(value, 3) or 0.0


def _suggestion_id(x: float, z: float, yaw: float) -> str:
    placement = json.dumps([SOURCE, x, z, yaw], separators=(',', ':'))
    return 'frontage/' + hashlib.sha256(placement.encode('ascii')).hexdigest()[:24]


def suggest_frontage(roads: Iterable, occupied_footprints: Iterable) -> tuple[Suggestion, ...]:
    """Return proposals for City road rows and occupied [x, z] polygon rings."""
    streets = sorted({_road(row) for row in roads},
                     key=lambda road: (road.points, road.kind, road.width, road.ref or ''))
    rings = map(_occupied_ring, occupied_footprints)
    occupied = [(bounds(ring), ring) for ring in rings]
    if not occupied:
        return ()
    road_obstacles = [
        (bounds((a, b)), a, b, road.width / 2 + ROAD_CLEARANCE)
        for road in streets for a, b in zip(road.points, road.points[1:])
    ]
    proposals: list[Suggestion] = []
    proposed_footprints = []
    for road in streets:
        if road.kind not in RESIDENTIAL or road.width < 4:
            continue
        offset = road.width / 2 + CENTRE_OFFSET_FROM_ROAD_EDGE
        for station, sx, sz, tx, tz in _stations(road):
            # The house axis is undirected. City yaw is measured about +y.
            yaw = _rounded((math.atan2(-tz, tx) + math.pi / 2) % math.pi - math.pi / 2)
            for side in (1, -1):
                x, z = _rounded(sx - tz * side * offset), _rounded(sz + tx * side * offset)
                footprint = rectangle(x, z, yaw, HOUSE_LENGTH, HOUSE_WIDTH)
                box = bounds(footprint)
                nearest = min(
                    (ring_distance(footprint, ring) for other, ring in occupied
                     if bounds_within(box, other, CONTEXT_DISTANCE)),
                    default=math.inf,
                )
                if not BUILDING_CLEARANCE < nearest <= CONTEXT_DISTANCE:
                    continue
                if any(
                    bounds_within(box, other, clearance)
                    and ring_segment_distance(footprint, a, b) <= clearance
                    for other, a, b, clearance in road_obstacles
                ):
                    continue
                if any(
                    bounds_within(box, other, BUILDING_CLEARANCE)
                    and ring_distance(footprint, ring) <= BUILDING_CLEARANCE
                    for other, ring in proposed_footprints
                ):
                    continue
                proposed_footprints.append((box, footprint))
                evidence = Evidence(
                    road.kind, road.ref, _rounded(station), side, road.width, _rounded(nearest),
                    ROAD_CLEARANCE, BUILDING_CLEARANCE,
                )
                context = (CONTEXT_DISTANCE - nearest) / (CONTEXT_DISTANCE - BUILDING_CLEARANCE)
                proposals.append(Suggestion(
                    _suggestion_id(x, z, yaw), SOURCE, x, z, yaw, footprint, evidence,
                    round(0.35 + 0.30 * context, 2),
                ))
    return tuple(proposals)
