#!/usr/bin/env bash
set -euo pipefail
PORT="${1:-5174}"
cd "$(dirname "$0")"
echo "Serving at http://localhost:${PORT}/"
exec python3 -m http.server "${PORT}"
