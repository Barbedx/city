"""Materialise every input of one survey target into a data directory, checking sha256.

    python3 -B map/survey/fetch_inputs.py sumy --world ../world --data .survey/sumy

Files marked "repo" in sources.lock.json are copied from the checkout; files marked "url" are
downloaded from their public source. Nothing is trusted by name: each file must match its pinned
sha256, otherwise the run stops and the file is not used.
"""

import argparse
import hashlib
import json
import shutil
import sys
import urllib.request
from pathlib import Path

def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def fetch(url: str, dest: Path) -> None:
    partial = dest.with_suffix(dest.suffix + ".partial")
    request = urllib.request.Request(url, headers={"User-Agent": "MapSurvey/1.0"})
    with urllib.request.urlopen(request, timeout=120) as response, partial.open("wb") as out:
        shutil.copyfileobj(response, out, 1 << 20)
    partial.replace(dest)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("target")
    parser.add_argument("--world", type=Path, required=True)
    parser.add_argument("--data", type=Path, required=True)
    parser.add_argument("--offline", action="store_true", help="fail instead of downloading")
    args = parser.parse_args()

    lock_path = args.world / "map/survey/sources.lock.json"
    lock = json.loads(lock_path.read_text(encoding="utf-8"))
    if args.target not in lock["targets"]:
        parser.error(f"no pinned input files for {args.target!r}")
    files = lock["targets"][args.target]["files"]
    args.data.mkdir(parents=True, exist_ok=True)
    for name, spec in files.items():
        dest = args.data / name
        dest.parent.mkdir(parents=True, exist_ok=True)
        if dest.is_file() and sha256(dest) == spec["sha256"]:
            continue
        if "repo" in spec:
            source = args.world / spec["repo"]
            if not source.is_file():
                print(f"missing committed input: {spec['repo']}", file=sys.stderr)
                return 1
            shutil.copyfile(source, dest)
        else:
            if args.offline:
                print(f"missing input (offline): {name}", file=sys.stderr)
                return 1
            print(f"fetch {name}", flush=True)
            fetch(spec["url"], dest)
        actual = sha256(dest)
        if actual != spec["sha256"]:
            dest.unlink()
            print(f"sha256 mismatch for {name}: {actual} != {spec['sha256']}", file=sys.stderr)
            return 1
    print(f"inputs ready: {args.target} ({len(files)} files) in {args.data}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
