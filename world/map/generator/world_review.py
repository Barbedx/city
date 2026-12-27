"""Two adjacent districts. Only a trusted caller can supply identity and review evidence."""
import argparse
import hashlib
import json
import math
from pathlib import Path
import re

import edits

PILOT = Path(__file__).resolve().parents[1] / 'review/pilot.json'


def canonical(value):
    return json.dumps(value, sort_keys=True, separators=(',', ':'), allow_nan=False)


def index(session):
    if (session.get('format') != edits.FORMAT or type(session.get('version')) is not int
            or session['version'] not in (1, 2)
            or set(session) - {'format', 'version', 'base', *edits.SECTIONS}):
        raise ValueError('unsupported session')
    if session['version'] == 1 and ('roads' in session or 'zones' in session):
        raise ValueError('roads and zones require v2')
    rows = {}
    for section in edits.SECTIONS:
        items = session.get(section, [])
        if not isinstance(items, list):
            raise ValueError('expected array: ' + section)
        for row in items:
            if not isinstance(row, dict) or not isinstance(row.get('id'), str):
                raise ValueError('missing id')
            key = section, row['id']
            if key in rows:
                raise ValueError('duplicate id: ' + key[1])
            rows[key] = row
    return rows


def footprint(row, policy):
    """A conservative envelope includes near misses and generator endpoint snapping."""
    if (not re.fullmatch('r/[1-9][0-9]{0,4}', row['id'])
            or row.get('kind') != 'residential' or set(row) != {'id', 'kind', 'pts'}):
        raise ValueError('pilot supports only plain residential r/<n> roads')
    points = row['pts']
    if not isinstance(points, list) or not 2 <= len(points) <= 400:
        raise ValueError('invalid road length')
    left, top, right, bottom = policy['bounds']
    margin = policy['margin']
    for i, point in enumerate(points):
        if (not isinstance(point, list) or len(point) != 2
                or any(type(n) not in (float, int) for n in point)):
            raise ValueError('invalid coordinate')
        x, z = point
        if not (left + margin <= x <= right - margin and top + margin <= z <= bottom - margin):
            raise ValueError('road or margin outside pilot')
        if i and math.dist(point, points[i-1]) < 1:
            raise ValueError('road segment shorter than 1 m')
    xs = [p[0] for p in points]
    seam = policy['seamX']
    # Keep a crossing in one road. Its seam vertex belongs to both halves.
    if xs[0] == seam or xs[-1] == seam or any(
            (a < seam < b or b < seam < a or a == b == seam) for a, b in zip(xs, xs[1:])):
        raise ValueError('cross the seam with one shared interior vertex')
    return {side for side, hit in [('west', min(xs) - margin <= seam),
                                   ('east', max(xs) + margin >= seam)] if hit}


def propose(before, after, policy):
    base = before.get('base')
    if (not isinstance(base, dict) or set(base) != {'worldHash'}
            or not isinstance(base['worldHash'], str) or not base['worldHash']
            or base != after.get('base')):
        raise ValueError('missing or stale worldHash')
    old, new = index(before), index(after)
    changed, zones = [], set()
    for section, ident in sorted(old.keys() | new.keys()):
        pair = old.get((section, ident)), new.get((section, ident))
        if canonical(pair[0]) == canonical(pair[1]):
            continue
        if section != 'roads':
            raise ValueError('unsupported change: ' + section)
        for road in pair:
            if road:
                zones.update(footprint(road, policy))
        changed.append({'id': ident, 'before': pair[0], 'after': pair[1]})
    if not changed:
        raise ValueError('empty proposal')
    revision = hashlib.sha256(canonical([policy, before, after]).encode()).hexdigest()
    return {'version': 1, 'revision': revision, 'zones': sorted(zones), 'changes': changed}


def authorize(before, after, policy, actor, approvals):
    """Recompute the diff, return only approved operations. No repository writes."""
    proposal = propose(before, after, policy)
    for zone in proposal['zones']:
        rules = policy[zone]
        if actor not in rules['editors']:
            raise PermissionError('no edit grant: ' + zone)
        if not any(person != actor and approvals.get(person) == proposal['revision']
                   for person in rules['reviewers']):
            raise PermissionError('missing approval: ' + zone)
    return proposal


def svg(proposal, policy):
    x, z, right, bottom = policy['bounds']
    width, height = right - x, bottom - z
    pieces = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x} {z-40} {width} {height+65}" '
              'font-family="sans-serif" font-size="10">',
              f'<rect x="{x}" y="{z}" width="{width}" height="{height}" fill="#eef4fa"/>',
              f'<rect x="{policy["seamX"]}" y="{z}" width="{right-policy["seamX"]}" height="{height}" fill="#e4f4eb"/>',
              f'<path d="M{policy["seamX"]} {z}v{height}" stroke="#435469" stroke-dasharray="4 3"/>',
              f'<text x="{x+6}" y="{z-17}" fill="#99412b">До змін · пунктир</text>',
              f'<text x="{x+140}" y="{z-17}" fill="#135896">Після змін · суцільна</text>',
              f'<text x="{x+6}" y="{bottom+16}">Зони погодження · {", ".join(proposal["zones"])}</text>']
    for key, color, dash in [('before', '#99412b', '5 3'), ('after', '#135896', 'none')]:
        for change in proposal['changes']:
            road = change[key]
            if road:
                pts = ' '.join(f'{a},{b}' for a, b in road['pts'])
                pieces.append(f'<polyline points="{pts}" fill="none" stroke="{color}" '
                              f'stroke-width="2" stroke-dasharray="{dash}"><title>{road["id"]}</title></polyline>')
    return '\n'.join(pieces + ['</svg>'])


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('before')
    parser.add_argument('after')
    parser.add_argument('--svg', type=Path)
    args = parser.parse_args()
    rules = json.loads(PILOT.read_text())
    try:
        report = propose(edits.read(args.before), edits.read(args.after), rules)
        if args.svg:
            with args.svg.open('x', encoding='utf-8') as output:
                output.write(svg(report, rules))
        print(json.dumps(report, indent=2))
    except (ValueError, OSError) as error:
        parser.error(str(error))
