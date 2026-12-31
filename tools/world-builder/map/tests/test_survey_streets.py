"""Streets of the survey packages: signs, earth lanes and verges follow the rules of Okhtyrka."""
import json
import math
from pathlib import Path
import sys

import numpy as np
import pytest
from shapely.geometry import LineString

osmium = pytest.importorskip('osmium')
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'survey'))

from art_streets import CELLS, EARTH, SIGN, StreetScene, plate_code
from navigation import project
import priority_signs
import road_furniture
from sign_places import clear_view
import street_audit
import street_plan
from street_plan import Plan
from walk_plan import GRAVEL, PAVED, profile


def road(ident, kind, pts, **more):
    base = {'id': ident, 'kind': kind, 'name': str(ident), 'pts': pts, 'drawWidth': 6.0, 'bridge': False, 'oneway': False,
            'class': 'main' if kind == 'tertiary' else 'street', 'private': False, 'built': False, 'soft': False,
            'surface': 'road_minor', 'surfaceTag': None, 'place': ''}
    return {**base, **more}


def rectangle(left, top, right, bottom, y):
    a, b, c, d = (left, y, top), (right, y, top), (right, y, bottom), (left, y, bottom)
    return np.array([[a, b, c], [a, c, d]], dtype=float)


def tile():
    layers = {name: np.empty((0, 3, 3)) for name in
              ('ground', 'wood', 'channel', 'water', 'path', 'road', 'bridge', 'house', 'bed')}
    layers['ground'] = rectangle(0, 0, 1000, 1000, 100)
    layers['road'] = np.concatenate([rectangle(100, 497, 900, 503, 100.2), rectangle(497, 503, 503, 900, 100.2)])
    return layers


def scene(**lane):
    roads = [road(1, 'tertiary', [(100.0, 500.0), (500.0, 500.0), (900.0, 500.0)]),
             road(2, 'residential', [(500.0, 500.0), (500.0, 900.0)], **lane)]
    return StreetScene(Plan(roads, crossings=[(300.0, 500.0)]), [], [], [])


def test_a_side_street_gives_way_on_the_right_and_off_the_asphalt():
    town = scene()
    rows = town.sign_rows(tile(), (0, 0))[SIGN]
    (x, y, z, nx, nz, cell, plate, _), = [row for row in rows if row[5] == CELLS['give_way']]
    # Traffic comes from the south (+Z) and drives north: its right-hand side is the east.
    assert x == pytest.approx(504.1) and z > 503.5 and y == 100
    assert (nx - 1, nz - 1) == pytest.approx((0, 1)) and plate == 0
    assert sum(row[5] == CELLS['main'] for row in rows) == 2
    assert sum(row[5] == CELLS['crossing'] for row in rows) == 2


def test_an_earth_lane_covers_its_asphalt_but_not_the_main_road():
    town = scene(soft=True)
    earth = np.reshape(town.paint(tile(), (0, 0))[EARTH], (-1, 3))
    assert earth[:, 2].min() == pytest.approx(503.05, abs=0.05)
    assert earth[:, 1].max() == pytest.approx(100.22)
    free = town.unpainted((0, 0))
    assert free(400, 500) and not free(300, 500) and not free(500, 700)


def test_verges_where_nothing_is_mapped():
    lane = {'class': 'lane', 'private': True, 'soft': True}
    assert profile({}, 'left', lane) == 0
    assert profile({}, 'left', {'class': 'street', 'private': True, 'soft': False}) == GRAVEL
    assert profile({}, 'left', {'class': 'street', 'private': False, 'soft': False}) == PAVED
    assert profile({'sidewalk': 'both'}, 'left', lane) == PAVED   # a mapped pavement wins


def test_a_slip_road_keeps_the_width_the_package_draws(tmp_path, monkeypatch):
    nodes = ''.join(f'<node id="{n}" version="1" lat="50.31" lon="{34.88 + n / 1000}"/>' for n in (1, 2))
    ways = ''.join(f'<way id="{n}" version="1"><nd ref="1"/><nd ref="2"/><tag k="highway" v="{kind}"/></way>'
                   for n, kind in ((3, 'primary'), (4, 'primary_link')))
    path = tmp_path / 'roads.osm'
    path.write_text(f'<osm version="0.6">{nodes}{ways}</osm>')
    x, z = project(osmium.osm.Location(34.881, 50.31))
    (tmp_path / 'index.json').write_text(json.dumps({'tiles': [f'{int(x // 1000)}_{int(z // 1000)}']}))
    monkeypatch.setattr(street_plan, 'plan_rows', lambda target, source: [])
    monkeypatch.setattr(street_plan, 'read_pbf', lambda source: ([],))
    found = Plan.load('sumy', path, tmp_path).by_id
    assert (found[3]['drawWidth'], found[4]['drawWidth']) == (8, 4)


