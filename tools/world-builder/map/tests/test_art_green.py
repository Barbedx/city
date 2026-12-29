"""Offline survey planting on the same 2 cm lattice as the delivered mesh."""
from pathlib import Path
import sys

import numpy as np
import pytest
import shapely as s

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'survey'))
from art_green import Greenery, avenue, gardens
from art_rules import vegetation
from art_surface import TILE
from beautify import pack
from road_clearance import LAYERS


def rectangle(x, z, w, d):
    a, b, c, e = (x, 9, z), (x+w, 9, z), (x+w, 9, z+d), (x, 9, z+d)
    return np.array([[a, b, c], [a, c, e]], dtype=float)


def tile():
    layers = {name: np.empty((0, 3, 3)) for name in LAYERS}
    layers['ground'] = rectangle(0, 0, TILE, TILE)
    return layers


def test_avenue_ignores_way_direction_and_tile_cuts():
    line = s.LineString([(-1020, 50), (-980, 50), (-940, 60)])
    positions = list(avenue(line, 6))
    assert positions == list(avenue(line.reverse(), 6))
    assert positions[:2] == [(-1014, 44.05), (-1014, 55.95)]
    candidates = [('avenue', x, z, 7) for x, z in positions]
    outputs = []
    for order in (candidates, candidates[::-1]):
        plants = Greenery(order, [])
        outputs.append([pack('vegetation', {13: vegetation(tile(), (x, 0), plants)})
                        for x in (-2000, -1000)])
    assert outputs[0] == outputs[1] and all(outputs[0])


@pytest.mark.parametrize('layer', ['road', 'path', 'bridge', 'channel', 'water', 'house'])
@pytest.mark.parametrize('side', [-1, 1])
def test_clearance_after_rounding(layer, side):
    layers = tile()
    layers[layer] = rectangle(40, 45, 20, 10)
    def count(gap):
        plants = Greenery([('avenue', 50, 50 + side * (5 + gap), 8)], [])
        return len(vegetation(layers, (0, 0), plants))
    assert not count(2.19)
    assert count(3.6) == (0 if layer == 'house' else 1)
    assert count(4.1)


def test_access_spacing_observed_priority_and_missing_terrain():
    layers = tile()
    layers['ground'] = rectangle(0, 0, 60, 60)
    candidates = [('avenue', 23, 30, 7), ('actual', 25, 30, 8), ('garden', 15, 30, 4),
                  ('avenue', 34, 30, 6), ('shrub', 37, 30, 1.6), ('garden', 90, 30, 4)]
    access = s.LineString([(15, 0), (15, 40)])
    for order in (candidates, candidates[::-1]):
        plants = Greenery(order, [access])
        result = vegetation(layers, (0, 0), plants)
        assert [(x, y, z) for x, y, z, *_ in result] == [(25, 9, 30), (34, 9, 30), (37, 9, 30)]
    with pytest.raises(ValueError):
        Greenery([('avenue', float('nan'), 1, 3)], [])


def test_garden_uses_the_rear_ray_and_stops_before_the_far_boundary(monkeypatch):
    monkeypatch.setattr('art_green.houses.pick', lambda *args: 0.1)
    front = {'wall': [[0, 5], [10, 5]], 'yardOrigin': [5, 15], 'yardDepthM': 12.99}
    row = {'use': 'detached', 'front': front}
    assert list(gardens(row)) == [(5, 19)]
    front['yardDepthM'] = 13
    assert list(gardens(row)) == [(5, 19), (5, 25)]
    assert not list(gardens(dict(row, use='apartments')))


def test_narrow_verge_only_beside_existing_path_when_outer_row_cannot_fit():
    layers = tile()
    layers['road'] = rectangle(10, 40, 90, 10)
    plants = [('verge', 20, 51.36, 6), ('avenue', 20, 52.96, 7)]
    def result():
        return [z for _, _, z, *_ in vegetation(layers, (0, 0), Greenery(plants, []))]
    assert result() == [52.96]
    layers['path'] = rectangle(10, 53, 90, 1.8)
    assert result() == [51.36]
    layers['path'] = rectangle(10, 52.4, 90, 1.8)
    assert not result()
    layers['path'] = np.empty((0, 3, 3))
    plants.pop()
    assert not result()


def test_apartment_court_reserves_entrance_and_needs_room():
    from art_green import courtyard
    front = {'wall': [[0, 20], [38, 20]], 'yardOrigin': [19, 30], 'yardDepthM': 22, 'setbackM': 20}
    row = {'use': 'apartments', 'front': front}
    trees = list(courtyard(row))
    assert any(z < 20 for x, z in trees) and any(z > 30 for x, z in trees)
    assert all(abs(x - 19) >= 6 for x, z in trees)
    front.update(yardDepthM=6, setbackM=6)
    assert not list(courtyard(row))


def test_mapped_trees_near_a_junction_and_a_bus_stop(tmp_path):
    from art_green import proposals
    from navigation import project
    from osmium.osm import Location
    path = tmp_path / 'street.osm'
    path.write_text('''<osm version="0.6">
      <node id="1" lat="50.310" lon="34.885"/>
      <node id="2" lat="50.310" lon="34.886"/>
      <node id="3" lat="50.310" lon="34.887"/>
      <node id="4" lat="50.311" lon="34.886"/>
      <node id="5" lat="50.310" lon="34.8865"><tag k="highway" v="bus_stop"/></node>
      <node id="6" lat="50.31005" lon="34.886"><tag k="natural" v="tree"/></node>
      <node id="7" lat="50.31005" lon="34.8865"><tag k="natural" v="tree"/></node>
      <node id="8" lat="50.31005" lon="34.8855"><tag k="natural" v="tree"/></node>
      <way id="9"><nd ref="1"/><nd ref="2"/><nd ref="3"/><tag k="highway" v="residential"/></way>
      <way id="10"><nd ref="2"/><nd ref="4"/><tag k="highway" v="residential"/></way>
    </osm>''')
    patches = Greenery(*proposals([], path))
    result = vegetation(tile(), (-1000, 0), patches)
    assert len(result) == 1 and patches.counts == {'actual': 1}
    x, z = project(Location(34.8855, 50.31005))
    assert result[0][:3] == pytest.approx([x + 1000, 9, z], abs=0.011)
