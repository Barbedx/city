"""Render surface railway ways as ballast and two rails over the surveyed terrain."""

import numpy as np
from collections import defaultdict
from dataclasses import dataclass
import shapely as s
from shapely.affinity import translate

from art_surface import TILE, plan
from rail_crossings import network, tagged

RAIL_SPACING = 1.52
BALLAST_HALF_WIDTH = 1.65
RAIL_HALF_WIDTH = 0.065


@dataclass
class Tracks:
    index: s.STRtree
    crossings: list


def inputs(path, keys):
    rails, report = network(path, keys)
    crossings = defaultdict(list)
    for item in report:
        crossings[item["rail"]].append(item)
    surface = [rail for rail in rails if not tagged(rail.tags, "tunnel")]
    by_id = {rail.id: rail for rail in surface}
    by_node = defaultdict(list)
    for rail in surface:
        for node in rail.nodes:
            by_node[node].append(rail.id)
    # OSM splits a track at the bridge ends. Carry the visual ramp onto the
    # connected approaches so the rail does not drop at those way boundaries.
    for crossing in report:
        if crossing["upper"] != "rail" or crossing["rail"] not in by_id:
            continue
        seen = {crossing["rail"]}
        pending = [crossing["rail"]]
        while pending:
            ident = pending.pop()
            if ident != crossing["rail"]:
                crossings[ident].append(crossing)
            for node, (x, z) in by_id[ident].nodes.items():
                if (x - crossing["x"]) ** 2 + (z - crossing["z"]) ** 2 >= 120 ** 2:
                    continue
                for other in by_node[node]:
                    if other not in seen:
                        pending.append(other)
                        seen.add(other)
    return Tracks(s.STRtree([rail.line for rail in surface]),
                  [crossings[rail.id] for rail in surface]), report


def polygonal(shape):
    parts = [part for part in s.get_parts(shape) if part.geom_type == "Polygon"]
    return s.union_all(parts, grid_size=0.02)


def drape(shape, terrain, lift):
    rows = []
    polygons = s.polygons(terrain[:, :, [0, 2]])
    for index in np.flatnonzero(s.intersects(polygons, shape) & (s.area(polygons) > 0.0001)):
        part = s.intersection(polygons[index], shape, grid_size=0.02)
        faces = s.get_parts(s.constrained_delaunay_triangles(part))
        if not len(faces):
            continue
        points = s.get_coordinates(faces).reshape(-1, 4, 2)[:, :3].reshape(-1, 2)
        a, b, c = terrain[index]
        basis = (np.stack((b - a, c - a)))[:, [0, 2]]
        gradient = np.linalg.solve(basis, [b[1] - a[1], c[1] - a[1]])
        heights = a[1] + (points - a[[0, 2]]) @ gradient + lift
        rows.extend(np.column_stack((points[:, 0], heights, points[:, 1])))
    return rows


def raised(shape, origin, sample, junctions, lift):
    # This is a procedural deck profile. OSM supplies ordering, not measured clearance.
    rows = []
    faces = s.get_parts(s.constrained_delaunay_triangles(shape))
    if not len(faces):
        return rows
    points = s.get_coordinates(faces).reshape(-1, 4, 2)[:, :3]
    for tri in points:
        x, z = (tri + origin).T
        distance = np.min([np.hypot(x - j["x"], z - j["z"]) for j in junctions], axis=0)
        ramp = np.clip((120 - distance) / 100, 0, 1)
        height = sample(x, z) + 6 * ramp**2 * (3 - 2 * ramp) + lift
        if np.isfinite(height).all():
            rows.extend(np.column_stack((tri[:, 0], height, tri[:, 1])))
    return rows


def geometry(layers, origin, tracks, sample=None):
    ways = tracks.index
    x, z = origin
    tile = s.box(x, z, x + TILE, z + TILE)
    nearby = ways.query(tile.buffer(BALLAST_HALF_WIDTH), predicate="intersects")
    if not len(nearby):
        return {}
    ground = layers["ground"]
    asphalt = np.concatenate([layers[key] for key in ("road", "bridge")])
    deck = s.union_all(np.concatenate([plan(layers[key]) for key in ("road", "bridge", "path")]),
                       grid_size=0.02).buffer(0.05)
    footprint = None
    result = {32: [], 33: []}
    ground_shapes = {32: [], 33: []}
    lower_shapes = {32: [], 33: []}
    level_shapes = []
    for index in sorted(nearby):
        crossings = tracks.crossings[index]
        points = [(j, s.Point(j["x"] - x, j["z"] - z)) for j in crossings]
        level = s.union_all([p.buffer(18) for j, p in points if j["kind"] == "level_crossing"])
        lower = s.union_all([p.buffer(18) for j, p in points if j["upper"] == "road"])
        upper = [(j, p) for j, p in points if j["upper"] == "rail" and p.distance(s.box(0, 0, TILE, TILE)) < 120]
        ramp = s.union_all([p.buffer(120) for _, p in upper])
        for part in s.get_parts(s.intersection(ways.geometries[index], tile.buffer(5))):
            if part.geom_type != "LineString":
                continue
            line = translate(part, -x, -z)
            ballast = line.buffer(BALLAST_HALF_WIDTH, cap_style="flat")
            steel = s.union_all([line.offset_curve(side * RAIL_SPACING / 2).buffer(
                RAIL_HALF_WIDTH, cap_style="flat"
            ) for side in (-1, 1)])
            for kind, strip, lift in ((32, ballast, 0.055), (33, steel, 0.13)):
                on_ground = polygonal(s.difference(strip, deck.union(ramp), grid_size=0.02))
                ground_shapes[kind].append(on_ground)
                # Only a confirmed level crossing receives steel in the pavement.
                if kind == 33 and not level.is_empty:
                    level_shapes.append(polygonal(strip.intersection(level)))
                if not lower.is_empty:
                    lower_shapes[kind].append(polygonal(strip.intersection(lower)))
                if upper and sample is not None:
                    if footprint is None:
                        footprint = s.union_all(np.concatenate([plan(ground), plan(asphalt)]), grid_size=0.02)
                    raised_strip = polygonal(strip.intersection(ramp).intersection(footprint))
                    # Densify long straight edges so the sampled ramp is continuous.
                    result[kind].extend(raised(s.segmentize(raised_strip, 8), origin, sample,
                                               [j for j, _ in upper], lift))
    for kind, lift in ((32, 0.055), (33, 0.13)):
        result[kind].extend(drape(polygonal(s.union_all(ground_shapes[kind], grid_size=0.02)), ground, lift))
        if lower_shapes[kind]:
            result[kind].extend(drape(polygonal(s.union_all(lower_shapes[kind], grid_size=0.02)), asphalt, lift - 0.42))
    if level_shapes:
        result[33].extend(drape(polygonal(s.union_all(level_shapes, grid_size=0.02)), asphalt, 0.025))
    return result
