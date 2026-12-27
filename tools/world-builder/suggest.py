"""Preview pending placements from a JSON file or stdin."""
import argparse
from dataclasses import asdict
import json

from frontage import suggest_frontage
from review import review_suggestions


def preview(data):
    if not isinstance(data, dict) or set(data) != {'roads', 'occupied_footprints'}:
        raise ValueError('expected roads and occupied_footprints only')
    if not all(isinstance(rows, list) for rows in data.values()):
        raise ValueError('roads and occupied_footprints must be arrays')
    rows = review_suggestions(suggest_frontage(**data), {})
    return {'version': 1, 'proposals': [asdict(row) for row in rows]}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('input', type=argparse.FileType('r', encoding='utf-8'), help='JSON file or -')
    args = parser.parse_args()
    try:
        result = preview(json.load(args.input))
        print(json.dumps(result, allow_nan=False, ensure_ascii=False, indent=2))
    except (KeyError, TypeError, ValueError, OverflowError) as error:
        parser.error(str(error))
