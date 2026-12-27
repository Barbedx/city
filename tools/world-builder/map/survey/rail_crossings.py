"""Classify road/rail crossings from the pinned OSM topology before tiling."""

from dataclasses import dataclass
import math

import osmium
import shapely as s

from navigation import MAJOR, LOCAL, project

ROAD_KINDS = MAJOR | LOCAL | {"road", "track"} | {f"{kind}_link" for kind in MAJOR}


@dataclass
class Way:
    id: int
    line: s.LineString
    nodes: dict
    tags: dict


def tagged(tags, key):
    return tags.get(key) not in (None, "", "no")


def classify(road, rail, shared, explicit_level):
    """Return the evidence class and which way lies above, if established."""
    directions = set()
    for name, tags in (("road", road), ("rail", rail)):
        if tagged(tags, "bridge"):
            directions.add(name)
        if tagged(tags, "tunnel"):
            directions.add("rail" if name == "road" else "road")
    try:
        road_layer, rail_layer = int(road.get("layer", 0)), int(rail.get("layer", 0))
    except ValueError:
        return "conflict", None
    layer_upper = None if road_layer == rail_layer else "road" if road_layer > rail_layer else "rail"
    if layer_upper and ("layer" in road or "layer" in rail):
        directions.add(layer_upper)
    if len(directions) > 1 or (shared and directions):
        return "conflict", None
    if shared and explicit_level:
        return "level_crossing", None
    if directions:
        upper = next(iter(directions))
        upper_tags, lower_tags = (road, rail) if upper == "road" else (rail, road)
        if tagged(upper_tags, "bridge"):
            return "bridge", upper
        if tagged(lower_tags, "tunnel"):
            return "tunnel", upper
        return "separated_layers", upper
    return "unknown", None


def network(path, tile_keys):
    level_nodes = set()
    roads, rails = [], []
    for obj in osmium.FileProcessor(path).with_locations():
        if obj.is_node():
            if obj.tags.get("railway") == "level_crossing":
                level_nodes.add(obj.id)
            continue
        if not obj.is_way():
            continue
        if obj.tags.get("railway") == "rail":
            collection = rails
        elif obj.tags.get("highway") in ROAD_KINDS:
            collection = roads
        else:
            continue
        if len(obj.nodes) < 2 or not all(node.location.valid() for node in obj.nodes):
            continue
        points = [project(node.location) for node in obj.nodes]
        line = s.LineString(points)
        if line.length > 0.5:
            tags = {key: obj.tags[key] for key in ("bridge", "tunnel", "layer") if key in obj.tags}
            collection.append(Way(obj.id, line, dict(zip((n.ref for n in obj.nodes), points)), tags))
    roads.sort(key=lambda way: way.id)
    rails.sort(key=lambda way: way.id)
    tree = s.STRtree([road.line for road in roads])
    report = []
    for rail in rails:
        for index in sorted(tree.query(rail.line, predicate="intersects")):
            road = roads[index]
            shared = road.nodes.keys() & rail.nodes.keys()
            intersection = road.line.intersection(rail.line)
            for part in s.get_parts(intersection):
                if part.is_empty or part.geom_type not in ("Point", "LineString"):
                    continue
                point = part if part.geom_type == "Point" else part.interpolate(0.5, normalized=True)
                x, z = point.x, point.y
                if f"{math.floor(x / 1000)}_{math.floor(z / 1000)}" not in tile_keys:
                    continue
                here = {node for node in shared if math.dist(rail.nodes[node], (x, z)) <= 0.01}
                kind, upper = classify(road.tags, rail.tags, bool(here), bool(here & level_nodes))
                if part.geom_type == "LineString":
                    kind, upper = "unknown", None
                report.append({
                    "road": road.id, "rail": rail.id, "x": round(x, 3), "z": round(z, 3),
                    "kind": kind, "upper": upper, "nodes": sorted(here),
                    "road_tags": road.tags, "rail_tags": rail.tags,
                })
    return rails, sorted(report, key=lambda p: (p["rail"], p["road"], p["x"], p["z"]))
