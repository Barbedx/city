"""Drawings on the sheet gates of the yards (gate_patterns.py)."""
import math
import sys
from pathlib import Path

import pytest
from shapely.geometry import LineString

HERE = Path(__file__).resolve().parents[1] / 'generator'
sys.path.insert(0, str(HERE))
import gate_patterns as gp  # noqa: E402
import village_yards as vy  # noqa: E402
from village_houses import Emit, FENCE  # noqa: E402


def test_every_drawing_gets_its_share_of_the_yards():
    numbers = [gp.pattern_of(i / 1000) for i in range(1000)]
    assert {n: numbers.count(n) for n in set(numbers)} == {n: 200 for n in range(1, len(gp.PATTERNS) + 1)}
    assert gp.pattern_of(1.0) == len(gp.PATTERNS)


@pytest.mark.parametrize('length,height', [(1.45, 1.9), (0.95, 1.45), (1.6, 1.65)])
def test_a_drawing_keeps_its_size_on_every_leaf(length, height):
    for pattern in range(1, len(gp.PATTERNS) + 1):
        u0, u1, foot, top = gp.leaf_uv(pattern, length, height)
        assert (u1 - u0) * gp.TILE_M == pytest.approx(length)
        assert (top - foot) * gp.STRIP_M == pytest.approx(height)
        # In the middle of the leaf, and read back as the same number at both of its ends.
        assert (u0 + u1) / 2 == pytest.approx(-pattern * gp.STEP_U)
        assert foot + top == pytest.approx(1.0) and foot >= 0
        assert {math.floor(0.5 - u / gp.STEP_U) for u in (u0, u1)} == {pattern}


def uvs(length, pattern):
    emit = Emit()
    vy.fence_parts(emit, LineString([(0, 0), (length, 0)]), 4, lambda x, z: 0.0, 1.55, pattern)
    return [uv for *_, tri in emit.parts[FENCE] for uv in tri]


def test_a_leaf_stays_in_the_strip_of_its_sheet():
    assert {math.floor(v * 9) for _, v in uvs(1.6, 2)} == {4}
    assert max(u for u, _ in uvs(1.6, 2)) < 0


def test_plain_fences_and_narrow_leaves_have_no_drawing():
    for length, pattern in ((1.6, 0), (0.8, 3)):
        assert min(u for u, _ in uvs(length, pattern)) == 0.0
