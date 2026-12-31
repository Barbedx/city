"""Build or replace selected visual layers of an already verified survey package."""

import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import struct
import tempfile

import numpy as np

from art_surface import SCALE, TILE, backdrop, dem, read_tile
import art_rules
import art_railways

RULES = ("land", "roads", "buildings", "vegetation", "fields", "street", "railways")
SCENE = ("roads", "street", "signs")   # planned together from the mapped streets
VERSION = 1
TILE_KEY = re.compile(r"-?(?:0|[1-9][0-9]*)_-?(?:0|[1-9][0-9]*)$")
MATERIALS = {"land": {12, 31}, "roads": {9, 10, 11, 51}, "buildings": set(range(14, 19)),
             "vegetation": {13}, "fields": {24, 25, 26, 27}, "street": {19, 28, 29, 30},
             "railways": {32, 33}, "facades": {34}, "yards": {35, 36}, "walks": {37}, "signs": {50}}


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


def vertices_for(name, layers, origin, terrain, streets, objects, land, railway, key, facades=None, greenery=None,
                 scene=None):
    if name == "land":
        underlay = []
        return {12: backdrop(layers, origin, terrain, underlay), 31: underlay}
    if name == "roads":
        groups = art_rules.roads(layers, origin, streets.get(key, ()), *([scene.unpainted(origin)] if scene else []))
        for kind, rows in (scene.paint(layers, origin) if scene else {}).items():
            groups[kind] = [*np.reshape(groups[kind], (-1, 3)), *np.reshape(rows, (-1, 3))]
        return groups
    if name == "signs":
        return scene.sign_rows(layers, origin)
    if name == "buildings":
        return art_rules.buildings(layers, origin, facades)
    if name == "facades":
        codes = facades.walls(layers["house"], origin)
        return {34: codes} if codes.any() else {}
    if name == "fields":
        return art_rules.fields(layers, origin, land)
    if name == "railways":
        return art_railways.geometry(layers, origin, railway, terrain)
    if name == "street":
        groups = art_rules.street(layers, origin, objects.get(key, ()))
        for kind, rows in (scene.furniture(layers, origin) if scene else {}).items():
            groups[kind].extend(rows)
        return groups
    return {13: art_rules.vegetation(layers, origin, greenery)}


def pack(rule, groups):
    result = bytearray()
    for kind, rows in sorted(groups.items()):
        if not len(rows):
            continue
        if rule == 'facades':
            result.extend(struct.pack('<II', kind, len(rows)))
            result.extend(rows.astype('<u2').tobytes())
            continue
        fields = {13: 5, 35: 8, 37: 16, 50: 8}.get(kind, 3)
        points = np.array(rows, dtype=float).reshape(-1, fields)
        scale = ([*SCALE, 1000, 1000, 1, 1, 1] if kind == 50 else
                 {5: [*SCALE, 100, 1000], 8: [*SCALE, *SCALE, 100, 1],
                  16: [*SCALE, *SCALE, 1, 1] * 2}.get(fields, SCALE))
        encoded = np.rint(points * scale)
        if not np.all(np.isfinite(encoded)) or np.any(encoded < 0) or np.any(encoded > 65535):
            raise ValueError(f"{rule}: art coordinates exceed the encoding")
        result.extend(struct.pack("<II", kind, len(points)))
        result.extend(encoded.astype("<u2").tobytes())
    return result


