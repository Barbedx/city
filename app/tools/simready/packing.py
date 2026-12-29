"""Keep the USD frames and pallets, but rebuild fragile lattice and box components."""
import numpy as np


def components(triangles, count):
    # Flood each disconnected component with its lowest vertex number.
    labels = np.arange(count)
    while True:
        before = labels.copy()
        np.minimum.at(labels, triangles, labels[triangles].min(axis=1)[:, None])
        labels = labels[labels]
        if np.array_equal(labels, before):
            break
    ids = labels[triangles[:, 0]]
    for index in np.unique(ids):
        yield np.flatnonzero(ids == index)


def packing(name, points, triangles, colours):
    vertices, faces, paint = [points], [], []
    offset = len(points)

    def box(low, high, tint):
        nonlocal offset
        corners = np.where((np.arange(8)[:, None] & [1, 2, 4]) != 0, high, low)
        sides = np.array([[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4],
                          [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]])
        vertices.append(corners)
        faces.append(offset + sides[:, [0, 1, 2, 0, 2, 3]].reshape(-1, 3))
        paint.append(np.tile(tint, (12, 1)))
        offset += 8

    for group in components(triangles, len(points)):
        part = points[triangles[group].ravel()]
        low, high = part.min(0), part.max(0)
        span = high - low
        tint = colours[group[0]]
        if name == 'cargo' and low[1] > .10:
            # One cuboid per carton; discard the tape, labels and flaps.
            if min(span) > .06:
                box(low + .002, high - .002, tint)
        elif name == 'crate' and min(span) < .01:
            # Floor and slats in place of the original fine plastic mesh.
            if span[1] < .01:
                box(low, high, tint)
            else:
                for y in np.arange(low[1], high[1] - .01, .033):
                    box([low[0], y, low[2]], [high[0], y + .012, high[2]], tint)
        else:
            faces.append(triangles[group])
            paint.append(colours[group])
    return np.vstack(vertices), np.vstack(faces), np.vstack(paint)
