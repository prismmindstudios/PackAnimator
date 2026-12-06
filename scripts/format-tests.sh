#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

case "${1:---write}" in
  --write) prettier_mode=--write; black_mode=() ;;
  --check) prettier_mode=--check; black_mode=(--check) ;;
  *) printf 'Usage: bash scripts/format-tests.sh [--write|--check]\n' >&2; exit 2 ;;
esac
if (( $# > 1 )); then
  printf 'Usage: bash scripts/format-tests.sh [--write|--check]\n' >&2
  exit 2
fi

if ! python3 -m black --version >/dev/null 2>&1; then
  printf 'Black is missing. Activate your virtual environment and run:\n  python -m pip install -r tests/requirements-format.txt\n' >&2
  exit 1
fi
if [[ ! -x node_modules/.bin/prettier ]]; then
  printf 'Prettier is missing. Run npm ci from the repository root.\n' >&2
  exit 1
fi

python3 -m black --line-length 100 --target-version py312 "${black_mode[@]}" tests benchmarks
./node_modules/.bin/prettier "$prettier_mode" 'tests/**/*.{js,ts}'
