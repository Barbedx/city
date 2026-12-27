"""Keep the projected asphalt open in a triangulated survey tile."""
import numpy as np
import shapely as s

LAYERS = ("ground", "wood", "channel", "water", "path", "road", "bridge", "house", "bed")
DECKS = ("road", "bridge")
# Margin for the final 2 cm horizontal vertex quantisation of both sides of the cut.
CLEARANCE_M = 0.04


def deck_area(layers):
    faces = np.concatenate([layers.get(name, np.empty((0, 3, 3))) for name in DECKS])
    if not len(faces):
        return s.Polygon()
    polygons = s.polygons(faces[:, :, :2])
    polygons = polygons[s.area(polygons) > 0]
    try:
        return s.union_all(polygons)
    except s.GEOSException:
        # Resolve nearly coincident edges at micrometre precision, below the
        # encoded resolution and far smaller than the clearance margin.
        return s.union_all(polygons, grid_size=1e-6)


def open_asphalt(layers):
    """XYZ here is stored as X, Z, height. Preserve elevations when retriangulating."""
    faces = {name: data.reshape(-1, 3, 3) for name, data in layers.items()}
    deck = deck_area(faces)
    if deck.is_empty:
        return layers
    opening = deck.buffer(CLEARANCE_M)
    s.prepare(opening)
    for name, tris in faces.items():
        if name in DECKS or name == "bed":
            continue
        polygons = s.polygons(tris[:, :, :2])
        valid = s.area(polygons) > 0
        hit = s.intersects(opening, polygons)
        # Vertical walls have no polygon area in plan. A wall that crosses the road
        # is discarded as a whole rather than leaving its side across the asphalt.
        if np.any(~valid):
            hit[~valid] = s.intersects(opening, s.linestrings(tris[~valid, :, :2]))
        parts = [tris[~hit]]
        for index in np.flatnonzero(hit & valid):
            remain = s.difference(polygons[index], opening)
            cells = s.get_parts(s.constrained_delaunay_triangles(remain))
            points = s.get_coordinates(cells).reshape(-1, 4, 2)[:, :3]
            if not len(points):
                continue
            a, b, c = tris[index]
            gradients = np.linalg.solve(np.stack((b[:2] - a[:2], c[:2] - a[:2])), [b[2] - a[2], c[2] - a[2]])
            heights = a[2] + (points - a[:2]) @ gradients
            parts.append(np.concatenate((points, heights[..., None]), axis=-1))
        layers[name] = np.concatenate(parts).reshape(-1, 3)
    return layers
