"""Build or replace selected visual layers of an already verified survey package."""

import argparse
import hashlib
import json
from pathlib import Path
import re
import struct
import tempfile

import numpy as np

from art_surface import SCALE, TILE, backdrop, dem, read_tile
import art_rules
import art_railways

RULES = ("land", "roads", "buildings", "vegetation", "fields", "street", "railways")
VERSION = 1
TILE_KEY = re.compile(r"-?(?:0|[1-9][0-9]*)_-?(?:0|[1-9][0-9]*)$")
MATERIALS = {"land": {12, 31}, "roads": {9, 10, 11}, "buildings": set(range(14, 19)),
             "vegetation": {13}, "fields": {24, 25, 26, 27}, "street": {28, 29, 30},
             "railways": {32, 33}}


def digest(blob):
    return hashlib.sha256(blob).hexdigest()


def coord(key):
    return tuple(map(int, key.split("_")))


def base_version(package, raw):
    index = json.loads(raw)
    seed = hashlib.sha256(raw)
    for key in index["tiles"]:
        if not TILE_KEY.fullmatch(key):
            raise ValueError(f"Invalid survey tile: {key}")
        seed.update(hashlib.sha256((package / f"{key}.bin").read_bytes()).digest())
    return seed.hexdigest()


def vertices_for(name, layers, origin, terrain, streets, objects, land, railway, key):
    if name == "land":
        underlay = []
        return {12: backdrop(layers, origin, terrain, underlay), 31: underlay}
    if name == "roads":
        return art_rules.roads(layers, origin, streets.get(key, ()))
    if name == "buildings":
        return art_rules.buildings(layers, origin)
    if name == "fields":
        return art_rules.fields(layers, origin, land)
    if name == "railways":
        return art_railways.geometry(layers, origin, railway, terrain)
    if name == "street":
        return art_rules.street(layers, origin, objects.get(key, ()))
    return {13: art_rules.vegetation(layers, origin)}


def pack(rule, groups):
    result = bytearray()
    for kind, rows in sorted(groups.items()):
        if not len(rows):
            continue
        fields = 5 if rule == "vegetation" else 3
        points = np.array(rows, dtype=float).reshape(-1, fields)
        scale = [*SCALE, 100, 1000] if fields == 5 else SCALE
        encoded = np.rint(points * scale)
        if not np.all(np.isfinite(encoded)) or np.any(encoded < 0) or np.any(encoded > 65535):
            raise ValueError(f"{rule}: art coordinates exceed the encoding")
        result.extend(struct.pack("<II", kind, len(points)))
        result.extend(encoded.astype("<u2").tobytes())
    return result


def verify_art(root, manifest):
    for rule, tiles in manifest["rules"].items():
        if rule not in RULES:
            raise ValueError(f"Unknown artwork rule: {rule}")
        for key, stamp in tiles.items():
            if not TILE_KEY.fullmatch(key) or not re.fullmatch("[0-9a-f]{16}", stamp):
                raise ValueError(f"Invalid {rule} tile: {key}")
            data = (root / rule / f"{key}.{stamp}.bin").read_bytes()
            if not data or digest(data)[:16] != stamp:
                raise ValueError(f"Invalid {rule} tile hash: {key}")
            offset = 0
            while offset < len(data):
                kind, count = struct.unpack_from("<II", data, offset)
                fields = 5 if kind == 13 else 3
                if kind not in MATERIALS[rule] or not count or (fields == 3 and count % 3):
                    raise ValueError(f"Invalid {rule} record: {key}")
                offset += 8 + count * fields * 2
            if offset != len(data):
                raise ValueError(f"Invalid {rule} tile size: {key}")


def build(package, data, rules):
    raw = (package / "index.json").read_bytes()
    keys = set(json.loads(raw)["tiles"])
    base = base_version(package, raw)
    root = package / "art"
    root.mkdir(exist_ok=True)
    path = root / "index.json"
    manifest = json.loads(path.read_bytes()) if path.exists() else {}
    if manifest.get("version") != VERSION or manifest.get("base") != base:
        if manifest and set(rules) != set(RULES):
            raise ValueError("The survey geometry or artwork format changed. Run all rules once.")
        manifest = {"version": VERSION, "base": base, "rules": {}}
    land_keys = keys | {
        f"{i + di}_{j + dj}"
        for i, j in map(coord, keys)
        for di in (-1, 0, 1)
        for dj in (-1, 0, 1)
    }
    terrain = dem(data) if {"land", "railways"} & set(rules) else None
    streets, objects = art_rules.road_inputs(data / "local.osm.pbf") if {"roads", "street"} & set(rules) else ({}, {})
    land = art_rules.land_use(data / "local.osm.pbf") if "fields" in rules else None
    railway, crossings = (art_railways.inputs(data / "local.osm.pbf", keys)
                          if "railways" in rules else (None, None))
    made = {name: {} for name in rules}
    with tempfile.TemporaryDirectory(prefix=".art-", dir=package.parent) as work:
        staged = Path(work)
        work_keys = sorted(land_keys if "land" in rules else keys, key=coord)
        for n, key in enumerate(work_keys, 1):
            layers = read_tile(package, key)
            origin = tuple(i * TILE for i in coord(key))
            for rule in rules:
                if rule != "land" and key not in keys:
                    continue
                blob = pack(rule, vertices_for(rule, layers, origin, terrain, streets, objects, land, railway, key))
                if blob:
                    stamp = digest(blob)[:16]
                    made[rule][key] = stamp
                    directory = staged / rule
                    directory.mkdir(exist_ok=True)
                    (directory / f"{key}.{stamp}.bin").write_bytes(blob)
            if n % 100 == 0:
                print(f"Artwork: {n}/{len(work_keys)} tiles processed", flush=True)
        verify_art(staged, {"rules": made})
        for rule, tiles in made.items():
            destination = root / rule
            destination.mkdir(exist_ok=True)
            for key, stamp in tiles.items():
                name = f"{key}.{stamp}.bin"
                (staged / rule / name).replace(destination / name)
            manifest["rules"][rule] = tiles
            print(f"Artwork {rule}: {len(tiles)} tiles", flush=True)
        if crossings is not None:
            report = staged / "rail-crossings.json"
            report.write_text(json.dumps(crossings, ensure_ascii=False, separators=(",", ":")) + "\n")
            report.replace(package / "rail-crossings.json")
        # The index is the commit point. Unselected outputs retain their exact bytes.
        tmp = staged / "index.json"
        tmp.write_text(json.dumps(manifest, separators=(",", ":"), sort_keys=True) + "\n")
        tmp.replace(path)
    verify_art(root, manifest)
    for rule, tiles in made.items():
        wanted = {f"{key}.{stamp}.bin" for key, stamp in tiles.items()}
        for path in (root / rule).glob("*.bin"):
            if path.name not in wanted:
                path.unlink()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("package", type=Path)
    parser.add_argument("--data", required=True, type=Path)
    parser.add_argument("--only", default="all", help="Comma-separated rules or all")
    args = parser.parse_args()
    rules = RULES if args.only == "all" else tuple(dict.fromkeys(args.only.split(",")))
    if not rules or set(rules).difference(RULES):
        parser.error("available rules: " + ", ".join(RULES))
    build(args.package, args.data, rules)


if __name__ == "__main__":
    main()
