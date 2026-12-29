"""Exercise roadside placement and the lamp coordinates exported to the client."""
from pathlib import Path
import math
import sys

import pytest
from shapely import STRtree
from shapely.geometry import Point, box

GEN = Path(__file__).resolve().parents[1] / 'generator'
sys.path.insert(0, str(GEN))


def place(roads, direction=1, buildings=None, water=None):
    poles = []
    furniture = (GEN / 'stages/21_street_furniture.py').read_text()
    stage = (GEN / 'stages/23_lights_signs.py').read_text().split('# Priority signs')[0]
    node = dict(type='node', tags={'highway': 'traffic_signals'}, lon=0, lat=0)
    env = dict(osm={'elements': [node]}, xy=lambda x, z: (x, z), stats={'lights': 0},
               signal_directions=lambda x, z: [(0, direction, 0, 18)],
               add_box=lambda kind, x, y, z, *args: poles.append((x, y, z)),
               add_vertical_quad=lambda *args: None, math=math,
               terrain_at=lambda x, z, *args: 15 + x / 10, heights=[], cell_x=1, cell_z=1,
               road_pieces=[('road_major', 0, r, None) for r in roads],
               building_guard=buildings, water_union=Point() if water is None else water,
               STRtree=STRtree)
    exec(furniture[furniture.index('signal_heads ='):furniture.index('SIGNAL_KINDS =')], env)
    exec(stage, env)
    heads = env['signal_heads']
    assert [(h['x'], h['ground'], h['z']) for h in heads] == poles
    return sorted((h['x'], h['z'], h['nx'], h['nz']) for h in heads)


def test_cross_street_blocks_both_poles_not_just_the_approach():
    street = box(-60, -9, 60, 9)
    cross = box(-7.5, -60, 7.5, 60)
    lights = place([street, cross])
    assert len(lights) == 2
    assert lights == place([cross, street], -1)
    for x, z, nx, nz in lights:
        assert min(r.distance(Point(x, z)) for r in [street, cross]) >= 0.65
        assert x * nx > 0 and z * nx < 0 and nz == 0
    assert place([street]) == [(-3, 10.15, -1, 0), (3, -10.15, 1, 0)]


def test_wider_road_and_occupied_corners():
    street = box(-60, -11, 60, 11)
    lights = place([street], buildings=box(-6, 11, 0, 20), water=box(0, -20, 5, -11))
    assert len(lights) == 2
    assert lights[0][0] < -6 and lights[1][0] > 5
    assert all(abs(z) >= 11.65 for _, z, _, _ in lights)


def test_no_room_does_not_silently_put_a_pole_in_traffic():
    with pytest.raises(ValueError, match='No clear roadside'):
        place([box(-100, -100, 100, 100)])
