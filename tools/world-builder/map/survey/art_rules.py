"""Deterministic artwork rules shared by the Poltava and Sumy builders."""

from collections import Counter, defaultdict
import math
from pathlib import Path
import sys
from shapely.ops import nearest_points

import numpy as np
import osmium
import shapely as s

from art_surface import Surface, TILE, plan
from navigation import LAT, LON, KM_LAT, KM_LON, project

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "generator"))
import embankments
import village_houses as houses
import village_yards as yards

PRIMARY = {"trunk", "primary", "secondary", "tertiary"}
SETTLED = {"city": 2500, "town": 2000, "village": 700, "hamlet": 350}
ROOF_STYLE = {name: 14 + i for i, (name, _) in enumerate(houses.ROOFS)}
LAND_USE = {"farmland": 24, "meadow": 26, "grass": 26, "orchard": 27, "vineyard": 27}


def land_use(path):
    factory = osmium.geom.WKBFactory()
    shapes, kinds = [], []

    def coordinates(points):
        return np.column_stack(((points[:, 0] - LON) * KM_LON, (LAT - points[:, 1]) * KM_LAT))

    for obj in osmium.FileProcessor(path).with_areas():
        if not obj.is_area():
            continue
        kind = LAND_USE.get(obj.tags.get("landuse"))
        if kind is None:
            continue
        try:
            geom = s.transform(s.from_wkb(factory.create_multipolygon(obj)), coordinates)
        except RuntimeError:
            continue
        if not geom.is_valid:
            geom = geom.buffer(0)
        if not geom.is_empty:
            if kind == 24 and houses.pick(geom.centroid.x, geom.centroid.y, 87) < 0.37:
                kind = 25
            shapes.append(geom)
            kinds.append(kind)
    return s.STRtree(shapes), kinds


def fields(layers, origin, land):
    """Dress only the existing terrain faces; roads retain their original openings."""
    tree, kinds = land
    faces = layers["ground"]
    xy = faces[:, :, [0, 2]].mean(axis=1) + origin
    points = s.points(xy)
    hits = tree.query(points, predicate="within")
    field_of = np.zeros(len(faces), dtype=np.uint8)
    if hits.size:
        field_of[hits[0]] = np.array(kinds, dtype=np.uint8)[hits[1]]
    return {kind: faces[field_of == kind] + [0, 0.02, 0] for kind in (24, 25, 26, 27)}


def road_inputs(path):
    ways, places, junctions = [], [], Counter()
    objects = defaultdict(list)
    for obj in osmium.FileProcessor(path).with_locations():
        if obj.is_node() and obj.tags.get("place") in SETTLED:
            places.append((*project(obj.location), SETTLED[obj.tags["place"]]))
        if obj.is_node() and obj.tags.get("highway") in ("street_lamp", "bus_stop"):
            x, z = project(obj.location)
            key = f"{math.floor(x / TILE)}_{math.floor(z / TILE)}"
            objects[key].append((obj.id, x, z, obj.tags["highway"], obj.tags.get("shelter") == "yes"))
        if not obj.is_way() or not obj.tags.get("highway"):
            continue
        if obj.tags["highway"] not in {"footway", "path", "track", "steps", "cycleway"}:
            junctions.update({node.ref for node in obj.nodes})
        if obj.tags["highway"] not in PRIMARY or len(obj.nodes) < 2:
            continue
        if obj.tags.get("tunnel") not in (None, "no") or not all(n.location.valid() for n in obj.nodes):
            continue
        points = [project(n.location) for n in obj.nodes]
        if math.dist(points[0], points[-1]) > 0.5:
            ways.append((obj.id, [node.ref for node in obj.nodes], points))
    tiled = defaultdict(list)
    # Use Okhtyrka's sample spacing and junction exclusion. World coordinates fix the phase.
    for _, ids, points in sorted(ways):
        gaps = [p for node, p in zip(ids, points) if junctions[node] >= 3]
        sampled = embankments.resample(points)
        for i, (x, z, tx, tz, _) in enumerate(sampled[:-1]):
            end = sampled[i + 1]
            if math.dist((x, z), end[:2]) < 2:
                continue
            if any(math.hypot(x - px, z - pz) < embankments.JUNCTION_GAP_M for px, pz in gaps):
                continue
            in_town = any(math.hypot(x - px, z - pz) < r for px, pz, r in places)
            key = f"{math.floor(x / TILE)}_{math.floor(z / TILE)}"
            tiled[key].append((x, z, tx, tz, end[0], end[1], i, in_town))
    return tiled, objects