def verify_art(root, manifest, cached=None):
    for rule, tiles in manifest["rules"].items():
        if rule not in MATERIALS:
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
                fields = {13: 5, 34: 1, 35: 8, 37: 16, 50: 8}.get(kind, 3)
                if kind not in MATERIALS[rule] or not count or (fields == 3 and count % 3):
                    raise ValueError(f"Invalid {rule} record: {key}")
                if kind == 37:
                    from art_walks import check_profiles
                    yard_stamp = manifest['rules'].get('yards', {}).get(key)
                    yards = ((root / 'yards' / f'{key}.{yard_stamp}.bin').read_bytes()
                             if yard_stamp else cached(key) if cached and 'yards' not in manifest['rules'] else b'')
                    check_profiles(data, yards, key)
                if kind == 35:
                    from art_yards import check_gates
                    check_gates(data, offset + 8, count, key)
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
    facades = None
    if 'buildings' in rules and (os.environ.get('SURVEY_URBAN_DIR') or 'facades' in manifest['rules']):
        if not os.environ.get('SURVEY_URBAN_DIR'):
            raise ValueError('Rebuilding urban roofs requires SURVEY_URBAN_DIR')
        from art_facades import Facades
        facades = Facades.load(package, data / 'local.osm.pbf')
        rules = (*rules, 'facades')
    greenery = None
    if 'vegetation' in rules and os.environ.get('SURVEY_URBAN_DIR'):
        from art_green import Greenery
        greenery = Greenery.load(package.name, data / 'local.osm.pbf')
    yards = None
    if greenery or 'yards' in rules:
        if not os.environ.get('SURVEY_URBAN_DIR'):
            raise ValueError('Yards require SURVEY_URBAN_DIR')
        from art_yards import Yards
        yards = Yards.load(package.name, data / 'local.osm.pbf')
        rules = tuple(r for r in rules if r != 'yards') + ('yards',)
    elif 'vegetation' in rules and 'yards' in manifest['rules']:
        raise ValueError('Urban vegetation and yards require SURVEY_URBAN_DIR')
    scene = None
    if greenery or set(SCENE) & set(rules) and os.environ.get('SURVEY_URBAN_DIR'):
        from art_streets import load
        scene = load(package.name, data / 'local.osm.pbf', package, yards)
        if set(SCENE) & set(rules):
            rules = (*(r for r in rules if r not in SCENE), *(('signs', 'roads', 'street')))
        if greenery:
            scene.place_all((tuple(i * TILE for i in coord(key)), read_tile(package, key))
                            for key in sorted(keys, key=coord))
    elif set(rules) & set(SCENE) and 'signs' in manifest['rules']:
        raise ValueError('Rebuilding the streets requires SURVEY_URBAN_DIR')
    walks = None
    if yards or 'walks' in rules:
        if not os.environ.get('SURVEY_URBAN_DIR'):
            raise ValueError('Street profiles require SURVEY_URBAN_DIR')
        from walk_plan import Streets
        from art_walks import Walks
        walks = Walks(Streets.load(package.name, data / 'local.osm.pbf', package))
        rules = tuple(r for r in rules if r != 'walks') + ('walks',)
    elif 'vegetation' in rules and 'walks' in manifest['rules']:
        raise ValueError('Rebuilding urban sidewalks requires SURVEY_URBAN_DIR')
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
        def installed(rule, key):
            stamp = manifest['rules'].get(rule, {}).get(key)
            return (root / rule / f'{key}.{stamp}.bin').read_bytes() if stamp else b''

        for n, key in enumerate(work_keys, 1):
            layers = read_tile(package, key)
            origin = tuple(i * TILE for i in coord(key))
            plants = yard_data = None
            for rule in rules:
                if rule != "land" and key not in keys:
                    continue
                if rule in ('yards', 'walks'):
                    if plants is None:
                        plants = installed('vegetation', key)
                    trees = (np.frombuffer(plants, dtype='<u2', offset=8).reshape(-1, 5) /
                             [*SCALE, 100, 1000]) if plants else []
                    if rule == 'yards':
                        blob = yard_data = pack(rule, yards.geometry(layers, origin, trees))
                    else:
                        if yard_data is None:
                            yard_data = installed('yards', key)
                        blob = pack(rule, walks.geometry(layers, origin, trees, yard_data))
                else:
                    groups = vertices_for(rule, layers, origin, terrain, streets, objects, land,
                                          railway, key, facades, greenery, scene)
                    if rule == 'vegetation' and scene is not None:
                        from sign_places import clear_view
                        groups = {13: clear_view(groups[13], origin, scene.sight)}
                    blob = pack(rule, groups)
                    if rule == 'vegetation':
                        plants = blob
                if blob:
                    stamp = digest(blob)[:16]
                    made[rule][key] = stamp
                    directory = staged / rule
                    directory.mkdir(exist_ok=True)
                    (directory / f"{key}.{stamp}.bin").write_bytes(blob)
            if n % 100 == 0:
                print(f"Artwork: {n}/{len(work_keys)} tiles processed", flush=True)
        if facades is not None:
            print('Service buildings:', facades.counts(), flush=True)
        if greenery is not None:
            print('Urban planting:', dict(sorted(greenery.counts.items())), flush=True)
        if scene is not None and 'signs' in rules:
            print('Street scene:', dict(sorted(scene.counts.items())), flush=True)
            (data / 'street-layout.json').write_text(json.dumps(scene.layout(), ensure_ascii=False))
        if yards is not None:
            print('Urban yards:', dict(sorted(yards.counts.items())), flush=True)
        if walks is not None:
            print('Street profiles (m):', {k: round(v) for k, v in walks.counts.items()}, flush=True)
        verify_art(staged, {"rules": made}, lambda key: installed('yards', key))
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
    if not rules or set(rules).difference((*RULES, 'yards', 'walks', 'signs')):
        parser.error("available rules: " + ", ".join((*RULES, "yards", "walks", "signs")))
    build(args.package, args.data, rules)


if __name__ == "__main__":
    main()
