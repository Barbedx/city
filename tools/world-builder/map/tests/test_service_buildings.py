"""Synthetic sites for the survey utility and industrial facade pass."""
import gzip
import json
from pathlib import Path
import sys

import numpy as np
import shapely as s

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'survey'))
import service_buildings as service
from service_buildings import GARAGE, ROW, SHED, STORE, WORKS, classify, free_front
from urban_form import Building


def test_a_small_rectangle_alone_is_not_a_shed_or_garage():
    def result(tags, zone=None, yard=False, levels=1):
        return classify(tags, 24, 4, 6, zone, yard, 'detached', levels)

    assert result({}) is None
    assert result({}, yard=True) == SHED
    assert result({}, 'garages', yard=True) == GARAGE
    assert result({}, 'garages', levels=2) is None
    for tags in [{'building': 'house'}, {'building': 'roof'}, {'shop': 'kiosk'}, {'amenity': 'cafe'}]:
        assert result(tags, 'garages', yard=True) is None
    assert result({'building': 'garage', 'building:material': 'metal'}) == STORE
    assert result({'building': 'shed', 'building:material': 'brick'}) == service.BRICK_SHED


def test_industrial_context_does_not_override_residential_tags_or_irregular_plans():
    def result(tags, area=600, zone='industrial'):
        return classify(tags, area, 20, 30, zone, False, 'mixed', 2)

    assert result({}) == WORKS
    assert result({}, zone=None) is None
    assert result({'building': 'apartments'}) is None
    assert result({}, area=450) is None
    assert result({'building': 'warehouse'}) == STORE
    assert result({'building': 'warehouse', 'building:material': 'brick'}) == WORKS


def test_gate_faces_the_clear_road_not_a_neighbour_or_short_end():
    row = s.box(0, 0, 28, 6)
    roads = s.STRtree([s.box(-4, -8, 35, -3), s.box(-5, 0, -1, 10)])
    for shape in (row, row.reverse(), s.MultiPolygon([row]), s.MultiPolygon([s.box(50, 0, 56, 6), row])):
        clear = s.STRtree([shape])
        blocked = s.STRtree([s.box(9, -2, 12, -1), shape])
        assert free_front(shape, ROW, clear, roads).centroid.equals(s.Point(14, 0))
        assert free_front(shape, ROW, blocked, roads).centroid.equals(s.Point(14, 6))
        assert free_front(shape, ROW, s.STRtree([row.buffer(1)]), roads) is None


def test_microsoft_requires_packed_corners_and_no_osm_overlap(tmp_path, monkeypatch):
    (tmp_path / 'index.json').write_text('{"tiles":["-1_0"]}')
    face = np.array([[[20, 0, 30], [24, 0, 30], [20, 4, 30]]])
    monkeypatch.setattr(service, 'read_tile', lambda *_: {'house': face})
    part = tmp_path / 'footprints.csv.gz'
    points = [(-980, 30), (-976, 30), (-976, 36), (-980, 36), (-980, 30)]
    with gzip.open(part, 'wt') as output:
        for dx in (0, 0, 4):
            ring = [[service.LON + (x + dx) / service.KM_LON, service.LAT - z / service.KM_LAT]
                    for x, z in points]
            print(json.dumps({'geometry': {'type': 'Polygon', 'coordinates': [ring]}}), file=output)
    assert not list(service.microsoft(tmp_path, [part], []))
    second = face.copy()
    second[0, 0, 0] += 4
    monkeypatch.setattr(service, 'read_tile', lambda *_: {'house': np.concatenate([face, second])})
    match, = service.microsoft(tmp_path, [part], [])
    assert match.key.startswith('ms/') and abs(match.shape.area - 24) < 1e-6
    existing = Building('way/12', s.box(-978, 33, -970, 41), {})
    assert not list(service.microsoft(tmp_path, [part], [existing]))


def test_osm_multipolygon_warehouse_emits_one_gate_pair_on_road_side():
    from art_facades import Facades
    tags = {'building': 'warehouse'}
    item = Building('way/123', s.MultiPolygon([s.box(0, 0, 16, 9)]), tags)
    row = dict(id=item.key, use='industrial', tags=tags, levels=2, front=None)
    facade = Facades([item], [row], [(1, 'service', s.box(0, -6, 16, -3))])
    faces = []
    for z in [0, 9]:
        a, b, c, d = (0, 0, z), (16, 0, z), (0, 7, z), (16, 7, z)
        faces.extend([[a, b, c], [c, b, d]])
    codes = facade.walls(np.asarray(faces), (0, 0))
    assert list(codes & 15) == [STORE | 8, STORE | 8, STORE, STORE]
    assert facade.counts() == {'OSM:warehouse': 1}


def test_shed_gables_sit_on_the_wall_and_explicit_flat_roofs_win():
    from art_facades import Facades
    from art_rules import buildings
    tags = {'building': 'shed'}
    item = Building('way/34', s.box(10, 20, 14, 26), tags)
    row = dict(id=item.key, use='utility', tags=tags, levels=1, front=None)
    facade = Facades([item], [row])
    a, b, c, d = (10, 5, 20), (14, 5, 20), (14, 5, 26), (10, 5, 26)
    layers = {kind: np.empty((0, 3, 3)) for kind in ('road', 'bridge', 'ground')}
    layers['house'] = np.array([[a, b, c], [c, d, a]])
    roof = buildings(layers, (0, 0), facade)
    points = np.concatenate(list(roof.values())).reshape(-1, 3)
    for corner in (a, b, c, d):
        assert np.any(np.all(np.isclose(points, corner), axis=1))
    assert 5 < points[:, 1].max() <= 6.1
    tags['roof:shape'] = 'flat'
    assert not buildings(layers, (0, 0), facade)
