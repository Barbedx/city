"""Footings on Okhtyrka's triangulated heightfield, in world metres."""
import math

# A floor can absorb a small rise in its plinth. Beyond that lift the whole
# storey, leaving the bottom of its foundation on the downhill side.
STEP_M = 2.0
PLINTH_M = 0.3


def levels(ring, height):
    """Return the low and high grade along the actual walls, including long edges."""
    low, high = math.inf, -math.inf
    for i, (x, z) in enumerate(ring):
        x0, z0 = ring[i - 1]
        n = max(1, math.ceil(math.hypot(x - x0, z - z0) / STEP_M))
        for j in range(n):
            y = height(x + (x0 - x) * j / n, z + (z0 - z) * j / n)
            if not math.isfinite(y):
                raise ValueError(f'Missing ground near ({x}, {z})')
            low, high = min(low, y), max(high, y)
    return low, high


def floor(low, high, allowance=PLINTH_M):
    return max(low, high - allowance)


def check(ring, height, base, top, ruin=False):
    """Audit the final outline, including wings replacing the original box."""
    low, high = levels(ring, height)
    if not all(map(math.isfinite, (base, top, low, high))) or base > low + 0.1:
        raise ValueError(f'Unsupported building near {ring[0]}: base {base}, ground {low}')
    if top < high + (0 if ruin else 1.0):
        raise ValueError(f'Buried building near {ring[0]}: top {top}, ground {high}')
