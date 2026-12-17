#!/usr/bin/env sh
# FabFederate hub on macOS/Linux: ./tools/demo/start-hub.sh [port]
set -e
cd "$(dirname "$0")/../.."
PORT="${1:-8000}"
export FLWR_TELEMETRY_ENABLED=0
if [ ! -x .venv/bin/python ]; then
  python3 -m venv .venv
  .venv/bin/python -m pip install -r requirements.txt
  .venv/bin/python -m pip install --no-deps --no-build-isolation -e .
fi
[ -d frontend/node_modules ] || npm --prefix frontend ci
npm --prefix frontend run build
.venv/bin/python -m fabfederate portal init
.venv/bin/python -m fabfederate serve --host 0.0.0.0 --port "$PORT"
