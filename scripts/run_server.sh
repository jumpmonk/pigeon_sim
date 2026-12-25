#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

PORT="${1:-8999}"
exec node scripts/devServer.mjs "${PORT}"
