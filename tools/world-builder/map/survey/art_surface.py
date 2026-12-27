"""Read-only view of a quantized survey tile and its surrounding open DEM."""

from pathlib import Path

import numpy as np
import rasterio
import shapely as s
from scipy.ndimage import map_coordinates

from navigation import LAT, LON, KM_LAT, KM_LON
from road_clearance import LAYERS

TILE = 1000
GRID = 50
SCALE = np.array([50, 100, 50])


def read_tile(package, key):
    path = package / f"{key}.bin"
    if not path.exists():
        return {}
    from check_road import decode_tile

    # Audit reader returns X,Z,Y. Art geometry uses the original X,Y,Z order.
    return {name: points[:, :, [0, 2, 1]] for name, points in decode_tile(path).items()}


def plan(shapes):
    """Drop vertical faces and other degenerate projections."""
    polys = s.polygons(shapes[:, :, [0, 2]])
    return polys[s.area(polys) > 0]


class Surface:
    def __init__(self, *layers):
        faces = np.concatenate(layers) if layers else np.empty((0, 3, 3))
        polys = s.polygons(faces[:, :, [0, 2]])
        keep = s.area(polys) > 0
        self.faces = faces[keep]
        self.tree = s.STRtree(polys[keep])

    def at(self, x, z):
        candidates = self.tree.query(s.Point(x, z), predicate="intersects")
        if not len(candidates):
            return None
        a, b, c = self.faces[candidates].transpose(1, 0, 2)
        u, v = b - a, c - a
        dx, dz = x - a[:, 0], z - a[:, 2]
        det = u[:, 0] * v[:, 2] - u[:, 2] * v[:, 0]
        wb = (dx * v[:, 2] - dz * v[:, 0]) / det
        wc = (u[:, 0] * dz - u[:, 2] * dx) / det
        return float(np.max(a[:, 1] + wb * u[:, 1] + wc * v[:, 1]))


def dem(data):
    rasters = []
    for path in sorted(Path(data).glob("*.tif")):
        with rasterio.open(path) as src:
            rasters.append((src.bounds, ~src.transform, src.read(1)))

    def sample(x, z):
        lon, lat = x / KM_LON + LON, LAT - z / KM_LAT
        result = np.full_like(lon, np.nan, dtype=float)
        for bounds, inv, values in rasters:
            valid = (lon >= bounds.left) & (lon <= bounds.right) & (lat >= bounds.bottom) & (lat <= bounds.top)
            if valid.any():
                u, v = inv * (lon[valid], lat[valid])
                result[valid] = map_coordinates(values, [v - 0.5, u - 0.5], order=1, mode="nearest")
        return result

    return sample


def backdrop(layers, origin, sample, underlay=None):
    """Fill only the complement of the detailed surfaces, with a low-resolution DEM grid."""
    axis = np.arange(0, TILE, GRID)
    xx, zz = np.meshgrid(axis, axis)
    a = np.stack((xx, zz), -1).reshape(-1, 1, 2)
    cells = s.polygons(np.concatenate((
        a + [[0, 0], [0, GRID], [GRID, 0]],
        a + [[GRID, GRID], [GRID, 0], [0, GRID]],
    )))
    if layers:
        # Enclose the faces touching each coarse cell. The horizon must stay out of
        # the narrow surveyed strip; filling centimetre gaps between its triangles
        # would add thousands of invisible triangles in towns.
        faces = np.concatenate([layers[name] for name in LAYERS[:7]])
        polygons = s.polygons(faces[:, :, [0, 2]])
        valid = s.area(polygons) > 0
        polygons, faces = polygons[valid], faces[valid]
        tree = s.STRtree(polygons)
        owners, hits = tree.query(cells, predicate="intersects")
        if len(owners):
            cuts = np.flatnonzero(owners[1:] != owners[:-1]) + 1
            for group in np.split(np.arange(len(owners)), cuts):
                index = owners[group[0]]
                cell = cells[index]
                if underlay is not None:
                    # Back hairline gaps between encoded surfaces. This triangle
                    # is below every physical face it intersects, including asphalt.
                    level = np.min(faces[hits[group], :, 1]) - 0.45
                    underlay.append([(x, level, z) for x, z in cell.exterior.coords[:3]])
                cover = s.convex_hull(s.multipoints(s.get_coordinates(polygons[hits[group]])))
                cells[index] = s.difference(cell, cover, grid_size=0.02)
    cells = s.get_parts(cells)
    cells = cells[s.area(cells) > 0.02]
    faces = s.get_parts(s.constrained_delaunay_triangles(cells))
    if not len(faces):
        return []
    triangles = s.get_coordinates(faces).reshape(-1, 4, 2)[:, :3].reshape(-1, 2)
    x, z = triangles.T
    y = sample(x + origin[0], z + origin[1]) - 0.25
    vertices = np.column_stack((x, y, z)).reshape(-1, 3, 3)
    return vertices[np.all(np.isfinite(vertices) & (vertices >= 0), axis=(1, 2))]
