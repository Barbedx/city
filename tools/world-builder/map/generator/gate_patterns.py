"""Drawings on the sheet leaves of the yard gates: which one a yard has and how a leaf carries it.

The game draws them (`drawGate` in app/src/render/city/shaders/wall-gates.ts); the map only says
which one, in the texture coordinates of the leaf. They count in metres from the middle of the
leaf, so a narrow wicket shows the same drawing as the gate beside it, not a squeezed one.

After one gate of Okhtyrka, photographed by Dmytro Petishkin in 2009 (Wikimedia Commons, "Охтирка,
Широка, 30", CC BY 4.0): a painted flower and boards laid slantwise, on the gate and, of the same size,
on its wicket. The diamond, the sun and the scroll are made up, and so is which yard has which one.
"""
PATTERNS = ('diamond', 'flower', 'rays', 'scroll', 'flower_rays')
SHEETS = ('gate_green', 'gate_metal')   # profiled sheet; boarded gates stay plain
TILE_M = 1.2                # metres of one unit of u, as on every fence
STRIP_M = 2.0               # metres of the whole height of a strip on a leaf
STEP_U = 4.0                # drawing n sits around u = -n * STEP_U; plain fences start at 0
NARROWEST_M = 0.9           # a narrower leaf has no room for a drawing


def pattern_of(share):
    """Number of the drawing of a yard, from 1; share: 0..1, the hash of the yard."""
    return 1 + min(len(PATTERNS) - 1, int(share * len(PATTERNS)))


def leaf_uv(pattern, length, height):
    """(u at the start, u at the end, share of the strip at the foot, at the top) of a leaf."""
    half_u, half_v = length / 2 / TILE_M, min(0.5, height / 2 / STRIP_M)
    middle = -pattern * STEP_U
    return middle - half_u, middle + half_u, 0.5 - half_v, 0.5 + half_v
