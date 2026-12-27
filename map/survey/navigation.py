"""Export a compact road and settlement atlas from the pinned survey extracts."""
import argparse
import json
import math
from pathlib import Path

import osmium
import shapely as s

LAT, LON = 50.3115386, 34.8868923
KM_LAT, KM_LON = 110574, 111320 * math.cos(math.radians(LAT))
RADII = {"city": 3500, "town": 1600, "village": 550, "hamlet": 250}
MAJOR = {"motorway", "trunk", "primary", "secondary", "tertiary"}
LOCAL = {"residential", "living_street", "unclassified", "service"}


def project(location):
    return ((location.lon - LON) * KM_LON, (LAT - location.lat) * KM_LAT)


def extract(world, name, package):
    index = json.loads((package / "index.json").read_text())
    route = s.LineString(index["route"])
    access = index.get("access", {})
    network = s.union_all([route, *(s.LineString(points) for points in access.values())])
    area = network.buffer(4500)
    local = network.buffer(900)
    s.prepare(area)
    s.prepare(local)
    places, roads = [], []
    for obj in osmium.FileProcessor(world / "map/survey/inputs" / name / "local.osm.pbf").with_locations():
        if obj.is_node():
            kind = obj.tags.get("place")
            label = obj.tags.get("name:uk") or obj.tags.get("name")
            if kind not in RADII or not label:
                continue
            x, z = project(obj.location)
            if s.distance(s.Point(x, z), route) <= 6500:
                places.append([obj.id, label, round(x), round(z), RADII[kind]])
        elif obj.is_way():
            kind = obj.tags.get("highway")
            if kind not in MAJOR | LOCAL or len(obj.nodes) < 2:
                continue
            if not all(n.location.valid() for n in obj.nodes):
                continue
            shape = s.LineString([project(n.location) for n in obj.nodes])
            mask = area if kind in MAJOR else local
            if not s.intersects(mask, shape):
                continue
            for part in s.get_parts(s.intersection(mask, shape)):
                if part.geom_type == "LineString":
                    coords = s.get_coordinates(part.simplify(1)).round().astype(int).ravel().tolist()
                    if len(coords) >= 4:
                        roads.append([1 if kind in MAJOR else 0, coords])
    return {
        "route": s.get_coordinates(route).round(2).tolist(),
        "places": sorted(places),
        "roads": roads,
        "access": access,
    }


def main():
    parser = argparse.ArgumentParser()
    for flag in ("world", "poltava", "sumy", "out"):
        parser.add_argument(f"--{flag}", required=True, type=Path)
    args = parser.parse_args()
    result = {name: extract(args.world, name, getattr(args, name)) for name in ("poltava", "sumy")}
    args.out.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n")


if __name__ == "__main__":
    main()
