"""Opt-in height estimates for survey mesh builders; the pinned build stays reproducible."""
import json
import math
import os
from pathlib import Path

from fetch_inputs import sha256


def area_id(obj):
    kind = 'way' if obj.from_way() else 'relation'
    return f'{kind}/{obj.orig_id()}'


def plan_rows(target, pbf):
    directory = os.environ.get('SURVEY_URBAN_DIR')
    if not directory:
        return
    root = Path(directory) / target
    info = json.loads((root / 'city.json').read_text())
    data = root / 'city.jsonl'
    if (info['schema'] != 1 or info['target'] != target or info['records'] != info['footprints']
            or info['osm'] != sha256(Path(pbf)) or info['sha256'] != sha256(data)):
        raise ValueError(f'Incomplete or stale urban plan for {target}; rerun map:analyze')
    seen = set()
    with data.open(encoding='utf8') as stream:
        for line in stream:
            row = json.loads(line)
            key = row['id']
            if key in seen:
                raise ValueError(f'Duplicate urban footprint {key}')
            seen.add(key)
            yield row
    if len(seen) != info['footprints']:
        raise ValueError(f'Incomplete urban footprint list for {target}')


def planned_heights(target, pbf):
    estimates = {}
    for row in plan_rows(target, pbf):
        if row['heightSource'] in ('neighbours', 'context', 'type', 'small_shop'):
            value = row['heightM']
            key = row['id']
            if not math.isfinite(value) or not 0 < value < 300:
                raise ValueError(f'Invalid urban height {key}')
            estimates[key] = value
    return estimates
