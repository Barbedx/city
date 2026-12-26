#!/usr/bin/env bash
# Rebuild one survey package using a World checkout:
#   map/survey/make.sh sumy            # or: poltava
#   map/survey/make.sh sumy --check    # rebuild and compare with map/survey/outputs/<target>.json
# Inputs come from sources.lock.json (committed extracts + pinned public downloads), the build runs
# in .survey/<target> (ignored by git), and the result must pass check.py verify-package.
# Env: SURVEY_DATA (default <repo>/.survey), HEAVY_LOCK (default <repo>/.survey/heavy.lock; point it
#      at a lock shared with other heavy jobs on this machine), PYTHON_RUN (default: uv).
set -euo pipefail

TARGET=${1:?usage: make.sh sumy|poltava [--check]}
MODE=${2:-}
if [[ $# -gt 2 || ( -n "$MODE" && "$MODE" != --check ) ]]; then
  echo "usage: make.sh sumy|poltava [--check]" >&2
  exit 2
fi
case "$TARGET" in sumy | poltava) ;; *) echo "unknown target: $TARGET" >&2; exit 2 ;; esac

MAP_SURVEY=$(cd "$(dirname "$0")" && pwd)
ROOT=$(dirname "$(dirname "$MAP_SURVEY")")
export WORLD_ROOT=$(realpath -m "${WORLD_ROOT:-$ROOT/../world}")
WORLD_SURVEY="$WORLD_ROOT/map/survey"
if [[ ! -f "$WORLD_SURVEY/sources.lock.json" ]]; then
  echo "Set WORLD_ROOT to a World checkout with the survey inputs: $WORLD_ROOT" >&2
  exit 2
fi
DATA_ROOT=$(realpath -m "${SURVEY_DATA:-$ROOT/.survey}")
DATA="$DATA_ROOT/$TARGET"
HEAVY_LOCK=$(realpath -m "${HEAVY_LOCK:-$DATA_ROOT/heavy.lock}")
mkdir -p "$DATA_ROOT"

case "$TARGET" in
  sumy) BUILDER="$ROOT/map/sumy/build.py"; REQS="$ROOT/map/sumy/requirements.txt" ;;
  poltava) BUILDER="$ROOT/map/poltava/build.py"; REQS="$ROOT/map/poltava/requirements.txt" ;;
esac
RUN=${PYTHON_RUN:-uv run -q --no-project --python 3.12 --with-requirements "$REQS" python}

exec 9>"$HEAVY_LOCK"
flock 9
python3 -B "$MAP_SURVEY/fetch_inputs.py" "$TARGET" --world "$WORLD_ROOT" --data "$DATA"

rm -rf "$DATA/$TARGET"
cd "$DATA"
# Shared lock: the build is heavy (Blender-free, but GB of memory and CPU).
$RUN -u "$BUILDER" > "$DATA/build.log" 2>&1
python3 -B "$WORLD_SURVEY/check.py" verify-package "$WORLD_SURVEY/targets/$TARGET.json" "$DATA/$TARGET"
if [[ $TARGET == poltava ]]; then
  $RUN -B "$MAP_SURVEY/check_road.py" "$DATA/$TARGET"
fi

LOCK_OUT="$WORLD_SURVEY/outputs/$TARGET.json"
python3 - "$DATA/$TARGET" "$LOCK_OUT" "$MODE" <<'PY'
import hashlib, json, sys
from pathlib import Path

root, lock_path, mode = Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3]
files = {}
for path in sorted(p for p in root.rglob("*") if p.is_file()):
    digest = hashlib.sha256(path.read_bytes()).hexdigest()
    files[path.relative_to(root).as_posix()] = {"sha256": digest, "bytes": path.stat().st_size}
result = {"schema": 1, "files": files}
if mode == "--check":
    if not lock_path.is_file():
        sys.exit(f"no committed output lock: {lock_path}")
    committed = json.loads(lock_path.read_text(encoding="utf-8"))
    if committed["files"] != files:
        diff = sorted(set(committed["files"]) ^ set(files)) + [
            k for k in files if k in committed["files"] and files[k] != committed["files"][k]
        ]
        sys.exit(f"rebuild differs from {lock_path}: {diff[:10]}")
    print(f"rebuild matches {lock_path} ({len(files)} files)")
else:
    lock_path.parent.mkdir(parents=True, exist_ok=True)
    lock_path.write_text(json.dumps(result, indent=1) + "\n", encoding="utf-8")
    print(f"wrote {lock_path} ({len(files)} files)")
PY
