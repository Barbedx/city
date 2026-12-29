"""Clip yard proposals against the packed town and drape panels on its terrain."""
from collections import Counter
import math

import numpy as np
import shapely as s
from shapely.affinity import translate

from art_railways import drape
from art_surface import TILE, Surface, plan
from urban_plan import plan_rows
from yard_plan import layout, sources

HEIGHT = (1.35, 1.35, 1.35, 1.4, 1.65, 1.55, 1.45, 1.45, 1.6)
ORDER = ('mapped', 'front', 'side')


def cut(line, index, gap=0):
    hits = index.query(line, predicate='dwithin', distance=gap)
    if not len(hits):
        return line
    obstacles = index.geometries[hits]
    if gap:
        obstacles = s.buffer(obstacles, gap, quad_segs=3)
    return line.difference(s.union_all(obstacles))


def panels(line, style, ground, gate=False):
    """The segment record drives both collision and rendering. Reject unsupported spans."""
    xy = np.round(s.get_coordinates(s.segmentize(line, 5)) * 50) / 50
    heights = [ground.at(*p) for p in xy]
    for a, b, low, high in zip(xy, xy[1:], heights, heights[1:]):
        if low is None or high is None or math.dist(a, b) < 0.25:
            continue
        mid = ground.at(*((a+b)/2))
        if mid is None or abs(mid - (low + high) / 2) > 0.09 or abs(high-low) > 1:
            continue
        yield (a[0], low, a[1], b[0], high, b[1], HEIGHT[style], style + (16 if gate else 0))


class Yards:
    def __init__(self, lines, drives, keep):
        self.lines = lines
        self.index = s.STRtree([line for _, line, _ in lines])
        self.drives = drives
        self.gates = s.STRtree([gate for gate, *_ in drives])
        self.keep = s.STRtree(keep)
        self.counts = Counter()

    @classmethod
    def load(cls, target, path):
        rows = [r for r in plan_rows(target, path) if r['front']]
        return cls(*layout(rows, *sources(path, {r['front']['way'] for r in rows})))

    def geometry(self, layers, origin, trees):
        ox, oz = origin
        box = s.box(ox + 0.04, oz + 0.04, ox + TILE - 0.04, oz + TILE - 0.04)
        ids = sorted(self.index.query(box, predicate='intersects'))
        if not len(ids):
            return {}
        ground = Surface(layers['ground'], layers['wood'])
        roads = s.STRtree(np.concatenate([plan(layers[k]) for k in ('road', 'bridge')]))
        hard = s.STRtree(np.concatenate([plan(layers[k]) for k in ('path', 'water', 'channel', 'house')]))
        stems = s.STRtree([s.Point(x, z).buffer(0.85 if h < 2 else 0.38, quad_segs=3)
                           for x, _, z, h, _ in trees])
        def local(line):
            return translate(line, -ox, -oz)

        def free(line):
            return cut(cut(cut(line, roads, 1.75), hard, 0.42), stems)

        result, gravel = [], []
        previous = s.STRtree([])
        for category in ORDER:
            batch = []
            for i in ids:
                kind, line, style = self.lines[i]
                if kind != category:
                    continue
                remaining = cut(line.intersection(box), self.keep)
                if remaining.is_empty:
                    continue
                shape = free(local(remaining))
                if kind != 'mapped':
                    # Only retained mapped fences take precedence. A survey line on
                    # asphalt must not suppress a safe frontage inside the yard.
                    shape = cut(shape, previous, 3.2 if kind == 'front' else 0.08)
                for piece in s.get_parts(shape):
                    if piece.geom_type != 'LineString' or piece.length < 0.8:
                        continue
                    batch.extend(panels(piece, style, ground))
            result.extend(batch)
            self.counts[category] += len(batch)
            previous = s.STRtree([s.LineString([(a, b), (c, d)]) for a, _, b, c, _, d, *_ in result])

        for i in sorted(self.gates.query(box, predicate='contains')):
            gate, leaves, axis, style = self.drives[i]
            # Require both jambs. A clipped frontage must not leave a freestanding gate.
            if not all(len(previous.query(s.Point(p), predicate='dwithin', distance=0.04))
                       for p in local(gate).coords):
                continue
            if not all(box.contains(leaf) and not len(self.keep.query(leaf, predicate='intersects'))
                       for leaf in leaves):
                continue
            sides = [local(leaf) for leaf in leaves]
            if any(free(leaf).length < leaf.length - 0.001 or
                   len(previous.query(s.LineString([leaf.interpolate(0.2), leaf.coords[-1]]),
                                      predicate='dwithin', distance=0.1)) for leaf in sides):
                continue
            pair = [row for leaf in sides for row in panels(leaf, style, ground, True)]
            if len(pair) != len(leaves):
                continue
            # A short apron ends inside the yard, never at the wall or on asphalt.
            a, b = np.array(local(axis).coords)
            length = min(math.dist(a, b) - 0.7, s.Point(a).distance(local(gate)) + 2.4)
            apron = s.LineString([a, a + (b-a) * length / math.dist(a, b)]).buffer(1.4, cap_style=2)
            if not box.contains(translate(apron, ox, oz)) or len(previous.query(apron, predicate='intersects')):
                continue
            if len(stems.query(apron, predicate='intersects')) or len(hard.query(apron, predicate='intersects')):
                continue
            result.extend(pair)
            if pair:
                self.counts['gates'] += 1
            self.counts['aprons'] += 1
            apron = cut(apron, roads, 0.04)
            faces = ground.faces[ground.tree.query(apron, predicate='intersects')]
            gravel.extend(drape(apron, faces, 0.025))
        return {35: result, 36: gravel}


def check_gates(blob, offset, count, key):
    """Validate paired leaves against every final, rounded fence in their tile."""
    rows = np.frombuffer(blob, dtype='<u2', count=count * 8, offset=offset).reshape(-1, 8)
    xy = rows[:, [0, 2, 3, 5]].reshape(-1, 2, 2) / 50
    leaves = xy[(rows[:, 7] & 16) != 0]
    if not len(leaves):
        return
    if len(leaves) % 2:
        raise ValueError(f'Unpaired gate leaf in {key}')
    centre = leaves.reshape(-1, 2, 2, 2).mean(axis=1)
    index = s.STRtree(s.linestrings(xy))
    # At least 3.5 m along the approach, plus the 8 cm collider on either side.
    hits, _ = index.query(s.linestrings(centre), predicate='dwithin', distance=1.75 + 0.08)
    if len(hits):
        x, z = centre[hits[0], 0]
        raise ValueError(f'Blocked gate in {key} at local {x:.2f}, {z:.2f}')
