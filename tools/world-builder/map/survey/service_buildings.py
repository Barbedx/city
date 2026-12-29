"""Evidence for non-residential walls, not new geometry or cadastral assertions."""
import gzip
import json
from zlib import crc32

import numpy as np
import shapely as s

from art_surface import GRID, TILE, read_tile
from navigation import KM_LAT, KM_LON, LAT, LON
from urban_form import Building
from urban_space import main_polygon

# The storey field reserves 61 for service buildings. Rows 4 and 5 reuse the
# brick texture for repeated garage gates and masonry sheds.
SERVICE = 61
GARAGE, SHED, WORKS, STORE, ROW, BRICK_SHED = range(6)
NAMES = ('garage', 'shed', 'works', 'warehouse', 'garage_row', 'masonry_shed')


def microsoft(package, files, existing):
    """Keep only MS detections represented by real packed corners, never over OSM."""
    files = sorted(files)
    if not files:
        raise ValueError('Missing Microsoft building inputs for urban facades')
    index = s.STRtree([b.shape for b in existing])
    corners = set()
    for key in json.loads((package / 'index.json').read_bytes())['tiles']:
        origin = np.array(key.split('_'), dtype=int) * TILE
        layer = read_tile(package, key)['house']
        points = layer[np.ptp(layer[:, :, 1], axis=1) != 0, 0][:, [0, 2]]
        corners.update(map(tuple, np.rint((points + origin) * GRID).astype(int)))
    seen = set()
    for file in files:
        with gzip.open(file) as stream:
            for line in stream:
                raw = json.loads(line)
                geom = raw.get('geometry') or {}
                if geom.get('type') != 'Polygon' or not geom.get('coordinates'):
                    continue
                ring = geom['coordinates'][0]
                if len(ring) < 4:
                    continue
                x, z = ring[0]
                if (round((x-LON)*KM_LON*GRID), round((LAT-z)*KM_LAT*GRID)) not in corners:
                    continue
                points = [(float((u-LON)*KM_LON), float((LAT-v)*KM_LAT)) for u, v in ring]
                if not any((round(a*GRID), round(b*GRID)) in corners for a, b in points[1:-1]):
                    continue
                shape = s.Polygon(points).normalize()
                if shape.area < 10 or not shape.is_valid or len(index.query(shape, predicate='intersects')):
                    continue
                key = 'ms/' + s.set_precision(shape, 0.001).wkb_hex
                if key not in seen:
                    seen.add(key)
                    yield Building(key, shape, {})


def classify(tags, area, short, long, zone, yard, district, levels):
    """Do not infer utility use from an arbitrary small rectangle alone."""
    kind = tags.get('building', 'yes')
    material = tags.get('building:material')
    if material in ('glass', 'plastic') or tags.get('shop') or tags.get('amenity'):
        return None
    if kind in ('yes', 'building'):
        if short < 1.8 or area < 0.78 * short * long:
            return None
        if (zone == 'industrial' or (not zone and district == 'industrial')) and area >= 450 and short >= 10:
            kind = 'industrial'
        elif levels > 1:
            return None
        elif zone == 'garages' and 12 <= area <= 1200 and 2.4 <= short <= 13:
            kind = 'garages' if long >= 9 else 'garage'
        elif yard and 10 <= area <= 32 and short <= 4.5 and long <= 10:
            kind = 'shed'
        else:
            return None
    if kind in ('garage', 'garages'):
        if material in ('metal', 'steel'):
            return STORE
        if material in ('wood', 'timber', 'cement_block', 'concrete'):
            return None
        return ROW if kind == 'garages' and long >= 8 else GARAGE
    if kind in ('shed', 'barn', 'outbuilding', 'farm_auxiliary'):
        if material in ('metal', 'steel'):
            return STORE
        return BRICK_SHED if material in ('brick', 'concrete') else SHED
    if kind in ('industrial', 'factory', 'manufacture', 'warehouse', 'hangar'):
        if material in ('wood', 'timber'):
            return None
        if material in ('metal', 'steel') or (kind in ('warehouse', 'hangar') and material != 'brick'):
            return STORE
        return WORKS
    return None


def free_front(shape, family, footprints, roads):
    """Choose a gate on a clear wall, never on a party wall or a tile cut."""
    shape = main_polygon(shape)
    if shape is None:
        return None
    ring = np.asarray(s.orient_polygons(shape).exterior.coords)
    delta = np.diff(ring, axis=0)
    length = np.linalg.norm(delta, axis=1)
    options = []
    for i in np.flatnonzero(length >= (2 if family in (SHED, BRICK_SHED) else 2.7)):
        a, b = ring[i:i+2]
        normal = delta[i, [1, 0]] * [1, -1] / length[i]
        mid = (a + b) / 2
        edge = s.LineString([a, b])
        clearance = s.Polygon([a+normal*0.05, b+normal*0.05, b+normal*2.5, a+normal*2.5])
        if len(footprints.query(clearance, predicate='intersects')):
            continue
        ray = s.LineString([mid, mid + normal*45])
        ids = roads.query(ray, predicate='intersects')
        gap = s.distance(roads.geometries[ids], s.Point(mid)).min(initial=50)
        # A single box usually opens on its narrow end, a row on its long side.
        if family == ROW and length[i] < length.max()*0.75:
            continue
        penalty = abs(length[i]-3.5)*3 if family == GARAGE else -min(length[i], 18)*0.2
        options.append((gap + penalty, i, edge))
    return min(options)[2] if options else None


def service_plan(buildings, items, roads, zones, footprints):
    homes = s.STRtree([b.shape for b, r in zip(buildings, items) if r['use'] == 'detached'])
    land = s.STRtree([shape for _, shape in zones])
    streets = s.STRtree([shape for _, _, shape in roads])
    candidates = [i for i, r in enumerate(items) if r['use'] in ('utility', 'industrial', 'unknown', 'other')]
    shapes = footprints.geometries[candidates]
    centres = s.point_on_surface(shapes)
    rectangles = s.minimum_rotated_rectangle(shapes)
    sides = np.linalg.norm(np.diff(s.get_coordinates(rectangles).reshape(-1, 5, 2), axis=1), axis=2)
    near = set(homes.query(shapes, predicate='dwithin', distance=18)[0])
    areas = {}
    for i, j in zip(*land.query(centres, predicate='within')):
        areas.setdefault(i, set()).add(zones[j][0])
    for k, i in enumerate(candidates):
        row = items[i]
        zone = areas.get(k, set())
        if len(zone) > 1 and row['tags'].get('building', 'yes') in ('yes', 'building'):
            continue
        family = classify(row['tags'], shapes[k].area, sides[k].min(), sides[k].max(),
                          next(iter(zone)) if len(zone) == 1 else None, k in near,
                          row.get('district'), row['levels'])
        if family is not None:
            seed = crc32(row['id'].encode()) % 64
            yield i, (seed << 10) | (SERVICE << 4) | family, free_front(shapes[k], family, footprints, streets)
