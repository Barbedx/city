"""Audit published geometry in plan view, after encoding and quantisation."""
import json
import struct
import sys
from pathlib import Path

import numpy as np
import shapely as s
from shapely.affinity import translate

from road_clearance import DECKS, LAYERS, deck_area

TILE_M = 1000
# Two horizontal quantisation units. Adjacent encodings may round sides of a join
# independently; a full-width break in the pavement is still detected.
JOIN_TOLERANCE_M = 0.04
# Floating-point allowance in the planar operations on the encoded centimetre lattice.
AREA_EPSILON_M2 = 1e-8


def decode_tile(path):
    data = path.read_bytes()
    offset = 0
    layers = {}
    for name in LAYERS:
        count, = struct.unpack_from("<I", data, offset)
        offset += 4
        xyz = np.frombuffer(data, "<u2", count=count * 3, offset=offset).reshape(-1, 3, 3)
        layers[name] = xyz[:, :, [0, 2, 1]] / [50, 50, 100]
        offset += count * 6
    if offset != len(data):
        raise ValueError(f"{path}: unexpected trailing bytes")
    return layers


def check_tile(path):
    layers = decode_tile(path)
    deck = deck_area(layers)
    if deck.is_empty:
        return deck
    s.prepare(deck)
    for name in LAYERS:
        if name in DECKS or name == "bed":
            continue
        faces = layers[name]
        polygons = s.polygons(faces[:, :, :2])
        valid = s.area(polygons) > 0
        overlap = valid & s.intersects(deck, polygons)
        if np.any(s.area(s.intersection(polygons[overlap], deck)) > AREA_EPSILON_M2):
            raise ValueError(f"{path}: {name} intersects the projected asphalt")
        walls = s.linestrings(faces[~valid, :, :2])
        if np.any(s.crosses(walls, deck) | s.within(walls, deck)):
            raise ValueError(f"{path}: a vertical {name} face crosses the asphalt")
    return deck


def verify(package):
    index = json.loads((package / "index.json").read_text())
    routes = {"main": s.LineString(index["route"])}
    routes.update({name: s.LineString(points) for name, points in index.get("access", {}).items()})
    surfaces = []
    for key in index["tiles"]:
        i, j = (int(n) for n in key.split("_"))
        x, z = i * TILE_M, j * TILE_M
        deck = check_tile(package / f"{key}.bin")
        tile = s.box(x, z, x + TILE_M, z + TILE_M)
        if not deck.is_empty and any(s.intersects(route, tile) for route in routes.values()):
            surfaces.append(translate(deck, xoff=x, yoff=z))
    deck = s.union_all(surfaces).buffer(JOIN_TOLERANCE_M)
    for name, route in routes.items():
        missing = s.difference(route, deck)
        if missing.length > JOIN_TOLERANCE_M:
            first = s.get_coordinates(missing)[0]
            raise ValueError(f"{name}: asphalt missing on {missing.length:.2f} m, starting near {first}")
        print(f"{name}: continuous deck over {route.length / 1000:.2f} km")
    print(f"Clear asphalt in {len(index['tiles'])} tiles")


if __name__ == "__main__":
    verify(Path(sys.argv[1]))
