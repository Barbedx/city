"""OSM areas and street obstacles in City coordinates, without DEMs or network access."""
import numpy as np
import osmium
import shapely as s

from navigation import KM_LAT, KM_LON, LAT, LON, NAMED_STREETS, project
from urban_form import Building, positive
from urban_plan import area_id

WIDTH = {'trunk': 9, 'primary': 8, 'secondary': 7, 'tertiary': 6, 'residential': 5, 'service': 3.5}
TAGS = ('building', 'building:levels', 'height', 'shop', 'amenity', 'roof:shape',
        'building:material', 'building:colour', 'roof:colour')


def read_pbf(path, zones=None):
    factory = osmium.geom.WKBFactory()
    buildings, streets, barriers, centres = [], [], [], []
    skipped = 0
    for obj in osmium.FileProcessor(str(path)).with_areas():
        tags = obj.tags
        if obj.is_node():
            if tags.get('place') in ('city', 'town') and obj.location.valid():
                centres.append(project(obj.location))
        elif obj.is_way():
            road = tags.get('highway')
            if tags.get('tunnel', 'no') != 'no' or tags.get('bridge', 'no') != 'no':
                continue
            drive = road in NAMED_STREETS and road != 'pedestrian' and tags.get('area') != 'yes'
            if drive:
                width = positive(tags.get('width')) or WIDTH.get(road, 4)
            elif tags.get('railway') == 'rail' or tags.get('waterway') in ('river', 'canal', 'stream'):
                width = positive(tags.get('width')) or 5
            elif road in ('footway', 'cycleway', 'pedestrian', 'path', 'steps') or tags.get('barrier'):
                width = positive(tags.get('width')) or (0.2 if tags.get('barrier') else 1.6)
            else:
                continue
            if len(obj.nodes) < 2 or not all(n.location.valid() for n in obj.nodes):
                continue
            line = s.LineString([project(n.location) for n in obj.nodes]).normalize()
            if not line.length:
                continue
            shape = line.buffer(width / 2, quad_segs=3)
            if drive:
                streets.append((obj.id, road, shape))
            else:
                barriers.append(shape)
        elif obj.is_area():
            building = tags.get('building', 'no') != 'no'
            zone = zones is not None and tags.get('landuse') in ('industrial', 'garages')
            if not building and not zone and tags.get('natural') != 'water' and tags.get('landuse') not in ('reservoir', 'basin'):
                continue
            try:
                geom = s.from_wkb(factory.create_multipolygon(obj))
            except RuntimeError:
                skipped += 1
                continue
            geom = s.transform(geom, lambda p: np.column_stack(((p[:, 0] - LON) * KM_LON,
                                                              (LAT - p[:, 1]) * KM_LAT)))
            if not geom.is_valid:
                geom = geom.buffer(0)
            if geom.is_empty or geom.area < 0.01:
                skipped += 1
            elif building:
                buildings.append(Building(area_id(obj), geom.normalize(),
                                          {k: tags[k] for k in TAGS if k in tags}))
            elif zone:
                zones.append((tags['landuse'], geom))
            else:
                barriers.append(geom)
    return buildings, streets, barriers, centres, skipped
