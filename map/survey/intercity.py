"""Intercity roads on the survey tiles: the Okhtyrka → Vysoke (Р-46) model for every road that
leaves a settlement.

A road is intercity when it has a national, regional, territorial or international ref (Н-, Р-,
Т-, М-, in Cyrillic or Latin) and is not a bridge. Where it lies outside every settlement it is
built as the Okhtyrka map builds its raised highway (`map/generator/embankment_build.py`): a deck
2 m above the fields, shoulders, slopes into the fields and bus-stop aprons. Inside a settlement
the road stays flat, as streets do. The 3D triangles are returned per survey layer; the tile
builder clips them to each tile.
"""

import math
import re
import sys
from collections import defaultdict
from pathlib import Path

import numpy as np
import osmium

GENERATOR = Path(__file__).resolve().parents[1] / "generator"
sys.path.insert(0, str(GENERATOR))
import embankment_build  # noqa: E402

INTERCITY_REF = re.compile(r"^[НМРТHMPT]-\d")  # Cyrillic and Latin letters, as OSM tags them
INTERCITY_CLASSES = ("trunk", "primary", "secondary")
# Preset per road class, from map/sources/embankments: r46-kharkiv and vysoke-road.
MAIN = {"height": 2.0, "halfWidth": 4.5, "shoulder": 2.5}
MINOR = {"height": 2.0, "halfWidth": 3.0, "shoulder": 1.2}
# Distance from a place node within which the road is a street (flat), not an embankment.
PLACE_RADIUS_M = {"city": 2500.0, "town": 2000.0, "village": 900.0, "hamlet": 400.0}
STOP_REACH_M = 40.0
JOIN_M = 1.0
TILE_M = 1000.0  # edge of one survey tile, m
# Embankment part → survey layer. Markings and rails are not drawn in the survey.
SURVEY_LAYER = {"asphalt": "road", "line": "road", "shoulder": "path", "slope": "ground"}


def is_intercity(tags):
    return (
        tags.get("highway") in INTERCITY_CLASSES
        and bool(INTERCITY_REF.match(tags.get("ref", "")))
        and tags.get("bridge", "no") == "no"
        and tags.get("tunnel", "no") == "no"
    )


def _preset(tags):
    return MAIN if tags.get("highway") in ("trunk", "primary") else MINOR


def _read(pbf, project):
    """Highway ways (tags and projected points), place nodes and bus stops of the extract."""
    ways, places, stops = {}, [], []
    for obj in osmium.FileProcessor(str(pbf)).with_locations():
        if obj.is_way() and obj.tags.get("highway"):
            pts = [project(n.lon, n.lat) for n in obj.nodes if n.location.valid()]
            if len(pts) >= 2:
                ways[obj.id] = (dict(obj.tags), pts)
        elif obj.is_node() and obj.location.valid():
            x, z = project(obj.location.lon, obj.location.lat)
            if obj.tags.get("place") in PLACE_RADIUS_M:
                places.append((x, z, PLACE_RADIUS_M[obj.tags["place"]]))
            if obj.tags.get("highway") == "bus_stop":
                stops.append((x, z))
    return ways, places, stops


def _inside_settlement(x, z, places):
    return any(math.hypot(x - px, z - pz) < radius for px, pz, radius in places)


def _components(ids, ways):
    """Groups way ids that share an end point, so one entry is one continuous road."""
    parent = {i: i for i in ids}

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    ends = defaultdict(list)
    for i in ids:
        pts = ways[i][1]
        for p in (pts[0], pts[-1]):
            ends[(round(p[0] / JOIN_M), round(p[1] / JOIN_M))].append(i)
    for group in ends.values():
        for other in group[1:]:
            parent[find(other)] = find(group[0])
    out = defaultdict(list)
    for i in ids:
        out[find(i)].append(i)
    return list(out.values())


