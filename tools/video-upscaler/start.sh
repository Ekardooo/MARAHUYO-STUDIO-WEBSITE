#!/usr/bin/env bash
# Sets everything up on the first run, then starts the app. For macOS and Linux.
set -euo pipefail
cd "$(dirname "$0")"

python=""
for candidate in python3 python3.13 python3.12 python3.11 python3.10; do
  if command -v "$candidate" >/dev/null &&
    "$candidate" -c 'import sys; sys.exit(sys.version_info < (3, 10))'; then
    python="$candidate"
    break
  fi
done
if [ -z "$python" ]; then
  echo "Python 3.10 or newer is needed: https://www.python.org/downloads/"
  exit 1
fi

[ -x .venv/bin/python ] || "$python" -m venv .venv
.venv/bin/python -m pip install --quiet --disable-pip-version-check -r requirements.txt
.venv/bin/python setup_tools.py || echo "Setup is not complete. The app will show what is missing."
exec .venv/bin/python -m app "$@"
