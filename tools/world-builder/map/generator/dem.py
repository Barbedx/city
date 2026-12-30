"""Bare-earth heights of the whole map: one committed crop of FABDEM, sampled bilinearly.

The crop keeps the native pixels (1" of latitude, 1.5" of longitude here), so the city terrain
and the region around it come from the same numbers and meet at the seam.
"""
import json
from functools import lru_cache
from pathlib import Path

import numpy as np
from PIL import Image

NAME = 'dem30'


@lru_cache(maxsize=None)
def _load(folder):
    meta = json.loads((Path(folder) / f'{NAME}.json').read_text(encoding='utf-8'))
    raw = np.asarray(Image.open(Path(folder) / f'{NAME}.png'), dtype=np.float64)
    return meta, raw * meta['scale'] + meta['offset']


def elevation(folder, lon, lat):
    """Height in metres (EGM2008) at a point inside the crop."""
    meta, grid = _load(str(folder))
    x = (lon - meta['lon0']) / meta['dlon']
    y = (meta['lat0'] - lat) / meta['dlat']
    ix, iy = int(x // 1), int(y // 1)
    rows, cols = grid.shape
    if not (0 <= ix < cols - 1 and 0 <= iy < rows - 1):
        raise ValueError(f'point {lon:.5f},{lat:.5f} is outside the elevation crop')
    fx, fy = x - ix, y - iy
    a, b = grid[iy, ix], grid[iy, ix + 1]
    c, d = grid[iy + 1, ix], grid[iy + 1, ix + 1]
    return float((a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy)