def give_way(town):
    return [row for row in town.sign_rows(tile(), (0, 0))[SIGN] if row[5] == CELLS['give_way']]


def test_a_sign_stands_farther_aside_where_the_asphalt_is_wider_than_the_road():
    layers = tile()
    layers['road'] = np.concatenate([layers['road'], rectangle(503, 503, 505, 900, 100.2)])
    rows = [row for row in scene().sign_rows(layers, (0, 0))[SIGN] if row[5] == CELLS['give_way']]
    assert len(rows) == 1 and rows[0][0] > 505.4


def test_a_sign_is_never_behind_a_fence():
    roads = [road(1, 'tertiary', [(100.0, 500.0), (500.0, 500.0), (900.0, 500.0)]),
             road(2, 'residential', [(500.0, 500.0), (500.0, 900.0)])]
    fence = LineString([(503.5, 500.0), (503.5, 508.0)])
    (x, _, z, *_), = give_way(StreetScene(Plan(roads), [], [fence], []))
    assert z > 508 and x == pytest.approx(504.1)


def test_a_junction_off_the_map_wants_no_sign():
    town = scene()
    layers = tile()
    layers['road'] = rectangle(100, 100, 120, 120, 100.2)
    assert town.sign_rows(layers, (0, 0)) == {}
    assert town.layout()['undrawn']


def test_nothing_grows_in_front_of_a_face():
    town = scene()
    town.place_all([((0, 0), tile())])
    (x, y, z, *_), = give_way(town)      # its face looks south, against the traffic
    hidden = [(x, y, z + 8, 8.0, 0), (x + 1.0, y, z + 3, 1.6, 0)]
    open_ground = [(x, y, z - 8, 8.0, 0), (x + 6, y, z + 8, 8.0, 0)]
    assert clear_view(hidden + open_ground, (0, 0), town.sight) == open_ground


def test_main_road_never_stands_beside_a_give_way_of_the_same_view():
    pts = [(0.0, 0.0), (100.0, 0.0), (200.0, 0.0)]
    roads = [{'id': 1, 'kind': 'primary', 'name': 'a', 'pts': pts, 'drawWidth': 8.0, 'oneway': False, 'class': 'main'},
             {'id': 2, 'kind': 'residential', 'name': 'b', 'pts': [(100.0, 0.0), (20.0, 14.0)], 'drawWidth': 5.0,
              'oneway': False, 'class': 'street'}]
    wanted = priority_signs.plan(roads)
    posts = {}
    for sign in wanted:
        way = roads[sign['road']]
        posts.setdefault(sign['kind'], []).append(road_furniture.beside(
            way['pts'], sign['idx'], sign['step'], sign['back'], way['drawWidth'] / 2 + 1.1))
    for x, z, nx, nz in posts.get('main', ()):
        for a, b, c, d in posts['give_way']:
            assert math.dist((x, z), (a, b)) >= priority_signs.NEAR_M or nx * c + nz * d <= 0.7


def test_the_audit_judges_a_sign_by_its_own_carriageway():
    roads = [{'id': str(n), 'kind': 'primary', 'name': 'a', 'width': 6.0, 'pts': pts, 'surface': 'road_major',
              'class': 'main', 'oneway': True, 'walk': 'paved'}
             for n, pts in ((1, [(0.0, 0.0), (100.0, 0.0)]), (2, [(100.0, 8.2), (0.0, 8.2)]))]
    layout = {'roads': roads, 'signs': [[50.0, 4.0, -1.0, 0.0, 'crossing']], 'poles': [], 'lamps': [],
              'gateBenches': [], 'plots': [], 'plates': [], 'signals': [], 'dashes': [], 'cars': [], 'trees': [],
              'rivers': []}
    rules = {row['rule'] for row in street_audit.audit(layout)}
    assert 'sign-left' not in rules
    layout['roads'] = roads[1:]
    assert 'sign-left' in {row['rule'] for row in street_audit.audit(layout)}


def test_plate_codes():
    assert [plate_code(p) for p in (None, 'ring', ('turn_ahead', 0), ('turn_both', 3))] == [0, 1, 2, 13]
