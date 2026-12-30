"""Mesh the region's height grid coarsely where it is flat, without leaving the grid.

The client reads the region heights as a regular grid, so the drawn surface has to be that grid.
Squares of up to 8 cells are split like a quadtree until their two triangles fit the heights; every
grid vertex inside a square is then moved onto those triangles. Edges run along the grid and along
the (0,0)-(1,1) diagonal, the same one the fine cells use, so both surfaces are identical.
"""
BLOCK = 8


def _plane(heights, x, z, size, fx, fz):
    h00, h10 = heights[z][x], heights[z][x + size]
    h01, h11 = heights[z + size][x], heights[z + size][x + size]
    if fz <= fx:
        return h00 + fx * (h10 - h00) + fz * (h11 - h10)
    return h00 + fz * (h01 - h00) + fx * (h11 - h01)


class Terrain:
    def __init__(self, leaves):
        self.leaves = leaves  # (x, z, size) in grid cells
        self.corners = {(x + dx, z + dz) for x, z, size in leaves for dx in (0, size) for dz in (0, size)}

    def _split_edges(self, x, z, size):
        """Both triangles of a leaf as (apex side chain, second side chain)."""
        inner = range(1, size)
        top = [(x + i, z) for i in inner if (x + i, z) in self.corners]
        right = [(x + size, z + i) for i in inner if (x + size, z + i) in self.corners]
        bottom = [(x + size - i, z + size) for i in inner if (x + size - i, z + size) in self.corners]
        left = [(x, z + size - i) for i in inner if (x, z + size - i) in self.corners]
        a, b, c, d = (x, z), (x + size, z), (x + size, z + size), (x, z + size)
        yield [a, *top, b], [b, *right, c]
        yield [c, *bottom, d], [d, *left, a]

    def _leaf_triangles(self, x, z, size):
        for first, second in self._split_edges(x, z, size):
            apex = second[-1]
            for p, q in zip(first[:-2], first[1:-1]):
                yield p, q, apex
            pivot = first[-2]
            for p, q in zip(second, second[1:]):
                yield pivot, p, q

    def triangles(self, x0, z0, span):
        """Grid-vertex triangles of the square tile at (x0, z0)."""
        for x, z, size in self.leaves:
            if x0 <= x < x0 + span and z0 <= z < z0 + span:
                yield from self._leaf_triangles(x, z, size)

    def triangle_count(self):
        return sum(sum(1 for _ in self._leaf_triangles(*leaf)) for leaf in self.leaves)


def simplify(heights, cell, half, inner, tolerance):
    """Pick the leaves outside the inner square and snap `heights` onto their triangles.

    `inner` is the (first, last) grid line of the city square: leaves along it stay one cell
    wide, to share every vertex of the city's border. `tolerance(x, z)` is in metres.
    """
    cells = len(heights) - 1
    first, last = inner
    leaves = []

    def fits(x, z, size):
        if size == 1:
            return True
        beside_x = (x + size == first or x == last) and z < last and z + size > first
        beside_z = (z + size == first or z == last) and x < last and x + size > first
        if beside_x or beside_z:
            return False
        limit = tolerance(-half + (x + size / 2) * cell, -half + (z + size / 2) * cell)
        return all(abs(heights[z + j][x + i] - _plane(heights, x, z, size, i / size, j / size)) <= limit
                   for j in range(size + 1) for i in range(size + 1))

    def split(x, z, size):
        if fits(x, z, size):
            leaves.append((x, z, size))
            return
        step = size // 2
        for dz in (0, step):
            for dx in (0, step):
                split(x + dx, z + dz, step)

    for z in range(0, cells, BLOCK):
        for x in range(0, cells, BLOCK):
            if not (first <= x < last and first <= z < last):
                split(x, z, BLOCK)
    # Coarse first: a finer neighbour then takes its hanging vertices from the coarse edge.
    for x, z, size in sorted(leaves, key=lambda leaf: -leaf[2]):
        values = {(i, j): _plane(heights, x, z, size, i / size, j / size)
                  for j in range(size + 1) for i in range(size + 1)
                  if not (i in (0, size) and j in (0, size))}
        for (i, j), value in values.items():
            heights[z + j][x + i] = round(value, 3)
    return Terrain(leaves)
