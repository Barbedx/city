"""A pair of opposite homes, in the same local metres as the quantized survey mesh."""
from pathlib import Path
import sys

import numpy as np
import pytest
import shapely as s

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'survey'))
from art_yards import Yards, panels
from art_surface import Surface
from beautify import pack
from road_clearance import LAYERS
from yard_plan import layout


def box(x, z, w, d, y=10):
    a, b, c, e = (x, y, z), (x+w, y, z), (x+w, y, z+d), (x, y, z+d)
    return np.array([[a, b, c], [a, c, e]], dtype=float)


def layers():
    return {**{k: np.empty((0, 3, 3)) for k in LAYERS}, 'ground': box(0, 0, 100, 100),
            'road': box(0, 47, 100, 6)}


def home(x, sign, depth=11):
    z = 50 + sign * (3 + depth)
    return {'id': str((x, sign)), 'centre': [x, z+sign*5], 'use': 'detached', 'areaM2': 80,
            'front': {'wall': [[x-5, z], [x+5, z]], 'curb': [x, 50+sign*3], 'way': 1, 'setbackM': depth}}


def generate(rows, *, mapped=(), reverse=False, trees=(), tile=None, keep=()):
    street = s.LineString([(0, 50), (100, 50)])
    data = layout(rows, {1: street.reverse().normalize() if reverse else street.normalize()}, mapped, list(keep))
    return Yards(*data).geometry(tile or layers(), (0, 0), trees)


def lines(groups):
    return [s.LineString([(a, b), (c, d)]) for a, _, b, c, _, d, *_ in groups[35]]


def test_frontages_share_a_side_and_never_close_off_either_access():
    rows = [home(x, sign) for sign in (-1, 1) for x in (40, 58)]
    result = generate(rows)
    assert pack('yards', result) == pack('yards', generate(rows[::-1], reverse=True))
    assert len([r for r in result[35] if r[-1] >= 16]) == 8
    assert len(result[36]) and len(result[36]) % 3 == 0
    for sign in (-1, 1):
        for x in (40, 58):
            axis = s.LineString([(x, 50), (x, 50 + sign*14)])
            assert min(line.distance(axis) for line in lines(result)) > 1.89
    assert sum(line.distance(s.Point(49, 60)) == 0 for line in lines(result)) == 1


@pytest.mark.parametrize('sign', [1, -1])
def test_mapped_fence_wins_unless_it_would_stand_on_the_road(sign):
    def fence(offset):
        z = 50 + sign * offset
        return s.LineString([(38, z), (62, z)]), 7
    mapped = generate([home(50, sign)], mapped=[fence(6)])
    assert any(line.distance(s.Point(45, 50+sign*6)) == 0 for line in lines(mapped))
    assert not any(line.distance(s.Point(45, 50+sign*6.9)) == 0 for line in lines(mapped))
    fallback = generate([home(50, sign)], mapped=[fence(3)])
    assert any(line.distance(s.Point(45, 50+sign*6.9)) < 0.01 for line in lines(fallback))
    assert all(line.distance(s.LineString([(0, 50), (100, 50)])) > 4.7 for line in lines(fallback))


def test_obstacles_split_panels_and_an_incomplete_gate_is_not_emitted():
    tile = layers()
    tile['path'] = box(43, 54, 1, 20)
    tile['house'] = box(55, 56, 4, 12)
    tree = (48, 10, 57, 6, 0)
    result = generate([home(50, 1)], tile=tile, trees=[tree])
    assert not any(r[-1] >= 16 for r in result[35])
    assert not result[36]
    for line in lines(result):
        assert line.distance(s.Point(48, 57)) > 0.34
        assert line.distance(s.box(43, 54, 44, 74)) > 0.39
        assert line.distance(s.box(55, 56, 59, 68)) > 0.39


def test_tight_plot_no_long_leaves_and_no_unsupported_panel():
    result = generate([home(50, 1, 2.6)])
    assert result[35] and all(r[-1] < 16 for r in result[35])
    broken = Surface(box(0, 0, 1, 1), box(3, 0, 1, 1))
    assert not list(panels(s.LineString([(0, 0), (4, 0)]), 0, broken))


def test_check_packed_gate_detects_a_crossing_fence_and_a_missing_leaf():
    from art_yards import check_gates
    result = generate([home(50, 1)])
    panels = result[35]
    assert [row[-1] >= 16 for row in panels[-2:]] == [True, True]
    check_gates(pack('yards', result), 8, len(panels), '0_0')
    with pytest.raises(ValueError, match='Unpaired'):
        check_gates(pack('yards', result), 8, len(panels)-1, '0_0')
    panels.append((48, 10, 58, 52, 10, 58, 1.5, 0))
    with pytest.raises(ValueError, match='Blocked gate in 0_0'):
        check_gates(pack('yards', result), 8, len(panels), '0_0')
