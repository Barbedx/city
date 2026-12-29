"""Match the finished walls to whole OSM or Microsoft outlines. One uint16 per vertical triangle.

Bits 0–2: atlas row; 3: street entrance; 4–9: storeys (0 = unclassified, 61 = service atlas);
10–15: stable variation. No change to physical geometry or its ordering.
"""
from collections import Counter
from zlib import crc32

import numpy as np
import shapely as s

from service_buildings import NAMES, SERVICE, microsoft, service_plan
from urban_inputs import read_pbf
from urban_plan import plan_rows

RED, SILICATE, PANEL, SAND, COTTAGE, BLUE, PERIOD, SHOP = range(8)
# A 2 cm lattice can move a point by sqrt(2) centimetres; allow for the mm plan too.
EDGE_M = 0.017


def style(row):
    tags = row['tags']
    material = tags.get('building:material')
    colour = tags.get('building:colour')
    group = row['use']
    seed = crc32(row['id'].encode()) % 64
    levels = max(1, min(60, round(row['levels'])))
    light = colour in ('white', 'ivory', 'beige') or (not colour and seed % 2)
    if material in ('wood', 'timber', 'glass', 'metal'):
        return 0
    if group == 'commercial' and tags.get('building') != 'office' and levels <= 2:
        kind = SHOP
    elif group == 'detached' and levels <= 3:
        kind = BLUE if light else COTTAGE
    elif group in ('apartments', 'unknown', 'commercial'):
        if group == 'unknown' and (row['areaM2'] < 80 or row['district'] == 'industrial'):
            return 0
        if material in ('concrete', 'concrete_panels', 'panel') or (levels >= 7 and material != 'brick'):
            kind = SAND if seed % 3 == 0 else PANEL
        elif levels <= 3 and material != 'brick' and row['centreDistanceM'] is not None and row['centreDistanceM'] < 1800:
            kind = PERIOD
        elif group == 'apartments' or material == 'brick' or levels >= 4:
            kind = SILICATE if light else RED
        else:
            return 0
    else:
        return 0
    return (seed << 10) | (levels << 4) | kind


class Facades:
    def __init__(self, buildings, rows, roads=(), zones=()):
        by_id = {row['id']: row for row in rows}
        self.items = [by_id[b.key] for b in buildings]
        self.codes = np.array([style(r) for r in self.items], dtype=np.uint16)
        self.fronts = np.array([s.LineString(r['front']['wall']) if r['front'] else None for r in self.items])
        self.footprints = s.STRtree([b.shape for b in buildings])
        self.matched = set()
        for i, code, front in service_plan(buildings, self.items, roads, zones, self.footprints):
            self.codes[i] = code
            self.fronts[i] = front
        self.edges = s.STRtree(s.boundary(self.footprints.geometries))

    @classmethod
    def load(cls, package, path):
        zones = []
        buildings, roads, *_ = read_pbf(path, zones)
        rows = list(plan_rows(package.name, path))
        additions = list(microsoft(package, (path.parent / 'ms').glob('*.csv.gz'), buildings))
        print('Microsoft matched outlines:', len(additions), flush=True)
        rows.extend(dict(id=b.key, tags={}, use='unknown', areaM2=b.shape.area, district=None,
                         centreDistanceM=None, levels=1, front=None) for b in additions)
        return cls(buildings + additions, rows, roads, zones)

    def counts(self):
        stats = Counter()
        for i in self.matched:
            code = int(self.codes[i])
            if (code >> 4) & 63 == SERVICE:
                source = 'Microsoft' if self.items[i]['id'].startswith('ms/') else 'OSM'
                stats[source + ':' + NAMES[code & 7]] += 1
        return dict(sorted(stats.items()))

    def roof(self, shape, origin):
        """Only consult a single unambiguous footprint; avoid guessing across shared walls."""
        p = s.Point(np.asarray(shape.representative_point().coords[0]) + origin)
        ids = self.footprints.query(p, predicate='within')
        if len(ids) == 1:
            i = ids[0]
            return self.items[i]['tags'], int(self.codes[i])
        return {}, 0

    def walls(self, layer, origin):
        faces = layer[np.ptp(layer[:, :, 1], axis=1) != 0]
        codes = np.zeros(len(faces), dtype=np.uint16)
        if not len(faces):
            return codes
        # Each triangle spans a full wall edge. Match both ends and midpoint, not
        # the nearest centroid: wings, courtyards and clipped buildings share a style.
        points = faces[:, :, [0, 2]] + origin
        a = points[:, 0]
        b = np.where((points[:, 1] == a).all(axis=1)[:, None], points[:, 2], points[:, 1])
        mids = s.points((a + b) / 2)
        walls, ids = self.edges.query(mids, predicate='dwithin', distance=EDGE_M)
        edges = self.edges.geometries[ids]
        keep = (s.dwithin(edges, s.points(a[walls]), EDGE_M) & s.dwithin(edges, s.points(b[walls]), EDGE_M))
        walls, ids = walls[keep], ids[keep]
        unique = np.bincount(walls, minlength=len(faces))[walls] == 1
        walls, ids = walls[unique], ids[unique]
        self.matched.update(np.unique(ids))
        front = self.fronts[ids]
        # Only the piece containing the original midpoint gets a door at a tile cut.
        entrances = (s.dwithin(front, mids[walls], EDGE_M) &
                     s.dwithin(s.centroid(front), s.linestrings(np.stack((a[walls], b[walls]), axis=1)), EDGE_M))
        codes[walls] = self.codes[ids] | (entrances & (self.codes[ids] != 0)).astype(np.uint16) * 8
        return codes
