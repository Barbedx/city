"""Regression cases for the offline survey pass; synthetic geometry in City metres."""
from collections import Counter
import json
from pathlib import Path
import sys

import pytest
import shapely as s

MAP = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(MAP / 'survey'))
from urban import evaluate, record
from urban_form import Building, Neighbourhood
from urban_plan import planned_heights, sha256
from urban_space import StreetSpace


def building(key, x, kind='apartments', floors=None, height=None):
    tags = {'building': kind}
    if floors:
        tags['building:levels'] = str(floors)
    if height:
        tags['height'] = str(height)
    return Building(key, s.box(x, 10, x+30, 22), tags)


def test_only_observed_neighbours_vote_across_tile_boundaries():
    items = [building('a', 980), building('b', 1020, floors=9), building('c', 1070, floors=9),
             building('d', 1110, floors=8), building('e', 940, 'school', 2, '9,5 m')]
    for order in (items, items[::-1]):
        model = Neighbourhood(order)
        assert model.estimate(0, 'apartments') == (28, 'neighbours', ['b', 'c', 'd'])
        assert model.estimate(4, 'civic') == (9.5, 'height', [])
        assert model.estimate(3, 'apartments') == (25, 'levels', [])
        assert model.estimate(1, 'apartments', model.block(1)) == (16, 'type', [])
        assert evaluate(model, 'sumy')['sources'] == Counter(type=4)
    sparse = Neighbourhood(items[:3] + [building('f', 960)])
    assert sparse.estimate(0, 'apartments') == (16, 'type', [])


def test_context_and_location_are_independent_and_do_not_override_a_school():
    items = [building(str(i), i*33) for i in range(5)]
    items.extend([building('5', 5, 'yes'), building('6', 35, 'school'),
                  Building('7', s.box(0, 0, 2, 2), {'building': 'retail'})])
    model = Neighbourhood(items, [(0, 0)])
    assert model.centre_distance((0, 0)) == 0
    assert model.district((20, 10)) == 'apartments'
    assert model.family(5, 'apartments') == ('apartments', 'context')
    assert model.family(6, 'apartments') == ('civic', 'tag')
    assert model.estimate(7, 'commercial') == (4, 'small_shop', [])
    assert evaluate(model, 'poltava')['estimated'] is None


@pytest.mark.parametrize('direction', [1, -1])
def test_front_clearance_and_yard_are_stopped_by_obstacles(direction):
    house = building('a', 0)
    road = s.LineString([(-10, 0), (40, 0)][::direction]).buffer(3)
    model = Neighbourhood([house])
    street = [(99, 'residential', road)]
    data = record(model, StreetSpace([house], street, []), 0)
    f = data['front']
    assert f['curb'] == [15, 3] and f['setbackM'] == 7
    assert f['sidewalkAndParking'] and f['sidewalkAndTrees']
    assert f['yardDepthM'] == 25
    blocked = [s.box(17, 5, 18, 6), s.box(14, 27, 16, 30)]
    f = StreetSpace([house], street, blocked).analyse(0)
    assert f['sidewalk'] and not f['sidewalkAndTrees'] and not f['sidewalkAndParking']
    assert 4.9 < f['yardDepthM'] < 5
    wall = Building('b', s.box(10, 5, 20, 8), {})
    assert StreetSpace([house, wall], street, []).analyse(0) is None
    assert StreetSpace([house], [], []).analyse(0) is None


def test_skew_road_consumes_part_of_the_strip_and_ring_direction_is_irrelevant():
    road = [(4, 'residential', s.LineString([(-20, -17.5), (50, 17.5)]).buffer(3))]
    shape = s.Polygon([(0, 10), (30, 10), (30, 22), (10, 22), (10, 18), (0, 18)])
    a, b = [StreetSpace([Building('a', p, {})], road, []).analyse(0) for p in (shape, shape.reverse())]
    assert a == b and a['clearM'] < a['setbackM'] - 1


def test_invalid_and_duplicate_footprints_fail():
    with pytest.raises(ValueError):
        Neighbourhood([Building('a', s.box(0, 0, 0, 3), {})])
    with pytest.raises(ValueError):
        Neighbourhood([building('a', 0), building('a', 100)])


