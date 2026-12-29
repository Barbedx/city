"""Plant limits follow the bank, not a drowned river inside a reservoir."""
import sys
from pathlib import Path

from shapely.geometry import box
from shapely.ops import unary_union

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'generator'))
import shoreline  # noqa: E402


def test_reservoir_and_channel_share_a_bank():
    water = unary_union([box(-2, -40, 2, 40), box(-20, -20, 20, 20)])
    rows = [[x, 0, 0] for x in (21, 20, 19, 18.99, 2, 1, 0)]
    assert shoreline.submerged_trees(rows, water) == [False, False, False, True, True, True, True]
    for x, _, z in rows:
        assert shoreline.too_far(water, x, z, shoreline.TREE_REACH_M) == (x < 19)
    assert not shoreline.too_far(water, 15, 0)
    assert shoreline.too_far(water, 14.99, 0)
    assert shoreline.too_far(water, 2, 0)
    assert not shoreline.too_far(water, 0, 30)


def test_island_has_a_bank_of_its_own():
    water = box(-40, -40, 40, 40).difference(box(-3, -3, 3, 3))
    assert shoreline.submerged_trees([[0, 0, 0], [4, 0, 0], [5, 0, 0]], water) == [False, False, True]
    assert not shoreline.too_far(water, 8, 0)
    assert shoreline.too_far(water, 8.1, 0)
