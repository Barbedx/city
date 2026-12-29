"""Read-only pre-mesh analysis. Outputs stay in the build workspace, never in game tiles."""
import argparse
from collections import Counter
import json
import math
from pathlib import Path
from tempfile import TemporaryDirectory

from fetch_inputs import sha256
from urban_form import Neighbourhood, TYPE_HEIGHT, LOCAL_M
from urban_inputs import read_pbf
from urban_space import StreetSpace, point
from urban_preview import preview


def scores(errors):
    if not errors:
        return None
    return {'count': len(errors), 'meanAbsoluteFloors': round(sum(errors) / len(errors), 3),
            'withinOneFloor': sum(e <= 1 for e in errors)}


def evaluate(model, target):
    # Exclude the tested square from the donor pool, and never read the target's
    # height or storey count when choosing a family, a district or a prior.
    baseline, predicted = [], []
    sources = Counter()
    for i in model.donors:
        group, _ = model.family(i, model.district(model.xy[i]))
        height, source, _ = model.estimate(i, group, model.block(i))
        previous = TYPE_HEIGHT.get(model.items[i].tags.get('building'), 4) if target == 'sumy' else 4
        for values, h in [(baseline, previous), (predicted, height)]:
            values.append(abs(model.levels[i] - max(1, round((h - 1) / 3))))
        sources[source] += 1
    return {'previous': scores(baseline), 'estimated': scores(predicted), 'sources': sources}


def record(model, space, i):
    b = model.items[i]
    district = model.district(model.xy[i])
    group, reason = model.family(i, district)
    height, source, peers = model.estimate(i, group)
    return {'id': b.key, 'centre': point(model.xy[i]), 'areaM2': round(float(model.area[i]), 2),
            'tags': b.tags, 'centreDistanceM': model.centre_distance(model.xy[i]),
            'district': district, 'use': group, 'useSource': reason,
            'heightM': height, 'heightSource': source, 'peers': peers,
            'levels': model.levels[i] or max(1, round((height - 1) / 3)),
            'front': space.analyse(i)}


def analyse(target, spec, world, out, sites, pilot):
    path = world / spec['repo']
    if sha256(path) != spec['sha256']:
        raise ValueError(f'Unexpected OSM input: {path}')
    buildings, streets, barriers, centres, invalid = read_pbf(path)
    model = Neighbourhood(buildings, centres)
    space = StreetSpace(model.items, streets, barriers)
    summary = {'schema': 1, 'target': target, 'osm': spec['sha256'], 'skippedAreas': invalid,
               'footprints': len(buildings), 'sites': [], 'evaluation': evaluate(model, target)}
    print(target, summary['evaluation'], flush=True)
    selected = set()
    for label, x, z, yaw in sites:
        ids = model.tree.query_ball_point((x, z), LOCAL_M)
        selected.update(ids)
        site = {'site': label, 'centreDistanceM': model.centre_distance((x, z)),
                'camera': [x, z, yaw], 'district': model.district((x, z)),
                'buildings': len(ids), 'fronts': 0, 'uses': Counter()}
        summary['sites'].append(site)
    if pilot and not selected:
        raise ValueError(f'No control sites for {target}')
    counts, uses = Counter(), Counter()
    preview_rows = {}
    fronts = 0
    name = 'pilot' if pilot else 'city'
    out.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=out) as temp:
        records = Path(temp) / f'{name}.jsonl'
        report = Path(temp) / f'{name}.json'
        with records.open('w', encoding='utf8') as stream:
            for i in sorted(selected) if pilot else range(len(model.items)):
                data = record(model, space, i)
                stream.write(json.dumps(data, allow_nan=False, separators=(',', ':'), sort_keys=True) + '\n')
                fronts += int(data['front'] is not None)
                counts[data['heightSource']] += 1
                uses[data['use']] += 1
                if pilot:
                    preview_rows[i] = data
                if i in selected:
                    for site in summary['sites']:
                        if math.dist(model.xy[i], site['camera'][:2]) <= LOCAL_M:
                            site['fronts'] += int(data['front'] is not None)
                            site['uses'][data['use']] += 1
        summary.update(records=counts.total(), fronts=fronts, heights=counts, uses=uses, sha256=sha256(records))
        report.write_text(json.dumps(summary, indent=2, sort_keys=True) + '\n')
        if pilot:
            image = Path(temp) / 'pilot.svg'
            image.write_text(preview(target, summary['sites'], model, space, preview_rows), encoding='utf8')
            image.replace(out / image.name)
        records.replace(out / records.name)
        report.replace(out / report.name)
    for site in summary['sites']:
        print(site['site'], '->', site['district'], site['buildings'], 'buildings,', site['fronts'], 'fronts')
    print(target, counts.total(), 'records:', out / report.name, flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('target')
    parser.add_argument('--world', type=Path, required=True)
    parser.add_argument('--out', type=Path, required=True)
    parser.add_argument('--pilot', action='store_true', help='write only the neighbourhoods at the fixed cameras')
    args = parser.parse_args()
    targets = json.loads((args.world / 'map/survey/sources.lock.json').read_text())['targets']
    sites = json.loads(Path(__file__).with_name('urban_sites.json').read_text())
    for target in sorted(targets) if args.target == 'survey' else [args.target]:
        if target not in targets:
            parser.error(f'Unknown target: {target}')
        spec = targets[target]['files']['local.osm.pbf']
        analyse(target, spec, args.world, args.out / target, sites.get(target, []), args.pilot)


if __name__ == '__main__':
    main()
