"""Synthetic road in tile metres with an actual 16 cm deck and shallow grade."""
from pathlib import Path
import sys

import numpy as np
import pytest
import shapely as s

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'survey'))
from art_walks import Walks
from beautify import pack
from road_clearance import LAYERS
from walk_plan import GRAVEL, LAWN, PAVED, Streets, profile


def rect(x, z, w, d, lift=0):
    def p(u, v):
        return u, 100 + u/100 + lift, v
    a, b, c, f = p(x, z), p(x+w, z), p(x+w, z+d), p(x, z+d)
    return np.array([[a, b, c], [a, c, f]], dtype=float)


def generate(tags=None, crossings=(), trees=(), yards=b'', reverse=False, **extra):
    layers = {**{k: np.empty((0, 3, 3)) for k in LAYERS}, 'ground': rect(0, 0, 100, 100),
              'road': rect(10, 47, 80, 6, 0.16), **extra}
    axis = s.LineString([(10, 50), (90, 50)])
    a, b = (profile(tags or {}, side) for side in ('left', 'right'))
    if reverse:
        axis = axis.reverse()
        layers['road'] = layers['road'][::-1]
    streets = Streets([(axis, 3, a, b)], [(50, 47)], crossings)
    return Walks(streets).geometry(layers, (0, 0), np.array(trees), yards)


def at(result, x, side):
    return next(r for r in result[37] if (r[2]-50)*side > 0 and min(r[0], r[8]) <= x <= max(r[0], r[8]))


def test_profile_sides_reverse_and_height():
    result = generate({'sidewalk': 'left'})
    assert pack('walks', result) == pack('walks', generate({'sidewalk': 'right'}, reverse=True))
    assert at(result, 55, -1)[7] == PAVED
    assert at(result, 55, 1)[7] == GRAVEL
    for r in result[37]:
        assert r[1] == pytest.approx(100.16 + r[0]/100)
        assert r[4] == pytest.approx(100 + r[3]/100)
    assert profile({'surface': 'ground'}, 'left') == GRAVEL
    assert profile({'sidewalk:right': 'separate'}, 'right') == LAWN


@pytest.mark.parametrize('side', [-1, 1])
def test_no_second_sidewalk_or_walk_through_a_fence_or_tree(side):
    path = rect(12, 50 + side*6-0.7, 76, 1.4, 0.12)
    result = generate(path=path)
    assert at(result, 52, side)[7] == LAWN
    assert at(result, 52, -side)[7] == PAVED
    tree = generate(trees=[(51, 100, 50+4.5*side, 6, 0)])
    assert at(tree, 51, side)[7] == LAWN
    z = 50+4.9*side
    fence = pack('yards', {35: [(40, 101, z, 60, 101, z, 1.6, 2)]})
    row = at(generate(yards=fence), 51, side)
    assert row[7] == PAVED and abs(row[5]-z) > 0.12


@pytest.mark.parametrize('side', [-1, 1])
def test_flush_access_with_ramps_at_crossings_driveways_and_paths(side):
    z = 53.04 if side > 0 else 42.96
    yard = pack('yards', {36: rect(59, z, 3, 4, 0.025)})
    result = generate(crossings=[s.Point(22, 50)], yards=yard, path=rect(40, z, 1.4, 4, 0.12))
    for x in [22.1, 40.4, 60.1]:
        r = at(result, x, side)
        assert r[6] == r[14] == 0
    assert at(result, 60.1, -side)[6] == 10
    assert any(r[6] != r[14] for r in result[37])


def test_no_spans_on_bridge_or_unavailable_ground():
    assert not generate(road=np.empty((0, 3, 3)), bridge=rect(10, 47, 80, 6, 2))
    assert not len(generate(ground=rect(0, 0, 100, 100, -1))[37])


def test_steep_bank_keeps_a_kerb_not_a_sloping_pavement():
    ground = rect(0, 0, 100, 100)
    ground[:, :, 1] -= (ground[:, :, 2] - 53) * 0.19
    result = generate(ground=ground)
    assert at(result, 50, 1)[7] == LAWN


def test_final_gate_check_catches_a_stale_walk_layer():
    from art_walks import check_profiles
    yard = pack('yards', {36: rect(43, 53.04, 3, 4, 0.025)})
    check_profiles(pack('walks', generate(yards=yard)), yard, 'sample')
    with pytest.raises(ValueError, match='Raised kerb across driveway in sample'):
        check_profiles(pack('walks', generate()), yard, 'sample')


def test_walk_survives_a_moderate_bank_and_stops_before_a_side_road():
    ground = rect(0, 0, 100, 100)
    ground[:, :, 1] -= (ground[:, :, 2] - 53) * 0.10
    branch = rect(47, 53, 6, 20, 0.16)
    road = np.concatenate([rect(10, 47, 80, 6, 0.16), branch])
    result = generate(ground=ground, road=road)
    assert at(result, 35, 1)[7] == PAVED
    for row in result[37]:
        ends = row.reshape(2, 8)
        corners = np.vstack([ends[:, [0, 2]], ends[::-1, [3, 5]]])
        assert s.Polygon(corners).intersection(s.box(47, 53, 53, 73)).area == 0


def test_packed_walk_needs_room_for_the_kerb_and_outer_lip():
    from art_walks import check_profiles
    row = at(generate(), 35, 1).copy()
    row[5] = row[2] + 1.2
    with pytest.raises(ValueError, match='Bad street profile in sample'):
        check_profiles(pack('walks', {37: [row]}), b'', 'sample')
