"""Streets: which side a sign stands on, what keeps a gate free, how houses are numbered, what a lane is."""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'generator'))

from shapely.geometry import LineString

import fence_runs
import gate_ways
import priority_signs
import road_furniture
import street_class
import street_numbers

EAST = [(0.0, 0.0), (50.0, 0.0), (100.0, 0.0)]   # z grows to the south: the right-hand side of a drive east


def test_sign_before_a_junction_is_on_the_right_and_looks_at_the_driver():
    # The junction is the last vertex, the traffic comes from the west.
    x, z, nx, nz = road_furniture.beside(EAST, 2, -1, 10.0, 4.6)
    assert (round(x, 6), round(z, 6)) == (90.0, 4.6)
    assert (nx, nz) == (-1.0, 0.0)


def test_sign_ahead_of_a_school_follows_the_bend_and_needs_road():
    bend = [(0.0, 0.0), (0.0, 60.0), (40.0, 60.0)]
    x, z, nx, nz = road_furniture.before(bend, (20.0, 60.0), (1.0, 0.0), 38.0, 4.0)
    assert (round(x, 6), round(z, 6)) == (-4.0, 42.0)   # driving south, the right-hand side is the west
    assert (round(nx, 6), round(nz, 6)) == (0.0, -1.0)
    assert road_furniture.before(bend, (20.0, 60.0), (1.0, 0.0), 100.0, 4.0) is None


def test_things_step_out_of_a_gate():
    front = {'gate_a': (10.0, 5.0), 'gate_b': (14.0, 5.0), 'gate_mid': (12.0, 5.0), 'out': (0.0, -1.0)}
    ways = gate_ways.GateWays([front], lambda x, z: 5.0)
    assert ways.taken(12.0, 3.0) and not ways.taken(16.0, 3.0)
    assert ways.taken(16.0, 3.0, radius=2.1)
    x, z = ways.step_aside(12.0, 3.0, 1.0, 0.0, lambda px, pz: px > 12)
    assert z == 3.0 and 14.45 < x <= 18.0
    assert ways.step_aside(12.0, 3.0, 1.0, 0.0, lambda px, pz: False) is None
    assert ways.mask([(12.0, 3.0), (30.0, 3.0)]) == [True, False]


def test_numbers_go_on_over_the_pieces_of_a_street():
    # Two OSM ways of one street, the second one drawn backwards.
    lines = [[(0.0, 0.0), (100.0, 0.0)], [(200.0, 0.0), (100.0, 0.0)]]
    houses = [(x, z) for x in (150.0, 30.0, 90.0) for z in (-12.0, 12.0)]
    numbers = dict(zip(houses, street_numbers.numbers(lines, houses)))
    assert sorted(numbers.values()) == [1, 2, 3, 4, 5, 6]
    for side in (-12.0, 12.0):
        row = [numbers[(x, side)] for x in (30.0, 90.0, 150.0)]
        assert row in (sorted(row), sorted(row, reverse=True))
        assert len({n % 2 for n in row}) == 1


def road(name, length, kind='residential', z=0.0, ident=1):
    return {'id': ident, 'kind': kind, 'name': name, 'pts': [(0.0, z), (float(length), z)]}


def test_lane_or_street():
    def kind(*roads, houses=()):
        return street_class.classify(list(roads), list(houses))[1]['class']
    assert kind(road('Садова вулиця', 800)) == 'street'
    assert kind(road('Тихий провулок', 300)) == 'lane'
    assert kind(road('Довгий провулок', 900)) == 'street'
    assert kind(road('', 90)) == 'lane'
    assert kind(road('Сумська вулиця', 90, 'primary')) == 'main'


def test_a_street_between_close_houses_is_a_lane():
    from shapely.geometry import box
    houses = [box(x, z, x + 10, z + 8) for x in range(5, 200, 20) for z in (-12.5, 4.5)]
    found = street_class.classify([road('Вузька вулиця', 200)], houses)[1]
    assert found['class'] == 'lane' and found['why'] == 'narrow'
    assert math.isclose(found['corridor'], 9.0)