def roads(layers, origin, samples, free=lambda x, z: True):
    deck = Surface(layers["road"], layers["bridge"])
    dirt = Surface(layers["ground"], layers["path"])
    # Clipped against the actual asphalt. Paint cannot go onto fields or float over it.
    area = s.union_all(np.concatenate((plan(layers["road"]), plan(layers["bridge"]))), grid_size=0.02)
    s.prepare(area)
    output = defaultdict(list)
    ox, oz = origin

    def line(x, z, tx, tz, ex, ez, side, share):
        end_x, end_z = x + (ex - x) * share, z + (ez - z) * share
        points = [(px - tz * (side + offset), pz + tx * (side + offset))
                  for px, pz, offset in ((x, z, -.07), (end_x, end_z, -.07),
                                         (end_x, end_z, .07), (x, z, .07))]
        if not all(0 <= q <= TILE for p in points for q in p) or not area.covers(s.Polygon(points)):
            return
        heights = [deck.at(*p) for p in points]
        if any(h is None for h in heights) or max(heights) - min(heights) > 0.65:
            return
        vertices = [(a, h + 0.035, b) for (a, b), h in zip(points, heights)]
        output[9].extend(([vertices[j] for j in (0, 1, 2)], [vertices[j] for j in (0, 2, 3)]))

    for x, z, tx, tz, ex, ez, i, in_town in samples:
        x, z, ex, ez = x - ox, z - oz, ex - ox, ez - oz
        if not free(x, z) or not free(ex, ez):
            continue
        if i % 2 == 0:
            line(x, z, tx, tz, ex, ez, 0, 0.58)
        if in_town:
            continue
        for side in (-1, 1):
            line(x, z, tx, tz, ex, ez, side * 3.15, 1)
            if i % 6 != 0:
                continue
            px, pz = x - tz * side * 5.65, z + tx * side * 5.65
            if not (0.2 < px < TILE - 0.2 and 0.2 < pz < TILE - 0.2):
                continue
            if area.distance(s.Point(px, pz)) < 0.55:
                continue
            y = dirt.at(px, pz)
            if y is not None:
                output[10].extend(embankments._post((px, y, pz), 0.07, 0, 0.72))
                output[11].extend(embankments._post((px, y, pz), 0.075, 0.72, 0.95))
    return output


def street(layers, origin, objects):
    """Place furniture only at mapped lights and stops, outside the driving deck."""
    output = defaultdict(list)
    ground = Surface(layers["ground"], layers["path"], layers["wood"])
    asphalt = s.STRtree(np.concatenate([plan(layers[name]) for name in ("road", "bridge")]))
    ox, oz = origin
    for _, x, z, kind, shelter in sorted(objects):
        x, z = x - ox, z - oz
        anchor = s.Point(x, z)
        clearance = 1.65 if shelter else 0.8
        if not (clearance < x < TILE - clearance and clearance < z < TILE - clearance):
            continue
        if len(asphalt.query(anchor, predicate="dwithin", distance=clearance)):
            continue
        y = ground.at(x, z)
        if y is None:
            continue
        if kind == "street_lamp":
            output[28].extend(embankments._post((x, y, z), 0.075, 0, 6))
            output[29].extend(embankments._post((x, y, z), 0.19, 5.98, 6.15))
        else:
            output[28].extend(embankments._post((x, y, z), 0.045, 0, 2.4))
            output[30].extend(embankments._wall((x - 0.25, y, z), (x + 0.25, y, z), 1.93, 2.45))
            if shelter:
                for dx in (-1.25, 1.25):
                    output[28].extend(embankments._post((x + dx, y, z + 0.55), 0.055, 0, 2.3))
                a, b = (x - 1.3, y + 2.35, z - 0.7), (x + 1.3, y + 2.35, z - 0.7)
                c, d = (x + 1.3, y + 2.22, z + 0.7), (x - 1.3, y + 2.22, z + 0.7)
                output[28].extend(((a, b, c), (a, c, d)))
    return output


def roof_groups(layer):
    """Builders emit each footprint as its flat roof, followed by its vertical walls."""
    flat = np.ptp(layer[:, :, 1], axis=1) == 0
    starts = np.flatnonzero(flat & np.r_[True, ~flat[:-1]]) if len(flat) else []
    for start in starts:
        end = start + 1
        while end < len(flat) and flat[end] and layer[end, 0, 1] == layer[start, 0, 1]:
            end += 1
        shape = s.union_all(plan(layer[start:end]), grid_size=0.02)
        if not shape.is_empty:
            yield shape, float(layer[start, 0, 1])


