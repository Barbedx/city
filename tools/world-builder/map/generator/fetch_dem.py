"""Cut the map's elevation crop out of FABDEM V1-2 (bare earth, CC BY-NC-SA 4.0).

    uv run --with remotezip --with tifffile --with imagecodecs --with numpy --with pillow \
        python tools/world-builder/map/generator/fetch_dem.py world/map/inputs/dem30

Only the two 1-degree tiles the map needs are read out of the 10-degree archive.
"""
import argparse
import json
import tempfile
from pathlib import Path

import numpy as np
import tifffile
from PIL import Image
from remotezip import RemoteZip

URL = ('https://data.bris.ac.uk/datasets/s5hqmjcdj8yo2ibzi9b4ew3sn/'
       'N50E030-N60E040_FABDEM_V1-2.zip')
TILES = ('N50E034_FABDEM_V1-2.tif', 'N50E035_FABDEM_V1-2.tif')
# The region square (±15.64 km around the city) and a margin of a few pixels.
WEST, EAST, SOUTH, NORTH = 34.66, 35.12, 50.165, 50.46
SCALE = 0.01


def read(path):
    with tifffile.TiffFile(path) as tif:
        page = tif.pages[0]
        dlon, dlat, _ = page.tags['ModelPixelScaleTag'].value
        _, _, _, lon, lat, _ = page.tags['ModelTiepointTag'].value
        point = tif.geotiff_metadata.get('GTRasterTypeGeoKey', 1) == 2
        data = page.asarray()
    # Coordinates of the first sample: the tie point itself, or half a pixel in from a corner.
    shift = 0.0 if point else 0.5
    return data, lon + shift * dlon, lat - shift * dlat, dlon, dlat


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('out', type=Path)
    parser.add_argument('--tiles', type=Path, help='folder that already holds the tiles')
    args = parser.parse_args()
    with tempfile.TemporaryDirectory() as temp:
        folder = args.tiles or Path(temp)
        missing = [name for name in TILES if not (folder / name).exists()]
        if missing:
            with RemoteZip(URL) as archive:
                for name in missing:
                    archive.extract(name, folder)
        west, east = (read(folder / name) for name in TILES)
    data_w, lon0, lat0, dlon, dlat = west
    data_e, lon1, lat1, dlon1, dlat1 = east
    assert (dlon, dlat, lat0) == (dlon1, dlat1, lat1), 'tiles are on different grids'
    assert abs(lon0 + data_w.shape[1] * dlon - lon1) < dlon / 100, 'tiles do not touch'
    data = np.concatenate([data_w, data_e], axis=1)
    i0, i1 = int((WEST - lon0) // dlon), int((EAST - lon0) // dlon) + 2
    j0, j1 = int((lat0 - NORTH) // dlat), int((lat0 - SOUTH) // dlat) + 2
    crop = data[j0:j1, i0:i1].astype(np.float64)
    assert np.isfinite(crop).all() and crop.min() > 0, 'holes in the elevation data'
    offset = float(np.floor(crop.min()))
    packed = np.round((crop - offset) / SCALE)
    assert packed.max() < 65536
    args.out.mkdir(parents=True, exist_ok=True)
    Image.fromarray(packed.astype(np.uint16)).save(args.out / 'dem30.png', optimize=True)
    meta = {
        'source': 'FABDEM V1-2 (Fathom, University of Bristol), CC BY-NC-SA 4.0',
        'url': 'https://doi.org/10.5523/bris.s5hqmjcdj8yo2ibzi9b4ew3sn',
        'lon0': lon0 + i0 * dlon, 'lat0': lat0 - j0 * dlat, 'dlon': dlon, 'dlat': dlat,
        'scale': SCALE, 'offset': offset,
    }
    (args.out / 'dem30.json').write_text(json.dumps(meta, indent=2) + '\n', encoding='utf-8')
    print(crop.shape, crop.min(), crop.max(), meta)


if __name__ == '__main__':
    main()