def test_an_incomplete_or_stale_profile_cannot_drive_the_generator(tmp_path, monkeypatch):
    source = tmp_path / 'local.osm.pbf'
    source.write_bytes(b'osm')
    monkeypatch.delenv('SURVEY_URBAN_DIR', raising=False)
    assert not planned_heights('town', source)
    monkeypatch.setenv('SURVEY_URBAN_DIR', str(tmp_path))
    root = tmp_path / 'town'
    root.mkdir()
    plan = root / 'city.jsonl'
    plan.write_text(json.dumps(dict(id='way/2', heightSource='neighbours', heightM=28)))
    info = dict(target='town', schema=1, footprints=1, records=1, osm=sha256(source), sha256=sha256(plan))
    (root / 'city.json').write_text(json.dumps(info))
    assert planned_heights('town', source) == {'way/2': 28}
    for path in (source, plan):
        original = path.read_bytes()
        path.write_bytes(original+b'x')
        with pytest.raises(ValueError, match='stale'):
            planned_heights('town', source)
        path.write_bytes(original)
    (root / 'city.json').write_text(json.dumps({**info, 'footprints': 2}))
    with pytest.raises(ValueError, match='Incomplete'):
        planned_heights('town', source)


@pytest.mark.parametrize('target,default', [('sumy', 16), ('poltava', 4)])
def test_both_mesh_builders_use_estimates_only_for_missing_data(target, default):
    import runpy
    path = MAP / target / ('geo_layers.py' if target == 'sumy' else 'build.py')
    classify = runpy.run_path(str(path))['classify']
    extra = (Counter(),) if target == 'sumy' else ()
    tags = {'building': 'apartments'}
    assert classify(tags, True, *extra) == ('house', default)
    assert classify(tags, True, *extra, estimate=28) == ('house', 28)
    tags['building:levels'] = '5'
    assert classify(tags, True, *extra, estimate=28) == ('house', 16)
    tags['height'] = '14.5'
    assert classify(tags, True, *extra, estimate=28) == ('house', 14.5)


def test_five_facade_families_respect_observed_material_and_storeys():
    from art_facades import style, RED, SILICATE, PANEL, SAND, COTTAGE, BLUE, PERIOD, SHOP
    row = dict(id='way/42', tags={}, use='apartments', levels=5, centreDistanceM=0)
    assert style(row) & 7 in (RED, SILICATE)
    assert style(dict(row, levels=9)) & 7 in (PANEL, SAND)
    assert style(dict(row, levels=9, tags={'building:material': 'brick'})) & 7 in (RED, SILICATE)
    assert style(dict(row, levels=1, use='detached')) & 7 in (COTTAGE, BLUE)
    assert style(dict(row, levels=2)) & 7 == PERIOD
    assert style(dict(row, levels=1, use='commercial')) & 7 == SHOP
    assert not style(dict(row, tags={'building:material': 'wood'}))
    assert not style(dict(row, use='industrial'))


def test_facade_matches_the_whole_edge_and_only_the_street_gets_a_door():
    import numpy as np
    from art_facades import Facades
    block = building('a', 1000, floors=5)
    row = dict(id='a', tags=block.tags, use='apartments', levels=5, centreDistanceM=None,
               front={'wall': [[1000, 10], [1030, 10]]})
    def wall(x, z, width):
        a, b, u, v = (x, 0, z), (x+width, 1, z), (x, 16, z), (x+width, 16, z)
        return [[a,b,u], [u,b,v]]
    faces = np.array(wall(0,10,7) + wall(7,10,23) + wall(0,22,30) + wall(0,13,30))
    facade = Facades([block], [row])
    codes = facade.walls(faces, (1000,0))
    assert list(codes & 8) == [0,0,8,8,0,0,0,0]
    assert list((codes >> 4) & 63) == [5]*6 + [0,0]
    assert facade.roof(s.box(2,12,10,15), (1000,0))[0] == block.tags
    assert not facade.walls(faces, (0,0)).any()
