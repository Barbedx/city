#!/bin/sh
# Rebuild the ready-made light models from the full models using the shared quality profiles.
set -eu
cd "$(dirname "$0")/.."
python=${PYTHON:-python3}
if [ "$#" -eq 0 ]; then set -- man woman girl boy; fi
for character in "$@"; do
  case "$character" in man|woman|girl|boy) ;; *) echo "Unknown character: $character" >&2; exit 1;; esac
done
for character in "$@"; do
  for level in mid low crowd; do
    "$python" simplify.py "$character" --quality "$level" -o "models/human_${character}_${level}.glb"
  done
done