def plan(pbf, project, ground, inside=lambda x, z: True):
    """Returns (embanked way ids, {layer: (N,3,3) triangles in world XYZ}, entry count).
    `inside` keeps only roads whose every point the builder can sample (its DEM and mask)."""
    ways, places, stops = _read(pbf, project)
    intercity = {i for i, (tags, _) in ways.items() if is_intercity(tags)}
    embanked = {
        i
        for i in intercity
        if not _inside_settlement(*np.mean(ways[i][1], axis=0), places)
        and all(inside(x, z) for x, z in ways[i][1])
    }
    other_points = [p for i, (tags, pts) in ways.items() if i not in embanked for p in pts]
    other = np.array(other_points) if other_points else np.empty((0, 2))
    stop_xy = np.array(stops) if stops else np.empty((0, 2))
    layers = defaultdict(list)
    entries = 0
    for group in _components(sorted(embanked), ways):
        tags = ways[group[0]][0]
        lines = [ways[i][1] for i in group]
        xs = [p[0] for line in lines for p in line]
        zs = [p[1] for line in lines for p in line]
        box = (min(xs) - 60, min(zs) - 60, max(xs) + 60, max(zs) + 60)
        near_roads = (
            other[
                (other[:, 0] > box[0]) & (other[:, 0] < box[2]) & (other[:, 1] > box[1]) & (other[:, 1] < box[3])
            ]
            if len(other)
            else other
        )
        roads = [tuple(p) for p in near_roads]
        stops_here = []
        if len(stop_xy):
            for line in lines:
                for p in line:
                    d = np.hypot(stop_xy[:, 0] - p[0], stop_xy[:, 1] - p[1])
                    stops_here.extend(tuple(s) for s in stop_xy[d < STOP_REACH_M])
        # Ends that meet a flat intercity road (a settlement's edge) ease into the field.
        flat_ends = {
            (round(p[0] / JOIN_M), round(p[1] / JOIN_M))
            for i in intercity - set(group)
            for p in (ways[i][1][0], ways[i][1][-1])
        }
        taper = [
            tuple(line[end])
            for line in lines
            for end in (0, -1)
            if (round(line[end][0] / JOIN_M), round(line[end][1] / JOIN_M)) in flat_ends
        ]
        entry = {
            "wayIds": group,
            "height": _preset(tags)["height"],
            "halfWidth": _preset(tags)["halfWidth"],
            "shoulder": _preset(tags)["shoulder"],
            "stops": list(dict.fromkeys(stops_here)),
            "lanes": [],
            "taper": taper,
        }
        built = embankment_build.build(
            entry, {i: ways[i][1] for i in group}, roads, ground, water=None
        )
        parts = built[0]
        entries += 1
        for name, triangles in parts.items():
            if name in SURVEY_LAYER and triangles:
                layers[SURVEY_LAYER[name]].append(np.asarray(triangles, dtype=float))
    stacked = {name: np.concatenate(arrays) for name, arrays in layers.items() if arrays}
    return embanked, stacked, entries


def _clip_polygon(poly, x, z, size):
    """Sutherland-Hodgman against the tile square; vertices (X, Y, Z), Y interpolated on the cut."""
    for idx, bound, sign in ((0, x, 1), (0, x + size, -1), (2, z, 1), (2, z + size, -1)):
        out = []
        for i in range(len(poly)):
            a, b = poly[i - 1], poly[i]
            ka, kb = sign * (a[idx] - bound) >= 0, sign * (b[idx] - bound) >= 0
            if ka != kb:
                t = (bound - a[idx]) / (b[idx] - a[idx])
                out.append(tuple(a[k] + t * (b[k] - a[k]) for k in range(3)))
            if kb:
                out.append(b)
        poly = out
        if not poly:
            break
    return poly


def clip_to_square(tris, x, z, size=TILE_M):
    """3D triangles (N, 3, 3) in (X, Y, Z) cut to one tile square: vertices (M, 3) in the layer
    order (X, Z, Y), ready to be stored beside the 2D surface layers."""
    if not len(tris):
        return np.empty((0, 3))
    lo, hi = tris[:, :, [0, 2]].min(axis=1), tris[:, :, [0, 2]].max(axis=1)
    near = (hi[:, 0] > x) & (lo[:, 0] < x + size) & (hi[:, 1] > z) & (lo[:, 1] < z + size)
    out = []
    for tri in tris[near]:
        poly = [tuple(v) for v in tri]
        clipped = _clip_polygon(poly, x, z, size)
        for k in range(1, len(clipped) - 1):
            for v in (clipped[0], clipped[k], clipped[k + 1]):
                out.append((v[0], v[2], v[1]))
    return np.array(out, dtype=float).reshape(-1, 3)
