"""Whole-street yard proposals. Coordinates are in City metres, not parcel records."""
from collections import Counter, defaultdict
import math

import numpy as np
import osmium
import shapely as s

from art_rules import houses, yards
from navigation import LOCAL, MAJOR, project
from urban_space import SIDEWALK

GATE = 3.8
MAX_SETBACK = 24
STYLES = (0, 1, 2, 3, 4, 4, 5, 7, 8)


def sources(path, wanted):
    streets, mapped, keep = {}, [], []
    degree = Counter()
    for obj in osmium.FileProcessor(str(path)).with_locations():
        tags = obj.tags
        road, barrier = tags.get('highway'), tags.get('barrier')
        if obj.is_node() and obj.location.valid():
            if barrier in ('gate', 'entrance', 'lift_gate') or tags.get('entrance'):
                keep.append(s.Point(project(obj.location)).buffer(GATE / 2))
            elif road in ('bus_stop', 'traffic_signals', 'crossing', 'street_lamp'):
                keep.append(s.Point(project(obj.location)).buffer(1 if road == 'street_lamp' else 4))
            continue
        if not obj.is_way() or len(obj.nodes) < 2 or tags.get('tunnel', 'no') != 'no':
            continue
        rail = tags.get('railway') in ('rail', 'tram', 'light_rail')
        parking = tags.get('amenity') in ('parking', 'parking_space')
        if not (road or barrier or rail or parking) or not all(n.location.valid() for n in obj.nodes):
            continue
        points = [project(n.location) for n in obj.nodes]
        line = s.LineString(points).normalize()
        if not line.length:
            continue
        if parking and line.is_ring:
            keep.append(s.Polygon(line))
        if rail or barrier in ('gate', 'entrance', 'hedge'):
            keep.append(line.buffer(3 if rail else 1))
        if barrier in ('fence', 'wall'):
            style = {'wood': 2, 'metal': 5, 'brick': 7, 'concrete': 8}.get(tags.get('material'))
            mapped.append((line, style if style is not None else (7 if barrier == 'wall' else None)))
        if road in MAJOR | LOCAL:
            degree.update(points)
            degree.update(points[1:-1])
            if obj.id in wanted and road in (LOCAL | {'tertiary', 'secondary', 'primary'}) - {'service'}:
                streets[obj.id] = line
    keep.extend(s.Point(p).buffer(6) for p, n in degree.items() if n >= 3)
    return streets, mapped, keep


def layout(rows, streets, mapped, keep):
    """Prefer observed fences. Reserve accesses globally before placing any segment."""
    homes, fronts = [], defaultdict(list)
    for row in rows:
        front = row['front']
        if not front:
            continue
        a, b = np.array(front['wall'])
        door, curb = (a + b) / 2, np.array(front['curb'])
        private = row['use'] == 'detached' and row['areaM2'] >= 30
        half = GATE / 2 if private else 1.05
        keep.append(s.LineString([door, curb]).buffer(half, quad_segs=3))
        if not private or front['setbackM'] > MAX_SETBACK:
            continue
        homes.append(row['centre'])
        way = front['way']
        road = streets.get(way)
        if road is None:
            continue
        d = road.project(s.Point(curb))
        tangent = np.array(road.interpolate(min(d+2, road.length)).coords[0]) - np.array(
            road.interpolate(max(0, d-2)).coords[0])
        if np.linalg.norm(tangent) < 1:
            continue
        tangent /= np.linalg.norm(tangent)
        normal = np.array([-tangent[1], tangent[0]])
        side = 1 if normal @ (door - curb) > 0 else -1
        normal *= side
        # An end wall pointing obliquely at the street is weak evidence of a plot.
        if abs(tangent @ (door - curb)) > 0.42 * front['setbackM']:
            continue
        fronts[way, side].append((d, row['id'], curb, tangent, normal, door, math.dist(a, b)))

    nearby = s.STRtree(s.points(homes)) if homes else s.STRtree([])
    lines, drives = [], []
    for line, style in sorted(mapped, key=lambda pair: pair[0].wkb):
        # One owner built the whole fence: it does not change its material on the way.
        material = style if style is not None else STYLES[int(houses.pick(*line.coords[0], 136) * len(STYLES))]
        for a, b in zip(line.coords, list(line.coords)[1:]):
            edge = s.LineString([a, b])
            if not len(nearby.query(edge, predicate='dwithin', distance=24)):
                continue
            # Do not copy a long factory perimeter on the strength of one house.
            coords = list(s.segmentize(edge, 20).coords)
            for p, q in zip(coords, coords[1:]):
                piece = s.LineString([p, q])
                if len(nearby.query(piece.centroid, predicate='dwithin', distance=26)):
                    lines.append(('mapped', piece, material))
    for _, group in sorted(fronts.items()):
        group.sort(key=lambda g: g[:2])
        for i, (d, _, curb, u, n, door, width) in enumerate(group):
            depth = (door - curb) @ n
            inset = min(3.9, max(SIDEWALK + 0.2, depth * 0.43))
            if depth < inset + 0.5:
                continue
            centre = curb + n * inset
            span = min(14, width / 2 + 6)
            left = min(span, (d - group[i-1][0]) / 2) if i else span
            right = min(span, (group[i+1][0] - d) / 2) if i+1 < len(group) else span
            if min(left, right) < GATE / 2 + 0.8:
                continue
            a, b = centre - u * left, centre + u * right
            style = STYLES[int(houses.pick(*curb, 135) * len(STYLES))]
            axis = s.LineString([curb, door])
            # Reserve room for a car before deciding on the opening. For oblique
            # approaches centre the gate on the actual ray used by the facade.
            at = curb + (door - curb) * (inset / depth)
            half = (GATE / 2 + 0.12) * np.linalg.norm(door - curb) / depth
            g, h = at - u * half, at + u * half
            if (g - a) @ u < 0.8 or (b - h) @ u < 0.8:
                continue
            lines.extend([('front', s.LineString([a, g]), style), ('front', s.LineString([h, b]), style)])
            # Only one side between neighbours. Never invent a closed rear boundary.
            for start in ([a, b] if left == span else [b]):
                end = start + n * min(19, depth - inset + 9)
                lines.append(('side', s.LineString([start, end]), 3 if style < 4 else 5))
            gate = s.LineString([g, h])
            leaves = []
            if depth >= inset + half + 0.7:
                # Open parallel to the approach, not across a skewed access ray.
                for leaf in yards.open_gate(gate, *door):
                    start = np.array(leaf.coords[0])
                    direction = (door - curb) / np.linalg.norm(door - curb)
                    leaves.append(s.LineString([start, start + direction * leaf.length]))
            drives.append((gate, leaves, axis, 3 if style < 4 else 4))
    return lines, drives, keep
