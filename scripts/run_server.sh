#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

PORT="${1:-8999}"
echo "Starting PIGEON SIM server at http://localhost:${PORT}"
exec python3 -m http.server "${PORT}"
