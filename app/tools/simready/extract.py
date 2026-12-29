"""Offline USD preparation. python extract.py SOURCE WORK (OpenUSD, numpy, Pillow).

SOURCE contains the package directories of the revision in catalog.json. Only the
four visual payloads, BOM, package manifest and the generator albedo are needed.
"""
import hashlib
import json
from pathlib import Path
import sys

import numpy as np
from PIL import Image
from pxr import Usd, UsdGeom

from packing import packing

CATALOG = json.loads(Path(__file__).with_name('catalog.json').read_text())
ALBEDO = 'Textures/t_appliance_powergenerator_a01_alb.png'


def checked(path, digest):
    with path.open('rb') as stream:
        if hashlib.file_digest(stream, 'sha256').hexdigest() != digest:
            raise ValueError(f'Unexpected content: {path}')
    return path


def verify(source, entry):
    package = source / entry['package']
    manifest = checked(package / 'com.nvidia.simready.packaging.json', entry['sha256'])
    meta = json.loads(manifest.read_bytes())
    if meta['license'] != 'CC-BY-4.0':
        raise ValueError(manifest)
    bom = next(x for x in meta['metadata'] if x['name'].endswith('.bom.json'))
    files = checked(package / '.metadata' / bom['name'], bom['hash']['sha256'])
    hashes = {x['relative_path']: x['hash']['sha256'] for x in json.loads(files.read_bytes())['items']}
    paths = ['payloads/' + f for f in ('base.usda', 'instances.usda', 'materials.usda', 'geometries.usd')]
    if entry['name'] == 'generator':
        paths.append(ALBEDO)
    for path in paths:
        name = 'simready_usd/' + path
        checked(package / name, hashes[name])
    return package / 'simready_usd'


# sRGB paint for the game. Remove decal sheets and transparent fronts, but
# keep the shelves and the painted rims on the doors.
PAINT = {'black': '252b32', 'rubber': '24262a', 'white': 'ebebe3', 'wite': 'e2e3df',
         'cyan': '138da6', 'red': 'c14531', 'yellow': 'e7aa30', 'orange': 'e57722',
         'green': '318657', 'blue': '316999', 'gold': 'cf9c42', 'bronze': 'ab7742',
         'lcd': '4aa2b8', 'cardboard': 'bf9063', 'wood': 'a87f57', 'nylon': 'dbc191',
         'aluminium': 'c4cace', 'steel': '919aa3', 'plastic': '65717c', 'carbon': '22242a'}


def paint(name, material):
    m = material.lower()
    if any(t in m for t in ('decals', 'decal_', 'labels', 'aircompressor', 'trans__glass')):
        return '000000'
    if 'painted_unique' in m:
        return 'ca4e32' if name == 'pallet-jack' else 'd2a331'
    if name == 'ibc' and 'gray' in m:
        return 'e3e4da'
    if name == 'coffee' and 'grey' in m:
        return '343942'
    return next((rgb for word, rgb in PAINT.items() if word in m), 'a4acb0')


def binding(prim):
    return prim.GetRelationship('material:binding').GetTargets()[0].name


def colours(name, prim, counts, root):
    if name == 'generator':
        uv = np.asarray(UsdGeom.PrimvarsAPI(prim).GetPrimvar('st').ComputeFlattened())
        # This package has a single atlas and triangular faces with per-corner UVs.
        u, v = uv.reshape(-1, 3, 2).mean(axis=1).T
        image = np.asarray(Image.open(root / ALBEDO).convert('RGB'))
        h, w = image.shape[:2]
        rgb = image[((1 - v) * h).astype(int) % h, (u * w).astype(int) % w]
        return np.maximum(rgb, 20)
    base = paint(name, binding(prim))
    result = np.full((len(counts), 3), list(bytes.fromhex(base)), dtype=np.uint8)
    for subset in prim.GetChildren():
        if subset.IsA(UsdGeom.Subset):
            colour = paint(name, binding(subset))
            result[np.asarray(UsdGeom.Subset(subset).GetIndicesAttr().Get())] = list(bytes.fromhex(colour))
    return result


def extract(root, name, work):
    stage = Usd.Stage.Open(str(root / 'payloads/base.usda'))
    if UsdGeom.GetStageUpAxis(stage) != 'Z' or UsdGeom.GetStageMetersPerUnit(stage) != 1:
        raise ValueError(root)
    cache = UsdGeom.XformCache()
    positions, faces, paints = [], [], []
    offset = total = 0
    for prim in stage.Traverse(Usd.TraverseInstanceProxies()):
        if not prim.IsA(UsdGeom.Mesh):
            continue
        mesh = UsdGeom.Mesh(prim)
        matrix = np.asarray(cache.GetLocalToWorldTransform(prim))
        points = np.asarray(mesh.GetPointsAttr().Get()) @ matrix[:3, :3] + matrix[3, :3]
        positions.append(points[:, (0, 2, 1)] * [1, 1, -1])
        counts = np.asarray(mesh.GetFaceVertexCountsAttr().Get())
        rgb = colours(name, prim, counts, root)
        ids = np.asarray(mesh.GetFaceVertexIndicesAttr().Get())
        start = np.cumsum(counts) - counts
        total += int((counts - 2).sum())
        for k in range(2, counts.max()):
            mask = (counts > k) & rgb.any(axis=1)
            faces.append(ids[start[mask, None] + [0, k - 1, k]] + offset)
            paints.append(rgb[mask])
        offset += len(points)
    xyz = np.vstack(positions)
    low, high = xyz.min(axis=0), xyz.max(axis=0)
    xyz -= [(low[0] + high[0]) / 2, low[1], (low[2] + high[2]) / 2]
    # One colour per source face corner. Split material seams, but weld USD normal seams.
    triangles, paints = np.vstack(faces), np.vstack(paints)
    if name in ('crate', 'cargo'):
        xyz, triangles, paints = packing(name, xyz, triangles, paints)
    tri = triangles.ravel()
    rgb = paints.repeat(3, axis=0)
    key = (tri.astype(np.int64) << 24) | (rgb.astype(np.int64) @ [65536, 256, 1])
    _, first, indices = np.unique(key, return_index=True, return_inverse=True)
    vertices = np.column_stack([xyz[tri[first]], rgb[first] / 255])
    with (work / (name + '.bin')).open('wb') as f:
        np.array([len(first), total], dtype='<u4').tofile(f)
        vertices.astype('<f4').tofile(f)
        indices.astype('<u4').tofile(f)
    print(name, total, flush=True)


if __name__ == '__main__':
    source, work = map(Path, sys.argv[1:])
    work.mkdir(exist_ok=True, parents=True)
    for entry in CATALOG['models']:
        extract(verify(source, entry), entry['name'], work)