def buildings(layers, origin, facades=None):
    output = defaultdict(list)
    deck = s.STRtree(np.concatenate([plan(layers[k]) for k in ("road", "bridge")]))
    dirt = Surface(layers["ground"])
    ox, oz = origin
    for shape, y in roof_groups(layers["house"]):
        if shape.geom_type != "Polygon" or not 14 <= shape.area <= houses.LARGEST_HOUSE_M2:
            continue
        corners = list(shape.minimum_rotated_rectangle.exterior.coords[:4])
        frame = houses.House(corners)
        # Keep the recorded footprint. Use the cottage roof only on near rectangles,
        # and only when it cannot stick into the next tile or over the surveyed asphalt.
        if shape.area < 0.86 * frame.hl * frame.hw * 4:
            continue
        envelope = shape.minimum_rotated_rectangle.buffer(0.58)
        if not s.box(0, 0, TILE, TILE).covers(envelope) or len(deck.query(envelope, predicate="intersects")):
            continue
        centre = shape.centroid
        ground = dirt.at(centre.x, centre.y)
        if ground is not None and y - ground > 8.5:
            continue
        seed = (centre.x + ox, centre.y + oz)
        slope = max(0.8, min(3.6, frame.hw * (0.62 + houses.pick(*seed, 11) * 0.33)))
        emit = houses.Emit()
        material = houses._roof_material(houses.pick(*seed, 7))
        hipped = houses.pick(*seed, 13) < 0.45
        if facades is not None:
            from art_facades import SHOP
            from service_buildings import GARAGE, ROW, SERVICE, STORE, WORKS
            tags, code = facades.roof(shape, origin)
            form = tags.get('roof:shape')
            service = (code >> 4) & 63 == SERVICE
            if service and not form:
                if code & 7 in (GARAGE, ROW, STORE, WORKS):
                    continue
                slope = min(1.1, slope * 0.65)
                hipped = False
                material = 'roof_slate'
            if form == 'flat' or (not form and code & 7 == SHOP):
                continue
            if form in ('hipped', 'gabled'):
                hipped = form == 'hipped'
            colours = {'red': 'metal_red', 'brown': 'metal_brown', 'green': 'metal_green',
                       'blue': 'metal_blue', 'grey': 'slate', 'gray': 'slate'}
            colour = tags.get('roof:colour')
            if colour in colours:
                material = 'roof_' + colours[colour]
        # Layer 7 already supplies the wall top. Keep legacy packages reproducible,
        # but seat urban gables on the wall instead of leaving a daylight gap.
        eaves = y if facades is not None else y + 0.23
        houses._roof(emit, frame, material, material, eaves, slope, hipped, overhang=0.16)
        for name, tris in emit.parts.items():
            output[ROOF_STYLE[name]].extend(t[:3] for t in tris)
    return output


def vegetation(layers, origin, greenery=None):
    """Jittered forest cover and the existing Okhtyrka orchard rule, excluded from hard surfaces."""
    output = []
    ox, oz = origin
    ground = Surface(layers["ground"], layers["wood"])
    blocked = s.STRtree(np.concatenate([
        plan(layers[k]) for k in ("road", "bridge", "path", "water", "channel", "house")
    ]))

    def add(x, z, h):
        if not (1.7 < x < TILE - 1.7 and 1.7 < z < TILE - 1.7):
            return
        if len(blocked.query(s.Point(x, z), predicate="dwithin", distance=1.7)):
            return
        y = ground.at(x, z)
        if y is not None:
            output.append((x, y, z, h, houses.pick(x + ox, z + oz, 71)))

    # Query whole woods once; the prepared polygon is cheap even for a fully urban tile.
    if len(layers["wood"]):
        canopy = s.union_all(plan(layers["wood"]), grid_size=0.02)
        s.prepare(canopy)
        for x in range(8, TILE, 16):
            for z in range(8, TILE, 16):
                px = x + 10 * (houses.pick(x + ox, z + oz, 21) - 0.5)
                pz = z + 10 * (houses.pick(x + ox, z + oz, 24) - 0.5)
                if s.intersects_xy(canopy, px, pz):
                    add(px, pz, 5 + 9 * houses.pick(x + ox, z + oz, 29))
    roads = s.STRtree(plan(layers["road"]))
    for shape, _ in roof_groups(layers["house"]) if len(roads) else ():
        if not 30 <= shape.area <= 160:
            continue
        c = shape.centroid
        if houses.pick(c.x + ox, c.y + oz, 54) > 0.19:
            continue
        near = nearest_points(roads.geometries[roads.nearest(c)], c)[0]
        for x, z, height in yards.orchard(c.x + ox, c.y + oz, (near.x + ox, near.y + oz),
                                            math.sqrt(shape.area) * 0.5, lambda x, z: True):
            add(x - ox, z - oz, height)
    if greenery is not None:
        greenery.add(layers, origin, output, ground, blocked)
    return output
