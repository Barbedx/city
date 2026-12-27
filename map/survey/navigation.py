"""Export a compact road and settlement atlas from the pinned survey extracts."""
import argparse
from collections import defaultdict
import json
import math
from pathlib import Path

import numpy as np
import osmium
import shapely as s

LAT, LON = 50.3115386, 34.8868923
KM_LAT, KM_LON = 110574, 111320 * math.cos(math.radians(LAT))
RADII = {"city": 3500, "town": 1600, "village": 550, "hamlet": 250}
MAJOR = {"motorway", "trunk", "primary", "secondary", "tertiary"}
LOCAL = {"residential", "living_street", "unclassified", "service"}
NAMED_STREETS = MAJOR | LOCAL | {"pedestrian", "road"} | {f"{kind}_link" for kind in MAJOR}


def project(location):
    return ((location.lon - LON) * KM_LON, (LAT - location.lat) * KM_LAT)


def railway_line(obj):
    if (obj.tags.get("railway") != "rail" or obj.tags.get("tunnel") not in (None, "no")
            or len(obj.nodes) < 2 or not all(n.location.valid() for n in obj.nodes)):
        return None
    return s.LineString([project(n.location) for n in obj.nodes])


def extract(world, name, package):
    index = json.loads((package / "index.json").read_text())
    route = s.LineString(index["route"])
    access = index.get("access", {})
    network = s.union_all([route, *(s.LineString(points) for points in access.values())])
    area = network.buffer(4500)
    local = network.buffer(900)
    s.prepare(area)
    s.prepare(local)
    places, roads, streets, railways = [], [], [], []
    manifest = json.loads((world / "map/survey/targets" / f"{name}.json").read_text())
    configured = {st["osm_name"]: st for st in manifest.get("settlements", [])}
    candidates = defaultdict(list)
    factory = osmium.geom.WKBFactory()
    for obj in osmium.FileProcessor(world / "map/survey/inputs" / name / "local.osm.pbf").with_areas():
        if obj.is_area():
            label = next((n for n in (obj.tags.get("name:uk"), obj.tags.get("name")) if n in configured),
                         obj.tags.get("name:uk") or obj.tags.get("name"))
            if not label or (label not in configured and obj.tags.get("place") not in RADII
                             and obj.tags.get("boundary") != "administrative"):
                continue
            try:
                geom = s.from_wkb(factory.create_multipolygon(obj))
            except RuntimeError:
                continue
            outline = s.transform(geom, lambda p: np.column_stack((
                (p[:, 0] - LON) * KM_LON, (LAT - p[:, 1]) * KM_LAT,
            )))
            if not outline.is_valid:
                outline = outline.buffer(0)
            if outline.intersects(area):
                candidates[label].append((outline, obj.orig_id(), obj.tags.get("place"),
                                          obj.tags.get("boundary")))
            continue
        if obj.is_node():
            kind = obj.tags.get("place")
            label = obj.tags.get("name:uk") or obj.tags.get("name")
            if kind not in RADII or not label:
                continue
            x, z = project(obj.location)
            if s.distance(s.Point(x, z), route) <= 6500:
                places.append([obj.id, label, round(x), round(z), RADII[kind]])
        elif obj.is_way():
            rail = railway_line(obj)
            if rail is not None and s.intersects(area, rail):
                for part in s.get_parts(s.intersection(area, rail)):
                    if part.geom_type == "LineString":
                        railways.append(s.get_coordinates(part.simplify(1)).round(2).tolist())
            kind = obj.tags.get("highway")
            label = obj.tags.get("name:uk") or obj.tags.get("name")
            if (kind not in MAJOR | LOCAL and not (label and kind in NAMED_STREETS)) or len(obj.nodes) < 2:
                continue
            if not all(n.location.valid() for n in obj.nodes):
                continue
            shape = s.LineString([project(n.location) for n in obj.nodes])
            mask = area if kind in MAJOR else local
            if not s.intersects(area, shape):
                continue
            if label:
                for part in s.get_parts(s.intersection(area, shape)):
                    if part.geom_type == "LineString" and part.length >= 0.5:
                        streets.append([label, s.get_coordinates(part.simplify(0.5)).round(2).tolist()])
            if kind not in MAJOR | LOCAL:
                continue
            for part in s.get_parts(s.intersection(mask, shape)):
                if part.geom_type == "LineString":
                    coords = s.get_coordinates(part.simplify(1)).round().astype(int).ravel().tolist()
                    if len(coords) >= 4:
                        roads.append([1 if kind in MAJOR else 0, coords])
    boundaries = {}
    for ident, label, x, z, radius in sorted(places):
        point = s.Point(x, z)
        options = [item for item in candidates.get(label, ()) if item[0].covers(point)]
        if label in configured:
            cfg = configured[label]
            options = [i for i in options if cfg["min_area_km2"] < i[0].area / 1e6 < cfg["max_area_km2"]]
            preferred = [i for i in options if i[2] == cfg["prefer_place"] or i[3] == "administrative"]
            options = preferred or options
            selected = max(options, key=lambda i: (i[0].area, i[1]), default=None)
        else:
            selected = min(options, key=lambda i: (i[0].area, i[1]), default=None)
        if selected:
            polygons = s.get_parts(selected[0].simplify(3, preserve_topology=True))
            boundaries[str(ident)] = [
                [s.get_coordinates(ring).round(1).tolist() for ring in s.get_rings(polygon)]
                for polygon in polygons if polygon.geom_type == "Polygon"
            ]
    return {
        "route": s.get_coordinates(route).round(2).tolist(),
        "places": sorted(places),
        "boundaries": boundaries,
        "roads": roads,
        "streets": streets,
        "railways": railways,
        "access": access,
    }


def main():
    parser = argparse.ArgumentParser()
    for flag in ("world", "out"):
        parser.add_argument(f"--{flag}", required=True, type=Path)
    for flag in ("poltava", "sumy"):
        parser.add_argument(f"--{flag}", type=Path)
    parser.add_argument("--package", action="append", default=[], metavar="NAME=PATH")
    parser.add_argument("--previous", type=Path)
    args = parser.parse_args()
    packages = {
        name: getattr(args, name) for name in ("poltava", "sumy") if getattr(args, name)
    }
    for value in args.package:
        name, separator, path = value.partition("=")
        if not separator or not name or not path or not all(c.isascii() and (c.isalnum() or c in "-_") for c in name):
            parser.error("--package expects NAME=PATH")
        packages[name] = Path(path)
    if not packages:
        parser.error("at least one package is required")
    result = json.loads(args.previous.read_text()) if args.previous and args.previous.is_file() else {}
    result.update({name: extract(args.world, name, package) for name, package in packages.items()})
    args.out.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n")


if __name__ == "__main__":
    main()