def junction(**kinds):
    """Roads that meet at (0, 0): name -> (kind, far end)."""
    return [{'kind': kind, 'name': name, 'drawWidth': 8.0, 'pts': [(0.0, 0.0), end]}
            for name, (kind, end) in kinds.items()]


def test_the_signs_of_a_junction_follow_the_ranks_of_the_traffic():
    roads = junction(west=('tertiary', (-60.0, 0.0)), east=('tertiary', (60.0, 0.0)), south=('residential', (0.0, 60.0)))
    signs = {roads[row['road']]['name']: row for row in priority_signs.plan(roads)}
    assert {name: row['kind'] for name, row in signs.items()} == {'west': 'main', 'east': 'main', 'south': 'give_way'}
    assert all(row['plate'] is None and row['back'] == 7.0 for row in signs.values())
    assert priority_signs.plan(roads, lights=[(5.0, 5.0)]) == []
    equal = [dict(road, kind='residential') for road in roads]
    assert priority_signs.plan(equal) == []   # the right-hand rule needs no signs
    assert {row['kind'] for row in priority_signs.plan([dict(road, kind='tertiary') for road in roads])} == {'main_end'}


def test_a_plate_shows_where_the_main_road_turns():
    # The main road comes from the south and turns west; a street goes on to the north and one to the east.
    roads = junction(south=('tertiary', (0.0, 60.0)), west=('tertiary', (-60.0, 0.0)),
                     north=('residential', (0.0, -60.0)), east=('residential', (60.0, 0.0)))
    plates = {roads[row['road']]['name']: row['plate'] for row in priority_signs.plan(roads)}
    # Quarter turns clockwise of a picture with the main road from below to the left.
    assert plates == {'south': ('turn_both', 0), 'west': ('turn_both', 3),
                      'north': ('turn_both', 2), 'east': ('turn_both', 1)}


def test_nobody_enters_a_one_way_street_from_its_end():
    roads = junction(west=('residential', (-60.0, 0.0)), east=('residential', (60.0, 0.0)))
    roads.append({'kind': 'residential', 'name': 'exit', 'drawWidth': 6.0, 'oneway': True,
                  'pts': [(0.0, 60.0), (0.0, 0.0)]})
    (sign,) = priority_signs.plan(roads)
    assert (sign['kind'], sign['road'], sign['idx'], sign['step']) == ('no_entry', 2, 1, -1)


def test_a_roundabout_has_no_entry_posts_on_its_ring():
    ring = {'kind': 'tertiary', 'name': 'ring', 'drawWidth': 7.0, 'oneway': True,
            'pts': [(10.0, 0.0), (0.0, -10.0), (-10.0, 0.0), (0.0, 10.0), (10.0, 0.0)]}
    streets = [{'kind': 'residential', 'name': str(n), 'drawWidth': 6.0, 'pts': [end, (end[0] * 6, end[1] * 6)]}
               for n, end in enumerate(ring['pts'][:4])]
    assert {row['kind'] for row in priority_signs.plan([ring, *streets])} == {'give_way'}


def test_a_gate_leaves_the_place_of_a_road_sign():
    pieces = fence_runs.without([((0.0, 0.0), (10.0, 0.0))], [(4.0, -3.0), (30.0, 0.0)], 0.5)
    assert pieces == [((0.0, 0.0), (3.5, 0.0)), ((4.5, 0.0), (10.0, 0.0))]
    assert fence_runs.place_opening(pieces, (0.0, 0.0), 4.0, 2.0) == 4.5


def test_a_priority_sign_stands_on_a_paved_square_but_never_on_a_carriageway():
    road = LineString([(0, 0), (0, 40)]).buffer(3, cap_style=2)
    crossing = LineString([(-20, 40), (20, 40)]).buffer(3, cap_style=2)
    clear = road_furniture.clear_of_carriageways([road, crossing])
    # A square lies all along the road and takes no part: only the carriageways do.
    assert clear(4.1, 20)
    assert not clear(0, 20) and not clear(3.1, 20)   # the carriageway and its margin
    assert not clear(4.1, 40)                        # beside one road, on the one that crosses
